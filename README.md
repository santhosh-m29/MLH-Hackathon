# AR BuildVision

A web app that shows a planned building on real land. Upload a 2D floor plan, Gemini reads the walls, and WebXR places a 3D outline on the site through an Android phone.

## Why
2D blueprints make it hard to picture a building's size, height and position.

## How it works
1. Sign in and upload a floor plan (PNG/JPG, max 4 MB).
2. The server sends it to Gemini, which returns wall coordinates as JSON.
3. The image and JSON are saved to your account in Supabase.
4. Check the 2D preview, then open AR.
5. Tap two ground points to align the outline, and toggle floors.

## Stack
Next.js (App Router), React, TypeScript, Tailwind, Supabase, Gemini API, three.js, WebXR, Vercel. No Unity and no APK.

## Setup
1. `git clone <repo-url>` and `cd` into it.
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill it in.
4. Run `supabase/schema.sql` in the Supabase SQL editor (once per project).
5. `npm run dev`

AR needs HTTPS and Chrome on an ARCore-supported Android phone. Test it on the Vercel deployment.

## Team
| Branch | Owner | Area |
|---|---|---|
| `Hisham` | Hisham | React frontend |
| `Narendran` | Narendran | Backend |
| `main` | Santa | Blueprint to AR, integration |

## Docs
- [prd.md](prd.md): scope and requirements
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): design and contracts
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md): branches and ownership
- [AGENTS.md](AGENTS.md): rules for AI agents

These docs describe the planned design. Update them when the code differs.
