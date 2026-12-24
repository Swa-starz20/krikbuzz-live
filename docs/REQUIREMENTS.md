# Requirements traceability

| Assessment requirement | Implementation or planned verification | Status |
| --- | --- | --- |
| `GET /api/health` | Phase 0 Worker and delivery probe | PARTIAL |
| List matches, ordered REST and WebSocket replay | Application replay across 187 rows and 50-client localhost verification. Final deployment pending. | PARTIAL |
| Persistent three-second `demo`, T20 scoring and looping | Application alarm, deterministic scoring tests, match cycles and persisted sequences. Final deployment pending. | PARTIAL |
| Auth signup/login, Bearer JWT and admin simulate endpoint | Persistent SQLite accounts, scrypt, signed expiring JWTs, local contract tests and role enforcement. Final simulator wiring and public test pending. | PARTIAL |
| Prediction locking, settlement and leaderboard | Transactional match storage, live leaderboard and local duplicate/locking/settlement tests. Final production coverage pending. | PARTIAL |
| Fan chat, rate limit and AI moderation | Persistent realtime chat with rolling limits and Workers AI moderation. Local fail-closed contract and direct model trials verified. | PARTIAL |
| Per-delivery AI commentary and grounded Q&A | Individual production inferences with validated persisted batches and separate budget. Initial 19/19 coverage and production score question verified. Sustained coverage pending. | PARTIAL |
| Responsive match centre and accessibility | Frontend and device checks pending | NOT IMPLEMENTED |
| Production 50-client acceptance and continued Free operation | Phase 0 timing harness exists. Public account and application acceptance pending. | BLOCKED |
| Public GitHub and CI | New public repository, published feasibility checkpoint and passing hosted CI verified. Final release remains pending. | PARTIAL |
