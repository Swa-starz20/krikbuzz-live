# Test report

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
| Public HTTPS/WSS feasibility | BLOCKED | Wrangler requires Cloudflare sign-in |
| Production simulator, persistence and replay | BLOCKED | Public deployment pending |
| Production password KDF and Workers AI | BLOCKED | Public deployment and actual provider measurements pending |
| Production application 50-client acceptance run | NOT IMPLEMENTED | Full application and concurrent chat/prediction scenarios pending |

## Local delivery measurements

| Clients | Deliveries per client | Duration | Idle deliveries in 10 s | Observed cadence min/median/max | Receive latency min/median/p95/p99/max |
| ---: | ---: | ---: | ---: | --- | --- |
| 3 | 8 | 49.44 s | 4 | 2,991 / 3,002 / 3,012 ms | 7 / 8 / 35 / 38 / 38 ms |
| 50 | 8 | 50.39 s | 3 | 2,973 / 3,000 / 3,018 ms | 11 / 34 / 879 / 970 / 985 ms |
| 50, after restart | 8 | 48.96 s | 4 | 2,989 / 2,997 / 3,010 ms | 8 / 14 / 26 / 34 / 35 ms |

These runs used actual loopback WebSockets and local workerd. The probe measures client receive time minus the Worker timestamp before the durable write. Remote results include clock skew and network transit. Local cadence varied slightly around three seconds. Free-plan production behavior and latency remain unverified.
