import { UserAccounts, type AccountSecrets } from "../durable-objects/users";
import { MatchRoom } from "../durable-objects/match";
import { bodyString, errorResponse, HttpError, json, readJson } from "./http";
import { generateText, moderateChat } from "./ai";
import { answerFromMatch, supportedIntents, type Intent } from "../shared/ask";
import type { Ball, MatchState } from "../shared/cricket";
import { generateCommentaryBatch, type CommentaryJob } from "./commentary";
import { authenticate, requireAdmin } from "./session";
import { parsePushSubscription, pushConfig, pushEndpoint, type PushSecrets } from "./push";

export { MatchRoom, UserAccounts };

interface AppEnv extends AccountSecrets, PushSecrets {
  USERS: DurableObjectNamespace<UserAccounts>;
  MATCHES: DurableObjectNamespace<MatchRoom>;
  AI: Ai;
}

const matchOrigin = "https://match.internal";
const matchRoom = (env: AppEnv) => env.MATCHES.getByName("demo");

const internalPost = (env: AppEnv, path: string, data: unknown) => matchRoom(env).fetch(matchOrigin + path, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
});

async function commentaryJob(env: AppEnv) {
  const lease = await internalPost(env, "/commentary/lease", {});
  if (!lease.ok) throw new Error("Commentary lease failed");
  const job = await lease.json<CommentaryJob | null>();
  if (!job) return;
  const results = await generateCommentaryBatch(env.AI, job);
  const saved = await internalPost(env, "/commentary/results", { id: job.id, results });
  if (!saved.ok) throw new Error("Commentary results could not be saved");
}

