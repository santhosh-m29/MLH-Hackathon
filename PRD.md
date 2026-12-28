# AR BuildVision: PRD (4-hour demo, web only)

## 1. Goal
Upload a floor plan, generate a 3D outline and view it in AR on the site, all in one web app.

## 2. Problem
2D blueprints make it hard to picture a building's size, height and position on real ground.

## 3. Demo flow
1. User signs in.
2. User uploads a floor plan image.
3. The server sends it to Gemini and gets the layout as JSON.
4. The image and JSON are saved to the user's account.
5. User checks the 2D preview and opens AR on the phone.
6. User taps two ground points to align the outline.
7. User toggles floors.

## 4. Scope
**In:** sign in, image upload, saved blueprints, Gemini extraction, 2D preview, 3D outline, hit testing, two-tap alignment, floor toggle.

**Out:** Unity, APK, iPhone AR, wall editing, occlusion, progress detection, doors and windows, realistic rendering, BIM.

## 5. Requirements
| ID | Requirement | Done when |
|---|---|---|
| R1 | Sign in | A user sees only their own blueprints |
| R2 | Upload a plan (PNG/JPG, max 4 MB) | The image is saved to the account |
| R3 | Extract with Gemini | Valid JSON matching section 6 |
| R4 | Preview | Walls and warnings are shown in 2D |
| R5 | Build the outline | Walls and floors match the JSON dimensions |
| R6 | Place in AR | Tap 1 sets the plan's (0,0); tap 2 sets the direction of its x-axis |
| R7 | Toggle floors | Each floor can be shown or hidden |

## 6. Data format
Units are metres. Origin is the bottom-left outer corner, x right, y up.

```json
{
  "floorHeight": 3.0,
  "floors": 3,
  "walls": [{"start": [0, 0], "end": [9.1, 0], "thickness": 0.23}],
  "warnings": []
}
```
Defaults if the plan does not say: floor height 3.0, floors 1.

## 7. Tech
Next.js (App Router), React, TypeScript, Tailwind, Supabase (Auth, Database, Storage), Gemini API, three.js, WebXR, Vercel.

## 8. Platform
AR needs Chrome on an ARCore-supported Android phone, over HTTPS. Sign in, upload and preview work in ordinary browsers.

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
| Gemini fails or misreads | Load the sample plan |
| Two-tap alignment fails | Tap to place, rotate with a slider |
| Phone does not support WebXR AR | Use another Android phone; show a 3D view |
| No site access | Small room plan on an open floor |
| Short on time | Drop sign in and history; keep upload to AR |

## 11. Security
The Gemini key stays on the server. Row Level Security limits each user to their own data. No secrets in Git.

## 12. Success
A plan uploaded to the app appears in AR on the phone, and a demo video is recorded.