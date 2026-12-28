# AR BuildVision: PRD (4-hour demo, web only)

## 1. Goal
Upload a floor plan, generate a 3D outline (exterior and interior walls, real door/window gaps, rooms) and view it in AR on the site, all in one web app.

## 2. Problem
2D blueprints make it hard to picture a building's size, height, interior rooms and position on real ground.

## 3. Demo flow
1. User signs in.
2. User uploads a floor plan image.
3. The server sends it to Gemini and gets the layout as JSON.
4. The image and JSON are saved to the user's account.
5. User checks the 2D preview and opens AR on the phone.
6. User taps two ground points to align the outline.
7. User switches view modes (Full building, Single floor, Walk-in) and toggles floors, interior and labels.

## 4. Scope
**In:** sign in, image upload, saved blueprints, Gemini extraction (exterior/interior walls, doors, windows, rooms), 2D preview, 3D holographic outline with real door/window gaps, hit testing, two-tap alignment, view modes (Full building, Single floor, Walk-in), floor toggles, built-floors highlight, interior/labels toggles.

**Out:** Unity, APK, iPhone AR, wall editing, occlusion, progress detection, realistic rendering, textures, furniture, BIM.

## 5. Requirements
| ID | Requirement | Done when |
|---|---|---|
| R1 | Sign in | A user sees only their own blueprints |
| R2 | Upload a plan (PNG/JPG, max 4 MB) | The image is saved to the account |
| R3 | Extract with Gemini | Valid JSON matching section 6 |
| R4 | Preview | Walls and warnings are shown in 2D |
| R5 | Build the outline | Exterior/interior walls, real door/window gaps, slabs and labels match JSON dimensions at 1:1 scale |
| R6 | Place in AR | Tap 1 sets the plan's (0,0); tap 2 sets the direction of its +x-axis (>= 0.3 m apart) |
| R7 | View modes & toggles | Full building, Single floor, Walk-in (selected floor at ground level), floor toggles, built floors, interior and labels toggles |

## 6. Data format
Units are metres. Origin is the bottom-left outer corner, x right, y up. Wall start and end are on the wall centreline. One floor plan repeats on all floors.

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
Defaults (with a warning added whenever a default is used): floor height `3.0`, floors `1`, thickness `0.23` (exterior) / `0.115` (interior), door height `2.1` (sill `0`), window sill `0.9` and height `1.2`.

## 7. Tech
Next.js (App Router), React, TypeScript, Tailwind, Supabase (Auth, Database, Storage), Gemini API, three.js, WebXR, Vercel.

## 8. Platform
AR needs Chrome on an ARCore-supported Android phone, over HTTPS. Without AR support, `/ar/[id]` falls back to a rotatable 3D view. Sign in, upload and preview work in ordinary browsers.

## 9. Team and timeline
| Time | A: Backend | B: UI and 3D | C: AR |
|---|---|---|---|
| 0:00-0:30 | Supabase setup | Project structure | Deploy, open AR on phone |
| 0:30-1:30 | Auth, upload | JSON to walls | Hit test and reticle |
| 1:30-2:30 | Gemini route | Dashboard, preview | Two-tap alignment |
| 2:30-3:15 | Merge | Merge | Merge |
| 3:15-3:45 | Test and fix | Test and fix | Test and fix |
| 3:45-4:00 | Record demo | Record demo | Record demo |

## 10. Risks and fallbacks
| Risk | Fallback |
|---|---|
| Gemini fails or misreads | Load the sample plan (`/ar/sample`) |
| Two-tap alignment fails | Tap to place, rotate with a slider |
| Phone does not support WebXR AR | Use another Android phone; show rotatable 3D view |
| No site access | Small 6 m x 4 m room plan on an open floor |
| Short on time | Drop sign in and history; keep upload to AR |

## 11. Security
The Gemini key stays on the server. Row Level Security limits each user to their own data. No secrets in Git.

## 12. Success
The 6 m x 4 m sample measures accurately in AR, users can walk into both rooms through real door gaps, the build passes, and a demo video is recorded.
