import { DurableObject } from "cloudflare:workers";
import { scrypt, timingSafeEqual } from "node:crypto";

const intervalMs = 3_000;
const aiModel = "@cf/ibm-granite/granite-4.0-h-micro";
const outcomes = ["dot", "single", "two", "four", "wicket", "six"] as const;
const internalOrigin = "https://simulator.internal";
type Outcome = typeof outcomes[number];
const facts: Record<Outcome, string> = {
  dot: "No runs were scored",
  single: "One run was scored",
  two: "Two runs were scored",
  four: "The batter scored four runs",
  wicket: "A wicket fell",
  six: "The batter scored six runs",
};

type ProbeEnv = Env & { PROBE_SECRET?: string; ARCHIVE_FEASIBILITY?: string };
type BallRow = { seq: number; scheduled_at: number; created_at: number; outcome: Outcome };

function publicBall(row: BallRow) {
  return {
    type: "ball" as const,
    seq: row.seq,
    scheduledAt: row.scheduled_at,
    createdAt: row.created_at,
    outcome: row.outcome,
  };
}

function parseSince(url: URL) {
  const raw = url.searchParams.get("since") ?? "0";
  if (!/^\d{1,16}$/.test(raw)) return null;
  const since = Number(raw);
  return Number.isSafeInteger(since) ? since : null;
}

function deriveKey(salt: Uint8Array) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt("fixed synthetic password for the runtime probe", salt, 32, {
      N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024,
    }, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });
}

async function diagnostics(request: Request, env: ProbeEnv) {
  const supplied = Buffer.from(request.headers.get("Authorization") ?? "");
  const expected = Buffer.from(`Bearer ${env.PROBE_SECRET}`);
  if (!env.PROBE_SECRET || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 404 });
  }
  const kind = new URL(request.url).pathname.split("/").at(-1);
  const started = Date.now();
  try {
    if (kind === "storage") {
      return await env.SIMULATOR.getByName("demo").fetch(internalOrigin + "/metrics");
    }
    if (kind === "start") {
      if (env.ARCHIVE_FEASIBILITY === "1") return Response.json({ error: "Feasibility run has ended" }, { status: 410 });
      return await env.SIMULATOR.getByName("demo").fetch(internalOrigin + "/start", { method: "POST" });
    }
    if (kind === "password") {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const first = await deriveKey(salt);
      const second = await deriveKey(salt);
      return Response.json({ ok: timingSafeEqual(first, second), scheme: "scrypt", elapsedMs: Date.now() - started });
    }
    if (kind === "ai") {
      const snapshot = await env.SIMULATOR.getByName("demo").fetch(internalOrigin + "/snapshot");
      const { latest } = await snapshot.json<{ latest: ReturnType<typeof publicBall> | null }>();
      if (latest === null) return Response.json({ error: "No delivery is available yet" }, { status: 409 });
      const result = await env.AI.run(aiModel, {
        messages: [
          { role: "system", content: "Rephrase the supplied cricket result in 3-9 words. Do not add a player, shot, location, match state, or any fact. Return only the line." },
          { role: "user", content: facts[latest.outcome] },
        ],
        max_tokens: 22,
        temperature: 0.15,
      });
      return Response.json({ model: aiModel, delivery: latest, result, elapsedMs: Date.now() - started });
    }
  } catch {
    return Response.json({ error: "Diagnostic unavailable", kind }, { status: 503 });
  }
  return new Response(null, { status: 404 });
}

