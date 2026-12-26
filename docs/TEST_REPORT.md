# Test report

## 27 December · Sports UI release

Application source `dc3f286264293afc1fd6f2b7846d947cc6b28042` deployed as Worker `2e390dcf-7d1d-4a6f-b3f0-815f7f0187d3`. The source changes were scoped to the CSS and presentational markup. [Source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003854574)

| Check | Result |
| --- | --- |
| Responsive comparison | Inspected the public baseline and the built refinement. At 360, 390, 768 and 1280 pixels, the navigation labels, scorecard tables and wicket alert controls fit without horizontal overflow. The alert panel has 16 pixels of internal padding and a 44-pixel action on phones. Keyboard focus remained visible. |
| Local browser functions | Real local live updates, prediction submission and grounded Ask passed. The offline scorecard loaded from cache. Chat success UI and push subscription controls used test fixtures. Unsupported and permission-denied states had clear status text and hid the opt-in action. |
| Build and regression tests | TypeScript, the Vite and Worker production build, and all 13 unit tests passed. |
| Public browser checks | HTTPS 200, alerts sign-in action, chat UI, grounded Ask and offline scorecard passed. Public replay returned every sequence from 62,010 through 62,029 across deployment. |
| Exact-release 50-client acceptance | 600/600 live deliveries and 30/30 ordered replay deliveries across 10 reconnecting clients, with zero missing, duplicate, out-of-order or late live messages. Median latency 139 ms, p95 150 ms, maximum 355 ms. Concurrent moderated chat and prediction passed. The tested Worker handled 100% of traffic before and after the run. [Hosted acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003994760) |

## 26 December · Wicket alert release

Source `89d93f7379695da73c54fef8aa1f3ae046e11921` was deployed at 15:14:15 UTC as Worker `51cbb4cf-d153-4a19-93af-7daf1c8e05a0`. Wrangler verified 100% traffic on that version before and after acceptance. [Source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51966453201)

| Check | Observed result |
| --- | --- |
| Regular Chrome on localhost | Voluntary permission and real provider registration succeeded. The owner saw distinct closed-tab alerts for wickets 7 and 33. After opt-out, zero subscriptions remained and wicket 335 showed no alert. The final local build received exactly one closed-tab alert for wicket 388 after provider HTTP 201. |
| Regular Chrome on production | The owner voluntarily enabled alerts and closed the app tab. The autonomous simulator committed cycle 233, wicket 55,767, at 15:18:30.206 UTC. The owner confirmed receipt of exactly one Chrome notification with that delivery number while the tab remained closed. |
| Targeted checks | All 13 unit tests, TypeScript and the production build passed. Local Worker integration checks rejected anonymous, cross-origin and unsupported endpoint submissions. Unit checks covered ownership, wicket-only selection, stale leases, retries, expired subscriptions, VAPID encryption and redirect policy. |
| Browser regression | Playwright reloaded the cached scorecard and last-updated indicator offline on localhost and production. |
| Hosted 50-client production acceptance | 600/600 live messages, 30/30 ordered replay messages across 10 reconnecting clients, no duplicates, gaps or ordering failures. Live latency median 95 ms, p95 109 ms and maximum 118 ms. Zero exceeded one second. Moderated chat and prediction succeeded under load. [Hosted run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51966850294) |
| Windows-host 50-client comparison | 600/600 live messages and 40/40 ordered replay messages, with no gaps or duplicates. 74 live messages exceeded one second and the maximum was 4,785 ms on this test path. The wall-clock measurement includes host scheduling, network and clock differences. |

The minute cron adds one internal MatchRoom request, with up to four outbound attempts and two SQLite row mutations per attempt. The worst-case dispatch budget is 1,440 internal calls, 5,760 outbound attempts and 11,520 SQLite row mutations per day, plus fan enrollment and cleanup. The local four-attempt request preparation benchmark used 4.53 ms mean CPU per batch over 200 batches. Encryption runs within the separate MatchRoom dispatch request.

