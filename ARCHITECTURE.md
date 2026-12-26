# Architecture

## Application and data flow

```mermaid
flowchart LR
    F[React web client] <-->|HTTPS and WSS| W[Workers router and static assets]
    W --> U[SQLite accounts object]
    W <--> M[SQLite demo match object]
    W --> I[Workers AI Granite]
    C[Minute cron] --> W
    M --> A[2.95-second Durable Object alarm]
    M --- D[(Deliveries, predictions, chat and commentary)]
    U --- P[(Accounts and salted password hashes)]
```

The public Worker serves the built Vite app and API on one origin. Account operations run in a separate Durable Object. The single `demo` match room owns scoring, prediction locks, replay and chat persistence. Its WebSockets use the hibernation API. The scheduled Worker leases AI work from the match room and calls the AI binding independently of ball publication.

| Record | Key | Durable data |
| --- | --- | --- |
| User | UUID and unique normalized email | Name, role, scrypt salt/hash and creation time |
| Delivery | Global integer sequence | Cycle, cycle boundary, scheduled time, seeded scoring outcome and public ball event |
| Prediction | Cycle, innings, over and user | Bucket, points and void status |
| Chat | Integer message ID | User ID, displayed name, accepted text and creation time |
| Moderation allowance | Per-fan rolling timestamps and UTC date | Attempts and shared daily interactive counter |
| Commentary | Lease state and integer batch ID | Sequence-associated generated lines, pending retries and measured usage |
| Wicket subscription | Hash of the endpoint | Authenticated owner, provider subscription, expiration and delivery cursor |

## Wicket alerts

