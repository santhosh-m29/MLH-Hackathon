# PURP — AR BuildVision

A web-only **Next.js + WebXR + Gemini AI** application that turns 2D architectural floor plans into 1:1 scale holographic 3D building models you can place, align, walk through, and inspect on real construction sites directly in Android Chrome—no Unity, no native app, and no APK required.

---

## Problem
2D blueprints make it difficult for builders, engineers, and homeowners to visualize actual room proportions, wall heights, door/window openings, and site alignment on real ground, as well as to track visible construction progress against engineering standards.

---

## Key Features

### 1. Blueprint Upload & 2-Pass AI Extraction (Gemini)
- Upload PNG or JPG floor plans (up to 4 MB) from the dashboard with magic-byte MIME verification on the server.
- **Pass 1 (Structured CAD Extraction)**: Uses `@google/genai` with a strict JSON `responseSchema`, `temperature: 0`, and reasoning (`thinkingConfig`) to extract exterior walls, interior walls, doors, archways, windows, ventilators, room names, and warnings in metres.
- **Pass 2 (Visual Proofreader)**: Automatically checks every wall endpoint for floating/disconnected walls. If any gaps exist, re-sends the blueprint image, draft JSON, and exact floating coordinates to Gemini for visual correction.
- **Pass 3 (Deterministic Geometric Validator)**: Snaps endpoints within `0.05 m`, snaps near T-junctions (`0.18 m`), extends remaining floating walls along their axis to meet intersecting walls, closes corner gaps, enforces `[0, 200 m]` bounds, and shifts or drops openings that collide with intersecting walls.

### 2. 2D CAD Preview & Saved Blueprints
- Authenticated user workspace backed by **Supabase Auth, PostgreSQL, and Storage** with strict **Row Level Security (RLS)** so each user accesses only their own blueprints and uploaded images.
- Interactive 2D SVG floor plan preview with metre grid, overall width/depth dimension lines, origin marker `(0, 0)`, and extraction warnings.

### 3. Seamless 3D Holographic Model (Three.js)
- **1 unit = 1 metre** (never rescaled automatically); plan `(x, y)` maps directly to Three.js `(x, 0, -y)`.
- **Real door and window cutouts** built via single-mesh `THREE.ShapeGeometry` per wall (with `THREE.Path` window holes and floor-level door contours)—no CSG library and zero internal seam lines.
- **Design language** centralized in `src/lib/ar/theme.ts`:
  - Exterior walls (`#378ADD`, `0.68` fill / `0.55` in Walk-in), solid perimeter edges
  - Interior walls (`#5DCAA5`, `0.62` fill), solid perimeter edges
  - Door frames (`#EF9F27`), Window frames (`#FFFFFF`) with `0.28` translucent panes
  - Floor slabs at each level (no roof)
  - Power-of-two world-space room labels (`0.34 m` pills) safe across mobile GPUs
- **Desktop / Non-AR Fallback**: Rotatable 3D preview (`OrbitControls`) auto-fitted to ~70% of the viewport with **Reset view** and **Zoom (`−` / `%` / `+`)** controls.

### 4. WebXR On-Site AR Placement & GPS Persistence
- Runs `immersive-ar` in Chrome on ARCore-supported Android devices over HTTPS (`local-floor` with `local` fallback, `hit-test`, `dom-overlay`, optional `camera-access`).
- **Adjust Before Placing**: Live 3D model appears on the ground plane; users can **Move** (tap-to-move or `← ↑ ↓ →` 0.25 m nudges), **Rotate** (`-180°` to `+180°` slider), and **Zoom/Scale** (`15%` to `250%`), then tap **Place**.
- **Rigid World Lock**: Once placed, `modelAnchor.matrixAutoUpdate` is frozen and hit-testing stops so the building stays locked to the real ground as you walk around or inside rooms.
- **GPS + Compass Auto-Load**: On placement, saves `arPlacement` (`lat`, `lng`, `headingDeg`, `scale`) into `blueprints.plan_json` via `PATCH /api/blueprints` so returning to the site auto-loads the model without re-placing. Tap **Reposition** anytime to adjust and re-save.
- **View Modes & Controls**: **Full building** / **Walk-in** (drops selected floor to ground level), **Floor** chips, **Interior** and **Labels** toggles, collapsible mobile bottom sheet with 44 px touch targets, safe-area padding, and `beforexrselect` guards.

