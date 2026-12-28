# Contributing

## Branch rules
- Frontend changes come only from `UI`.
- Backend changes come only from `Backend`.
- AR and blueprint extraction changes go on `main`.
- Need a change in someone else's area? Ask the owner; don't edit it.
- Branch names are case-sensitive.

## Daily flow (Hisham and Narendran)
```bash
git checkout <your-branch>
git pull origin main      # get the latest main
# work, then commit
git push origin <your-branch>
```
Open a pull request into `main`. Santa checks the build and merges.

## Before merging
- `npm run build` passes.
- Only your own files changed (`git diff --name-only origin/main...`).
- No `.env.local` or keys staged.
- Docs updated if a contract changed.

## Shared files
`src/types/plan.ts`, `package.json` and the docs affect everyone. Announce changes before making them.
