# Contributing

## Development workflow

Every change ships against a GitHub issue with falsifiable acceptance criteria and a stated base branch (`staging`, unless the work is a hotfix to production; see [`docs/agents/issue-tracker.md`](docs/agents/issue-tracker.md)).

1. Branch from the issue: `bin/worktree issue <n>` (an issue-linked branch in its own worktree under `../demo-producer-site-worktrees/`, cut from the issue's base, which it records for `bin/ship`). To stay in your checkout instead: `gh issue develop <n> --base <base> --checkout`, then `git config branch.<branch>.shipBase <base>`; `bin/ship` refuses a branch with no recorded base
2. Build it test-first; keep commits focused, [conventionally prefixed](#commit-messages), with a `Refs #<n>` footer
3. Re-check every acceptance criterion against what you built
4. Review: `/mattpocock-skills:code-review` and `/security-review` (Claude Code), then `bin/ship --reviewed`
5. Write the PR body — **Summary** (a small visual: call tree, component tree or diff sketch), **Evidence** (before/after test run or screenshots), **Merge Danger** (one- or two-way door, blast radius); agents use the `/mattpocock-skills:pr` skill
6. `bin/ship --body-file <path>` — runs the [pre-PR checklist](#pre-pr-checklist), pushes, opens a draft PR with `Closes #<n>` above your body
7. Mark ready once CI is green; a human merges. `bin/worktree land <n>` removes the worktree once the PR closes

Agents: `/issue <n>` runs this whole flow — see `.claude/skills/issue/SKILL.md`.

## Dependency update sweep

`.github/workflows/deps-update-sweep.yml` runs every Monday at 9 AM UTC, and on demand from **Actions → Deps Update Sweep → Run workflow**. It is ported from `ledewire/api`'s gem update sweep, and `demo-buyer-site` runs the same one, so keep the two in step.

| Behaviour              | Detail                                                                                                                                                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scope**              | `npm update --package-lock-only` against `staging`: newer versions within the ranges already in `package.json`. `package.json` itself is never changed, so a major upgrade (or a `0.x` minor, such as a new `@ledewire/node`) stays a manual issue |
| **Lockfile unchanged** | The run succeeds and opens nothing                                                                                                                                                                                                                 |
| **Lockfile changed**   | Commits only `package-lock.json` and opens a PR against `staging`                                                                                                                                                                                  |
| **Branch**             | `automated/deps-update-sweep`, reset from `staging` and force-pushed each run, so at most one sweep PR is open and its diff is always current                                                                                                      |
| **PR body**            | A table of each direct dependency's old → new version, the transitive changes in a collapsed section, and `npm audit` output, so a reviewer can tell a security fix from routine freshness                                                         |
| **Merging**            | Never automatic. A human merges it into `staging` like any PR; it reaches production when `staging` is next merged into `main`                                                                                                                     |

The PR body is built by `bin/deps-sweep-report.ts`, tested in `bin/deps-sweep-report.test.ts`. The workflow itself can't be exercised from a pull request — `schedule` and `workflow_dispatch` only fire from the default branch — so the script is the part that is verifiable before merge.

`--package-lock-only` means the sweep never installs anything: no newly published package's install script runs on the runner. Even so, the write credential is minted only after the update and report steps, and the checkout persists no credentials. Keep that ordering if you edit the workflow.

Dependabot still opens grouped **GitHub Actions** updates against `staging` (`.github/dependabot.yml`). Dependabot _alerts_ are a repository setting and are unaffected by that file.

### One-time setup (human-only)

The sweep pushes and opens its PR as the org's `ledewire-gem-sweep` GitHub App, not `GITHUB_TOKEN`. That isn't optional: a PR opened with `GITHUB_TOKEN` triggers no `pull_request` runs, and with nothing auto-merging, CI is the whole review signal. Until both steps are done, the workflow is present but cannot run.

1. **Install the App on this repo.** GitHub → **ledewire** org settings → **GitHub Apps** → `ledewire-gem-sweep` → **Configure** → **Repository access** → add `demo-producer-site`. Its permissions (Contents and Pull requests, read and write) are already right.
2. **Give this repo the org secrets.** Org settings → **Secrets and variables → Actions**: `DEPS_SWEEP_APP_ID` (the App's ID) and `DEPS_SWEEP_APP_PRIVATE_KEY` (the full `.pem`, `BEGIN`/`END` lines included), each with repository access including `demo-producer-site`. They are shared with `demo-buyer-site` and `ledewire-js-sdk`; create them once.
3. **Verify:** run the workflow by hand. With dependencies current it opens nothing. Otherwise it opens a PR against `staging` that carries the `ci` check. If the check is missing, the App token isn't being used — recheck step 2.

## Pre-PR checklist

```bash
npm run typecheck       # no type errors
npm run lint            # no lint errors
npm run format:check    # no formatting drift (or run `npm run format` to fix)
npm run test:coverage   # all tests pass
npm run audit:security  # no high/critical vulnerabilities
```

These are the exact steps CI runs, on the Node version in `.nvmrc`, so a local green run means
CI will pass.

## Commit messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat:     new feature visible to the end user
fix:      bug fix
test:     adding or updating tests only
refactor: code change with no behaviour change
style:    formatting, whitespace (no logic change)
chore:    repo maintenance (deps, CI, tooling)
docs:     documentation only
```

## Testing conventions

`.github/copilot-instructions.md` § _Testing_ has the mock recipes (SDK client, session,
paginated lists, `next/navigation`). In short:

- **co-locate tests** — test files live next to the file they test (e.g. `route.test.ts` beside `route.ts`)
- **one test file per module** — avoid splitting a module's tests across multiple files
- **mock at the boundary** — mock `@/lib/ledewire` and `@/lib/session` in route tests; don't mock
  `@ledewire/node` internals unless testing the client adapter itself
- **`vi.mock` factory restriction** — Vitest hoists `vi.mock(...)` calls above variable
  declarations. Factories must not reference outer `const`/`let` variables. Configure mock return
  values in `beforeEach` via `vi.mocked(fn).mockResolvedValue(...)` instead
- **test environment** — `src/` tests run under jsdom; a test that needs plain Node (like the
  `bin/` script tests) starts with `// @vitest-environment node`

## Adding a new route handler

1. Create `src/app/api/<resource>/route.ts`
2. Check the session at the top and return `401` when there is no `accessToken` or `storeId` —
   never call `requireAuth()`, which redirects and only works in Server Components
3. Use `createMerchantClient()` to get an authenticated client
4. Follow the error-handling pattern from existing routes: `AuthError → 401`,
   `ForbiddenError → 403`, `LedewireError → err.statusCode`, unknown → `500`
5. Add a co-located `route.test.ts` covering: unauthenticated (401), missing fields (400),
   success (2xx), each error class, and unexpected error (500)

## Adding a new admin page

1. Create `src/app/(admin)/<page>/page.tsx`
2. Call `await requireAuth()` at the top — this handles token expiry
3. Fetch in the Server Component; put mutations in a co-located client component that calls the
   route handler
