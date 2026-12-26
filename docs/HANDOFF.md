# Handoff

The [public application](https://krikbuzz-live.swa-starz20.workers.dev/) runs on the verified Cloudflare Workers Free account. Application source `a96f1b21c642589da4a48b32c4bc83a430c41814` in the [public repository](https://github.com/Swa-starz20/krikbuzz-live) corresponds to Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b`. The [final production acceptance run](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51750717991) and [source CI](https://github.com/Swa-starz20/krikbuzz-live/actions/runs/51750553652) passed. The assessment has not been submitted.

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

The 26 December checkpoint left the production application at Worker `17beaa88-51ba-423f-9bd0-b598ead0ab5b` and preserved recovery commit `989df46`. Wicket push was deferred after managed-browser subscription registration failed and the five-hour allowance approached the checkpoint threshold. The documentation-only update did not change the application or its production acceptance evidence. Owner submission remains the only required manual action.

The required application functionality and exact-release acceptance are verified. Use the links above for assessment review and owner submission. The January availability window is still in the future, and the authentic Git chronology does not span five calendar days. Voice interaction was verified with simulated speech events. Native microphone recognition, wicket background push and distributed fan-out are outside the verified release. See [assessment matrix](REQUIREMENTS.md) and [walkthrough](../ARCHITECTURE.md#walkthrough).

Production administrator access was tested once under explicit owner authorization. The generated password was discarded. To provision an operator later, obtain explicit authorization, derive a new salted hash with `hashPassword` using secure local input, and update the relevant Worker secret bindings through Wrangler with standard input. Keep the JWT signing binding unchanged. Verify the account, fan/anonymous denial, and current version afterward. Never paste credentials into chat or record them in the repository.

**Project description**

```text
Krikbuzz Live is a mobile-first match centre for an always-running fictional T20 match.
Follow live scoring and ordered ball replay, predict overs, and chat with fans.
Read AI commentary and ask grounded questions about the recorded match.
```
