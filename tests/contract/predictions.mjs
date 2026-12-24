import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8788");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));
const path = "/api/matches/demo";

async function request(route, expected, body, token) {
  const response = await fetch(new URL(route, base), {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(15_000),
  });
  const result = await response.json();
  assert.ok([expected].flat().includes(response.status), JSON.stringify(result));
  return { status: response.status, result };
}

const { result: fan } = await request("/api/auth/signup", 201, {
  email: `predict-${randomUUID()}@example.test`, password: "prediction test password", name: "Prediction Fan",
});
const { result: admin } = await request("/api/auth/login", 200, {
  email: process.env.ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD,
});
let { result: match } = await request(path, 200);
if (match.result) {
  await request(path + "/simulate", 200, {}, admin.token);
  ({ result: match } = await request(path, 200));
}
const innings = match.innings === 1 && match.nextOver > 20 ? 2 : match.innings;
const over = innings === match.innings ? Math.min(match.nextOver, 20) : 1;
const prediction = { cycle: match.cycle, innings, over, bucket: "0-5" };
await request(path + "/predictions", 401, prediction);
await request(path + "/predictions", 400, { ...prediction, bucket: "12+" }, fan.token);
await request(path + "/predictions", 409, { ...prediction, cycle: match.cycle - 1 }, fan.token);
const race = await Promise.all([
  request(path + "/predictions", [201, 409], prediction, fan.token),
  request(path + "/predictions", [201, 409], prediction, fan.token),
]);
assert.deepEqual(race.map((item) => item.status).sort(), [201, 409]);

let targetBall;
for (let i = 0; i < 250 && !targetBall; i++) {
  const { result: { seq } } = await request(path + "/simulate", 200, {}, admin.token);
  const { result: replay } = await request(path + "/balls?since=" + (seq - 1), 200);
  targetBall = replay.balls.find((ball) => ball.cycle === match.cycle && ball.innings === innings
    && ball.over === over && ball.overComplete);
}
assert.ok(targetBall, "The predicted over should complete");
const { result: standings } = await request(path + "/leaderboard", 200);
const entry = standings.leaderboard.find(({ userId }) => userId === fan.user.id);
assert.equal(entry?.settled, 1);
assert.equal(entry.points, targetBall.overRuns <= 5 ? 10 : targetBall.overRuns <= 10 ? 3 : 0);
await request(path + "/predictions", 409, prediction, fan.token);
console.log(`Prediction locking and settlement passed for ${innings}:${over} with ${targetBall.overRuns} runs`);
