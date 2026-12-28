import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  analyzeSiteProgress,
  type ProgressImageInput,
} from "@/lib/progress/analyzeProgress";
import { buildProgressReport } from "@/lib/progress/rules";
import type { PlanSummaryForProgress } from "@/types/progress";

export const runtime = "nodejs";

const MAX_FRAMES = 3;
const MAX_SINGLE_BASE64_LENGTH = 6 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in to run Site Progress Analysis." },
      { status: 401 }
    );
  }

  let body: {
    images?: { base64?: string; mimeType?: string }[];
    planSummary?: PlanSummaryForProgress;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const rawImages = Array.isArray(body.images) ? body.images.slice(0, MAX_FRAMES) : [];
  const images: ProgressImageInput[] = [];

  for (const item of rawImages) {
    const base64 = typeof item?.base64 === "string" ? item.base64.trim() : "";
    const mimeType =
      typeof item?.mimeType === "string" ? item.mimeType.trim().toLowerCase() : "";
    if (
      base64 &&
      base64.length <= MAX_SINGLE_BASE64_LENGTH &&
      ALLOWED_MIME.has(mimeType)
    ) {
      images.push({ base64, mimeType });
    }
  }

  if (images.length === 0) {
    return NextResponse.json(
      { error: "No valid AR camera frames were captured." },
      { status: 400 }
    );
  }

  try {
    // Frames are analysed in memory only and never stored.
    const analysis = await analyzeSiteProgress(images, body.planSummary);
    const report = buildProgressReport(analysis, "not_sure", null);
    return NextResponse.json({ report }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Site progress analysis failed.",
      },
      { status: 502 }
    );
  }
}