Fan opt-in requires a signed-in user, a same-origin request and browser notification permission. The application stores subscriptions privately in SQLite. Mutation routes are scoped to the authenticated owner. Dispatch accepts only canonical HTTPS token paths on allowlisted Google and Mozilla endpoints. Redirects are disabled. The server public key is available at `GET /api/push`. Keep the VAPID bindings in Worker secrets. [Web Push encryption](https://www.rfc-editor.org/rfc/rfc8291.html) · [VAPID](https://www.rfc-editor.org/rfc/rfc8292.html)

The existing minute cron calls a separate MatchRoom handler that reads committed wicket events and leases at most one per enrolled device. The handler makes encrypted outbound requests after leaving the storage transaction and holds no scoring lock during network I/O. A durable per-subscription cursor consumes each sequence before sending. Explicit HTTP 429 and 503 outcomes can retry on later ticks up to three total attempts within the three-minute freshness window. HTTP 404 and 410 remove stale subscriptions. Uncertain network responses are consumed to avoid duplicate alerts. A service worker high-water mark and notification tag protect display from duplicate sequences while preserving the existing offline cache.

The demo caps enrollment at four devices and two per account. Enrollments expire after 30 days unless renewed. Cron sampling, provider availability and the freshness window can delay or omit an alert. Chrome is the verified browser.

## Match clock and scoring

The alarm reads the previous sequence, advances deterministic T20 state, inserts the delivery, and schedules the next 2.95-second slot, leaving 50 ms for normal scheduling jitter. The output gate makes the committed state visible before sending client messages. The scheduled timestamp detects retried alarm slots. A minute cron checks for a missing alarm, and the active alarm chain operates without open WebSockets or browser requests.

The stored outcome rows from the current cycle reconstruct the batting and bowling figures after restart. A live in-memory snapshot avoids rebuilding those figures on each invocation while the object stays warm. The cycle starts another two-innings match after completion. It keeps the global delivery sequence. Wides and no-balls add extras and preserve the legal-ball count. Byes and leg-byes affect the innings total without inflating bowler runs. Odd runs and over completion rotate strike. The chase ends on its target, at ten wickets or at the T20 legal-ball limit.

## Reconnect and prediction consistency

The browser starts from a snapshot and keeps the last applied sequence. REST replay streams all rows above the requested cursor through a captured boundary. The WebSocket sends ordered replay pages while excluded from live fan-out. Within one object turn, it reaches the latest committed sequence and joins live fan-out. The browser drops duplicates and reconnects from its existing cursor on a gap. A cached snapshot shows the previous score while offline.

The prediction key makes repeated submissions idempotently reject as conflicts. The match room checks the relevant inning and over against the current state immediately before inserting. The first delivery, including a wide or no-ball, increments the over's delivery count and locks it. The ball insert and final score update share a synchronous SQL transaction. Exact, adjacent and non-adjacent buckets earn 10, 3 and 0 points. Unplayed overs at the end of an innings are voided.

## Identity, chat and AI

Signup normalizes email and unconditionally assigns the fan role. The Worker verifies signed, expiring HS256 JWTs through JOSE, including issuer and audience. Separate administrator email and salted password hash bindings support authorized out-of-band provisioning. Production verification used an explicitly approved dedicated account and a one-time in-memory password.

Chat reserves a rolling attempt before inference. JSON framing, a control-instruction check and strict verdict parsing guard the moderation call. A provider failure or malformed verdict blocks persistence. The browser renders user content as text. The accepted message is committed before realtime publication.

Commentary leases up to 27 sequence-associated tasks per cron invocation. Short calls run in groups of six. The app validates outcomes and run counts against the original delivery, persists multiple accepted lines in one row, and reports pending or unavailable generation separately. A 7,200-neuron daily reservation leaves room under the provider's 10,000-neuron Free quota. The interactive moderation and Ask paths share a limit of 1,600 daily requests and apply per-user or per-network rolling limits.

Ask first restricts the question to supported match intents. The model can select from those intents. Numerical answers come from persisted events and reconstructed figures, with unsupported questions refused. The fact answer remains available when the model is unavailable.

Completed innings are discovered from a bounded delivery range after the commentary cron job. The summary worker replays each innings from the stored cycle boundary and leases a unique cycle/innings record. Granite selects three distinct numbered facts and must include the score. The public highlights use the matching stored sentences, which protects names and numerical claims from invented output. New tables and an index are additive, so the recovery Worker can operate against the same data. Three attempts and expiring leases bound job failures.

## Operations and scaling

- Expected baseline at 2.95 seconds is about 29,288 balls/day and 58,576 row writes for delivery inserts and alarms. A minute of successful commentary adds one lease update, one completion update and one batch insert. The total projects to about 62,896 SQLite writes/day including commentary, before replay recovery, prediction settlement and fan actions.
- Innings summaries add roughly seven writes for a first-pass completion, including lease accounting and pending index maintenance. At about 240 completed innings/day this adds approximately 1,700 writes/day. Interactive AI permits at most 1,600 requests/day with separate rolling limits. At three writes per accepted interaction, the upper-bound interactive write allocation is about 4,800/day. These are planning estimates; retries, fan-driven settlement, shared usage and recovery can shift them.
- At 100,000 fans, consider regional hibernating fan-out shards with per-shard sequence cursors and bounded queues. Keep scoring in one authoritative match object. Replicate committed events via a durable ordered stream or equivalent pub/sub, re-read by sequence after a gap, and disconnect slow consumers to replay from their last cursor. Batching limits internal requests. Opening and reconnecting sockets, replay reads, and sequential per-match fan-out all need separate capacity testing and a larger verified budget at that scale.
- One UTC day's full product traffic and the January availability window have yet to elapse. Use the recorded production measurements to distinguish tested behavior from forecasts. The public frontend is served independently of the development PC.
- The documented hibernation limit is 32,768 sockets per Durable Object, and CPU or memory can bind earlier. A wave of 100,000 upgrades can exhaust the Free daily request allocation. A larger deployment would shard socket fan-out while retaining a single match authority, and require measured capacity and a different budget. [Durable Object State API](https://developers.cloudflare.com/durable-objects/api/state/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/)
- A failed alarm can retry and the recovery cron can re-establish its schedule. Replay recovers deliveries committed before a disconnect. The AI lease expires after two minutes and incomplete jobs retry with bounded attempts. Latency measurements remain specific to the test runner and network.

## Walkthrough

1. A reconnect sends its last processed sequence. Ordered SQL pages and a synchronous handoff to live fan-out avoid gaps around the replay boundary.
2. Scores come from the domain engine. The model classifies Ask requests and writes commentary within a validated outcome vocabulary.
3. Socket capacity and per-account requests limit a single Free deployment before the 100,000-fan scenario.
4. The first delivery locks an over. SQL uniqueness and transactional settlement prevent concurrent duplicates and repeat scoring.
5. Workers and SQLite Durable Objects provide a public Free origin, a match authority, alarms and hibernating sockets in one deployment.
6. Each ball needs one durable append plus an alarm update. Commentary writes are grouped, with separate daily budgets for generation and interactions.
7. A missing alarm is recovered by cron. A failed model leaves accurate labeled facts and blocks unreviewed chat.

## Phase 0 data flow

```mermaid
flowchart LR
    C[Probe clients] <-->|HTTPS and WebSocket| W[Cloudflare Worker]
    T[Minute recovery cron] --> W
    W <--> D[Demo Durable Object]
    D <--> S[(SQLite delivery log)]
    D --> A[Three-second alarm]
    W --> I[Protected Workers AI diagnostic]
```

Each alarm adds one row to `balls(seq INTEGER PRIMARY KEY, scheduled_at, created_at, outcome)`. The sequence and most recent scheduled timestamp are restored from the last row. The alarm and INSERT start without an intervening await so SQLite storage can commit them together. The output gate holds outbound messages until the durable write succeeds. The cron checks for a missing alarm. Cloudflare documents at-least-once alarms and possible maintenance or failover delays of up to one minute. A nominal three-second cadence requires production measurements. [Alarms](https://developers.cloudflare.com/durable-objects/api/alarms/) · [SQLite storage](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)

The REST probe streams rows in ordered batches up to the sequence captured at request time. The WebSocket probe captures the same boundary, registers a hibernation-compatible socket and queues historical rows synchronously before the next alarm can broadcast. Very old cursors can require too much CPU or buffering during a single upgrade. Before release, validate long-history behavior and use bounded catch-up coordination with retained cursor state if required. A client advances its cursor only after handling the next sequence.

The full application will need a match-cycle-scoped scoring and prediction consistency boundary, separate user storage, moderation before chat persistence, grounded Q&A and separately persisted commentary batches. The feasibility probe uses synthetic outcome labels and has no application accounts.

## Published limits and project estimates

| Account-wide dimension | Published daily free limit | Baseline estimate |
| --- | ---: | --- |
| Worker requests | 100,000 | Public API and upgrades plus 1,440 cron invocations if every scheduled event is conservatively budgeted as a Worker request |
| Durable Object requests | 100,000 | 28,800 alarms + 1,440 recovery checks = 30,240 before client and auxiliary traffic |
| Durable Object duration | 13,000 GB-s | At 128 MiB, continuous activity for one object would be 10,800 GB-s/day. Hibernation eligibility can reduce billed duration. |
| SQLite rows read | 5,000,000 | One latest-row lookup per tick plus replay, match queries and feature traffic |
| SQLite rows written | 100,000 | 28,800 inserts + 28,800 alarm writes = 57,600 before retries, recovery and features |
| SQLite stored data | 5 GB account total, 1 GB per object | 1,123,200 deliveries in a 39-day window at nominal cadence. Actual bytes per delivery and indexes need measurement. |
| Workers AI | 10,000 neurons | 0.3472 neurons per delivery if allocated entirely to commentary |

Worker CPU on Free is 10 ms per invocation. A WebSocket upgrade consumes a DO request, and outbound messages do not count individually. At 50 clients, a full replay of 100,000 deliveries per client could alone reach the account's SQL read cap. Normal sessions start from a score snapshot and the latest sequence. [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) · [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) · [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/) · [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) · [Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

Writing one commentary row for each batch of 12 would add approximately 2,400 writes per day, leaving 40,000 rows for prediction settlement, chats, registrations, statistics checkpoints, recovery and headroom. A separate AI object scheduled every 36 seconds would add about 2,400 more alarm writes and 2,400 DO alarm requests per day. Indexed columns and per-ball materializations need to be included in the measured write profile. The baseline assumes one alarm loop and leaves account sharing out of the estimate.

The original Llama 3.2 1B model is retired. Eleven factual single-delivery Granite requests averaged 0.1325 neurons, corresponding to about 3,816 neurons per day at nominal cadence before retries and interactive features. The proposed commentary job groups writes for independently generated per-delivery lines. Multi-delivery generation gave invalid ordering in trials. Persisting one batch every minute adds about 1,440 writes per day. Final coverage and the remaining interactive budget require sustained measurements. [Workers AI model pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)

An initial large-scale fan-out constraint is the per-object WebSocket and connection-processing capacity. For 100,000 fans, keep a single scoring authority and distribute committed, sequenced events to fan-out shards with explicit cursor recovery. Daily Free request limits can also be exhausted by one wave of upgrades and initial requests. Scale claims require measured traffic beyond the assessment's 50-client test.
