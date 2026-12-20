# 0003. Minimal CI

## Status

Accepted

## Date

2026-11-29

## Context

The repo had no CI: typecheck, lint, tests and build ran only when someone remembered to run them before merging, so a broken `master` was possible. The Node version was not pinned either (the README asked for Node 20+), so a local run and any future CI could disagree. This template is also copied into event forks, which need the same safety net without editing the workflow.

## Decision

One GitHub Actions workflow, `.github/workflows/ci.yml`, runs on every pull request and every push to `master`, in a single job on `ubuntu-latest`: `pnpm install --frozen-lockfile`, then `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build`. These are the same four commands as "Verify before shipping" in `AGENTS.md`, so CI checks exactly what a person is already told to check, and the root scripts fan out to every workspace with `pnpm -r`.

Node is pinned to 24 (an LTS line) in `.nvmrc`, which `actions/setup-node` reads through `node-version-file`, and the root `package.json` declares `"engines": { "node": ">=24" }`. Local runs (`nvm use`) and CI use the same runtime. pnpm comes from the `packageManager` field (`pnpm/action-setup` without a `version`), so the lockfile and the installer stay in step.

The workflow is generic: no package names, app paths or secrets. The build needs no Supabase variables, because without `NEXT_PUBLIC_SUPABASE_URL` the apps use the mock store. A fork copies the file unchanged.

## Alternatives considered

- **Node version matrix (e.g. 22 and 24)** — catches runtime differences, but the apps are deployed and run on one Node version, the tests rely on Node's built-in TypeScript type stripping, and a matrix doubles the CI time for a scenario nobody ships. Ruled out.
- **Cache the Next.js build (`.next/cache`) between runs** — speeds up `pnpm build`, but adds app-specific paths to the workflow (breaking the copy-as-is rule for forks) and cache invalidation to reason about, for a build that is already short. Ruled out; only the pnpm store is cached.
- **No CI, keep the manual checklist** — zero setup, but relies on memory and is how a broken `master` happens. Ruled out.

## Consequences

- Every PR shows whether the four checks pass; a red check blocks nothing until branch protection with required status checks is turned on (still a recommendation in `AGENTS.md`).
- Contributors need Node 24 locally; `.nvmrc` makes that one `nvm use`.
- Formatting (`pnpm format:check`) is not checked in CI. Revisit if formatting drift becomes a review cost.
- `engines` allows newer Node versions locally, but CI only proves Node 24. Revisit the pin before Node 24 reaches end of life.
