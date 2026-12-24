import assert from "node:assert/strict";

const base = new URL(process.argv[2] ?? "http://127.0.0.1:8788");

async function request(path, expected, options) {
  const response = await fetch(new URL(path, base), { ...options, signal: AbortSignal.timeout(15_000) });
  assert.equal(response.status, expected);
  return response.json();
}

const initial = await request("/api/matches", 200);
assert.equal(initial.matches[0].id, "demo");
await request("/api/matches/missing/balls?since=0", 404);
await request("/api/matches/demo/balls?since=-1", 400);
const admin = await request("/api/auth/login", 200, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.TEST_ADMIN_PASSWORD }),
});
for (let i = 0; i < 140; i++) {
  await request("/api/matches/demo/simulate", 200, {
    method: "POST", headers: { Authorization: `Bearer ${admin.token}` },
  });
}
const { balls } = await request("/api/matches/demo/balls?since=0", 200);
assert.ok(balls.length >= 130);
balls.forEach(({ type, seq }, index) => {
  assert.equal(type, "ball");
  assert.equal(seq, index + 1);
});

const ws = new URL("/ws?matchId=demo&since=0", base);
ws.protocol = base.protocol === "https:" ? "wss:" : "ws:";
const socket = new WebSocket(ws);
try {
  await new Promise((resolve, reject) => {
    let next = 1;
    const timer = setTimeout(() => reject(new Error("Replay timed out")), 15_000);
    socket.addEventListener("error", () => reject(new Error("WebSocket failed")), { once: true });
    socket.addEventListener("message", (event) => {
      const ball = JSON.parse(event.data);
      if (ball.type !== "ball" || ball.seq !== next++) {
        clearTimeout(timer);
        reject(new Error("Replay gap or ordering error"));
      } else if (ball.seq > balls.length) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
} finally {
  socket.close(1000);
}
console.log(`REST and WebSocket replay passed for ${balls.length} persisted balls and a subsequent live delivery`);
