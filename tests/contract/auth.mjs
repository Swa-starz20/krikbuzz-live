import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";

const origin = new URL(process.argv[2] ?? "http://127.0.0.1:8788");
const email = `fan-${randomUUID()}@example.test`;
const password = "local auth test password";

async function post(path, body, expected, token, extraHeaders) {
  const response = await fetch(new URL(path, origin), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await response.json();
  if (Array.isArray(expected)) {
    assert.ok(expected.includes(response.status), JSON.stringify(data));
    return { status: response.status, data };
  }
  assert.equal(response.status, expected, JSON.stringify(data));
  return data;
}

assert.deepEqual(await (await fetch(new URL("/api/health", origin))).json(), { status: "ok" });
await post("/api/auth/signup", { email: "bad", password, name: "A Fan" }, 400);
await post("/api/auth/signup", { email, password, name: "A Fan" }, 403, null, { Origin: "https://unrelated.example" });
const signup = { email: ` ${email.toUpperCase()} `, password, name: "A Fan", role: "admin" };
const concurrent = await Promise.all([
  post("/api/auth/signup", signup, [201, 409]),
  post("/api/auth/signup", signup, [201, 409]),
]);
assert.deepEqual(concurrent.map((item) => item.status).sort(), [201, 409]);
const session = concurrent.find((item) => item.status === 201).data;
assert.equal(session.user.email, email);
assert.equal(session.user.role, "fan");
assert.deepEqual(Object.keys(session.user).sort(), ["email", "id", "name", "role"]);
const login = await post("/api/auth/login", { email, password }, 200);
assert.deepEqual(login.user, session.user);
await post("/api/auth/login", { email, password: "totally wrong password" }, 401);
await post("/api/auth/login", { email: "absent@example.test", password }, 401);
await post("/api/matches/demo/simulate", {}, 401);
await post("/api/matches/demo/simulate", {}, 401, "broken.token.signature");
await post("/api/matches/demo/simulate", {}, 403, session.token);

if (process.env.JWT_SECRET) {
  const expired = await new SignJWT({ email, name: "A Fan", role: "admin" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("krikbuzz-live")
    .setAudience("krikbuzz-live-api")
    .setIssuedAt()
    .setSubject(randomUUID())
    .setExpirationTime("1 second ago")
    .sign(new TextEncoder().encode(process.env.JWT_SECRET));
  await post("/api/matches/demo/simulate", {}, 401, expired);
}

if (process.env.ADMIN_EMAIL && process.env.TEST_ADMIN_PASSWORD) {
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.TEST_ADMIN_PASSWORD;
  await post("/api/auth/signup", { email: adminEmail, password: adminPassword, name: "Fake admin" }, 409);
  const admin = await post("/api/auth/login", { email: adminEmail, password: adminPassword }, 200);
  assert.equal(admin.user.role, "admin");
  await post("/api/matches/demo/simulate", {}, Number(process.env.TEST_SIMULATE_STATUS ?? 503), admin.token);
}

console.log("Authentication contract passed");