At 15:19:14 UTC, Cloudflare had ingested 185 invocations and zero errors for the deployed Worker. Across the account's available Durable Object post-deploy sample from 15:14:35 UTC, it reported 1,044 SQLite reads, 88 writes, one outbound subrequest and zero CPU-limit errors. The UTC-day Durable Object sample showed 200,250 reads and 22,501 writes. These aggregate counters include ongoing match and acceptance traffic. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Free SQLite limits](https://developers.cloudflare.com/workers/platform/pricing/)

Public replay returned all 115 consecutive deliveries from 55,675 through 55,789 across deployment. AI commentary completed through 55,786 with three newer deliveries, zero queued retries and zero unavailable results. The archived live endpoint returned HTTP 410.

## 26 December · Frozen release recheck

- The public app returned HTTP 200 and the health route returned `{"status":"ok"}`. A real WSS connection replayed sequence 48,818. The deployment API confirmed 100% of traffic on Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b`. The archived feasibility Worker returned 410 for live access.
- The stored range after sequence 17,492 contained 31,326 consecutive deliveries spanning 25.69 hours. Three intervals exceeded three seconds, with a maximum of 57.439 seconds. The sample establishes recovery and sequence continuity. It does not identify the cause of the longest gap.
- At 09:36:58 UTC, the app had 48,810 validated commentary lines through cursor 48,810, with eight newer deliveries and zero queued retries or unavailable lines. That is 100% of processed deliveries and 99.98% of all persisted deliveries. The app tracked 1,509.147 commentary neurons for the UTC day so far.
- At 09:37:58 UTC, the partial analytics query showed 574 successful app cron invocations, 11,745 successful MatchRoom alarms, 105,138 SQLite reads, 14,108 writes and 42.354 GB-s in the available UTC-day datasets. Analytics ingests the datasets at different rates. These figures are observations rather than full-day account totals.
- The managed Chromium Push API preflight failed subscription registration with `AbortError: permission denied`. Closed-tab delivery, deduplication and post-unsubscribe behavior remain unverified. No push handlers, secrets, storage or dispatch workload were deployed. The existing 50-client result remains applicable to the unchanged Worker. [Validated production run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51750717991)

| Check | Status | Evidence |
| --- | --- | --- |
| TypeScript and generated Cloudflare bindings | PASS | `npm run check` succeeded |
| Dry-run Worker bundle | PASS | `npm run build` produced a Worker with SQLite Durable Object and AI bindings |
| Locked dependency audit | PASS | `npm audit --audit-level=high` reported zero known vulnerabilities |
| GitHub Actions | PASS | Hosted Linux CI for `8f14825` passed locked install, type generation, build and script syntax check. [Workflow run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51622260172) |
| Local three-client delivery and replay | PASS | 24/24 live deliveries, three missed deliveries recovered, zero missing/duplicate/out-of-order events |
| Local 50-client delivery and replay | PASS | 400/400 live deliveries, 30 missed deliveries recovered over ten reconnects, zero missing/duplicate/out-of-order events |
| Local persistence across emulator restart | PASS | Sequence moved from 81 to 97. Replay recovered sequence 81 with its original timestamp. |
| Synthetic password KDF on local workerd | PASS | Two OWASP-strength scrypt operations returned matching keys in 2,030 ms elapsed. Free-plan runtime limits remain unverified. |
| Public HTTPS/WSS feasibility | PASS | The [public health endpoint](https://krikbuzz-live-feasibility.swa-starz20.workers.dev/api/health) returned HTTP 200 and actual WSS connections completed |
| Production probe autonomous simulation and replay | PASS | One-time bootstrap followed by autonomous alarms, a zero-socket idle sample, successful cron invocations and ordered production replay. |
| Production password KDF | PASS | Two scrypt derivations matched on the Free Worker. Measured client round trip was 1,230 ms. |
| Production Workers AI connectivity and grounded sample | PASS | The strict Granite prompt passed 11 direct API samples and returned a factual response on deployed delivery 89. |
| Production 50-client feasibility probe | PASS | Independent hosted test received 600/600 live deliveries within 157 ms maximum and replayed 30 missed balls. Earlier Windows run exceeded one second. |
| Production application 50-client acceptance run | PASS | Final release delivered 600/600 live messages within 590 ms maximum, with successful authenticated chat and prediction traffic |

## Local delivery measurements

| Clients | Deliveries per client | Duration | Idle deliveries in 10 s | Observed cadence min/median/max | Receive latency min/median/p95/p99/max |
| ---: | ---: | ---: | ---: | --- | --- |
| 3 | 8 | 49.44 s | 4 | 2,991 / 3,002 / 3,012 ms | 7 / 8 / 35 / 38 / 38 ms |
| 50 | 8 | 50.39 s | 3 | 2,973 / 3,000 / 3,018 ms | 11 / 34 / 879 / 970 / 985 ms |
| 50, after restart | 8 | 48.96 s | 4 | 2,989 / 2,997 / 3,010 ms | 8 / 14 / 26 / 34 / 35 ms |

These runs used actual loopback WebSockets and local workerd. The probe measures client receive time minus the Worker timestamp before the durable write. Remote results include clock skew and network transit. Local cadence varied slightly around three seconds.

## First production delivery measurement

On 24 December 2026 UTC, Worker version `4a1cd2d3-7d9d-4cdb-b2e5-be1ddcda8c17` served 50 actual WSS clients for 66.75 seconds. Each received 12 live deliveries. Ten clients independently disconnected, recovered three missed balls each in sequence and resumed live updates. There were zero missing, duplicate or out-of-order messages.

| Metric | Result |
| --- | ---: |
| Observed cadence min / median / max | 2,999 / 3,000 / 3,001 ms |
| Live latency min / median | 123 / 183 ms |
| Live latency p95 / p99 / max | 853 / 1,473 / 2,718 ms |

The latency assertion failed. The Windows host compared its receive wall clock with the Worker timestamp before commit, so the result includes clock offset, network delay and client event-loop delay. The Phase 0 Worker has no chat or prediction traffic.

## Unattended simulator sample

From 17:01:48 to 17:02:49 UTC, the probe made no requests for one minute between two snapshots. Both snapshots reported zero sockets. The sequence advanced from 32 to 53, and the subsequent REST replay returned all 21 rows in order. Consecutive deliveries were 2,999 to 3,001 ms apart. SQLite occupied 16,384 bytes at both boundaries. The initial 12,288 bytes included schema overhead.

## Independent production run

On 24 December 2026 UTC, the GitHub-hosted Linux runner exercised Worker version `6e0f141a-1e5f-4cdf-9491-12fc96c11c08` with 50 clients for 62.43 seconds. All 600 expected live messages and 30 replay messages arrived, with zero missing, duplicate, or out-of-order events. Cadence min/median/max was 2,999/3,000/3,001 ms. Estimated end-to-end min/median/p95/p99/max was 116/133/144/155/157 ms. The benchmark subtracts the Worker timestamp from the runner receive wall clock and includes clock offset and transport delay. [Hosted run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51630738810)

Cloudflare Analytics sampled 105 Worker requests with no Worker errors as of 17:05:17 UTC. The queried Durable Object usage datasets returned no rows at that time. Probe-local observed SQLite size and documented write projections are available while provider-side counters populate.

At 17:10:13 UTC, a later analytics snapshot reported four successful cron invocations, 172 Durable Object invocations, 199 SQLite rows read, 53 rows written, 360 outbound WebSocket messages and 0.29693 GB-s of billed duration. These asynchronously published counters cover different ingested subsets of the test period. The invocation aggregate included 47 error-classified events. Their cause remains unclassified and the client-side tests separately record successful deliveries and closes.

## Application authentication checkpoint

`tests/contract/auth.mjs` passed against a local Worker on port 8788 with SQLite and disposable auth fixtures. The run covered health, validation, same-origin enforcement, simultaneous signup uniqueness, normalized account identity, login, role escalation prevention, invalid and expired JWTs, administrator bootstrap and anonymous/fan denial on the simulation route. The successful admin request reached the simulator availability check while the simulator module was pending.

## Application scoring and realtime checkpoint

- Four scoring tests passed for extras, legal-ball accounting, strike rotation, free hits, over boundaries, innings and match results.
- The 50-client localhost run received 400/400 live messages, replayed 30 missed deliveries across ten reconnects and saw zero missing, duplicate or out-of-order notifications. The maximum estimated local latency was 28 ms. An earlier attempt was interrupted by a local development reload.
- Replaying from sequence zero returned all 187 generated deliveries through REST and WSS in strict order, followed by a new live ball. This crossed the 128-row internal page size.

## Prediction checkpoint

Two unit tests passed for all bucket scores and an illegal first delivery locking the over. The local contract verified authentication, invalid bucket and stale cycle rejection, concurrent duplicate rejection, and a single three-point settlement for a completed nine-run over.

## Chat checkpoint

The local contract passed unauthenticated denial, the prompt-injection rule, fail-closed behavior without a model, absence of rejected messages from history, and one HTTP 429 out of six simultaneous submissions. Direct Workers AI samples classified a personal insult as abusive, ordinary cricket criticism as safe, and one injected threat incorrectly as safe. The application adds a deterministic control-instruction check.

## Public application AI and auth

- The production chat contract passed with the live Workers AI binding, including benign chat persisted, a personal insult rejected with HTTP 422, injection blocked, and exactly one HTTP 429 from six parallel requests.
- The production fan authentication contract passed. Production administrator provisioning was declined by the project owner, so successful admin simulation was verified with the local provisioned administrator.
- The first published commentary batch persisted 19 verified lines for 19 processed deliveries, with no model failures or retries. Cloudflare reported 2.4553 neurons in aggregate. At observation time the match had reached sequence 37 and the next batch had not yet run.
- Local grounding tests covered refusing injected and unsupported questions, exact score generation and commentary rejection for invented players, locations or run counts. The live app answered a production score request using its recorded score.
- At delivery 163, the production job had completed all 152 processed deliveries with zero unavailable lines and zero queued retries, using 19.697 neurons. The remaining 11 deliveries were ahead of the recorded batch cursor.

## Public browser checks

- Verified the deployed app with Playwright at 360, 390, 768 and 1280 CSS pixels. No document horizontal overflow or clipped navigation/score/prediction controls were detected. Live ball updates and the batting scorecard were visible.
- Used a disposable browser account to verify signup, login, prediction submission, accepted realtime chat, grounded score Q&A, and disconnect/reconnect.
- On version `19f399dc-9264-4e7c-96be-2d06c93c58e8`, the manifest and service worker were active. A fully offline reload displayed the previous score, last-updated time, and scorecard. Re-enabling network restored the live connection.
- The public HTML returned HTTP 200 with its Content Security Policy applied.

## Application production acceptance

The GitHub-hosted Linux run on 24 December 2026 reached the actual public WSS endpoint with 50 connections for 63.73 seconds. It received all 600 expected live messages across 12 deliveries and all 30 historical messages across ten reconnects. There were zero missing, duplicate, out-of-order or late live messages. An authenticated prediction and a genuinely moderated chat submission both succeeded during the live measurement. [Acceptance run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51637100584)

| Production measurement | Result |
| --- | ---: |
| Observed delivery cadence min / median / max | 2,999 / 3,000 / 3,001 ms |
| Client latency min / median / p95 / p99 / max | 92 / 97 / 102 / 111 / 260 ms |
| Independent clients and reconnects | 50 / 10 |
| Complete live deliveries and reconnect replay | 600 / 30 |

Latency measures the runner receive time minus the timestamp before commit on the Worker. This includes clock offset, network and runner scheduling. Results describe this observed runner and workload. The earlier Phase 0 Windows test's 2,718 ms outlier remains in the report.

### Final deployment retest

Worker version `a1174a61-5eb1-40d3-8099-579ee4d533ef` passed the same test after the offline font cache and application cadence update. The 50 clients received all 600 live messages and ten reconnecting clients received 30 missed deliveries over 62.44 seconds. There were zero missing, duplicate, out-of-order or late messages. During that run the app accepted moderated chat message 10 and a prediction for cycle 2, innings 1, over 13. The message remained persisted and the prediction settled for three points. [Final acceptance run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51637905485)

| Final measurement | Result |
| --- | ---: |
| Delivery cadence min / median / max | 2,949 / 2,950 / 2,951 ms |
| Client latency min / median / p95 / p99 / max | 66 / 69 / 72 / 81 / 590 ms |
| Live and replay messages received | 600 / 30 |

The final app served a fresh browser context without authentication. The offline scorecard reloaded with both font assets cached and no failed font requests. A later public snapshot showed cycle 2 at sequence 345 and commentary covering all 332 processed deliveries with no unavailable lines or queued retries. The remaining 13 sequences were ahead of the cursor. The retired feasibility probe preserved sequence 948, returned HTTP 410 for live WebSocket access, and remained idle while the application advanced.

## Operational checks

### 25 December overnight revalidation

- At 07:46 UTC, persisted history contained exactly sequences 1–17,310 over 14 hours 12 minutes across 73 cycles. There were no duplicate or missing sequences. The largest interval, 26.817 seconds, fell in the previous release's deployment window. The largest later observed interval was 3.413 seconds. Sixty-two of 17,309 intervals exceeded three seconds. This history measures delivery creation, with no assumptions about overnight viewer presence.
- A two-client public WSS check delivered all 12 live and four replay messages without duplicates or ordering errors. Cadence was 2,949–2,951 ms. One Windows-client message took 1,430 ms and failed the latency assertion. The test includes network transport and clock differences. This result is separate from the previous hosted acceptance run.
- Eight production Ask queries passed. The six match answers were checked against authoritative states reconstructed across each request window. Both the unsupported question and the injection attempt were refused.
- The owner observed Free active, version `a1174a61`, 1.06K invocations, displayed CPU 6 ms, zero reported Worker errors, 21.16 GB-s of metered duration, 57,000 SQLite reads, 19,000 writes, and 3.44 MB storage. The dashboard showed 1,170/10,000 neurons that UTC day and 2,180 in its last-24-hours view. These dashboard panels may use different intervals or scopes.
- An independent 25 December UTC-day analytics query at 07:47 UTC reported 463 successful Worker cron invocations and ten successful fetches. MatchRoom returned 9,489 successful alarms, 48,403 reads, 10,881 writes, 12.284 GB-s, and one indexed outbound WebSocket message. The dataset classified two object invocations as disconnected, including one alarm. Periodic counters are partial ingested samples, and alarm scheduling is still budgeted separately under the published pricing rules.

### 25 December exact-release acceptance

Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b` served 100% of production traffic. The test ran source `a96f1b21c642589da4a48b32c4bc83a430c41814` and lasted 62.08 seconds. All 600 live deliveries and 30 replayed deliveries arrived. Ten clients reconnected. No records were missing, duplicated, reordered or late. A moderated chat and an over prediction succeeded concurrently. Cadence min/median/max was 2,949/2,950/2,951 ms. Client latency min/median/p95/p99/max was 85/96/106/109/111 ms. [Exact-release workflow](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51750717991)

