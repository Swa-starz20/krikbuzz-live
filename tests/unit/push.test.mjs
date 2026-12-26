import assert from "node:assert/strict";
import { createECDH, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import webPush from "web-push";
import { enrollPush, finishPush, initializePush, leasePush, removePush } from "../../src/durable-objects/push.ts";
import { parsePushSubscription, pushEndpoint, sendWicket } from "../../src/server/push.ts";

const endpoint = "https://fcm.googleapis.com/wp/browser:token";
const receiver = createECDH("prime256v1");
receiver.generateKeys();
const auth = randomBytes(16);
const subscription = { endpoint, keys: { p256dh: receiver.getPublicKey("base64url"), auth: auth.toString("base64url") } };

test("only canonical provider endpoints and valid subscription keys are accepted", () => {
  assert.deepEqual(parsePushSubscription(subscription), subscription);
  assert.equal(pushEndpoint("https://jmt17.google.com/fcm/send/browser:token"), "https://jmt17.google.com/fcm/send/browser:token");
  for (const invalid of [
    "http://fcm.googleapis.com/wp/a", "https://fcm.googleapis.com.evil.test/wp/a",
    "https://fcm.googleapis.com@localhost/wp/a", "https://a@fcm.googleapis.com/wp/a",
    "https://fcm.googleapis.com:8443/wp/a", "https://fcm.googleapis.com:443/wp/a",
    "https://fcm.googleapis.com/wp/a?q=x", "https://fcm.googleapis.com/wp/a#b",
    "https://fcm.googleapis.com/wp/%2F", "https://fcm.googleapis.com/another/route",
    "https://127.0.0.1/wp/a",
  ]) assert.throws(() => pushEndpoint(invalid), { status: 400 });
  for (const keys of [{ ...subscription.keys, auth: "x" }, { ...subscription.keys, p256dh: Buffer.alloc(65, 4).toString("base64url") }]) {
    assert.throws(() => parsePushSubscription({ endpoint, keys }), { status: 400 });
  }
});

test("persisted wickets are leased in order with ownership, bounded retries and cleanup", () => {
  const db = new DatabaseSync(":memory:");
  const sql = { exec(query, ...params) {
    if (/^\s*CREATE/i.test(query)) return db.exec(query);
    const statement = db.prepare(query);
    if (/^\s*SELECT/i.test(query)) return { toArray: () => statement.all(...params) };
    return statement.run(...params);
  }};
  const now = Date.now();
  initializePush(sql);
  initializePush(sql);
  db.exec("CREATE TABLE deliveries (seq INTEGER PRIMARY KEY, scheduled_at INTEGER, kind TEXT, event TEXT)");
  const add = (seq, kind, actual = kind) => db.prepare("INSERT INTO deliveries VALUES (?, ?, ?, ?)")
    .run(seq, now, kind, JSON.stringify({ seq, cycle: 2, kind: actual, createdAt: now }));
  add(10, "wicket");
  enrollPush(sql, "first", subscription, 10, now);
  enrollPush(sql, "first", subscription, 10, now);
  assert.throws(() => enrollPush(sql, "second", subscription, 10, now), { status: 409 });
  removePush(sql, "second", endpoint);
  add(11, "legal");
  add(12, "wicket", "legal");
  add(13, "wicket");
  add(14, "wicket");
  const [first] = leasePush(sql, 14, now);
  assert.equal(first.ball.seq, 13);
  assert.deepEqual(leasePush(sql, 14, now), []);
  finishPush(sql, [{ ...first, lease: "expired", outcome: "remove" }]);
  finishPush(sql, [{ ...first, outcome: "retry" }]);
  for (let attempt = 2; attempt <= 3; attempt += 1) {
    const [retry] = leasePush(sql, 14, now);
    assert.equal(retry.ball.seq, 13);
    finishPush(sql, [{ ...retry, outcome: "retry" }]);
  }
  const [next] = leasePush(sql, 14, now);
  assert.equal(next.ball.seq, 14);
  assert.deepEqual(leasePush(sql, 14, now + 46_000), []);
  finishPush(sql, [{ ...next, outcome: "remove" }]);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM push_subscriptions").get().count, 0);
  enrollPush(sql, "first", subscription, 14, now);
  removePush(sql, "first", endpoint);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM push_subscriptions").get().count, 0);
  db.close();
});

test("push dispatch encrypts and authenticates a fresh wicket and classifies provider responses", async (t) => {
  const keys = webPush.generateVAPIDKeys();
  const ball = { seq: 13, cycle: 2, kind: "wicket", createdAt: Date.now() };
  const job = { id: "device", lease: "lease", subscription, ball };
  let status = 201;
  const outbound = t.mock.method(globalThis, "fetch", async (target, request) => {
    assert.equal(target, endpoint);
    assert.equal(request.redirect, "manual");
    assert.equal(request.headers["Content-Encoding"], "aes128gcm");
    assert.match(request.headers.Authorization, /^vapid t=/);
    assert.equal(request.headers.Topic, "wicket-2-13");
    assert.ok(request.body.byteLength > 86);
    return new Response(null, { status });
  });
  for (const [code, outcome] of [[201, "advance"], [429, "retry"], [503, "retry"], [410, "remove"], [307, "advance"]]) {
    status = code;
    assert.deepEqual(await sendWicket(job, keys, "https://example.net"), { id: "device", lease: "lease", outcome, status });
  }
  await sendWicket({ ...job, ball: { ...ball, kind: "legal" } }, keys, "https://example.net");
  await sendWicket({ ...job, subscription: { ...subscription, endpoint: "https://example.net/wp/a" } }, keys, "https://example.net");
  await sendWicket({ ...job, ball: { ...ball, createdAt: 0 } }, keys, "https://example.net");
  assert.equal(outbound.mock.callCount(), 5);
});
