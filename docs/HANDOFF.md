# Handoff

The [public application](https://krikbuzz-live.swa-starz20.workers.dev/) runs on Cloudflare Workers Free. Application source `dc3f286264293afc1fd6f2b7846d947cc6b28042` in the [public repository](https://github.com/Swa-starz20/krikbuzz-live) corresponds to Worker `2e390dcf-7d1d-4a6f-b3f0-815f7f0187d3`. The [source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003854574) passed. The owner handles assessment submission.

## Recovery checkpoint

The validated pre-refinement recovery pair is checkpoint `4e1a903` and Worker version `51cbb4cf-d153-4a19-93af-7daf1c8e05a0`. If a regression warrants rollback, select the same Cloudflare account and run:

```sh
npm exec -- wrangler rollback 51cbb4cf-d153-4a19-93af-7daf1c8e05a0 -c wrangler.app.toml
```

Keep the existing Durable Object namespaces and data. Recheck active bindings, cron, health, replay and sequence progress afterward. If Cloudflare has aged out the version, build the checkpoint in a separate checkout and deploy to the existing app with the same bindings. Review separately any approved credential binding changes that took place after the recovery version. [Cloudflare rollback behavior and retention](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Operation

- App deployment uses `npm run deploy:app` with the existing Wrangler session and `CLOUDFLARE_ACCOUNT_ID`. Production signing secrets are stored as Worker bindings.
- Wicket alerts require `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` on the same Worker. Keep the private value in the secret binding. Key rotation requires devices to create new subscriptions.
- Use `npm run check`, `node --test tests/unit/*.test.mjs` and `npm run build:app` for local verification. Use the manual Application production acceptance workflow to reproduce the real 50-client run.
- Monitor [public health](https://krikbuzz-live.swa-starz20.workers.dev/api/health) and check sequence progress at `/api/matches/demo`. The commentary endpoint reports processing progress and observed model usage.
- The old feasibility Worker must stay archived during app operation so the account has only one production simulation charge stream. Its earlier measurements remain in [the test report](TEST_REPORT.md).

## Submission state

The 27 December refinement polished the scoreboard, match feed, scorecard, navigation and alert controls. The 26 December recovery release established genuine closed-tab Chrome delivery for production wicket 55,767. The refinement verified the alert controls with browser fixtures and confirmed that production still offers opt-in. See the [test report](TEST_REPORT.md) for release-specific evidence.

The current Worker passed 50-client production acceptance with 600/600 live deliveries, 30/30 ordered replay deliveries and a 355 ms maximum. The release is validated for owner review. [Hosted acceptance](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/52003994760)

The demo allows four wicket alert devices, with up to two per fan. The minute cron and provider availability affect alert timing. Enrollment expires after 30 days unless renewed. Chrome is the verified delivery client.

The January availability window is still in the future, and the authentic Git chronology does not span five calendar days. Voice interaction was verified with simulated speech events. Native microphone recognition and distributed fan-out remain unverified. See [assessment matrix](REQUIREMENTS.md) and [walkthrough](../ARCHITECTURE.md#walkthrough).

Production administrator access was tested once under explicit owner authorization. The generated password was discarded. To provision an operator later, obtain explicit authorization, derive a new salted hash with `hashPassword` using secure local input, and update the relevant Worker secret bindings through Wrangler with standard input. Keep the JWT signing binding unchanged. Verify the account, fan/anonymous denial, and current version afterward. Never paste credentials into chat or record them in the repository.

**Project description**

```text
Krikbuzz Live is a mobile-first match centre for an always-running fictional T20 match.
Follow live scoring and ordered ball replay, predict overs, and chat with fans.
Read AI commentary and ask grounded questions about the recorded match.
```
