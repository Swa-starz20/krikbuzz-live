# Krikbuzz Live

- This is a new assessment repository. Keep its Git history isolated from parent repositories.
- Read [the feasibility checkpoint](docs/PROGRESS.md) before adding modules. The production feasibility gate precedes substantial feature work.
- Keep the deployment at ₹0 and use true production evidence for public HTTPS, WSS, simulation, AI and quotas. Never upgrade plans or add billing.
- Preserve the exact assessment routes, monotonic delivery sequences and complete ordered replay. Persist deliveries before broadcasting and keep inference off that path.
- Keep secrets out of the repository. Use bindings for production secrets and ignored files for local values.
- Run the targeted checks before committing and update the progress, test report and handoff with measured results and the next task.
- Use `wrangler.app.toml` for the public application and preserve the assessment routes. Creating or changing production administrator bindings requires explicit owner authorization. The owner authorized a dedicated production verification account on 25 December.
- Keep the redundant Phase 0 Worker archived with `wrangler.archive.toml` while the application demo is running. Its data and measurements are retained.
