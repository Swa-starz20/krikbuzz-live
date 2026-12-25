# Handoff

The [public application](https://krikbuzz-live.swa-starz20.workers.dev/) runs on the verified Cloudflare Workers Free account. The [public repository](https://github.com/Swa-starz20/krikbuzz-live) contains the implementation checkpoints. The [final production acceptance run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51637905485) passed on Worker version `a1174a61-5eb1-40d3-8099-579ee4d533ef` with 50 clients and concurrent moderated chat and prediction traffic. The assessment has not been submitted.

## Recovery checkpoint

The validated recovery pair is source commit `29539682ff9be9f1c328a124166fbf32d3426ab2` and Worker version `a1174a61-5eb1-40d3-8099-579ee4d533ef`. If a regression warrants rollback, select the same Cloudflare account and run:

```sh
npm exec -- wrangler rollback a1174a61-5eb1-40d3-8099-579ee4d533ef -c wrangler.app.toml
```

Keep the existing Durable Object namespaces and data. Recheck active bindings, cron, health, replay and sequence progress afterward. If Cloudflare has aged out the version, build the checkpoint in a separate checkout and deploy to the existing app with the same bindings. Review separately any approved credential binding changes that took place after the recovery version. [Cloudflare rollback behavior and retention](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Operation

- App deployment uses `npm run deploy:app` with the existing Wrangler session and `CLOUDFLARE_ACCOUNT_ID`. Production signing secrets are stored as Worker bindings.
- Use `npm run check`, `node --test tests/unit/*.test.mjs` and `npm run build:app` for local verification. Use the manual Application production acceptance workflow to reproduce the real 50-client run.
- Monitor [public health](https://krikbuzz-live.swa-starz20.workers.dev/api/health) and check sequence progress at `/api/matches/demo`. The commentary endpoint reports processing progress and observed model usage.
- The old feasibility Worker must stay archived during app operation so the account has only one production simulation charge stream. Its earlier measurements remain in [the test report](TEST_REPORT.md).

## Submission state

Use the public application and repository links above after verifying their current availability. See [the assessment matrix](REQUIREMENTS.md) and [walkthrough](../ARCHITECTURE.md#walkthrough). The project owner chose not to provision the production administrator. Successful admin simulation is verified locally. The January availability window cannot be fully verified in advance. The new repository's actual history is preserved, so the original five-calendar-day commit criterion is unmet.

**Project description**

```text
Krikbuzz Live is a mobile-first match centre for an always-running fictional T20 match.
Follow live scoring and ordered ball replay, predict overs, and chat with fans.
Read AI commentary and ask grounded questions about the recorded match.
```