### 5. Live AR Site Progress Analysis (Gemini + IS 456:2000)
- While in AR, silently buffers up to **3 raw physical camera frames** (without the virtual 3D model) via WebXR `camera-access` (`XRWebGLBinding.getCameraImage` blitted via WebGL shader into a standard RGBA FBO, resized to ≤ 1600 px, kept in memory only and never stored).
- Tapping the top-right **4-point gradient sparkle button** sends the 3 frames to `POST /api/progress` with zero user prompts.
- Gemini identifies strictly visible evidence (`stage`, `confidence`, `completed`, `inProgress`, `notVisible`, `evidence`, `safetyObservations`) and returns `"unclear"` for poor or unrelated photos—never inventing durations or guessing hidden work.
- **Deterministic Engineering Rules** (`src/lib/progress/rules.ts`) attach next activities, prerequisites, and **IS 456:2000** minimums (OPC, ≥ 15 °C, good curing: 7 days wet curing, 16–24 h vertical/beam side formwork, 3 days slab soffit, 7 days beam soffit, 7/14 days slab props, 14/21 days beam props; non-IS-456 waits shown as *"To be confirmed by engineer"*).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack), React 19, TypeScript 5 |
| Styling | Tailwind CSS 4 |
| 3D & AR | Three.js (`OrbitControls`, `ShapeGeometry`), WebXR Device API (`immersive-ar`, `hit-test`, `local-floor`, `dom-overlay`, `camera-access`) |
| AI | Google Gemini API (`@google/genai`) with structured `responseSchema` |
| Backend & Auth | Supabase (Auth, PostgreSQL, Storage, RLS, `@supabase/ssr`), Next.js Route Handlers & Proxy |
| Deployment | Vercel (HTTPS required for WebXR & Geolocation) |

---

## End-to-End Flow

```text
Sign in (/login)
  -> Upload floor plan PNG/JPG (/dashboard)
  -> POST /api/blueprints
       -> Magic-byte PNG/JPG + 4 MB check
       -> Gemini Pass 1 extraction + Pass 2 floating-wall proofreader
       -> Deterministic geometry validation & repair (validatePlan.ts)
       -> Save image to private Supabase Storage bucket "blueprints/<user_id>/"
       -> Save validated plan_json to PostgreSQL table "public.blueprints"
  -> Inspect 2D CAD preview (/dashboard)
  -> Open 3D / AR viewer (/ar/[id], /ar/sample, or /ar/test)
       -> Adjust Move / Rotate / Zoom -> Tap Place -> Save GPS via PATCH /api/blueprints
       -> Tap top-right sparkle button -> 3 WebXR camera frames -> POST /api/progress
       -> Gemini stage classification + IS 456:2000 report sheet
```

---

## Project Structure

```text
.
├── public/
│   ├── favicon.png                  # Brand logo & favicon
│   └── sample_plan.json             # Built-in 6 m × 4 m 2-floor sample plan (/ar/sample)
├── scripts/
│   └── test-extract.ts              # CLI tool: extract floor plan image -> public/test_plan.json (/ar/test)
├── supabase/
│   └── schema.sql                   # public.blueprints table, RLS policies, private storage bucket
├── docs/
│   ├── ARCHITECTURE.md              # System contracts and ownership
│   └── CONTRIBUTING.md              # Branch workflow and PR checklist
├── src/
│   ├── proxy.ts                     # Supabase session cookie refresh proxy
│   ├── types/
│   │   ├── plan.ts                  # Plan, Wall, Opening, Room, ARPlacement, BlueprintRecord
│   │   └── progress.ts              # ProgressStage, GeminiProgressAnalysis, ProgressReport
│   ├── lib/
│   │   ├── gemini.ts                # 2-pass Gemini floor plan extractor + proofreader
│   │   ├── validatePlan.ts          # Coordinate snapping, floating-wall repair, opening clearance
│   │   ├── ar/
│   │   │   ├── theme.ts             # Centralized colors, wall opacities, and label styling
│   │   │   ├── buildModel.ts        # Seamless ShapeGeometry walls, cutouts, slabs, view state
│   │   │   ├── labels.ts            # Power-of-two room name sprites
│   │   │   ├── alignTwoPoints.ts    # Two-point horizontal alignment math helper
│   │   │   └── captureCamera.ts     # WebXR camera-access GPU shader blit (<= 1600 px)
│   │   ├── progress/
│   │   │   ├── analyzeProgress.ts   # Multi-frame Gemini stage classifier
│   │   │   └── rules.ts             # Deterministic IS 456:2000 waiting periods & checks
│   │   └── supabase/
│   │       ├── client.ts            # Browser Supabase client
│   │       └── server.ts            # Server Supabase client
│   ├── components/
│   │   ├── UploadForm.tsx           # Drag-and-drop PNG/JPG upload form
│   │   ├── BlueprintList.tsx        # Saved user blueprints list
│   │   ├── PlanPreview.tsx          # 2D SVG CAD plan preview
│   │   ├── useScrollReveal.ts       # Scroll reveal animation hook
│   │   └── ar/
│   │       ├── ARScene.tsx          # Three.js 3D preview + WebXR AR session & GPS logic
│   │       ├── ARControls.tsx       # Bottom controls & mobile collapsible sheet
│   │       └── SiteProgressModal.tsx# Scrollable Site Progress Analysis report sheet
│   └── app/
│       ├── layout.tsx               # Root layout & metadata
│       ├── globals.css              # Global Tailwind & blueprint grid styles
│       ├── page.tsx                 # Landing page (auth-aware Dashboard CTA)
│       ├── login/page.tsx           # Sign in / Sign up page
│       ├── dashboard/page.tsx       # Upload, saved blueprints, and 2D preview
│       ├── ar/[id]/page.tsx         # 3D/AR viewer (/ar/sample, /ar/test, /ar/<uuid>)
│       ├── auth/callback/route.ts   # Supabase OAuth / email callback handler
│       └── api/
│           ├── blueprints/route.ts  # GET, POST (extract + store), PATCH (save GPS placement)
│           └── progress/route.ts    # POST (3-frame Site Progress Analysis)
├── PRD.md                           # Product requirements document
└── AGENTS.md                        # AI agent branch ownership rules
```

