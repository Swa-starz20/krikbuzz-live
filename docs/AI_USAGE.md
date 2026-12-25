# AI usage

## Overnight production coverage

At 07:46 UTC on 25 December, `completed / through` was 17,295 / 17,295 (100%). Relative to all persisted deliveries it was 17,295 / 17,310 (99.91%). The 15 newer deliveries were ahead of the processing cursor, with no queued retries or unavailable results. That tail represents about 44 seconds of delivery creation at the configured cadence. The application counted approximately 1,216.99 commentary neurons that UTC day. The owner's dashboard showed 1,170 that day at its own observation, and 2,180 over its 24-hour view. Those are separate snapshots. None of the counts are deterministic fallback lines.

Innings highlights use one Granite call per leased completed innings. The model selects three numbered facts. All public wording and numbers are rendered from persisted scorecard data after validating distinct, eligible choices and inclusion of the final score. Summary jobs reserve at most 360 attempts or 400 measured neurons per UTC day and follow the commentary job on the existing cron.

The first two production summary jobs used 0.5243 neurons. With roughly 240 innings/day at the observed cycle cadence, the sample implies approximately 63 additional neurons/day before retries, under the separate summary budget. The 07:55 UTC follow-up still showed 100% of 17,478 processed commentary lines validated, with 14 deliveries ahead of the cursor and approximately 1,240.676 commentary neurons that UTC day. Cursor deltas indicate batch delay; the system does not record per-delivery completion timestamps.

Codex assisted with infrastructure research, probe implementation, verification and documentation.

Cloudflare returned HTTP 410 for the original Llama 3.2 1B candidate because it was retired on 20 November 2026. [Cloudflare retirement notice](https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/)

The replacement `@cf/ibm-granite/granite-4.0-h-micro` ran on the Free Worker with the actual result of persisted delivery 2. The first prompt added an unsupported player and shot detail, so the output is diagnostic evidence only. Three multi-delivery prompt samples either copied labels or dropped and reordered outcomes.

Eleven single-delivery rephrasing trials returned grounded phrases. Reported cost ranged from 0.1106 to 0.1621 neurons per request, averaging 0.1325. The sample projects to about 3,816 neurons/day at 28,800 deliveries before retries and interactive features. The highest sampled cost projects to about 4,668 neurons/day. These are extrapolations from a small sample. Deployment-wide coverage, retry rates, moderation and Q&A usage still need tests.

Using the revised prompt, the actual Workers AI binding returned “Cricket: One wicket down” for persisted sequence 89, which recorded a wicket. Cloudflare reported 52 input tokens, eight output tokens and 0.16143 neurons.

The application uses the same Granite model for asynchronous, individually generated delivery lines, moderation and allowlisted Ask intent classification. The final sample counted 332 successful validated lines for 42.782 estimated neurons based on model-reported usage. At the final 2.95-second cadence, that sample average projects to about 3,774 commentary neurons/day before additional retries or interactive requests. The commentary budget reserves 7,200 neurons/day and keeps the live ball event path independent of inference. Interactive requests are capped separately before inference at 1,600/day. The provider enforces the account's Free cap.
