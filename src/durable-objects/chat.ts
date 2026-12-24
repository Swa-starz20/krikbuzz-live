import type { User } from "../shared/auth";
import { HttpError } from "../server/http";

export type ChatMessage = { id: number; userId: string; name: string; text: string; createdAt: number };

export function initializeChat(sql: SqlStorage) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS chat (
      id INTEGER PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS interactive_limits (
      user_key TEXT PRIMARY KEY,
      times TEXT NOT NULL
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS interactive_budget (
      day TEXT PRIMARY KEY,
      requests INTEGER NOT NULL
    ) WITHOUT ROWID
  `);
}

export function reserveInteractive(
  sql: SqlStorage, key: string, now: number, allowance: number, windowMs: number,
) {
  const recent = sql.exec<{ times: string }>(
    "SELECT times FROM interactive_limits WHERE user_key = ?", key,
  ).toArray()[0];
  const timestamps = ((recent ? JSON.parse(recent.times) : []) as number[])
    .filter((time) => time > now - windowMs);
  if (timestamps.length >= allowance) throw new HttpError(429, "Too many requests. Try again shortly.");
  const day = new Date(now).toISOString().slice(0, 10);
  const budget = sql.exec<{ requests: number }>(
    "SELECT requests FROM interactive_budget WHERE day = ?", day,
  ).toArray()[0]?.requests ?? 0;
  if (budget >= 1_600) throw new HttpError(429, "Daily AI allowance reached");
  sql.exec(`
    INSERT INTO interactive_limits VALUES (?, ?)
    ON CONFLICT(user_key) DO UPDATE SET times = excluded.times
  `, key, JSON.stringify([...timestamps, now]));
  sql.exec(`
    INSERT INTO interactive_budget VALUES (?, 1)
    ON CONFLICT(day) DO UPDATE SET requests = requests + 1
  `, day);
}

export function appendChat(sql: SqlStorage, user: User, text: string, now: number) {
  return sql.exec<ChatMessage>(`
    INSERT INTO chat (user_id, name, text, created_at) VALUES (?, ?, ?, ?)
    RETURNING id, user_id AS userId, name, text, created_at AS createdAt
  `, user.id, user.name, text, now).one();
}

export function recentChat(sql: SqlStorage) {
  const rows = sql.exec<ChatMessage>(`
    SELECT id, user_id AS userId, name, text, created_at AS createdAt
    FROM chat ORDER BY id DESC LIMIT 60
  `).toArray();
  return rows.reverse();
}
