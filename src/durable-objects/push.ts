import type { Ball } from "../shared/cricket";
import { HttpError } from "../server/http.ts";
import { subscriptionId, wicketAlertTtlMs, type PushJob, type PushResult, type PushSubscriptionData } from "../server/push.ts";

const capacity = 4;
const subscriptionTtl = 30 * 86_400_000;
const maxAttempts = 3;

type SubscriptionRow = {
  id: string;
  owner: string;
  subscription: string;
  expires: number;
  cursor: number;
  retry_seq: number | null;
  attempts: number;
};

export function initializePush(sql: SqlStorage) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      subscription TEXT NOT NULL,
      expires INTEGER NOT NULL,
      cursor INTEGER NOT NULL,
      retry_seq INTEGER,
      attempts INTEGER NOT NULL DEFAULT 0,
      lease TEXT,
      lease_until INTEGER NOT NULL DEFAULT 0
    ) WITHOUT ROWID
  `);
}

export function enrollPush(sql: SqlStorage, owner: string, data: PushSubscriptionData, cursor: number, now: number) {
  sql.exec("DELETE FROM push_subscriptions WHERE expires <= ?", now);
  const id = subscriptionId(data.endpoint);
  const existing = sql.exec<SubscriptionRow>("SELECT * FROM push_subscriptions WHERE id = ?", id).toArray()[0];
  const serialized = JSON.stringify(data);
  if (existing) {
    if (existing.owner !== owner || existing.subscription !== serialized) throw new HttpError(409, "Browser subscription already registered");
    if (existing.expires < now + subscriptionTtl / 2) {
      sql.exec("UPDATE push_subscriptions SET expires = ? WHERE id = ?", now + subscriptionTtl, id);
    }
    return;
  }
  const owners = sql.exec<{ owner: string }>("SELECT owner FROM push_subscriptions").toArray();
  if (owners.length >= capacity || owners.filter((row) => row.owner === owner).length >= 2) {
    throw new HttpError(429, "Wicket alert device limit reached");
  }
  sql.exec("INSERT INTO push_subscriptions (id, owner, subscription, expires, cursor) VALUES (?, ?, ?, ?, ?)",
    id, owner, serialized, now + subscriptionTtl, cursor);
}

export function removePush(sql: SqlStorage, owner: string, endpoint: string) {
  sql.exec("DELETE FROM push_subscriptions WHERE id = ? AND owner = ?", subscriptionId(endpoint), owner);
}

export function leasePush(sql: SqlStorage, latest: number, now: number): PushJob[] {
  sql.exec("DELETE FROM push_subscriptions WHERE expires <= ?", now);
  const subscriptions = sql.exec<SubscriptionRow>(
    "SELECT * FROM push_subscriptions WHERE lease_until <= ? ORDER BY id LIMIT ?", now, capacity,
  ).toArray();
  const jobs: PushJob[] = [];
  for (const sub of subscriptions) {
    const cutoff = now - wicketAlertTtlMs;
    const next = sql.exec<{ event: string }>(`
      SELECT event FROM deliveries
      WHERE seq > ? AND scheduled_at > ? AND kind = 'wicket' AND json_extract(event, '$.kind') = 'wicket'
      ORDER BY seq LIMIT 1
    `, Math.max(sub.cursor, latest - 96), cutoff).toArray()[0];
    const retry = sub.retry_seq === null ? undefined : sql.exec<{ event: string }>(
      "SELECT event FROM deliveries WHERE seq = ? AND scheduled_at > ?", sub.retry_seq, cutoff,
    ).toArray()[0];
    const event = retry ?? next;
    if (!event) continue;
    const ball = JSON.parse(event.event) as Ball;
    const lease = crypto.randomUUID();
    // Consume the sequence before sending. Only an explicit provider rejection can make it retryable.
    sql.exec(`
      UPDATE push_subscriptions
      SET cursor = MAX(cursor, ?), retry_seq = NULL, attempts = ?, lease = ?, lease_until = ? WHERE id = ?
    `, ball.seq, retry ? sub.attempts + 1 : 1, lease, now + 45_000, sub.id);
    jobs.push({ id: sub.id, lease, subscription: JSON.parse(sub.subscription) as PushSubscriptionData, ball });
  }
  return jobs;
}

export function finishPush(sql: SqlStorage, results: PushResult[]) {
  for (const result of results) {
    if (result.outcome === "remove") {
      sql.exec("DELETE FROM push_subscriptions WHERE id = ? AND lease = ?", result.id, result.lease);
    } else {
      sql.exec(`
        UPDATE push_subscriptions SET
          retry_seq = CASE WHEN ? AND attempts < ? THEN cursor ELSE NULL END,
          lease = NULL, lease_until = 0
        WHERE id = ? AND lease = ?
      `, Number(result.outcome === "retry"), maxAttempts, result.id, result.lease);
    }
  }
}
