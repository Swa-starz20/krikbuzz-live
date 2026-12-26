import { DurableObject } from "cloudflare:workers";
import {
  applyDelivery, bowlerIndex, currentInnings, newMatch, overNumber, oversText, requiredRate,
  runRate, simulatedOutcome, teams, type Ball, type BallKind, type MatchState,
} from "../shared/cricket";
import type { User } from "../shared/auth";
import { chooseHighlights, inningsFacts } from "../shared/innings-summary";
import { errorResponse, HttpError, json, readJson } from "../server/http";
import { initializePredictions, leaderboard, settlePredictions, submitPrediction } from "./predictions";
import { appendChat, initializeChat, recentChat, reserveInteractive } from "./chat";
import {
  commentaryLease, commentaryStatus, completeCommentary, initializeCommentary, recentCommentary,
  type CommentaryResult,
} from "./commentary";
import { enqueueSummary, finishSummary, initializeSummaries, leaseSummary, recentSummaries, summaryCursor } from "./innings-summaries";
import { enrollPush, finishPush, initializePush, leasePush, removePush } from "./push";
import { parsePushSubscription, pushConfig, pushEndpoint, sendWicket, type PushSecrets } from "../server/push";

const cadenceMs = 2_950;
const pageSize = 128;

type DeliveryRow = {
  seq: number;
  cycle: number;
  cycle_start: number;
  scheduled_at: number;
  kind: BallKind;
  outcome_runs: number;
  event: string;
};

export class MatchRoom extends DurableObject<PushSecrets> {
  private cached?: { seq: number; match: MatchState };

