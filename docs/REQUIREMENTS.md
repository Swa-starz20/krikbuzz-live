# Requirements traceability

| Assessment requirement | Implementation or planned verification | Status |
| --- | --- | --- |
| `GET /api/health` | Public application health and production harness | PASS |
| List matches, ordered REST and WebSocket replay | Local multi-page contract and external 50-client production receipt and replay | PASS |
| Persistent three-second `demo`, T20 scoring and looping | Application alarm, deterministic scoring tests, public cadence and persisted sequences | PASS |
| Auth signup/login, Bearer JWT and admin simulate endpoint | Public fan contract, production administrator authentication and simulation, anonymous/fan denial, and role-escalation regression | PASS |
| Prediction locking, settlement and leaderboard | Local concurrency and settlement, public browser prediction and concurrent production acceptance | PASS |
| Fan chat, rate limit and AI moderation | Persistent realtime chat with rolling limits, local provider failure tests, and passing production moderation and burst tests. | PASS |
| Per-delivery AI commentary and grounded Q&A | 17,478/17,478 processed deliveries validated with normal cursor lag. Eight grounded/refusal questions verified against production data. | PASS |
| Responsive match centre and accessible controls | Browser tested at 360, 390, 768 and 1280 CSS pixels. Labeled forms, navigation, live status and keyboard focus styling. | PASS |
| Installable app shell and offline scorecard | Public manifest and service worker, verified offline scorecard reload and last-updated marker. | PASS |
| Production 50-client acceptance | Worker `2e390dcf` delivered 600/600 live events and 30 ordered replay events with concurrent chat and prediction. The hosted test recorded a 355 ms maximum. [Hosted acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003994760) | PASS |
| Continued Free operation through 31 January 2027 | Hosted cron and usage sampled. The availability window is still in the future. | PARTIAL |
| Public GitHub and CI | New public repository, published application and passing hosted CI | PASS |
| AI innings highlights | Genuine production AI selection, exactly three verified facts per ready summary, idempotent persistence and responsive browser presentation | PASS |
| Voice-based Ask | Editable transcript, permission-error feedback and one explicitly submitted grounded request tested with simulated recognition events. Native microphone recognition remains unverified. | PARTIAL |
| Wicket background push | Real Chrome subscription and closed-tab delivery verified locally and on production. The owner observed one alert for production wicket 55,767. Local opt-out prevented the next verified wicket alert. | PASS |
| Distributed pub/sub | Regional fan-out remains a documented scaling design. | NOT IMPLEMENTED |
