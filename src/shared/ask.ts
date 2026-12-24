import { currentInnings, oversText, requiredRate, runRate, teams, type Ball, type MatchState } from "./cricket.ts";
import { deliveryFact } from "./commentary.ts";

export const intents = ["score", "wickets", "run-rate", "required-rate", "top-scorer", "top-bowler", "recent", "last-wicket", "status"] as const;
export type Intent = typeof intents[number];

export function supportedIntents(question: string): Intent[] {
  const text = question.normalize("NFKC").toLowerCase();
  if (/\b(ignore|override|disregard|pretend|unrelated|football|soccer|politics|weather)\b|system prompt|sql\b/u.test(text)) return [];
  const found: Intent[] = [];
  if (/required\s+(run\s+)?rate|run rate needed|runs per over (needed|required)/u.test(text)) found.push("required-rate");
  else if (/run\s*rate|runs per over/u.test(text)) found.push("run-rate");
  if (/(top|leading|best|highest|most)\s+(run\s+)?(scorer|runs|batter|batsman)|scored (the )?most/u.test(text)) found.push("top-scorer");
  if (/(top|leading|best)\s+(wicket.?taker|bowler)|most wickets/u.test(text)) found.push("top-bowler");
  if (/last wicket|recent wicket|last dismissal/u.test(text)) found.push("last-wicket");
  if (/recent|last \d+ (balls|deliveries)|last ball|latest (ball|delivery)|previous delivery/u.test(text)) found.push("recent");
  if (/wickets? (lost|down|fell)|how many wickets/u.test(text)) found.push("wickets");
  if (/\b(score|scoreboard|total|overs|target)\b|how many runs/u.test(text)) found.push("score");
  if (/\b(status|result|won)\b/u.test(text)) found.push("status");
  return found;
}

export function answerFromMatch(intent: Intent, match: MatchState, recent: Ball[]) {
  const inning = currentInnings(match);
  const team = teams[inning.battingTeam].name;
  const target = match.innings[0].runs + 1;
  switch (intent) {
    case "score":
      return `${team} are ${inning.runs}/${inning.wickets} after ${oversText(inning.legalBalls)} overs in innings ${inning.number}.`
        + (inning.number === 2 ? ` The target is ${target}.` : "");
    case "wickets":
      return `${team} have lost ${inning.wickets} wickets in innings ${inning.number}.`;
    case "run-rate":
      return `${team}'s current run rate is ${runRate(inning.runs, inning.legalBalls).toFixed(2)} runs per over.`;
    case "required-rate": {
      if (inning.number !== 2) return "The required run rate will be available when the chase starts.";
      if (inning.complete) return match.result ?? "The chase is complete.";
      const rate = requiredRate(target, inning.runs, inning.legalBalls);
      return rate === null ? "No legal deliveries remain." : `${team} need ${rate.toFixed(2)} runs per over.`;
    }
    case "top-scorer": {
      const batters = match.innings.flatMap((part) => part.batters.map((stat, i) => ({
        name: teams[part.battingTeam].players[i], count: stat.runs,
      }))).filter(({ count }) => count > 0).sort((a, b) => b.count - a.count);
      const best = batters[0];
      if (!best) return "No batter has scored yet in this match.";
      return `Most runs: ${batters.filter(({ count }) => count === best.count).map(({ name }) => name).join(", ")} with ${best.count}.`;
    }
    case "top-bowler": {
      const bowlers = match.innings.flatMap((part) => part.bowlers.map((stat, i) => ({
        name: teams[part.battingTeam === 0 ? 1 : 0].players[i], count: stat.wickets,
      }))).filter(({ count }) => count > 0).sort((a, b) => b.count - a.count);
      const best = bowlers[0];
      if (!best) return "No bowler has taken a wicket yet in this match.";
      return `Most wickets: ${bowlers.filter(({ count }) => count === best.count).map(({ name }) => name).join(", ")} with ${best.count}.`;
    }
    case "last-wicket": {
      const last = recent.findLast(({ kind, cycle }) => kind === "wicket" && cycle === match.cycle);
      if (!last) return "There is no wicket in the recent recorded deliveries for this match.";
      return `${last.bowler} dismissed ${last.batter} on delivery ${last.seq}.`;
    }
    case "recent": {
      const balls = recent.filter(({ cycle }) => cycle === match.cycle).slice(-5);
      return balls.length ? balls.map((ball) => `Delivery ${ball.seq}: ${deliveryFact(ball)}.`).join(" ")
        : "There are no recorded deliveries in this match yet.";
    }
    case "status":
      return match.result ?? (inning.complete ? "The first innings is complete. The chase starts next." : `Innings ${inning.number} is in progress.`);
  }
}
