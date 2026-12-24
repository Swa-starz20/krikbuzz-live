import { currentInnings, overNumber, type MatchState } from "./cricket.ts";

export const buckets = ["0-5", "6-10", "11+"] as const;
export type Bucket = typeof buckets[number];

export function bucketFor(runs: number): Bucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function predictionPoints(picked: Bucket, actual: Bucket) {
  const distance = Math.abs(buckets.indexOf(picked) - buckets.indexOf(actual));
  return distance === 0 ? 10 : distance === 1 ? 3 : 0;
}

export function canPredict(match: MatchState, innings: number, over: number) {
  if (match.result || !Number.isInteger(innings) || innings < 1 || innings > 2
    || !Number.isInteger(over) || over < 1 || over > 20) return false;
  const current = currentInnings(match);
  if (innings !== current.number) return innings > current.number;
  if (current.complete) return false;
  const active = overNumber(current.legalBalls);
  return over > active || (over === active && current.overDeliveries === 0);
}