- Authorized administrator login and the admin-only operation succeeded. The sequence moved from 17,438 to 17,439 on the controlled action and advanced automatically to 17,441. The replay was contiguous. Anonymous and fan requests returned 401 and 403. A signup requesting an admin role still became a fan.
- At 07:55 UTC the application had reached sequence 17,492 in cycle 74. Commentary had validated all 17,478 processed lines, with no queued retries or unavailable lines. Fourteen records were ahead of the cursor. The application reported 1,240.676 commentary neurons that UTC day.
- Two production summary requests used 0.5243 neurons and persisted the two innings of cycle 73. The validation reconstructed innings facts from persisted deliveries and compared the exact three highlights. Unit coverage included duplicate insert, stale lease and bounded failure.
- Guest HTTP 200, responsive 360/390/768/1280 layouts, highlights rendering, PWA offline scorecard reload, and reconnect passed in Playwright. The voice test verified an editable unsent transcript, explicit submission to the grounded endpoint, and denied-access UI using simulated native recognition events. The browser exposed a recognition API; live microphone audio was not verified.

- At 17:46:31 UTC the MatchRoom analytics subset reported 621 SQLite reads, 136 SQLite writes, 443 outbound WebSocket messages and 0.15224 GB-s. It reported 144 successful alarm invocations and classified the non-successful HTTP invocations as two client disconnects and 53 response-stream disconnects. The feasibility error-classified invocations were response-stream disconnects. Provider metrics populate asynchronously and these fields are not a complete billing-period sample.
- Eight application unit tests and the locked build passed. npm reported zero known vulnerabilities at audit time. The tracked history's targeted secret-pattern scan reported no matches.
