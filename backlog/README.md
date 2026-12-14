# Feedback backlog

This folder lives on the `backlog` branch, which never deploys. The Bench Tool app writes to it when an admin presses Shift+F12, points at part of a page and writes a note.

- `items/FB-<n>.json`: one file per item. The ID comes from the file name. `status` is `open` or `done`; `rank` is the backlog order (lowest first).
- `shots/FB-<n>.jpg`: the screenshot, with the picked parts outlined in pink.
- `index.html`: a generated overview. Never edit it by hand; run `npm run backlog:render -- <folder>` from the app checkout.

## For coding agents

Run the `/backlog` command in the app repo. In short:

- Work open items in rank order.
- Use `targets[].selector`, `text`, `label` and `context` (view, business unit, the open profile) to find the code.
- Fixes go to a branch from `main` and a pull request that a person merges, because merging deploys.
- Mark an item done on this branch, with a one-line `resolution` naming the PR, then re-render `index.html`.
- Never delete items or screenshots.
