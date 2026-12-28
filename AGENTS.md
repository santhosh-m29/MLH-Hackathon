# Instructions for AI agents

Read `README.md`, `prd.md`, `docs/ARCHITECTURE.md` and `docs/CONTRIBUTING.md` first.

Then run `git branch --show-current` and edit only that area:

| Branch | You may edit |
|---|---|
| `Hisham` | Pages (home, login, dashboard) and non-AR components |
| `Narendran` | `src/app/api/`, `src/lib/supabase/`, `supabase/` |
| `main` | `src/lib/gemini.ts`, `src/lib/validatePlan.ts`, `src/lib/ar/`, `src/components/ar/`, `src/app/ar/`, shared types |

Rules:
- If a task needs a file outside your area, stop and say who owns it.
- Do not change a contract in `ARCHITECTURE.md` without approval.
- Web only: no Unity or APK.
- Check official docs for API shapes and model names.
- Never print or commit secrets.
- Do not switch branches, merge or push unless asked.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