export class FeasibilitySimulator extends DurableObject<ProbeEnv> {
  constructor(ctx: DurableObjectState, env: ProbeEnv) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS balls (
        seq INTEGER PRIMARY KEY,
        scheduled_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        outcome TEXT NOT NULL
      )
    `);
  }

  private latest() {
    return this.ctx.storage.sql.exec<BallRow>(
      "SELECT * FROM balls ORDER BY seq DESC LIMIT 1",
    ).toArray()[0];
  }

  private *replay(since: number, end: number) {
    while (since < end) {
      const rows = this.ctx.storage.sql.exec<BallRow>(
        "SELECT * FROM balls WHERE seq > ? AND seq <= ? ORDER BY seq LIMIT 256", since, end,
      ).toArray();
      if (!rows.length) throw new Error("Missing replay rows");
      for (const row of rows) {
        since = row.seq;
        yield publicBall(row);
      }
    }
  }

  async fetch(request: Request) {
    const url = new URL(request.url);
    if (url.pathname === "/start" && request.method === "POST") {
      await this.ctx.blockConcurrencyWhile(async () => {
        if (await this.ctx.storage.getAlarm() === null) {
          await this.ctx.storage.setAlarm(Date.now() + intervalMs);
        }
      });
      return new Response(null, { status: 204 });
    }
    const latest = this.latest();
    if (url.pathname === "/metrics") {
      return Response.json({
        seq: latest?.seq ?? 0,
        latest: latest ? publicBall(latest) : null,
        databaseBytes: this.ctx.storage.sql.databaseSize,
        connectedSockets: this.ctx.getWebSockets().length,
        nextAlarmAt: await this.ctx.storage.getAlarm(),
      }, { headers: { "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/snapshot") {
      return Response.json({ id: "demo", seq: latest?.seq ?? 0, latest: latest ? publicBall(latest) : null });
    }
    const since = parseSince(url);
    if (since === null) return Response.json({ error: "Invalid since" }, { status: 400 });
    const boundary = latest?.seq ?? 0;
    if (url.pathname === "/balls") {
      const encoder = new TextEncoder();
      const replay = this.replay(since, boundary);
      let prefix = '{"balls":[';
      return new Response(new ReadableStream({
        pull(controller) {
          const result = replay.next();
          if (result.done) {
            controller.enqueue(encoder.encode(prefix === "," ? "]}" : prefix + "]}"));
            controller.close();
            return;
          }
          controller.enqueue(encoder.encode(prefix + JSON.stringify(result.value)));
          prefix = ",";
        },
      }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("WebSocket upgrade required", { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
    this.ctx.acceptWebSocket(server);
    // The boundary, registration and sends share one synchronous turn with alarm publication.
    for (const ball of this.replay(since, boundary)) server.send(JSON.stringify(ball));
    return new Response(null, { status: 101, webSocket: client });
  }

  async alarm(info: AlarmInvocationInfo) {
    if (this.env.ARCHIVE_FEASIBILITY === "1") return;
    await this.ctx.blockConcurrencyWhile(async () => {
      const latest = this.latest();
      const scheduledAt = info.scheduledTime;
      if (latest && latest.scheduled_at >= scheduledAt) {
        if (await this.ctx.storage.getAlarm() === null) {
          await this.ctx.storage.setAlarm(Date.now() + intervalMs);
        }
        return;
      }
      const seq = (latest?.seq ?? 0) + 1;
      const now = Date.now();
      const outcome = outcomes[(seq - 1) % outcomes.length] ?? "dot";
      // Both operations begin in the same turn so the storage output gate commits before delivery.
      this.ctx.storage.sql.exec("INSERT INTO balls VALUES (?, ?, ?, ?)", seq, scheduledAt, now, outcome);
      await this.ctx.storage.setAlarm(Math.max(now + 1, scheduledAt + intervalMs));
      const event = JSON.stringify(publicBall({ seq, scheduled_at: scheduledAt, created_at: now, outcome }));
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.send(event);
        } catch {
          socket.close(1011, "Reconnect to replay");
        }
      }
    });
  }

  webSocketMessage(socket: WebSocket) {
    socket.close(1008, "Read-only WebSocket");
  }

  webSocketClose(socket: WebSocket) {
    if (socket.readyState === WebSocket.CLOSING) socket.close();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname.startsWith("/_probe/")) {
      return diagnostics(request, env);
    }
    if (request.method !== "GET") return new Response(null, { status: 405 });
    if (url.pathname === "/api/health") return Response.json({ status: "ok" });
    const stub = env.SIMULATOR.getByName("demo");
    if (url.pathname === "/api/matches") return stub.fetch(internalOrigin + "/snapshot");
    if (url.pathname === "/api/matches/demo/balls") return stub.fetch(internalOrigin + "/balls" + url.search);
    if (url.pathname === "/ws" && url.searchParams.get("matchId") === "demo") {
      if (env.ARCHIVE_FEASIBILITY === "1") return Response.json({ error: "Feasibility run has ended" }, { status: 410 });
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      return stub.fetch(new Request(internalOrigin + "/ws" + url.search, request));
    }
    return new Response(null, { status: 404 });
  },
  async scheduled(_controller, env) {
    if (env.ARCHIVE_FEASIBILITY === "1") return;
    const response = await env.SIMULATOR.getByName("demo").fetch(internalOrigin + "/start", { method: "POST" });
    if (!response.ok) throw new Error("Could not start feasibility simulator");
  },
} satisfies ExportedHandler<ProbeEnv>;
