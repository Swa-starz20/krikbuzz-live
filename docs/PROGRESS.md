# Progress

## 24 December 2026 · Phase 0

**Feasibility gate status — PASS to proceed with implementation.** The public Free-plan probe passed the independent production fan-out and replay run. Full release verification remains open.

- Created a fresh `main` repository inside the workspace. An unrelated ancestor repository was detected and left alone.
- Windows tools verified. Node.js 24.24.0, npm 11.21.3, Git 2.55.0.windows.3 and project-local Wrangler 4.177.0. System memory was 7.80 GiB total and 0.53 GiB free at the initial sample.
- Verified the GitHub identity and created the new [public repository](https://github.com/Swa-starz20/krikbuzz-live) on 24 December 2026 at 16:11 UTC. The repository was empty at creation.
- Reviewed published Workers, Durable Objects and Workers AI limits and recorded the storage and AI budget model in [architecture](../ARCHITECTURE.md).
- Implemented the SQLite, alarm, replay and protected diagnostics probe. Local tests passed with three and 50 WebSocket clients. Both 50-client runs delivered 400 live messages and recovered 30 missed messages. The follow-up also verified an older delivery survived a local emulator restart. See [test report](TEST_REPORT.md).
- Published the verified feasibility implementation at commit `8f14825`. The [GitHub Actions run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51622260172) passed on that commit.
- Completed OAuth, confirmed the account, and used the owner's dashboard verification of Workers Free. Registered the free `swa-starz20.workers.dev` subdomain.
- Deployed [the public feasibility Worker](https://krikbuzz-live-feasibility.swa-starz20.workers.dev/api/health). The protected bootstrap started the alarm loop after the cron's first five minutes had produced no deliveries. The cron is configured for minute-by-minute recovery.
- The deployed password probe passed. Cloudflare returned HTTP 410 for Llama 3.2 1B. The replacement Granite model ran on a persisted delivery and produced an unsupported player name with the initial prompt. A stricter prompt gave 11 grounded samples with measured token and neuron use.
- The first production run delivered 600/600 messages and replayed 30 missed deliveries. Maximum observed client latency was 2,718 ms. An idle minute then yielded 21 persisted deliveries, with zero sockets at the boundaries.
- The independent [GitHub-hosted run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51630738810) delivered 600/600 live messages with a 157 ms maximum and 30 ordered reconnect deliveries. The later deployment preserved the delivery sequence and produced verified Granite commentary from persisted sequence 89.
- The authenticated Analytics API later reported four successful cron invocations and initial Durable Object resource counters. The architecture estimate remains 57,600 daily baseline SQLite writes at nominal cadence. Observed counters and their ingestion limitation are in the test report.

## Phase 1 · Persistent accounts

- Added a separate application Worker configuration and SQLite-backed accounts. Signup always creates a fan. Administrator access is provisioned through a separate deployed email and password-hash binding.
- The local HTTP contract passed concurrent duplicate signup, normalization, login, invalid passwords, invalid and expired JWTs, fan authorization and administrator authentication. The app dry-run bundle passed.

## Phases 2 and 3 · Scoring and realtime

- Added the T20 scoring engine, fictional teams, two innings, a cycling demo, durable monotonic delivery sequences, and the authenticated simulation command.
- The application Worker passed local replay over 187 stored deliveries followed by a live delivery. A separate 50-client loopback run delivered all 400 messages with a maximum of 28 ms and recovered 30 missed deliveries.

## Phase 4 · Predictions

- Added per-cycle uniqueness, future-over submissions, transactional settlement and live leaderboard events. The over locks on an illegal or legal first delivery.
- The local contract accepted one of two simultaneous predictions, rejected the duplicate, and awarded three points when the predicted over finished with nine runs. Unit tests cover all bucket combinations and illegal-delivery locking.

## Phase 5 · Fan chat

- Added persisted chat history, realtime publication after moderation, a durable rolling five-per-ten-second per-fan limit and a shared daily interactive quota cap.
- Cloudflare granted genuine moderation responses for ordinary cricket chat and a personal insult. One prompt-injection attempt fooled the model-only check. The application now rejects explicit control instructions before inference and fails closed on malformed or unavailable moderation. Local concurrency and failure checks passed.

## Phase 6 · Grounded match AI

- Deployed the application API at [the public origin](https://krikbuzz-live.swa-starz20.workers.dev/api/health). Its cron started the T20 simulator independently.
- The production commentary task generated and persisted all of its first 19 lines for 2.4553 neurons. The production chat contract passed genuine moderation, persistence, injection rejection and the rolling limit. Public Ask returned the match score.
- Fan authentication passed publicly. The owner chose to leave the production administrator unprovisioned. Anonymous and fan denial passed publicly and successful admin simulation passed locally.

## Phase 7 and offline installability

- Shipped the React match centre at the same public origin as the API. Playwright verified 360, 390, 768 and 1280 CSS pixels, live updates, scorecard, signup, login, prediction, chat, Ask and reconnect.
- Verified the service worker, manifest, offline reload, cached scorecard and last-updated indicator in a real browser. Production commentary had 152 valid lines for 152 processed deliveries at sequence 163.

## Release checkpoint

- The public Worker version `a1174a61-5eb1-40d3-8099-579ee4d533ef` passed the [final application acceptance run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51637905485). It delivered all 600 live messages to 50 clients, replayed 30 missed deliveries, and recorded a maximum live latency of 590 ms. Concurrent moderated chat and prediction submissions succeeded.
- The final cadence samples were 2,949–2,951 ms. The public simulator entered cycle 2 with the sequence still increasing. Production chat from the final run remained persisted, and its prediction settled for three points.
- The final browser check verified fresh guest access, offline reload, cached scorecard and fonts, and return to realtime. The feasibility worker was archived with its stored sequence 948 preserved. The application alone continues its simulation.
- The production commentary cursor reached 332 with 332 verified results, zero permanently unavailable results and 42.782 measured neurons.

## 25 December · Release hardening

- The validated public version retained all 17,310 sequential deliveries across 73 cycles during a 14-hour 12-minute history sample. The commentary cursor reached 17,295 with 17,295 validated results, zero queued retries and zero unavailable results. The feasibility worker remained archived.
- Recorded the recovery version and compatible rollback procedure. The owner explicitly authorized a dedicated administrator verification account. Binding setup and verification are pending.
- Added additive SQLite innings summaries, scheduled AI selection of exactly three authoritative facts, and a responsive highlights tab. Ten unit tests passed, including stale leases, duplicate inserts and bounded failure.

### Frozen release

- Application source `a96f1b21c642589da4a48b32c4bc83a430c41814`, Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b`. The [source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51750553652) and [exact-version production acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51750717991) passed.
- Production admin verification succeeded. The authorized invocation advanced to 17,439 and the alarms advanced to 17,441 during the check. Public fan signup assigned the fan role and unauthorized simulation attempts were rejected.
- Both innings in match cycle 73 have persisted AI highlights. At 07:55 UTC the simulator was on sequence 17,492 in cycle 74. Commentary was complete through 17,478 with zero unavailable lines or queued retries. The archived probe still returned 410 for live access.
- Fresh guest access, four browser widths and offline scorecard reload passed after deployment. Voice draft and denial flows passed with simulated recognition events. Native microphone recognition remains unverified. Background push was deferred because closed-page delivery and subscription lifecycle could not be independently verified for this release.

The release is ready for assessment review and owner submission, with the limitations in [handoff](HANDOFF.md). Continue periodic health and quota checks through January using the existing hosted service.

## 26 December · Wicket push feasibility

- Confirmed that recovery commit `989df46` and Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b` remained in place. Public HTTPS, health JSON and WSS replay passed. The archived probe returned HTTP 410 for live access.
- The production replay contained all 31,326 deliveries since the previous sequence 17,492. The app reached sequence 48,818 in cycle 204. AI validated all 48,810 deliveries through its cursor, with eight newer deliveries, zero queued retries and zero unavailable lines.
- The managed Chromium environment exposed Push API, but provider subscription registration returned `AbortError: permission denied` in an isolated test context. At the checkpoint, 19% of the five-hour allowance remained, four points above the requested stop threshold.
- Wicket push is deferred. The application code, production bindings, Worker version and existing acceptance evidence remain unchanged. The next optional step is to establish provider registration and observable closed-tab delivery in a supported browser with voluntary permission and sufficient execution allowance.

## 26 December · Wicket alerts release

- Regular desktop Chrome granted permission and registered a real subscription. Playwright's earlier ephemeral context was incognito, where Chromium disables push registration.
- The owner observed distinct alerts for simulated deliveries 7 and 33 with the local tab closed. After opt-out, delivery 335 produced no alert and the worker had zero subscriptions. The final local dispatch path produced exactly one closed-tab alert for delivery 388. The push provider returned HTTP 201 for delivery 388.
- Thirteen unit tests, local route security checks, TypeScript and the application build passed. Real-browser offline scorecard reload passed locally and on production.
- Deployed source `89d93f7` as Worker `51cbb4cf-d153-4a19-93af-7daf1c8e05a0` using the existing URL, SQLite namespaces and Free account. The previous Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b` remains the rollback version. The archived feasibility endpoint still returned 410. [Source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51966453201)
- The hosted 50-client run delivered 600/600 live events and 30 ordered replay events with zero missing messages, duplicates, ordering faults or deliveries over one second. Maximum latency was 118 ms. A separate Windows-host run delivered all 600 live and 40 replay messages but exceeded one second on that network path. [Hosted acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51966850294)
- The owner confirmed exactly one Chrome notification for cycle 233, delivery 55,767, after closing the production tab. The public replay contained all 115 deliveries across deployment. AI commentary completed through 55,786 with zero queued retries or unavailable results.
- The production release is frozen for owner submission. Use [the handoff](HANDOFF.md) for the live links, rollback checkpoint and known limitations.

## 27 December · Sports UI refinement

- Refined the stadium scoreboard, numerical hierarchy, circular ball markers, commentary, tables, leaderboard and mobile navigation. Added aligned padding, a clear status line and a full-width mobile action to the wicket alert panel. The release source diff contains only shared CSS and presentation changes in two client components.
- The built UI passed browser checks at 360, 390, 768 and 1280 pixels, with no horizontal overflow or clipped scorecard tables. The mobile wicket action measured 44 pixels tall and retained keyboard focus. Thirteen unit tests, TypeScript and the production build passed.
- Following owner approval for the post-deadline release, deployed source `dc3f286` as Worker `2e390dcf-7d1d-4a6f-b3f0-815f7f0187d3`. Production replay crossed the deployment boundary with 20 consecutive deliveries, and the production Ask and offline scorecard checks passed. [Source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003854574)
- The exact release passed hosted 50-client acceptance with 600/600 live deliveries, 30/30 ordered replay deliveries, a 355 ms maximum, and successful concurrent moderated chat and prediction. Wrangler confirmed the tested version on 100% of traffic before and after the run. The owner can use the validated release for review or submission as applicable. [Hosted acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003994760)
