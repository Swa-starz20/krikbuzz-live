# Handoff

Phase 0 is deployed to [the public feasibility origin](https://krikbuzz-live-feasibility.swa-starz20.workers.dev/api/health) under the verified Workers Free account. The first WSS run recovered every delivery and exceeded the latency threshold. The application and assessment submission are pending.

1. Use the established Wrangler profile and the project's account ID through `CLOUDFLARE_ACCOUNT_ID`. Keep the generated diagnostic secret in ignored local storage and the Worker secret binding.
2. Run `npm run probe -- https://krikbuzz-live-feasibility.swa-starz20.workers.dev 50 12` or dispatch `production-probe.yml` for independent hosted measurements.
3. Record idle soak, clock and client conditions, reconnect counts, latency, AI quality and available quota counters in [the test report](TEST_REPORT.md) and [progress](PROGRESS.md).
4. Resolve quota or runtime failures before expanding off the provisional architecture. Continue with durable data models and authentication when the gate permits.
5. Keep the verified checkpoints on [the public repository](https://github.com/Swa-starz20/krikbuzz-live) and record the CI outcome for the release commit.
