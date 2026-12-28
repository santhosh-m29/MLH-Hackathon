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