---

## Plan JSON Format

Units are metres. Origin `(0, 0)` is the bottom-left outer corner; `+x` right, `+y` up. Wall `start` and `end` lie on the wall centreline, and `offset` is measured from `start` to the near edge of the opening.

```json
{
  "floorHeight": 3.0,
  "floors": 2,
  "walls": [
    { "id": "w1", "type": "exterior", "start": [0, 0], "end": [6, 0], "thickness": 0.23 },
    { "id": "w5", "type": "interior", "start": [3.5, 0], "end": [3.5, 4], "thickness": 0.115 }
  ],
  "openings": [
    { "wallId": "w1", "type": "door", "offset": 1.2, "width": 1.0, "height": 2.1, "sill": 0 },
    { "wallId": "w1", "type": "window", "offset": 4.1, "width": 1.2, "height": 1.2, "sill": 0.9 }
  ],
  "rooms": [
    { "name": "Living Room", "center": [1.75, 2.0] }
  ],
  "warnings": [],
  "arPlacement": {
    "lat": 12.9715987,
    "lng": 77.5945627,
    "headingDeg": 42.5,
    "scale": 1.0,
    "savedAt": "2026-12-28T09:00:00.000Z"
  }
}
```

Defaults (with warnings logged when applied): `floorHeight: 3.0 m`, `floors: 1`, `thickness: 0.23 m` (exterior) / `0.115 m` (interior), door height `2.1 m` (`sill: 0`), window `sill: 0.9 m` and `height: 1.2 m`.

---

## API Routes

| Route | Method | Auth | Purpose |
|---|---|---|---|
| `/api/blueprints` | `GET` | Required | Lists the signed-in user's saved blueprints |
| `/api/blueprints` | `POST` | Required | Accepts `multipart/form-data` (`file`, `name`), runs Gemini extraction + validation, uploads image to Supabase Storage, saves row to `public.blueprints` |
| `/api/blueprints` | `PATCH` | Required | Saves `arPlacement` (GPS `lat`, `lng`, `headingDeg`, `scale`) into `plan_json` for a blueprint |
| `/api/progress` | `POST` | Required | Accepts up to 3 in-memory AR camera frames (`images[]`) + `planSummary`, returns Gemini stage classification + IS 456:2000 report (never stores photos) |
| `/auth/callback` | `GET` | Public | Exchanges Supabase auth code for a session cookie |

---

## Environment Variables

Copy `.env.example` to `.env.local` (or `.env`) and fill in:

| Variable | Scope | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser & Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser & Server | Supabase publishable / anon key |
| `GEMINI_API_KEY` | Server only | Google AI Studio Gemini API key (`AIza...`) |
| `GEMINI_MODEL` | Server only | Gemini model ID (e.g. `gemini-2.5-flash`) |

Never commit `.env` or `.env.local`.

---

## Local Setup & Commands

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure Supabase** (once per project):
   - Run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL Editor to create `public.blueprints`, RLS policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`), and the private `blueprints` storage bucket.
3. **Run the development server**:
   ```bash
   npm run dev
   ```
   - Home: `http://localhost:3000`
   - Dashboard: `http://localhost:3000/dashboard`
   - Sample 3D/AR plan: `http://localhost:3000/ar/sample`
4. **Test Gemini extraction from CLI**:
   ```bash
   npx tsx scripts/test-extract.ts path/to/floorplan.png
   ```
   Writes validated output to `public/test_plan.json`, viewable at `http://localhost:3000/ar/test`.
5. **Production build**:
   ```bash
   npm run build
   ```

---

## Platform, Security & Known Limits

- **AR Support**: Requires **HTTPS** and **Chrome on an ARCore-supported Android phone**. Desktop browsers and unsupported devices automatically fall back to the interactive 3D preview.
- **Security**: `GEMINI_API_KEY` is used strictly on the server; Supabase Row Level Security isolates every user's blueprints and storage objects; site progress frames are analysed in memory and never stored.
- **Engineering Disclaimer**: AR placement is for on-site visualization (not legal surveying), and Site Progress Analysis is an AI estimate from camera frames—always confirm with a qualified site engineer before starting or removing structural work.

---

## Team & Docs

| Branch | Owner | Area |
|---|---|---|
| `ui` | Hisham | Frontend pages & 2D preview UI |
| `naren` | Narendran | Supabase auth, database, storage & API routes |
| `main` | Santa | Gemini extraction, 3D/WebXR AR, Site Progress Analysis & integration |

- [PRD.md](PRD.md) — Scope and requirements
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — System design and contracts
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — Branch rules and workflow
- [AGENTS.md](AGENTS.md) — AI agent guidelines
