import type { Ball } from "../shared/cricket";
import type { Commentary } from "../shared/commentary";

export const commentaryBudget = 7_200;
const reservePerCall = 0.4;

type Retry = { seq: number; attempts: number };
type Job = { id: string; day: string; cursor: number; tasks: Retry[] };
export type CommentaryResult = { seq: number; text: string | null; neurons: number };
type State = {
  cursor: number;
  day: string;
  neurons: number;
  pending: string;
  lease_until: number;
  job: string;
  completed: number;
  unavailable: number;
};

export function initializeCommentary(sql: SqlStorage) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS commentary_state (
      id INTEGER PRIMARY KEY CHECK (id = 1), cursor INTEGER NOT NULL, day TEXT NOT NULL,
      neurons REAL NOT NULL, pending TEXT NOT NULL, lease_until INTEGER NOT NULL,
      job TEXT NOT NULL, completed INTEGER NOT NULL, unavailable INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS commentary_batches (
      id INTEGER PRIMARY KEY, entries TEXT NOT NULL
    )
  `);
}

function readState(sql: SqlStorage): State {
  return sql.exec<State>("SELECT * FROM commentary_state WHERE id = 1").toArray()[0] ?? {
    cursor: 0, day: "", neurons: 0, pending: "[]", lease_until: 0, job: "", completed: 0, unavailable: 0,
  };
}

function saveState(sql: SqlStorage, state: State) {
  sql.exec(`
    INSERT INTO commentary_state VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET cursor=excluded.cursor, day=excluded.day, neurons=excluded.neurons,
      pending=excluded.pending, lease_until=excluded.lease_until, job=excluded.job,
      completed=excluded.completed, unavailable=excluded.unavailable
  `, state.cursor, state.day, state.neurons, state.pending, state.lease_until, state.job, state.completed, state.unavailable);
}

export function commentaryLease(sql: SqlStorage, now: number) {
  const state = readState(sql);
  if (state.lease_until > now) return null;
  const day = new Date(now).toISOString().slice(0, 10);
  if (state.day !== day) {
    state.day = day;
    state.neurons = 0;
  }
  const capacity = Math.min(27, Math.floor((commentaryBudget - state.neurons) / reservePerCall));
  if (capacity < 1) return null;
  const pending = (JSON.parse(state.pending) as Retry[]).slice(0, capacity);
  const retried = pending.flatMap((task) => {
    const row = sql.exec<{ event: string }>("SELECT event FROM deliveries WHERE seq = ?", task.seq).toArray()[0];
    return row ? [{ ...task, ball: JSON.parse(row.event) as Ball }] : [];
  });
  const fresh = sql.exec<{ seq: number; event: string }>(
    "SELECT seq, event FROM deliveries WHERE seq > ? ORDER BY seq LIMIT ?", state.cursor, capacity - pending.length,
  ).toArray().map(({ seq, event }) => ({ seq, attempts: 0, ball: JSON.parse(event) as Ball }));
  const tasks = [...retried, ...fresh];
  if (!tasks.length) return null;
  const job: Job = {
    id: crypto.randomUUID(),
    day,
    cursor: fresh.at(-1)?.seq ?? state.cursor,
    tasks: tasks.map(({ seq, attempts }) => ({ seq, attempts })),
  };
  state.job = JSON.stringify(job);
  state.lease_until = now + 120_000;
  saveState(sql, state);
  return { id: job.id, tasks };
}

export function completeCommentary(sql: SqlStorage, id: string, results: CommentaryResult[]) {
  const state = readState(sql);
  const job = state.job ? JSON.parse(state.job) as Job : null;
  if (!job || job.id !== id) return [];
  const received = new Map(results.map((result) => [result.seq, result]));
  const leased = new Set(job.tasks.map(({ seq }) => seq));
  const pending = (JSON.parse(state.pending) as Retry[]).filter(({ seq }) => !leased.has(seq));
  const updates: Commentary[] = [];
  for (const task of job.tasks) {
    const result = received.get(task.seq);
    state.neurons += result?.neurons ?? reservePerCall;
    if (result?.text) {
      updates.push({ seq: task.seq, text: result.text, status: "ai" });
      state.completed += 1;
    } else if (task.attempts < 2) {
      pending.push({ seq: task.seq, attempts: task.attempts + 1 });
    } else {
      updates.push({ seq: task.seq, text: null, status: "unavailable" });
      state.unavailable += 1;
    }
  }
  state.cursor = job.cursor;
  state.pending = JSON.stringify(pending);
  state.job = "";
  state.lease_until = 0;
  saveState(sql, state);
  if (updates.length) sql.exec("INSERT INTO commentary_batches (entries) VALUES (?)", JSON.stringify(updates));
  return updates;
}

export function recentCommentary(sql: SqlStorage) {
  const rows = sql.exec<{ entries: string }>(
    "SELECT entries FROM commentary_batches ORDER BY id DESC LIMIT 6",
  ).toArray().reverse();
  return rows.flatMap(({ entries }) => JSON.parse(entries) as Commentary[]);
}

export function commentaryStatus(sql: SqlStorage) {
  const state = readState(sql);
  return {
    through: state.cursor,
    completed: state.completed,
    unavailable: state.unavailable,
    pending: (JSON.parse(state.pending) as Retry[]).length,
    estimatedNeuronsToday: state.neurons,
    budget: commentaryBudget,
  };
}
