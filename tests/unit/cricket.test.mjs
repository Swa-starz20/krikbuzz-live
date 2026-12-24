import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyDelivery, bowlerIndex, currentInnings, newMatch, oversText, requiredRate, runRate, simulatedOutcome,
} from "../../src/shared/cricket.ts";

const legal = (runs = 0) => ({ kind: "legal", runs });
const add = (match, kind, runs = 0) => applyDelivery(match, { kind, runs }, 1, 1);

test("illegal deliveries add extras, preserve the legal ball and trigger free hits", () => {
  const match = newMatch();
  const wide = add(match, "wide");
  assert.deepEqual([wide.runs, wide.extras, wide.legalBalls, wide.ball], [1, 1, 0, 1]);
  const noBall = add(match, "no-ball", 4);
  assert.deepEqual([noBall.runs, noBall.batterRuns, noBall.extras, noBall.legalBalls], [5, 4, 1, 0]);
  assert.equal(currentInnings(match).freeHit, true);
  assert.equal(add(match, "wide").legalBalls, 0);
  assert.equal(add(match, "wicket").wickets, 0);
  assert.equal(currentInnings(match).freeHit, false);
  assert.equal(add(match, "wicket").wickets, 1);
  assert.equal(currentInnings(match).striker, 2);
});

test("strikes rotate on odd running and at the end of six legal balls", () => {
  const match = newMatch();
  add(match, "legal", 1);
  assert.equal(currentInnings(match).striker, 1);
  add(match, "leg-bye", 1);
  assert.equal(currentInnings(match).striker, 0);
  for (let i = 0; i < 3; i++) add(match, "legal");
  add(match, "wide");
  const end = add(match, "legal", 4);
  assert.equal(end.overComplete, true);
  assert.equal(end.overRuns, 7);
  assert.equal(currentInnings(match).striker, 1);
  assert.equal(currentInnings(match).bowlers[bowlerIndex(0)].runs, 6);
  assert.equal(currentInnings(match).batters[0].fours, 1);
  assert.equal(oversText(end.legalBalls), "1.0");
  assert.equal(add(match, "legal").over, 2);
});

test("a chase sets a target and can finish on an illegal delivery", () => {
  const match = newMatch();
  for (let i = 0; i < 120; i++) applyDelivery(match, legal(i === 0 ? 1 : 0), i + 1, 1);
  assert.equal(currentInnings(match).complete, true);
  assert.equal(requiredRate(2, 0, 0), 0.1);
  assert.equal(add(match, "legal", 1).innings, 2);
  const winningWide = add(match, "wide");
  assert.equal(winningWide.legalBalls, 1);
  assert.equal(winningWide.inningsComplete, true);
  assert.match(winningWide.result, /won by 10 wickets/);
});

test("all-out innings, tie, run rate, over notation, and deterministic simulation", () => {
  const match = newMatch();
  for (let i = 0; i < 20; i++) add(match, "wicket");
  assert.equal(match.result, "Match tied");
  assert.equal(match.innings[0].legalBalls, 10);
  assert.equal(oversText(119), "19.5");
  assert.equal(runRate(10, 12), 5);
  assert.equal(requiredRate(100, 90, 120), null);
  assert.deepEqual(simulatedOutcome(120), simulatedOutcome(120));
  assert.notEqual(
    JSON.stringify(Array.from({ length: 50 }, (_, i) => simulatedOutcome(i + 1))),
    JSON.stringify(Array.from({ length: 50 }, (_, i) => simulatedOutcome(i + 101))),
  );
});
