import { oversText, teams, type Innings } from "./cricket.ts";

export type InningsSummary = {
  seq: number;
  cycle: number;
  innings: number;
  team: string;
  status: "pending" | "ready" | "unavailable";
  highlights: string[];
};

export function inningsFacts(inning: Innings, target: number | null) {
  const batting = teams[inning.battingTeam];
  const bowling = teams[inning.battingTeam === 0 ? 1 : 0];
  const bestBatter = inning.batters.map((stat, i) => ({ ...stat, name: batting.players[i] }))
    .sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0]!;
  const bestBowler = inning.bowlers.map((stat, i) => ({ ...stat, name: bowling.players[i] }))
    .sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0]!;
  return [
    `${batting.name} finished on ${inning.runs}/${inning.wickets} after ${oversText(inning.legalBalls)} overs.`,
    bestBatter.runs ? `${bestBatter.name} led the batting with ${bestBatter.runs} off ${bestBatter.balls} balls.`
      : "No batter scored off the bat.",
    bestBowler.wickets ? `${bestBowler.name} led the bowling with ${bestBowler.wickets} wickets for ${bestBowler.runs} runs.`
      : "The bowling side finished the innings without a wicket.",
    `Extras contributed ${inning.extras} to the innings total.`,
    target === null ? `${bowling.name} were set a target of ${inning.runs + 1}.`
      : inning.runs >= target ? `${batting.name} reached the target of ${target}.`
      : inning.runs === target - 1 ? `The match finished level at ${inning.runs}.`
      : `${batting.name} finished ${target - inning.runs} short of the target of ${target}.`,
  ];
}

export function chooseHighlights(facts: string[], output: string) {
  if (!/^\s*[1-9]\s*,\s*[1-9]\s*,\s*[1-9]\s*$/.test(output)) return null;
  const choices = output.split(",").map(Number);
  if (new Set(choices).size !== 3 || !choices.includes(1) || choices.some((id) => !facts[id - 1])) return null;
  return choices.map((id) => facts[id - 1]!);
}
