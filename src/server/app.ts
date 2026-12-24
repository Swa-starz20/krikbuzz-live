import { UserAccounts, type AccountSecrets } from "../durable-objects/users";
import { MatchRoom } from "../durable-objects/match";
import { bodyString, errorResponse, HttpError, json, readJson } from "./http";
import { moderateChat } from "./ai";
import { authenticate, requireAdmin } from "./session";

export { MatchRoom, UserAccounts };

interface AppEnv extends AccountSecrets {
  USERS: DurableObjectNamespace<UserAccounts>;
  MATCHES: DurableObjectNamespace<MatchRoom>;
  AI: Ai;
}

const matchOrigin = "https://match.internal";
const matchRoom = (env: AppEnv) => env.MATCHES.getByName("demo");

const internalPost = (env: AppEnv, path: string, data: unknown) => matchRoom(env).fetch(matchOrigin + path, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") return json({ status: "ok" });
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) throw new HttpError(403, "Origin not allowed");
      if (request.method === "GET") {
        if (url.pathname === "/api/matches") {
          const response = await matchRoom(env).fetch(matchOrigin + "/snapshot");
          if (!response.ok) throw new HttpError(503, "Match is unavailable");
          return json({ matches: [await response.json()] });
        }
        if (url.pathname === "/api/matches/demo") return matchRoom(env).fetch(matchOrigin + "/snapshot?history");
        if (url.pathname === "/api/matches/demo/balls") return matchRoom(env).fetch(matchOrigin + "/balls" + url.search);
        if (url.pathname === "/api/matches/demo/leaderboard") return matchRoom(env).fetch(matchOrigin + "/leaderboard");
        if (url.pathname === "/api/matches/demo/chat") return matchRoom(env).fetch(matchOrigin + "/chat");
        if (url.pathname === "/ws" && url.searchParams.get("matchId") === "demo") {
          return matchRoom(env).fetch(new Request(matchOrigin + "/ws" + url.search, request));
        }
      }
      if (request.method === "POST") {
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
  async scheduled(_controller, env) {
    const result = await matchRoom(env).fetch(matchOrigin + "/start", { method: "POST" });
    if (!result.ok) throw new Error("Match scheduler could not start");
  },
} satisfies ExportedHandler<AppEnv>;
