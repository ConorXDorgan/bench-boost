---
description: Fix open feedback items from the backlog branch and open one PR for review
argument-hint: "[FB-<n> ...]"
---

Work the Bench Tool feedback backlog. Arguments: $ARGUMENTS. With item IDs (e.g. `FB-3 FB-7`), work only those; with none, work every open item.

Feedback items live on the **`backlog` branch** (an orphan branch that never deploys) in `backlog/items/FB-<n>.json`, with screenshots in `backlog/shots/`. Fixes go to a branch from `main` and a pull request that a person merges, because **merging to `main` deploys to production**.

## 1. Start clean

- `git fetch origin main backlog`. If there is no `origin/backlog`, report "No feedback yet" and stop.
- Check out the items in a separate worktree: `git worktree add -B backlog-work ../bench-backlog origin/backlog`.
- Start the fix branch from main: `git switch -c fb/<yyyy-mm-dd> origin/main`.
- `npm ci`, `npx prisma generate`, then run the checks below and note anything that already fails.

Checks (with placeholder env where no real one is set):

```
npx tsc --noEmit
npx eslint .
DATABASE_URL=postgresql://x:y@localhost:5432/z npx vitest run
DATABASE_URL=postgresql://x:y@localhost:5432/z AUTH_SECRET=x npm run build
```

## 2. Pick and triage

- Read every `../bench-backlog/backlog/items/FB-*.json`, keep `status: "open"`, sort by `rank` (then number).
- **Skip, and report, never edit or delete** an item when:
  - its note says it's parked or a large rebuild, or lists open questions;
  - it needs an owner-only decision (hosting, paid services, deleting data, anything irreversible);
  - it needs new secrets, accounts or infrastructure;
  - it's outside the repo.
- Decide everything else the way a sensible product engineer would, and record the decision in `resolution`.

## 3. Fix each item in its own commit

1. Read the note and open the screenshot (picked parts are outlined in pink). Use `targets[].selector`, `text`, `label` and `context` (`view` is the page path, `bu` the business unit filter, `resource` the open profile) to find the code. Selectors keep only ids and the app's `acn-*` classes, so lean on `text` and `label` too.
2. Fix it so it works on desktop and mobile layouts. Keep the house style: Tailwind with the `--acn-*` palette, plain copy, no new dependencies.
3. If an API changes, update its tests.
4. Check it: run the checks above. If a local Postgres `DATABASE_URL` is available, also run `npm run dev`, sign in, and drive the affected page with Playwright at **1440×1000** and **390×844**, failing on any console or page error; keep screenshots in a scratch folder, never committed. Without a database, say in the PR that the change wasn't checked in a browser.
5. Commit on the fix branch as `FB-<n>: <what changed>`, after checking `git status` for stray files.

If an item proves bigger or riskier than it looked, revert it, leave it open and report it as skipped.

## 4. Ship it (do not merge)

1. Merge `origin/main` into the fix branch, re-run the checks, push, and open a PR to `main`. The body has a section per fixed item (the note in short, what changed, how it was checked) and the skipped items with reasons.
2. **Do not merge the PR.** A person reviews and merges it, which deploys.
3. Mark the fixed items done on the backlog branch, in `../bench-backlog`:
   - `status: "done"`, a one-line `resolution` ending with the PR number, e.g. `Bigger tap targets on the size picker (PR #12)`;
   - `done_at` and `updated_at` set to the current UTC time (`YYYY-MM-DDTHH:MM:SSZ`);
   - every other field kept, 2-space JSON with a trailing newline;
   - then `npm run backlog:render -- ../bench-backlog/backlog`.
   - Commit as `Backlog: mark done FB-<n>, FB-<m>` and `git push origin HEAD:backlog`. If the push is rejected because the app added items meanwhile, `git pull --rebase origin backlog`, re-render, and push again.
   If the PR is later rejected, an admin can reopen the items from the Admin page.

## Hard rules

- Never force-push, never push to `main`, and never merge a PR.
- Never delete backlog items or screenshots.
- Never touch secrets, environment variables, deployment settings or production data.

## Report

The PR link, one line per fixed item, and the skipped items with reasons.
