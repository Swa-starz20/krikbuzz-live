import { test } from "node:test";
import assert from "node:assert/strict";
import { applyDelivery, newMatch } from "../../src/shared/cricket.ts";
import { bucketFor, buckets, canPredict, predictionPoints } from "../../src/shared/predictions.ts";

test("all bucket boundaries and score combinations", () => {
  assert.deepEqual([0, 5, 6, 10, 11, 36].map(bucketFor), ["0-5", "0-5", "6-10", "6-10", "11+", "11+"]);
  assert.deepEqual(buckets.map((picked) => buckets.map((actual) => predictionPoints(picked, actual))),
    [[10, 3, 0], [3, 10, 3], [0, 3, 10]]);
});

test("first illegal delivery locks its over while the next over stays open", () => {
  const match = newMatch();
  assert.equal(canPredict(match, 1, 1), true);
  applyDelivery(match, { kind: "no-ball", runs: 0 }, 1, 0);
  assert.equal(canPredict(match, 1, 1), false);
  assert.equal(canPredict(match, 1, 2), true);
  assert.equal(canPredict(match, 2, 1), true);
  assert.equal(canPredict(match, 2, 21), false);
  for (let i = 0; i < 6; i++) applyDelivery(match, { kind: "legal", runs: 0 }, 2 + i, 0);
  assert.equal(canPredict(match, 1, 1), false);
  assert.equal(canPredict(match, 1, 2), true);
});
