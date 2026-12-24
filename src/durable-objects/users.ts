import { DurableObject } from "cloudflare:workers";
import type { Role, User } from "../shared/auth";
import { bodyString, errorResponse, HttpError, json, readJson } from "../server/http";
import { hashPassword, verifyPassword } from "../server/password";
import { issueSession } from "../server/session";

export interface AccountSecrets {
  JWT_SECRET?: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD_HASH?: string;
}

type AccountRow = { id: string; email: string; name: string; role: Role; password_hash: string };
type Attempts = { count: number; expiresAt: number };

export class UserAccounts extends DurableObject<AccountSecrets> {
  private readonly attempts = new Map<string, Attempts>();

  constructor(ctx: DurableObjectState, env: AccountSecrets) {
    super(ctx, env);
    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('fan', 'admin')),
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);
  }

  private rateCheck(key: string, limit: number, now: number) {
    const entry = this.attempts.get(key);
    if (entry && entry.expiresAt > now) {
      if (entry.count >= limit) throw new HttpError(429, "Too many authentication attempts");
      entry.count += 1;
      return;
    }
    if (this.attempts.size >= 1_024) {
      for (const [savedKey, value] of this.attempts) {
        if (value.expiresAt <= now) this.attempts.delete(savedKey);
      }
      if (this.attempts.size >= 1_024) throw new HttpError(429, "Too many authentication attempts");
    }
    this.attempts.set(key, { count: 1, expiresAt: now + 60_000 });
  }

  private userByEmail(email: string) {
    return this.ctx.storage.sql.exec<AccountRow>("SELECT * FROM users WHERE email = ?", email).toArray()[0];
  }

  private insert(email: string, name: string, role: Role, hash: string): User {
    const id = crypto.randomUUID();
    this.ctx.storage.sql.exec(
      "INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)", id, email, name, role, hash, Date.now(),
    );
    return { id, email, name, role };
  }

  async fetch(request: Request) {
    try {
      const signup = new URL(request.url).pathname === "/signup";
      const body = await readJson(request);
      const email = bodyString(body, "email", 254).trim().toLowerCase();
      const password = bodyString(body, "password", 128);
      if (!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) throw new HttpError(400, "Invalid email");
      if (password.length < 8 || Buffer.byteLength(password) > 256) throw new HttpError(400, "Invalid password");
      const name = signup ? bodyString(body, "name", 64).trim() : "";
      const now = Date.now();
      this.rateCheck(`ip:${request.headers.get("X-Client-IP") ?? "unknown"}`, 30, now);
      this.rateCheck(`email:${email}`, 8, now);
      if (!this.env.JWT_SECRET || Buffer.byteLength(this.env.JWT_SECRET) < 32) {
        throw new HttpError(503, "Authentication is unavailable");
      }
      const reserved = this.env.ADMIN_EMAIL?.trim().toLowerCase() === email;
      const operation = await this.ctx.blockConcurrencyWhile(async () => {
        try {
          const row = this.userByEmail(email);
          if (signup) {
            if (reserved || row) throw new HttpError(409, "Email is already registered");
            const user = this.insert(email, name, "fan", await hashPassword(password));
            return { user };
          }
          const hash = reserved ? this.env.ADMIN_PASSWORD_HASH : row?.password_hash;
          const valid = await verifyPassword(password, hash);
          if (!valid || !hash) throw new HttpError(401, "Invalid credentials");
          if (reserved && !row) {
            return { user: this.insert(email, "Match administrator", "admin", hash) };
          }
          if (!row || (row.role === "admin") !== reserved) throw new HttpError(401, "Invalid credentials");
          const { id, name: displayName, role } = row;
          return { user: { id, email, name: displayName, role } };
        } catch (error) {
          return { error };
        }
      });
      if ("error" in operation) throw operation.error;
      return json(await issueSession(operation.user, this.env.JWT_SECRET), signup ? 201 : 200);
    } catch (error) {
      return errorResponse(error);
    }
  }
}
