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
| `scripts/test-extract.ts` | CLI extraction test script | Santa |

## Plan JSON
```json
{
  "floorHeight": 3.0,
  "floors": 1,
  "walls": [
    {"id": "w1", "type": "exterior", "start": [0, 0], "end": [4, 0], "thickness": 0.23}
  ],
  "openings": [
    {"wallId": "w1", "type": "door", "offset": 1.0, "width": 1.0, "height": 2.1, "sill": 0}
  ],
  "rooms": [
    {"name": "Bedroom", "center": [2, 1.5]}
  ],
  "warnings": []
}
```
- Units are metres. Origin is the bottom-left outer corner, x right, y up.
- Wall `start` and `end` are on the wall centreline. `type` is `"exterior"` or `"interior"`.
- Opening `type` is `"door"` or `"window"`. `offset` is distance from wall `start` to the near edge of the opening.
- One floor plan repeats on all floors.
- Plan `(x, y)` maps to three.js `(x, 0, -y)`. 1 unit = 1 m. Never rescale.
- Defaults (with warning when applied): `floorHeight` 3.0, `floors` 1, thickness 0.23 exterior / 0.115 interior, door height 2.1 (sill 0), window sill 0.9 and height 1.2.
- Validation: reject empty walls, zero-length walls, non-finite or negative values, and values over 200 m. Snap endpoints within 0.05 m. Drop (with a warning) any opening with no matching wall, exceeding wall length or floor height, or overlapping another opening.

## Contracts
- `extractPlan(imageBase64: string, mimeType: string): Promise<Plan>` returns a validated plan or throws a readable error.
- `POST /api/blueprints`: form fields `file` and `name`. Returns `{ id }` or `{ error }`.
- Table `blueprints`: `id uuid`, `user_id uuid`, `name text`, `image_path text`, `plan jsonb`, `created_at timestamptz`.
- Storage: private bucket `blueprints`, files under `<user_id>/`.
- `/ar/{id}` opens a saved plan (signed-in user only). `/ar/sample` opens `public/sample_plan.json`. `/ar/test` opens `public/test_plan.json`.

## AR behaviour
- WebXR `immersive-ar` with `hit-test` required, `dom-overlay` and `anchors` optional. Without AR support, renders a rotatable 3D view.
- Session starts from a "Start AR" tap after the plan loads.
- Hit test finds the ground with a `#EF9F27` reticle. Tap 1 sets plan `(0,0)`, tap 2 sets the `+x` direction (at least 0.3 m apart). Rotation is around the vertical axis only; the model stays level.
- View modes: Full building, Single floor, Walk-in (selected floor moved to ground level, exterior fill 0.08, banner "Floor N shown at ground level").
- Bottom controls (`beforexrselect` prevented): view mode, floor selector/toggles, floors already built, interior on/off, labels on/off, rotation slider, Reset, Exit.
- Holographic theme constants live in `src/lib/ar/theme.ts`. Openings are real gaps (split wall pieces, no CSG).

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
