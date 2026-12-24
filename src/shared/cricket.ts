export const teams = [
  { id: "KON", name: "Konkan Comets", players: ["Arav Joshi", "Neel Sawant", "Vihaan Patil", "Ishan Kale", "Rohan Naik", "Aditya Gokhale", "Kunal Jadhav", "Ved Pawar", "Dev Salvi", "Kabir Shinde", "Yash Mhatre"] },
  { id: "DEC", name: "Deccan Kestrels", players: ["Rishi Kulkarni", "Parth Rao", "Nikhil Shetty", "Aman Desai", "Vikram Bhat", "Om Hegde", "Atharva Purohit", "Sahil Rane", "Dhruv More", "Ayaan Khan", "Arjun Kamath"] },
] as const;

export type BallKind = "legal" | "wide" | "no-ball" | "bye" | "leg-bye" | "wicket";
export type Outcome = { kind: BallKind; runs: number };
export type Batter = { runs: number; balls: number; fours: number; sixes: number; out: boolean };
export type Bowler = { legalBalls: number; runs: number; wickets: number; wides: number; noBalls: number };

export type Innings = {
  number: 1 | 2;
  battingTeam: 0 | 1;
  runs: number;
  wickets: number;
  extras: number;
  legalBalls: number;
  overDeliveries: number;
  overRuns: number;
  striker: number;
  nonStriker: number;
  freeHit: boolean;
  complete: boolean;
  batters: Batter[];
  bowlers: Bowler[];
};

export type MatchState = {
  cycle: number;
  cycleStart: number;
  innings: [Innings] | [Innings, Innings];
  result: string | null;
};

export interface Ball {
  type: "ball";
  seq: number;
  cycle: number;
  innings: 1 | 2;
  over: number;
  ball: number;
  createdAt: number;
  kind: BallKind;
  runs: number;
  batterRuns: number;
  extras: number;
  batter: string;
  bowler: string;
  score: number;
  wickets: number;
  legalBalls: number;
  overComplete: boolean;
  overRuns: number;
  inningsComplete: boolean;
  result: string | null;
}

const oversLimit = 20;
const bowlers = [6, 7, 8, 9, 10];

function newInnings(number: 1 | 2, battingTeam: 0 | 1): Innings {
  return {
    number, battingTeam, runs: 0, wickets: 0, extras: 0, legalBalls: 0,
    overDeliveries: 0, overRuns: 0, striker: 0, nonStriker: 1, freeHit: false, complete: false,
    batters: Array.from({ length: 11 }, () => ({ runs: 0, balls: 0, fours: 0, sixes: 0, out: false })),
    bowlers: Array.from({ length: 11 }, () => ({ legalBalls: 0, runs: 0, wickets: 0, wides: 0, noBalls: 0 })),
  };
}

export function newMatch(cycle = 1, cycleStart = 1): MatchState {
  return { cycle, cycleStart, innings: [newInnings(1, cycle % 2 === 1 ? 0 : 1)], result: null };
}

export function currentInnings(match: MatchState) {
  return match.innings[1] ?? match.innings[0];
}

export function overNumber(legalBalls: number) {
  return Math.floor(legalBalls / 6) + 1;
}

export function oversText(legalBalls: number) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function bowlerIndex(legalBalls: number) {
  return bowlers[Math.floor(legalBalls / 6) % bowlers.length]!;
}

export function runRate(runs: number, legalBalls: number) {
  return legalBalls ? runs * 6 / legalBalls : 0;
}

export function requiredRate(target: number, runs: number, legalBalls: number) {
  const remaining = oversLimit * 6 - legalBalls;
  return remaining > 0 ? runRate(Math.max(0, target - runs), remaining) : null;
}

function teamOpponent(team: 0 | 1) {
  return team === 0 ? 1 : 0;
}

function matchResult(match: MatchState, inning: Innings) {
  const first = match.innings[0];
  if (inning.runs === first.runs) return "Match tied";
  if (inning.runs > first.runs) {
    const wickets = 10 - inning.wickets;
    return `${teams[inning.battingTeam].name} won by ${wickets} wicket${wickets === 1 ? "" : "s"}`;
  }
  const runs = first.runs - inning.runs;
  return `${teams[first.battingTeam].name} won by ${runs} run${runs === 1 ? "" : "s"}`;
}

