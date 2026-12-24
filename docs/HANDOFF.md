# Handoff

Phase 0 contains the feasibility Worker and the delivery/reconnect harness. The release is awaiting Cloudflare account authorization and production evidence. The application and assessment submission are pending.

1. Confirm OAuth sign-in and the Workers Free plan. Follow [the deployment commands](../README.md#deploy-the-feasibility-worker).
2. Run `npm run probe -- <public-https-origin> 50 8` and repeat with a longer soak. Configure the protected diagnostic secret and capture password and AI outcomes.
3. Record the production URL, timestamps, reconnect counts, cadence, latency, AI tokens and quota deltas in [the test report](TEST_REPORT.md) and [progress](PROGRESS.md).
4. Resolve quota or runtime failures before expanding off the provisional architecture. Continue with durable data models and authentication when the gate permits.
5. Keep the verified checkpoints on [the public repository](https://github.com/Swa-starz20/krikbuzz-live) and record the CI outcome for the release commit.
