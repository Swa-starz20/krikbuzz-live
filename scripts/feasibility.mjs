import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";

const target = new URL(process.argv[2] ?? "http://127.0.0.1:8787");
const clientCount = Number(process.argv[3] ?? 3);
const deliveries = Number(process.argv[4] ?? 8);
const exerciseApp = process.argv.includes("--activity");
assert.ok(Number.isSafeInteger(clientCount) && clientCount >= 2 && clientCount <= 50);
assert.ok(Number.isSafeInteger(deliveries) && deliveries >= 6 && deliveries <= 300);
assert.ok(target.protocol === "https:" || ["127.0.0.1", "localhost"].includes(target.hostname));

async function get(path, init) {
  const response = await fetch(new URL(path, target), { ...init, signal: AbortSignal.timeout(10_000) });
  assert.ok(response.ok, `${path}: HTTP ${response.status}`);
  return response.json();
}

const snapshot = async () => {
  const result = await get("/api/matches");
  const match = result.matches ? result.matches.find(({ id }) => id === "demo") : result;
  assert.ok(Number.isSafeInteger(match?.seq), "Demo match has no sequence");
  return match;
};
const history = async (since) => (await get(`/api/matches/demo/balls?since=${since}`)).balls;
const startedAt = Date.now();
const sockets = new Set();
const failures = [];
const eventLoop = monitorEventLoopDelay({ resolution: 10 });
eventLoop.enable();

