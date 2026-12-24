import type { User } from "../shared/auth";
import type { Ball, MatchState } from "../shared/cricket";
import { bucketFor, buckets, canPredict, type Bucket } from "../shared/predictions";
import { HttpError } from "../server/http";

export function initializePredictions(sql: SqlStorage) {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS predictions (
      cycle INTEGER NOT NULL,
      innings INTEGER NOT NULL CHECK (innings BETWEEN 1 AND 2),
      over_number INTEGER NOT NULL CHECK (over_number BETWEEN 1 AND 20),
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      bucket INTEGER NOT NULL CHECK (bucket BETWEEN 0 AND 2),
      points INTEGER CHECK (points IN (0, 3, 10)),
      voided INTEGER NOT NULL DEFAULT 0 CHECK (voided IN (0, 1)),
      PRIMARY KEY (cycle, innings, over_number, user_id)
    ) WITHOUT ROWID
  `);
}

export function submitPrediction(sql: SqlStorage, state: MatchState, user: User, data: Record<string, unknown>) {
  const { innings, over, bucket, cycle } = data;
  if (typeof innings !== "number" || !Number.isInteger(innings) || innings < 1 || innings > 2
    || typeof over !== "number" || !Number.isInteger(over) || over < 1 || over > 20
    || !buckets.includes(bucket as Bucket)) {
    throw new HttpError(400, "Invalid prediction");
  }
  if ((cycle !== undefined && cycle !== state.cycle) || !canPredict(state, innings, over)) {
    throw new HttpError(409, "Predictions are locked for that over");
  }
  const written = sql.exec(
    "INSERT OR IGNORE INTO predictions (cycle, innings, over_number, user_id, name, bucket) VALUES (?, ?, ?, ?, ?, ?)",
    state.cycle, innings, over, user.id, user.name, buckets.indexOf(bucket as Bucket),
  ).rowsWritten;
  if (!written) throw new HttpError(409, "You already predicted that over");
  return { cycle: state.cycle, innings, over, bucket };
}

export function settlePredictions(sql: SqlStorage, ball: Ball) {
  if (!ball.overComplete) return 0;
  const actual = buckets.indexOf(bucketFor(ball.overRuns));
  const written = sql.exec(`
    UPDATE predictions
    SET points = CASE ABS(bucket - ?) WHEN 0 THEN 10 WHEN 1 THEN 3 ELSE 0 END
    WHERE cycle = ? AND innings = ? AND over_number = ? AND points IS NULL AND voided = 0
  `, actual, ball.cycle, ball.innings, ball.over).rowsWritten;
  if (ball.inningsComplete) {
    sql.exec(`
      UPDATE predictions SET voided = 1
      WHERE cycle = ? AND innings = ? AND over_number > ? AND points IS NULL AND voided = 0
    `, ball.cycle, ball.innings, ball.over);
  }
  return written;
}

type Leader = { userId: string; name: string; points: number; exact: number; settled: number };

export function leaderboard(sql: SqlStorage, cycle: number) {
  const entries = sql.exec<Leader>(`
    SELECT user_id AS userId, MAX(name) AS name, SUM(points) AS points,
           SUM(CASE WHEN points = 10 THEN 1 ELSE 0 END) AS exact, COUNT(*) AS settled
    FROM predictions
    WHERE cycle = ? AND points IS NOT NULL
    GROUP BY user_id
    ORDER BY points DESC, exact DESC, name COLLATE NOCASE, user_id
    LIMIT 50
  `, cycle).toArray();
  return { cycle, leaderboard: entries.map((entry, index) => ({ ...entry, rank: index + 1 })) };
}
