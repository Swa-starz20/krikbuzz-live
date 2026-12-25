import type { InningsSummary } from "../shared/innings-summary";

type Row = {
  seq: number; cycle: number; innings: number; team: string; facts: string;
  status: InningsSummary["status"]; highlights: string; attempts: number; lease: string; until_ms: number;
};

const dailyAttempts = 360;

export function initializeSummaries(sql: SqlStorage) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS innings_summaries (
      seq INTEGER PRIMARY KEY, cycle INTEGER NOT NULL, innings INTEGER NOT NULL,
      team TEXT NOT NULL, facts TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
      highlights TEXT NOT NULL DEFAULT '[]', attempts INTEGER NOT NULL DEFAULT 0,
      lease TEXT NOT NULL DEFAULT '', until_ms INTEGER NOT NULL DEFAULT 0,
      UNIQUE (cycle, innings)
    );
    CREATE TABLE IF NOT EXISTS innings_summary_usage (
      day TEXT PRIMARY KEY, attempts INTEGER NOT NULL, neurons REAL NOT NULL
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS innings_summaries_pending ON innings_summaries(seq) WHERE status = 'pending';
  `);
}

export function summaryCursor(sql: SqlStorage, latestSeq: number) {
  return sql.exec<{ seq: number }>("SELECT seq FROM innings_summaries ORDER BY seq DESC LIMIT 1")
    .toArray()[0]?.seq ?? Math.max(0, latestSeq - 250);
}

export function enqueueSummary(sql: SqlStorage, item: Omit<InningsSummary, "status" | "highlights">, facts: string[]) {
  sql.exec("INSERT OR IGNORE INTO innings_summaries (seq, cycle, innings, team, facts) VALUES (?, ?, ?, ?, ?)",
    item.seq, item.cycle, item.innings, item.team, JSON.stringify(facts));
}

export function leaseSummary(sql: SqlStorage, now: number) {
  // An expired third lease also settles a worker interruption as unavailable.
  sql.exec("UPDATE innings_summaries SET status = 'unavailable' WHERE status = 'pending' AND attempts >= 3 AND until_ms <= ?", now);
  const row = sql.exec<Row>(
    "SELECT * FROM innings_summaries WHERE status = 'pending' ORDER BY seq LIMIT 1",
  ).toArray()[0];
  if (!row || row.until_ms > now) return null;
  const day = new Date(now).toISOString().slice(0, 10);
  const used = sql.exec<{ attempts: number; neurons: number }>("SELECT attempts, neurons FROM innings_summary_usage WHERE day = ?", day).toArray()[0];
  if (used && (used.attempts >= dailyAttempts || used.neurons >= 400)) return null;
  const lease = crypto.randomUUID();
  sql.exec("UPDATE innings_summaries SET lease = ?, until_ms = ?, attempts = attempts + 1 WHERE seq = ?", lease, now + 120_000, row.seq);
  sql.exec("INSERT INTO innings_summary_usage VALUES (?, 1, 0) ON CONFLICT(day) DO UPDATE SET attempts = attempts + 1", day);
  return { seq: row.seq, lease, day, facts: JSON.parse(row.facts) as string[] };
}

export function finishSummary(sql: SqlStorage, result: { seq: number; lease: string; day: string; indexes: string; neurons: number }, select: (facts: string[], indexes: string) => string[] | null) {
  const row = sql.exec<Row>("SELECT * FROM innings_summaries WHERE seq = ? AND lease = ? AND status = 'pending'", result.seq, result.lease).toArray()[0];
  if (!row) return;
  const highlights = select(JSON.parse(row.facts) as string[], result.indexes);
  const status = highlights ? "ready" : row.attempts >= 3 ? "unavailable" : "pending";
  sql.exec("UPDATE innings_summaries SET status = ?, highlights = ?, lease = '', until_ms = 0 WHERE seq = ?",
    status, JSON.stringify(highlights ?? []), row.seq);
  sql.exec("UPDATE innings_summary_usage SET neurons = neurons + ? WHERE day = ?",
    Number.isFinite(result.neurons) ? Math.max(0, result.neurons) : 1, result.day);
}

export function recentSummaries(sql: SqlStorage) {
  const summaries = sql.exec<Row>("SELECT * FROM innings_summaries ORDER BY seq DESC LIMIT 6").toArray()
    .map(({ seq, cycle, innings, team, status, highlights }): InningsSummary =>
      ({ seq, cycle, innings, team, status, highlights: JSON.parse(highlights) as string[] }));
  const day = new Date().toISOString().slice(0, 10);
  const today = sql.exec<{ attempts: number; neurons: number }>("SELECT attempts, neurons FROM innings_summary_usage WHERE day = ?", day).toArray()[0];
  return { summaries, today: today ?? { attempts: 0, neurons: 0 } };
}