  constructor(ctx: DurableObjectState, env: PushSecrets) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS deliveries (
        seq INTEGER PRIMARY KEY,
        cycle INTEGER NOT NULL,
        cycle_start INTEGER NOT NULL,
        scheduled_at INTEGER NOT NULL,
        kind TEXT NOT NULL,
        outcome_runs INTEGER NOT NULL,
        event TEXT NOT NULL
      )
    `);
    initializePredictions(this.ctx.storage.sql);
    initializeChat(this.ctx.storage.sql);
    initializeCommentary(this.ctx.storage.sql);
    initializeSummaries(this.ctx.storage.sql);
    initializePush(this.ctx.storage.sql);
  }

  private latest() {
    return this.ctx.storage.sql.exec<DeliveryRow>("SELECT * FROM deliveries ORDER BY seq DESC LIMIT 1").toArray()[0];
  }

  private state(latest: DeliveryRow | undefined, cache = true) {
    const seq = latest?.seq ?? 0;
    if (this.cached?.seq === seq) return this.cached.match;
    const match = newMatch(latest?.cycle, latest?.cycle_start);
    if (latest) {
      const rows = this.ctx.storage.sql.exec<DeliveryRow>(
        "SELECT * FROM deliveries WHERE seq >= ? AND seq <= ? ORDER BY seq", latest.cycle_start, latest.seq,
      );
      for (const row of rows) {
        const event = JSON.parse(row.event) as Ball;
        applyDelivery(match, { kind: row.kind, runs: row.outcome_runs }, row.seq, event.createdAt);
      }
    }
    if (cache) this.cached = { seq, match };
    return match;
  }

  private discoverSummaries() {
    const sql = this.ctx.storage.sql;
    const latest = this.latest()?.seq ?? 0;
    const cursor = summaryCursor(sql, latest);
    const rows = sql.exec<DeliveryRow>(
      "SELECT * FROM deliveries WHERE seq > ? AND seq <= ? AND json_extract(event, '$.inningsComplete') = 1 ORDER BY seq",
      cursor, Math.min(latest, cursor + 300),
    ).toArray();
    for (const row of rows) {
      const match = this.state(row, false);
      const inning = currentInnings(match);
      const target = inning.number === 2 ? match.innings[0].runs + 1 : null;
      enqueueSummary(sql, { seq: row.seq, cycle: row.cycle, innings: inning.number, team: teams[inning.battingTeam].name },
        inningsFacts(inning, target));
    }
  }

  private balls(since: number, end: number) {
    return this.ctx.storage.sql.exec<{ seq: number; event: string }>(
      "SELECT seq, event FROM deliveries WHERE seq > ? AND seq <= ? ORDER BY seq LIMIT ?", since, end, pageSize,
    ).toArray();
  }

  private snapshot(latest: DeliveryRow | undefined, includeHistory: boolean) {
    const match = this.state(latest);
    const inning = currentInnings(match);
    const target = inning.number === 2 ? match.innings[0].runs + 1 : null;
    const bowlingTeam = inning.battingTeam === 0 ? teams[1] : teams[0];
    const history = includeHistory ? this.ctx.storage.sql.exec<{ event: string }>(
      "SELECT event FROM deliveries ORDER BY seq DESC LIMIT 18",
    ).toArray().map(({ event }) => JSON.parse(event) as Ball).reverse() : [];
    return {
      id: "demo",
      format: "T20",
      teams,
      cycle: match.cycle,
      seq: latest?.seq ?? 0,
      state: match,
      status: match.result ? "complete" : inning.complete ? "interval" : "live",
      result: match.result,
      innings: inning.number,
      battingTeam: inning.battingTeam,
      score: inning.runs,
      wickets: inning.wickets,
      legalBalls: inning.legalBalls,
      overs: oversText(inning.legalBalls),
      currentRunRate: runRate(inning.runs, inning.legalBalls),
      requiredRunRate: target === null ? null : requiredRate(target, inning.runs, inning.legalBalls),
      target,
      striker: teams[inning.battingTeam].players[inning.striker],
      nonStriker: teams[inning.battingTeam].players[inning.nonStriker],
      bowler: bowlingTeam.players[bowlerIndex(inning.legalBalls)],
      nextOver: inning.overDeliveries === 0 ? overNumber(inning.legalBalls) : overNumber(inning.legalBalls) + 1,
      recentBalls: history,
      commentary: includeHistory ? recentCommentary(this.ctx.storage.sql) : [],
      commentaryStatus: includeHistory ? commentaryStatus(this.ctx.storage.sql) : null,
      latest: latest ? JSON.parse(latest.event) as Ball : null,
    };
  }

  private restReplay(since: number, end: number) {
    const encoder = new TextEncoder();
    let cursor = since;
    let prefix = '{"balls":[';
    return new Response(new ReadableStream({
      pull: (controller) => {
        if (cursor >= end) {
          controller.enqueue(encoder.encode(prefix === "," ? "]}" : prefix + "]}"));
          controller.close();
          return;
        }
        const rows = this.balls(cursor, end);
        const last = rows.at(-1);
        if (!last) throw new Error("Delivery history is unavailable");
        controller.enqueue(encoder.encode(prefix + rows.map(({ event }) => event).join(",")));
        prefix = ",";
        cursor = last.seq;
      },
    }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  }

  private async catchUp(socket: WebSocket, since: number) {
    let cursor = since;
    try {
      for (;;) {
        const end = this.latest()?.seq ?? 0;
        if (cursor >= end) {
          socket.serializeAttachment({ live: true });
          return;
        }
        const rows = this.balls(cursor, end);
        const last = rows.at(-1);
        if (!last || socket.readyState !== WebSocket.OPEN) throw new Error("Replay interrupted");
        for (const { event } of rows) socket.send(event);
        cursor = last.seq;
        if (cursor === end) {
          socket.serializeAttachment({ live: true });
          return;
        }
        await scheduler.wait(1);
      }
    } catch {
      if (socket.readyState === WebSocket.OPEN) socket.close(1011, "Reconnect to replay");
    }
  }

  private broadcast(event: string) {
    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState !== WebSocket.OPEN || !socket.deserializeAttachment()?.live) continue;
      try {
        socket.send(event);
      } catch {
        if (socket.readyState === WebSocket.OPEN) socket.close(1011, "Reconnect to replay");
      }
    }
  }

  private async ensureAlarm() {
    await this.ctx.blockConcurrencyWhile(async () => {
      if (await this.ctx.storage.getAlarm() === null) {
        await this.ctx.storage.setAlarm(Date.now() + cadenceMs);
      }
    });
  }

  private async tick(scheduledAt: number) {
    return this.ctx.blockConcurrencyWhile(async () => {
      const latest = this.latest();
      const now = Date.now();
      if (latest && latest.scheduled_at >= scheduledAt) {
        if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(now + cadenceMs);
        return latest.seq;
      }
      const seq = (latest?.seq ?? 0) + 1;
      const previous = this.state(latest);
      const match = previous.result ? newMatch(previous.cycle + 1, seq) : structuredClone(previous);
      const outcome = simulatedOutcome(seq);
      const ball = applyDelivery(match, outcome, seq, now);
      const event = JSON.stringify(ball);
      const settled = this.ctx.storage.transactionSync(() => {
        this.ctx.storage.sql.exec(
          "INSERT INTO deliveries VALUES (?, ?, ?, ?, ?, ?, ?)",
          seq, match.cycle, match.cycleStart, scheduledAt, outcome.kind, outcome.runs, event,
        );
        return settlePredictions(this.ctx.storage.sql, ball);
      });
      const scheduled = this.ctx.storage.setAlarm(Math.max(now + 1, scheduledAt + cadenceMs));
      // The automatic storage output gate releases sends only after durable writes commit.
      this.broadcast(event);
      if (settled || previous.cycle !== match.cycle) {
        this.broadcast(JSON.stringify({ type: "leaderboard", ...leaderboard(this.ctx.storage.sql, match.cycle) }));
      }
      await scheduled;
      this.cached = { seq, match };
      return seq;
    });
  }

  async alarm(info: AlarmInvocationInfo) {
    await this.tick(info.scheduledTime);
  }

  private async dispatchWickets() {
    const config = pushConfig(this.env);
    if (!config) return;
    const sql = this.ctx.storage.sql;
    const jobs = this.ctx.storage.transactionSync(() => leasePush(sql, this.latest()?.seq ?? 0, Date.now()));
    if (!jobs.length) return;
    // No scoring lock is held while communicating with push services.
    const results = await Promise.all(jobs.map((job) => sendWicket(job, config, "https://krikbuzz-live.swa-starz20.workers.dev")));
    this.ctx.storage.transactionSync(() => finishPush(sql, results));
    if (this.env.PUSH_DIAGNOSTICS === "1") {
      console.info("Wicket push responses", results.map(({ status }) => status ?? "no response"));
    }
  }

  async fetch(request: Request) {
    const url = new URL(request.url);
    try {
      if (request.method === "POST" && url.pathname === "/start") {
        await this.ensureAlarm();
        return new Response(null, { status: 204 });
      }
      if (request.method === "POST" && url.pathname === "/simulate") {
        return json({ seq: await this.tick(Date.now()) });
      }
      if (request.method === "POST" && url.pathname === "/push/enroll") {
        const { owner, data } = await readJson(request);
        const subscription = parsePushSubscription(data as Record<string, unknown>);
        this.ctx.storage.transactionSync(() => enrollPush(this.ctx.storage.sql, owner as string, subscription, this.latest()?.seq ?? 0, Date.now()));
        return json({ subscribed: true });
      }
      if (request.method === "POST" && url.pathname === "/push/remove") {
        const { owner, endpoint } = await readJson(request);
        removePush(this.ctx.storage.sql, owner as string, pushEndpoint(endpoint));
        return json({ subscribed: false });
      }
      if (request.method === "POST" && url.pathname === "/push/dispatch") {
        await this.dispatchWickets();
        return new Response(null, { status: 204 });
      }
      if (request.method === "POST" && url.pathname === "/predictions") {
        const input = await readJson(request);
        const user = input.user as User;
        const data = input.data as Record<string, unknown>;
        return json({ prediction: submitPrediction(this.ctx.storage.sql, this.state(this.latest()), user, data) }, 201);
      }
      if (request.method === "POST" && url.pathname === "/chat/reserve") {
        const { userId } = await readJson(request);
        this.ctx.storage.transactionSync(() => reserveInteractive(this.ctx.storage.sql, `chat:${userId}`, Date.now(), 5, 10_000));
        return new Response(null, { status: 204 });
      }
      if (request.method === "POST" && url.pathname === "/ask/reserve") {
        const { key } = await readJson(request);
        this.ctx.storage.transactionSync(() => reserveInteractive(this.ctx.storage.sql, `ask:${key}`, Date.now(), 4, 60_000));
        return new Response(null, { status: 204 });
      }
      if (request.method === "POST" && url.pathname === "/chat/accept") {
        const input = await readJson(request);
        const message = appendChat(this.ctx.storage.sql, input.user as User, input.text as string, Date.now());
        this.broadcast(JSON.stringify({ type: "chat", message }));
        return json({ message }, 201);
      }
      if (url.pathname === "/chat") return json({ messages: recentChat(this.ctx.storage.sql) });
      if (url.pathname === "/summaries" && request.method === "GET") return json(recentSummaries(this.ctx.storage.sql));
      if (url.pathname === "/summaries/lease" && request.method === "POST") {
        this.discoverSummaries();
        return json(this.ctx.storage.transactionSync(() => leaseSummary(this.ctx.storage.sql, Date.now())));
      }
      if (url.pathname === "/summaries/result" && request.method === "POST") {
        const result = await readJson(request) as Parameters<typeof finishSummary>[1];
        this.ctx.storage.transactionSync(() => finishSummary(this.ctx.storage.sql, result, chooseHighlights));
        return new Response(null, { status: 204 });
      }
      if (request.method === "POST" && url.pathname === "/commentary/lease") {
        return json(this.ctx.storage.transactionSync(() => commentaryLease(this.ctx.storage.sql, Date.now())));
      }
      if (request.method === "POST" && url.pathname === "/commentary/results") {
        const { id, results } = await readJson(request);
        const updates = this.ctx.storage.transactionSync(() =>
          completeCommentary(this.ctx.storage.sql, id as string, results as CommentaryResult[]));
        if (updates.length) this.broadcast(JSON.stringify({ type: "commentary", updates }));
        return new Response(null, { status: 204 });
      }
      const latest = this.latest();
      if (url.pathname === "/commentary") {
        return json({ commentary: recentCommentary(this.ctx.storage.sql), status: commentaryStatus(this.ctx.storage.sql) });
      }
      if (url.pathname === "/leaderboard") return json(leaderboard(this.ctx.storage.sql, latest?.cycle ?? 1));
      if (url.pathname === "/snapshot") return json(this.snapshot(latest, url.searchParams.has("history")));
      const rawSince = url.searchParams.get("since") ?? "0";
      const since = Number(rawSince);
      if (!/^\d{1,16}$/.test(rawSince) || !Number.isSafeInteger(since)) throw new HttpError(400, "Invalid since cursor");
      if (url.pathname === "/balls") return this.restReplay(since, latest?.seq ?? 0);
      if (url.pathname !== "/ws") throw new HttpError(404, "Route not found");
      if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        throw new HttpError(426, "WebSocket upgrade required");
      }
      if (since > (latest?.seq ?? 0)) throw new HttpError(409, "Cursor is ahead of the match");
      const [client, server] = Object.values(new WebSocketPair()) as [WebSocket, WebSocket];
      this.ctx.acceptWebSocket(server);
      this.ctx.waitUntil(this.catchUp(server, since));
      return new Response(null, { status: 101, webSocket: client });
    } catch (error) {
      return errorResponse(error);
    }
  }

  webSocketMessage(socket: WebSocket) {
    socket.close(1008, "Read-only WebSocket");
  }

  webSocketClose(socket: WebSocket) {
    if (socket.readyState === WebSocket.CLOSING) socket.close();
  }
}
