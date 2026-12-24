# Architecture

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
