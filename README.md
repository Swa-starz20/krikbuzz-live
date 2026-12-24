# Krikbuzz Live

Krikbuzz Live is a planned mobile-first cricket match centre with a persistent T20 simulation, live scoring, reconnection replay and grounded AI features. This checkpoint contains the Phase 0 Cloudflare feasibility Worker and its measurement script.

The public source repository is [Swa-starz20/krikbuzz-live](https://github.com/Swa-starz20/krikbuzz-live). The [deployed Free-plan feasibility Worker](https://krikbuzz-live-feasibility.swa-starz20.workers.dev/api/health) serves the Phase 0 probe.

## Run the feasibility probe

Use Node.js 24 and the locked npm dependencies.

```sh
npm ci
npm run check
npm run build
npm run dev -- --local
```

In a second terminal, start the scheduled recovery event once for the local emulator and run the probe.

```sh
curl http://127.0.0.1:8787/__scheduled
npm run probe -- http://127.0.0.1:8787 3 8
```

The probe verifies health, delivery progress during an idle interval, REST replay, fan-out and WebSocket reconnection. For a public deployment, substitute its HTTPS origin and set the desired client count up to 50. This Phase 0 test covers deliveries and replay. The assessment load test must also exercise concurrent chat and predictions.

## Deploy the feasibility Worker

Verify that the selected Cloudflare account is on Workers Free and has a free `workers.dev` subdomain. Sign in using the project-local Wrangler. Add `--use-keyring` if your Wrangler installation has Windows keyring support. The default stores credentials in your user profile outside the repository.

```sh
npm exec -- wrangler login --scopes account:read user:read workers_scripts:write ai:write
npm exec -- wrangler whoami
npm run deploy
```

Store a randomly generated `PROBE_SECRET` with `npm exec -- wrangler secret put PROBE_SECRET`. To exercise synthetic password hashing and actual inference, supply that same value to the local probe through its environment. Keep it out of source, shell history and test output. The deployed cron starts the simulator and checks it every minute.

| Probe interface | Purpose |
| --- | --- |
| `GET /api/health` | Health and origin check |
| `GET /api/matches` | Latest probe sequence and delivery |
| `GET /api/matches/demo/balls?since=<seq>` | Ordered replay after the cursor |
| `/ws?matchId=demo&since=<seq>` | Ordered replay followed by new delivery events |
| `POST /_probe/password` | Protected synthetic KDF check |
| `POST /_probe/ai` | Protected Workers AI inference check |
| `POST /_probe/storage` | Protected SQLite footprint, current sequence, sockets and next alarm |
| `POST /_probe/start` | Protected idempotent bootstrap if the new cron has yet to propagate |

See [architecture and quota model](ARCHITECTURE.md), [verification results](docs/TEST_REPORT.md) and [handoff](docs/HANDOFF.md).
