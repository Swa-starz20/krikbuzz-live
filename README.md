# Krikbuzz Live

Krikbuzz Live is a mobile-first cricket match centre with an always-running fictional T20 match. Follow the live score and ball-by-ball commentary, recover missed deliveries on reconnect, predict the next over, chat with fans, and ask questions about the recorded match.

[Open Krikbuzz Live](https://krikbuzz-live.swa-starz20.workers.dev/) · [Source repository](https://github.com/Swa-starz20/krikbuzz-live) · [Architecture](ARCHITECTURE.md) · [Test report](docs/TEST_REPORT.md)

![Public desktop match centre showing the live scoreboard and over predictions](docs/match-centre.webp)

React, TypeScript and Vite serve the UI on Cloudflare Workers static assets. SQLite Durable Objects hold accounts and authoritative match data. Hibernation WebSockets deliver ball events and catch up from a sequence cursor. Workers AI Granite moderates chat, generates commentary, and helps classify supported match questions.

## Run the application locally

Use Node.js 24. Run `npm ci` and `npm run build:web`. Create an ignored `.dev.vars` with a locally generated `JWT_SECRET` of at least 32 bytes, then run:

```sh
npm run dev:app -- --port 8788
curl "http://127.0.0.1:8788/__scheduled?cron=*+*+*+*+*"
```

Open `http://127.0.0.1:8788`. You can also run `npm run dev:web` for Vite hot reload and open its displayed localhost URL. Local-only mode has no Workers AI provider. Ask still uses stored facts, the feed labels pending commentary, and moderated chat declines messages until it can classify them.

Anyone can view the demo. Use the app's signup form with an address you control or a disposable test address to exercise predictions and chat. Administrator access uses `ADMIN_EMAIL` and a salted scrypt `ADMIN_PASSWORD_HASH` produced by `hashPassword` in `src/server/password.ts`. The explicitly authorized production verification used a generated password held only during the test. Keep production signing and administrator values in Worker secret bindings.

The Highlights tab shows three AI-selected facts for each completed innings processed by the job. In browsers with speech recognition, Ask the match can fill an editable question after you press **Use microphone**. Review and submit the question yourself. Browser speech processing may require a network connection. The text option is always available.

In a supported browser, sign in and choose **Enable wicket alerts** in the match centre. Allow notifications when prompted. Alerts can arrive after the tab closes. Choose **Turn off wicket alerts** on the same browser to stop them. The demo accepts up to four devices and uses its minute cron to send recent wickets.

## Application API

| Method and route | Request and behavior |
| --- | --- |
| `GET /api/health` | Returns `{ "status": "ok" }`. |
| `POST /api/auth/signup` | Accepts `email`, `password`, `name`. Returns `token` and `user`. |
| `POST /api/auth/login` | Accepts `email` and `password`. Returns `token` and `user`. |
| `GET /api/matches` | Lists the public `demo` match with its latest sequence. |
| `GET /api/matches/demo/balls?since=<seq>` | Returns `{ balls }` with every committed sequence above the cursor in order. |
| `/ws?matchId=demo&since=<seq>` | Replays missed deliveries, then publishes live `type: "ball"` events with integer `seq`. Also emits leaderboard, chat, and commentary events. |
| `POST /api/matches/demo/predictions` | Bearer authenticated. Accepts `innings`, `over` and `bucket` from `0-5`, `6-10`, `11+`. |
| `GET /api/matches/demo/leaderboard` | Returns settled scores for the current match cycle. |
| `POST /api/matches/demo/chat` | Bearer authenticated. Accepts `text`. Abusive messages return HTTP 422. Excess messages return HTTP 429. |
| `POST /api/matches/demo/ask` | Accepts `question`. Returns `{ answer }` using recorded match data. |
| `POST /api/matches/demo/simulate` | Requires an administrator Bearer token. |

`GET /api/matches/demo` returns a UI snapshot. `GET /api/matches/demo/chat` returns accepted recent messages. `GET /api/matches/demo/commentary` returns recent commentary and processing counters.
`GET /api/matches/demo/summaries` returns up to six recent innings summaries and the UTC-day summary usage counter.

## Validate and deploy

```sh
npm run check
node --test tests/unit/*.test.mjs
npm run build:app
npm run probe -- https://krikbuzz-live.swa-starz20.workers.dev 50 12 --activity
```

The local contract scripts under `tests/contract` cover auth, simulator, predictions, and chat. Use local disposable admin credentials for the simulator and prediction contract suites. The hosted production acceptance workflow exercises 50 external WebSockets with concurrent prediction and moderation requests. See [measured results and limits](docs/TEST_REPORT.md).

Deploy with `npm run deploy:app` after selecting the verified Workers Free account and configuring signing secrets. Set `CLOUDFLARE_ACCOUNT_ID` for scoped Wrangler sessions that cannot discover accounts automatically. The deployment has no dependency on the developer computer.

The simulator and AI operate within a shared account allowance. A provider failure leaves accurate ball facts visible and chat fails closed. The application schedules 2.95-second deliveries and uses a minute cron for recovery. Provider maintenance and network conditions can affect timing. [Usage and recovery](ARCHITECTURE.md)

## Phase 0 reference

The lightweight feasibility Worker remains a separate reproducible checkpoint. The [archived probe origin](https://krikbuzz-live-feasibility.swa-starz20.workers.dev/api/health) and [test report](docs/TEST_REPORT.md) preserve the initial measurements. Only the application simulator should run continuously on the shared Free account.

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
