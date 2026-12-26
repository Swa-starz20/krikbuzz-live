# Handoff

The [public application](https://krikbuzz-live.swa-starz20.workers.dev/) runs on Cloudflare Workers Free. Application source `89d93f7379695da73c54fef8aa1f3ae046e11921` in the [public repository](https://github.com/Swa-starz20/krikbuzz-live) corresponds to Worker `51cbb4cf-d153-4a19-93af-7daf1c8e05a0`. The [source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51966453201) passed. The owner handles assessment submission.

## Recovery checkpoint

The validated pre-push recovery pair is source checkpoint `989df46` and Worker version `17beaa88-51ba-423f-9bd0-b598ead0ab5b`. If a regression warrants rollback, select the same Cloudflare account and run:

```sh
npm exec -- wrangler rollback 17beaa88-51ba-423f-9bd0-b598ead0ab5b -c wrangler.app.toml
```

Keep the existing Durable Object namespaces and data. Recheck active bindings, cron, health, replay and sequence progress afterward. If Cloudflare has aged out the version, build the checkpoint in a separate checkout and deploy to the existing app with the same bindings. Review separately any approved credential binding changes that took place after the recovery version. [Cloudflare rollback behavior and retention](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Operation

- App deployment uses `npm run deploy:app` with the existing Wrangler session and `CLOUDFLARE_ACCOUNT_ID`. Production signing secrets are stored as Worker bindings.
- Wicket alerts require `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` on the same Worker. Keep the private value in the secret binding. Key rotation requires devices to create new subscriptions.
- Use `npm run check`, `node --test tests/unit/*.test.mjs` and `npm run build:app` for local verification. Use the manual Application production acceptance workflow to reproduce the real 50-client run.
- Monitor [public health](https://krikbuzz-live.swa-starz20.workers.dev/api/health) and check sequence progress at `/api/matches/demo`. The commentary endpoint reports processing progress and observed model usage.
- The old feasibility Worker must stay archived during app operation so the account has only one production simulation charge stream. Its earlier measurements remain in [the test report](TEST_REPORT.md).

## Submission state

The 26 December release verified genuine closed-tab wicket alerts in regular Chrome. The owner received one alert for production delivery 55,767. Local tests covered opt-out, duplicate prevention and offline scorecard reload. The [hosted production acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51966850294) received all 600 live messages and 30 ordered replay messages, with no gaps or duplicates and a 118 ms maximum. The [test report](TEST_REPORT.md) also records the slower Windows-host latency run and the Free-tier resource sample. Owner submission is the remaining release step.

The demo allows four wicket alert devices, with up to two per fan. The minute cron and provider availability affect alert timing. Enrollment expires after 30 days unless renewed. Chrome is the verified delivery client.

The January availability window is still in the future, and the authentic Git chronology does not span five calendar days. Voice interaction was verified with simulated speech events. Native microphone recognition and distributed fan-out remain unverified. See [assessment matrix](REQUIREMENTS.md) and [walkthrough](../ARCHITECTURE.md#walkthrough).

Production administrator access was tested once under explicit owner authorization. The generated password was discarded. To provision an operator later, obtain explicit authorization, derive a new salted hash with `hashPassword` using secure local input, and update the relevant Worker secret bindings through Wrangler with standard input. Keep the JWT signing binding unchanged. Verify the account, fan/anonymous denial, and current version afterward. Never paste credentials into chat or record them in the repository.

**Project description**

```text
Krikbuzz Live is a mobile-first match centre for an always-running fictional T20 match.
Follow live scoring and ordered ball replay, predict overs, and chat with fans.
Read AI commentary and ask grounded questions about the recorded match.
```
