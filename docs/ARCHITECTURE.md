# Architecture

## Flow
Browser upload -> `POST /api/blueprints` -> Storage + Gemini -> validate -> database -> dashboard preview -> `/ar/[id]` -> WebXR

## Folder map
| Path | Purpose | Owner |
|---|---|---|
| `src/app/page.tsx`, `login`, `dashboard` | Pages | Hisham |
| `src/components/UploadForm.tsx`, `BlueprintList.tsx`, `PlanPreview.tsx` | UI | Hisham |
| `src/app/api/blueprints/` | API route | Narendran |
| `src/lib/supabase/` | Auth, database, storage | Narendran |
| `supabase/schema.sql` | Table and security rules | Narendran |
| `src/lib/gemini.ts`, `validatePlan.ts` | Blueprint extraction | Santa |
| `src/lib/ar/`, `src/components/ar/`, `src/app/ar/[id]/` | 3D and AR | Santa |
| `src/types/plan.ts`, `public/sample_plan.json` | Shared contract | Santa (tell everyone) |

## Plan JSON
```json
{"floorHeight":3.0,"floors":1,
 "walls":[{"start":[0,0],"end":[4,0],"thickness":0.23}],
 "warnings":[]}
```
- Units are metres. Origin is the bottom-left outer corner, x right, y up.
- Plan `(x, y)` maps to three.js `(x, 0, -y)`. Never rescale.
- Defaults: floor height 3.0, floors 1.
- Reject empty walls, zero-length walls and values over 200 m. Snap endpoints within 0.05 m.

## Contracts
- `extractPlan(imageBase64: string, mimeType: string): Promise<Plan>` returns a validated plan or throws a readable error.
- `POST /api/blueprints`: form fields `file` and `name`. Returns `{ id }` or `{ error }`.
- Table `blueprints`: `id uuid`, `user_id uuid`, `name text`, `image_path text`, `plan jsonb`, `created_at timestamptz`.
- Storage: private bucket `blueprints`, files under `<user_id>/`.
- `/ar/{id}` opens a saved plan. `/ar/sample` opens the sample plan.

## AR behaviour
Hit test finds the ground. Tap 1 sets plan (0,0), tap 2 sets the +x direction. Rotation is around the vertical axis only. Controls: floor toggles, rotation slider, Reset, Exit.

## Environment
| Variable | Visibility |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser |
| `GEMINI_API_KEY` | Server only |
| `GEMINI_MODEL` | Server only |

## Security
Row Level Security limits users to their own data. No secret or service_role key in client code. Never commit or log keys.

## Known limits
Android Chrome only for AR. Tracking can drift on large sites, so this is for visualisation, not surveying. Gemini can misread plans, so check the preview. No occlusion.
