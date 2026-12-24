import type { Ball } from "./cricket.ts";

export type Commentary = { seq: number; text: string | null; status: "ai" | "unavailable" };

const numberWords = ["zero", "one", "two", "three", "four", "five", "six", "seven"];
const numeral = (n: number) => numberWords[n] ?? String(n);

export function deliveryFact(ball: Ball) {
  if (ball.kind === "wicket") return "A wicket fell";
  if (ball.kind === "wide") return `${numeral(ball.extras)} wide ${ball.extras === 1 ? "was" : "extras were"} called`;
  if (ball.kind === "no-ball") {
    return ball.batterRuns
      ? `A no-ball was called and the batter scored ${numeral(ball.batterRuns)} runs`
      : "One no-ball was called";
  }
  if (ball.kind === "bye" || ball.kind === "leg-bye") {
    return `${numeral(ball.extras)} ${ball.kind === "bye" ? "bye" : "leg-bye"} ${ball.extras === 1 ? "was" : "extras were"} scored`;
  }
  if (ball.runs === 0) return "No runs were scored";
  if (ball.runs === 1) return "One run was scored";
  if (ball.runs === 4 || ball.runs === 6) return `The batter scored ${numeral(ball.runs)} runs`;
  return `${numeral(ball.runs)} runs were scored`;
}

const neutral = new Set("a an the cricket batter batters ball delivery scored scores score added adds add called calls given gives takes taken fell falls down out recorded results result ends ending for from of on in by after this that it was were is are with to and no bonus penalty led leads brings bring hits hit stands counts pick picks up accrue awarded completed".split(" "));
const vocabulary: Record<string, string[]> = {
  wicket: ["wicket", "dismissal"],
  wide: ["wide", "wides", "extra", "extras"],
  "no-ball": ["no-ball", "noball", "extra", "extras", "run", "runs"],
  bye: ["bye", "byes", "extra", "extras"],
  "leg-bye": ["leg-bye", "leg-byes", "legs", "extra", "extras"],
  legal: ["run", "runs", "single", "dot", "double", "triple"],
};

function containsCount(words: string[], count: number) {
  return words.includes(String(count)) || words.includes(numeral(count))
    || (count === 1 && words.includes("single"))
    || (count === 2 && words.includes("double"))
    || (count === 3 && words.includes("triple"));
}

export function isGroundedCommentary(ball: Ball, text: string) {
  const normalized = text.toLowerCase().replace(/\bno\s+ball\b/g, "no-ball").replace(/\bleg\s+bye(s?)\b/g, "leg-bye$1");
  const words: string[] = normalized.match(/[a-z0-9]+(?:-[a-z]+)*/g) ?? [];
  if (text.length > 105 || words.length < 2 || words.length > 12 || /[^\w\s.!:,\-]/u.test(text)) return false;
  if ((ball.kind !== "legal" || ball.runs > 0) && words.includes("no")) return false;
  const counts = ball.kind === "wicket" ? [1]
    : ball.kind === "no-ball" ? [1, ball.batterRuns]
    : [ball.runs];
  const extra = vocabulary[ball.kind] ?? [];
  if (!words.every((word) => neutral.has(word) || extra.includes(word)
    || counts.some((count) => word === numeral(count) || word === String(count)))) return false;
  if (ball.kind === "wicket") return words.some((word) => ["wicket", "dismissal", "out"].includes(word));
  if (ball.kind === "wide") return words.some((word) => ["wide", "wides"].includes(word))
    && (ball.extras === 1 || containsCount(words, ball.extras));
  if (ball.kind === "no-ball") return words.some((word) => ["no-ball", "noball"].includes(word))
    && (ball.batterRuns === 0 || containsCount(words, ball.batterRuns));
  if (ball.kind === "bye" || ball.kind === "leg-bye") {
    return words.some((word) => word === ball.kind || word === ball.kind + "s")
      && (ball.extras === 1 || containsCount(words, ball.extras));
  }
  if (!ball.runs) return words.includes("dot") || (words.includes("no") && words.includes("runs"))
    || containsCount(words, 0);
  return containsCount(words, ball.runs);
}