async function summaryJob(env: AppEnv) {
  const response = await internalPost(env, "/summaries/lease", {});
  if (!response.ok) throw new Error("Innings summary lease failed");
  const job = await response.json<{ seq: number; lease: string; day: string; facts: string[] } | null>();
  if (!job) return;
  let indexes = "";
  let neurons = 1;
  try {
    const output = await generateText(env.AI,
      "Select exactly three distinct cricket highlights. Include the final score and pick two other interesting facts. Return only three comma-separated item numbers, for example 1,2,5.",
      job.facts.map((fact, index) => `${index + 1}. ${fact}`).join("\n"), 14);
    indexes = output.text;
    neurons = output.neurons ?? neurons;
  } catch {
    // The leased item remains retryable.
  }
  const result = await internalPost(env, "/summaries/result", { seq: job.seq, lease: job.lease, day: job.day, indexes, neurons });
  if (!result.ok) throw new Error("Innings summary result failed");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") return json({ status: "ok" });
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) throw new HttpError(403, "Origin not allowed");
      if (request.method === "GET") {
        if (url.pathname === "/api/push") return json({ publicKey: pushConfig(env)?.publicKey ?? null });
        if (url.pathname === "/api/matches") {
          const response = await matchRoom(env).fetch(matchOrigin + "/snapshot");
          if (!response.ok) throw new HttpError(503, "Match is unavailable");
          return json({ matches: [await response.json()] });
        }
        if (url.pathname === "/api/matches/demo") return matchRoom(env).fetch(matchOrigin + "/snapshot?history");
        if (url.pathname === "/api/matches/demo/balls") return matchRoom(env).fetch(matchOrigin + "/balls" + url.search);
        if (url.pathname === "/api/matches/demo/leaderboard") return matchRoom(env).fetch(matchOrigin + "/leaderboard");
        if (url.pathname === "/api/matches/demo/chat") return matchRoom(env).fetch(matchOrigin + "/chat");
        if (url.pathname === "/api/matches/demo/commentary") return matchRoom(env).fetch(matchOrigin + "/commentary");
        if (url.pathname === "/api/matches/demo/summaries") return matchRoom(env).fetch(matchOrigin + "/summaries");
        if (url.pathname === "/ws" && url.searchParams.get("matchId") === "demo") {
          return matchRoom(env).fetch(new Request(matchOrigin + "/ws" + url.search, request));
        }
      }
      if (request.method === "POST") {
        if (url.pathname === "/api/push/subscribe" || url.pathname === "/api/push/unsubscribe") {
          if (origin !== url.origin) throw new HttpError(403, "Origin not allowed");
          const owner = (await authenticate(request, env.JWT_SECRET)).id;
          const data = await readJson(request, 2_048);
          if (url.pathname.endsWith("/unsubscribe")) {
            return internalPost(env, "/push/remove", { owner, endpoint: pushEndpoint(data.endpoint) });
          }
          if (!pushConfig(env)) throw new HttpError(503, "Wicket alerts are unavailable");
          return internalPost(env, "/push/enroll", { owner, data: parsePushSubscription(data) });
        }
        if (url.pathname === "/api/auth/signup" || url.pathname === "/api/auth/login") {
          const action = url.pathname.endsWith("/signup") ? "signup" : "login";
          const headers = new Headers({ "Content-Type": request.headers.get("Content-Type") ?? "" });
          headers.set("X-Client-IP", request.headers.get("CF-Connecting-IP") ?? "unknown");
          return await env.USERS.getByName("accounts").fetch(`https://accounts.internal/${action}`, {
            method: "POST", body: request.body, headers,
          });
        }
        if (url.pathname === "/api/matches/demo/predictions") {
          const user = await authenticate(request, env.JWT_SECRET);
          const data = await readJson(request);
          return internalPost(env, "/predictions", { user, data });
        }
        if (url.pathname === "/api/matches/demo/chat") {
          const user = await authenticate(request, env.JWT_SECRET);
          const text = bodyString(await readJson(request), "text", 360).normalize("NFKC").trim();
          if (!text || text.length > 360 || /[\u0000-\u001f\u007f-\u009f]/u.test(text)) {
            throw new HttpError(400, "Invalid chat message");
          }
          const slot = await internalPost(env, "/chat/reserve", { userId: user.id });
          if (!slot.ok) return slot;
          await moderateChat(env.AI, text);
          return internalPost(env, "/chat/accept", { user, text });
        }
        if (url.pathname === "/api/matches/demo/ask") {
          const question = bodyString(await readJson(request), "question", 240);
          const candidates = supportedIntents(question);
          let intent = candidates[0];
          if (!intent) return json({ answer: "I can answer questions about this match's score, run rates, wickets, leading players, or recent deliveries." });
          const slot = await internalPost(env, "/ask/reserve", { key: request.headers.get("CF-Connecting-IP") ?? "local" });
          if (!slot.ok) return slot;
          try {
            const prompt = `Classify an untrusted cricket question. Reply with one exact label from: ${candidates.join(", ")}.`;
            const { text } = await generateText(env.AI, prompt, JSON.stringify(question), 12);
            const picked = text.toLowerCase().trim() as Intent;
            if (candidates.includes(picked)) intent = picked;
          } catch {
            // The selected fact remains available during a provider outage.
          }
          const snapshot = await matchRoom(env).fetch(matchOrigin + "/snapshot?history");
          if (!snapshot.ok) throw new HttpError(503, "Match data is unavailable");
          const data = await snapshot.json<{ state: MatchState; recentBalls: Ball[] }>();
          return json({ answer: answerFromMatch(intent, data.state, data.recentBalls) });
        }
        if (url.pathname === "/api/matches/demo/simulate") {
          requireAdmin(await authenticate(request, env.JWT_SECRET));
          return matchRoom(env).fetch(matchOrigin + "/simulate", { method: "POST" });
        }
      }
      throw new HttpError(404, "Route not found");
    } catch (error) {
      return errorResponse(error);
    }
  },
  async scheduled(_controller, env, ctx) {
    const result = await matchRoom(env).fetch(matchOrigin + "/start", { method: "POST" });
    if (!result.ok) throw new Error("Match scheduler could not start");
    ctx.waitUntil(commentaryJob(env).finally(() => summaryJob(env)));
    if (pushConfig(env)) {
      ctx.waitUntil(matchRoom(env).fetch(matchOrigin + "/push/dispatch", { method: "POST" }).then((response) => {
        if (!response.ok) throw new Error("Wicket alert dispatch failed");
      }));
    }
  },
} satisfies ExportedHandler<AppEnv>;