export function applyDelivery(match: MatchState, input: Outcome, seq: number, createdAt: number): Ball {
  let inning = currentInnings(match);
  if (inning.complete) {
    if (match.result || inning.number === 2) throw new Error("Match is already complete");
    inning = newInnings(2, teamOpponent(inning.battingTeam));
    match.innings = [match.innings[0], inning];
  }
  const kind = inning.freeHit && input.kind === "wicket" ? "legal" : input.kind;
  const legal = kind !== "wide" && kind !== "no-ball";
  const over = overNumber(inning.legalBalls);
  const ball = inning.legalBalls % 6 + 1;
  const batterIndex = inning.striker;
  const bowlingIndex = bowlerIndex(inning.legalBalls);
  const hitter = inning.batters[batterIndex]!;
  const bowler = inning.bowlers[bowlingIndex]!;
  const byes = kind === "bye" || kind === "leg-bye";
  const batterRuns = kind === "wide" || byes || kind === "wicket" ? 0 : input.runs;
  const extras = kind === "no-ball" ? 1 : kind === "wide" ? 1 + input.runs : byes ? input.runs : 0;
  const runs = batterRuns + extras;

  if (legal) {
    inning.legalBalls += 1;
    bowler.legalBalls += 1;
    inning.freeHit = false;
  }
  if (legal || (kind === "no-ball" && batterRuns > 0)) hitter.balls += 1;
  if (kind === "no-ball") {
    inning.freeHit = true;
    bowler.noBalls += extras;
  }
  if (kind === "wide") bowler.wides += extras;
  if (!byes) bowler.runs += runs;
  hitter.runs += batterRuns;
  if (batterRuns === 4) hitter.fours += 1;
  if (batterRuns === 6) hitter.sixes += 1;
  inning.runs += runs;
  inning.extras += extras;
  inning.overDeliveries += 1;
  inning.overRuns += runs;

  if (kind === "wicket") {
    hitter.out = true;
    inning.wickets += 1;
    bowler.wickets += 1;
    if (inning.wickets < 10) inning.striker = inning.wickets + 1;
  } else if (input.runs % 2 === 1) {
    [inning.striker, inning.nonStriker] = [inning.nonStriker, inning.striker];
  }

  const targetReached = inning.number === 2 && inning.runs > match.innings[0].runs;
  inning.complete = targetReached || inning.wickets === 10 || inning.legalBalls === oversLimit * 6;
  const overComplete = inning.complete || (legal && inning.legalBalls % 6 === 0);
  const overRuns = inning.overRuns;
  if (overComplete) {
    inning.overDeliveries = 0;
    inning.overRuns = 0;
    if (!inning.complete) [inning.striker, inning.nonStriker] = [inning.nonStriker, inning.striker];
  }
  if (inning.number === 2 && inning.complete) match.result = matchResult(match, inning);

  return {
    type: "ball", seq, cycle: match.cycle, innings: inning.number, over, ball, createdAt, kind,
    runs, batterRuns, extras, batter: teams[inning.battingTeam].players[batterIndex]!,
    bowler: teams[teamOpponent(inning.battingTeam)].players[bowlingIndex]!,
    score: inning.runs, wickets: inning.wickets, legalBalls: inning.legalBalls, overComplete,
    overRuns, inningsComplete: inning.complete, result: match.result,
  };
}

export function simulatedOutcome(seq: number): Outcome {
  let value = seq | 0;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  const roll = ((value ^ (value >>> 16)) >>> 0) % 1000;
  if (roll < 265) return { kind: "legal", runs: 0 };
  if (roll < 572) return { kind: "legal", runs: 1 };
  if (roll < 695) return { kind: "legal", runs: 2 };
  if (roll < 715) return { kind: "legal", runs: 3 };
  if (roll < 842) return { kind: "legal", runs: 4 };
  if (roll < 906) return { kind: "legal", runs: 6 };
  if (roll < 950) return { kind: "wicket", runs: 0 };
  if (roll < 971) return { kind: "wide", runs: 0 };
  if (roll < 984) return { kind: "no-ball", runs: roll % 5 === 0 ? 4 : 0 };
  return { kind: roll < 992 ? "bye" : "leg-bye", runs: 1 };
}
