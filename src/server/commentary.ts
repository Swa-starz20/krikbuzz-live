import type { Ball } from "../shared/cricket";
import { deliveryFact, isGroundedCommentary } from "../shared/commentary";
import { generateText } from "./ai";

export type CommentaryJob = {
  id: string;
  tasks: Array<{ seq: number; attempts: number; ball: Ball }>;
};

const prompt = "Rephrase the supplied cricket result in 3-9 words. Do not add a player, shot, location, match state, or any fact. Return only the line.";

export async function generateCommentaryBatch(ai: Ai, job: CommentaryJob) {
  const results = [];
  for (let index = 0; index < job.tasks.length; index += 6) {
    const group = job.tasks.slice(index, index + 6);
    results.push(...await Promise.all(group.map(async ({ seq, attempts, ball }) => {
      try {
        const instruction = attempts === 0 ? prompt
          : "Restate the cricket result in a short plain phrase. Keep the exact outcome and any run count. Add no details.";
        const response = await generateText(ai, instruction, deliveryFact(ball), 20);
        const text = response.text.replace(/^Cricket:\s*/i, "");
        return { seq, text: isGroundedCommentary(ball, text) ? text : null, neurons: response.neurons ?? 0.4 };
      } catch {
        return { seq, text: null, neurons: 0.4 };
      }
    })));
  }
  return results;
}