function post(path, body, token) {
  return get(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
}

async function concurrentActivity(match, token) {
  const current = match.state.innings.at(-1);
  let over = Math.floor(current.legalBalls / 6) + 2;
  let innings = current.number;
  if (innings === 1 && (over > 20 || current.complete)) { innings = 2; over = 1; }
  if (match.state.result || over > 20) {
    over = 1;
    innings = 2;
  }
  const [chat, prediction] = await Promise.all([
    post("/api/matches/demo/chat", { text: "Great bowling tonight!" }, token),
    post("/api/matches/demo/predictions", { innings, over, bucket: "6-10", cycle: match.cycle }, token),
  ]);
  return { chatMessageId: chat.message.id, prediction: prediction.prediction };
}

async function until(predicate, timeoutMs) {
  const stop = Date.now() + timeoutMs;
  while (!predicate()) {
    if (failures.length) throw new Error(failures.join(", "));
    assert.ok(Date.now() < stop, "Timed out waiting for deliveries");
    await delay(25);
  }
  assert.deepEqual(failures, []);
}

function connect(since) {
  const url = new URL(`/ws?matchId=demo&since=${since}`, target);
  url.protocol = target.protocol === "https:" ? "wss:" : "ws:";
  const socket = new WebSocket(url);
  sockets.add(socket);
  const client = { socket, seen: new Map(), last: since, intentionalClose: false };
  socket.addEventListener("error", () => failures.push("WebSocket error"));
  socket.addEventListener("close", () => {
    sockets.delete(socket);
    if (!client.intentionalClose) failures.push("Unexpected WebSocket close");
  });
  socket.addEventListener("message", (event) => {
    const ball = JSON.parse(event.data);
    if (ball.type !== "ball") return;
    if (!Number.isSafeInteger(ball.seq) || !Number.isSafeInteger(ball.createdAt)) {
      failures.push("Malformed delivery");
      return;
    }
    if (ball.seq !== client.last + 1) {
      failures.push(`Expected ${client.last + 1}, received ${ball.seq}`);
      return;
    }
    client.last = ball.seq;
    client.seen.set(ball.seq, { ...ball, receivedAt: Date.now() });
  });
  return client;
}

function distribution(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  const at = (p) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
  return { min: at(0), median: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
}

try {
  assert.deepEqual(await get("/api/health"), { status: "ok" });
  const session = exerciseApp ? await post("/api/auth/signup", {
    email: `acceptance-${randomUUID()}@example.test`, name: "Acceptance fan",
    password: `Audit ${randomUUID()}`,
  }) : null;
  const beforeIdle = (await snapshot()).seq;
  await delay(10_000);
  const idleBalls = await history(beforeIdle);
  assert.ok(idleBalls.length >= 3, "Expected at least three deliveries with no test sockets connected");
  idleBalls.forEach((ball, i) => assert.equal(ball.seq, beforeIdle + i + 1));

  const start = idleBalls.at(-1).seq;
  const clients = Array.from({ length: clientCount }, () => connect(start));
  await until(() => clients.every(({ socket }) => socket.readyState === WebSocket.OPEN), 10_000);
  let liveSnapshot = await snapshot();
  if (session) {
    const readyToPredict = ({ state }) => {
      const inning = state.innings.at(-1);
      return !state.result && (inning.number === 1 || inning.legalBalls < 114);
    };
    const deadline = Date.now() + 60_000;
    while (!readyToPredict(liveSnapshot) && Date.now() < deadline) {
      await delay(1_000);
      liveSnapshot = await snapshot();
    }
    assert.ok(readyToPredict(liveSnapshot), "No open prediction window");
  }
  const liveFloor = liveSnapshot.seq;
  const activity = session
    ? concurrentActivity(liveSnapshot, session.token).then((result) => ({ result }), (error) => ({ error }))
    : Promise.resolve({});
  const initialEnd = liveFloor + deliveries;
  await until(() => clients.every(({ last }) => last >= initialEnd), deliveries * 3_300 + 10_000);
  const latencies = clients.flatMap(({ seen }) => Array.from(seen.values())
    .filter((ball) => ball.seq > liveFloor && ball.seq <= initialEnd)
    .map((ball) => ball.receivedAt - ball.createdAt));
  assert.equal(latencies.length, deliveries * clientCount);
  const timings = distribution(latencies);
  const duringLoad = await activity;
  if (duringLoad.error) throw duringLoad.error;
  const deliveriesBySequence = Array.from({ length: deliveries }, (_, index) => {
    const seq = liveFloor + index + 1;
    const samples = clients.map(({ seen }) => {
      const ball = seen.get(seq);
      return ball.receivedAt - ball.createdAt;
    });
    return { seq, late: samples.filter((ms) => ms > 1_000).length, ...distribution(samples) };
  });

  const gapClients = clients.slice(0, Math.max(1, Math.floor(clientCount / 5)));
  for (const client of gapClients) {
    client.intentionalClose = true;
    client.socket.close(1000);
  }
  await delay(10_000);
  const replayBoundary = (await snapshot()).seq;
  const resumed = gapClients.map((client) => connect(client.last));
  await until(() => resumed.every(({ last }) => last >= replayBoundary + 2), 15_000);
  const replayed = resumed.reduce((sum, client, index) => {
    const missed = replayBoundary - gapClients[index].last;
    assert.ok(missed >= 2, "Selected clients must miss multiple deliveries");
    return sum + missed;
  }, 0);
  const cadence = await history(start);
  assert.ok(cadence.length >= deliveries);
  cadence.forEach((ball, i) => assert.equal(ball.seq, start + i + 1));
  const maxCadence = distribution(cadence.slice(1).map((ball, i) => ball.createdAt - cadence[i].createdAt));
  console.log(JSON.stringify({
    target: target.origin,
    durationMs: Date.now() - startedAt,
    clientCount, deliveries, minIdleDeliveries: idleBalls.length,
    expectedLive: deliveries * clientCount, receivedLive: latencies.length,
    reconnectClients: resumed.length, replayed, missing: 0, duplicates: 0, outOfOrder: 0,
    concurrentActivity: duringLoad.result,
    observedCadenceMs: maxCadence,
    estimatedLiveLatencyMs: timings,
    lateLiveMessages: latencies.filter((ms) => ms > 1_000).length,
    deliveriesBySequence,
    clientEventLoopDelayMs: {
      p99: Math.round(eventLoop.percentile(99) / 1e6),
      max: Math.round(eventLoop.max / 1e6),
    },
    latencyMethod: "Local receive wall clock minus Worker pre-commit timestamp; includes clock skew and network.",
  }, null, 2));
  assert.ok(timings.max <= 1_000, "One or more live deliveries exceeded 1,000 ms");

  const secret = process.env.PROBE_SECRET;
  if (secret) {
    for (const kind of ["password", "ai"]) {
      const result = await get(`/_probe/${kind}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${secret}` },
      });
      if (kind === "password") assert.equal(result.ok, true);
      else {
        const commentary = result.result.response ?? result.result.choices?.[0]?.message?.content;
        assert.ok(commentary?.trim(), "Workers AI returned no commentary");
        assert.ok(Number.isSafeInteger(result.delivery?.seq), "Commentary has no delivery sequence");
      }
      console.log(JSON.stringify(result, null, 2));
    }
  }
} finally {
  eventLoop.disable();
  for (const client of sockets) client.close(1000);
}
