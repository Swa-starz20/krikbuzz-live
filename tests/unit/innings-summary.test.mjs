import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { applyDelivery, currentInnings, newMatch } from "../../src/shared/cricket.ts";
import { chooseHighlights, inningsFacts } from "../../src/shared/innings-summary.ts";
import { enqueueSummary, finishSummary, initializeSummaries, leaseSummary, recentSummaries } from "../../src/durable-objects/innings-summaries.ts";

test("only three distinct authoritative highlights with the final score are accepted", () => {
  const match = newMatch(9);
  for (let seq = 1; seq <= 10; seq++) applyDelivery(match, { kind: "wicket", runs: 0 }, seq, seq);
  const facts = inningsFacts(currentInnings(match), null);
  assert.match(facts[0], /0\/10 after 1\.4/);
  assert.deepEqual(chooseHighlights(facts, "1, 3, 5"), [facts[0], facts[2], facts[4]]);
  for (const bad of ["1,1,4", "1,2", "2,3,4", "1,4,8", "1,4,5: 999 runs"]) assert.equal(chooseHighlights(facts, bad), null);
});

test("innings jobs persist once, reject stale leases and stop after three failures", () => {
  const db = new DatabaseSync(":memory:");
  const sql = { exec(query, ...params) {
    if (/^\s*CREATE/i.test(query)) { db.exec(query); return; }
    const statement = db.prepare(query);
    if (/^\s*SELECT/i.test(query)) return { toArray: () => statement.all(...params) };
    statement.run(...params);
  }};
  initializeSummaries(sql);
  initializeSummaries(sql);
  const item = { seq: 45, cycle: 5, innings: 1, team: "First team" };
  const facts = ["Score", "Batting", "Bowling", "Extras", "Target"];
  const now = Date.now();
  enqueueSummary(sql, item, facts);
  enqueueSummary(sql, item, ["Duplicate"]);
  const one = leaseSummary(sql, now);
  assert.equal(leaseSummary(sql, now), null);
  finishSummary(sql, { ...one, lease: "old", indexes: "1,2,3", neurons: 0.1 }, chooseHighlights);
  assert.equal(recentSummaries(sql).summaries[0].status, "pending");
  finishSummary(sql, { ...one, indexes: "1,2,3", neurons: 0.1 }, chooseHighlights);
  assert.deepEqual(recentSummaries(sql).summaries, [{ ...item, status: "ready", highlights: facts.slice(0, 3) }]);
  enqueueSummary(sql, { ...item, seq: 90, innings: 2 }, facts);
  for (let i = 0; i < 3; i++) {
    const job = leaseSummary(sql, now);
    finishSummary(sql, { ...job, indexes: "", neurons: 1 }, chooseHighlights);
  }
  assert.equal(recentSummaries(sql).summaries[0].status, "unavailable");
  assert.equal(leaseSummary(sql, now), null);
  db.close();
});
