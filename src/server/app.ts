import { UserAccounts, type AccountSecrets } from "../durable-objects/users";
import { errorResponse, HttpError, json } from "./http";
import { authenticate, requireAdmin } from "./session";

export { UserAccounts };

interface AppEnv extends AccountSecrets {
  USERS: DurableObjectNamespace<UserAccounts>;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") return json({ status: "ok" });
      const origin = request.headers.get("Origin");
      if (origin && origin !== url.origin) throw new HttpError(403, "Origin not allowed");
      if (request.method === "POST") {
        if (url.pathname === "/api/auth/signup" || url.pathname === "/api/auth/login") {
          const action = url.pathname.endsWith("/signup") ? "signup" : "login";
          const headers = new Headers({ "Content-Type": request.headers.get("Content-Type") ?? "" });
          headers.set("X-Client-IP", request.headers.get("CF-Connecting-IP") ?? "unknown");
          return await env.USERS.getByName("accounts").fetch(`https://accounts.internal/${action}`, {
            method: "POST", body: request.body, headers,
          });
        }
        if (url.pathname === "/api/matches/demo/simulate") {
          requireAdmin(await authenticate(request, env.JWT_SECRET));
          throw new HttpError(503, "Match simulator is unavailable");
        }
      }
      throw new HttpError(404, "Route not found");
    } catch (error) {
      return errorResponse(error);
    }
  },
} satisfies ExportedHandler<AppEnv>;
