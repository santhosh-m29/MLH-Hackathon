import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { extractPlan } from "@/lib/gemini";
import { createClient } from "@/lib/supabase/server";
import { validatePlan } from "@/lib/validatePlan";

export const runtime = "nodejs";

const STORAGE_BUCKET = "blueprints";
const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);

type AllowedImageMime = "image/png" | "image/jpeg";

function detectImageMimeType(bytes: Buffer): AllowedImageMime | null {
  // PNG signature: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG signature: FF D8 FF
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  return null;
}

function deriveBlueprintName(rawName: FormDataEntryValue | null, fileName: string): string {
  if (typeof rawName === "string" && rawName.trim().length > 0) {
    return rawName.trim().slice(0, 120);
  }
  const withoutExt = fileName.replace(/\.(png|jpe?g)$/i, "").trim();
  return withoutExt.length > 0 ? withoutExt.slice(0, 120) : "Untitled floor plan";
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Please sign in to view your blueprints." },
      { status: 401 }
    );
  }

  const { data, error } = await supabase
    .from("blueprints")
    .select("id, user_id, name, image_path, plan_json, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Failed to load blueprints from the database." },
      { status: 500 }
    );
  }

  return NextResponse.json({ blueprints: data ?? [] }, { status: 200 });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Authentication required. Please sign in before uploading." },
      { status: 401 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Expected a multipart/form-data request." },
      { status: 400 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Could not parse uploaded form data." },
      { status: 400 }
    );
  }

  const fileEntries = formData.getAll("file");
  if (fileEntries.length !== 1) {
    return NextResponse.json(
      { error: "Upload exactly one PNG or JPEG image in the 'file' field." },
      { status: 400 }
    );
  }

  const entry = fileEntries[0];
  if (!(entry instanceof File)) {
    return NextResponse.json(
      { error: "Invalid file upload." },
      { status: 400 }
    );
  }

  if (entry.size === 0) {
    return NextResponse.json(
      { error: "The uploaded file is empty." },
      { status: 400 }
    );
  }

  if (entry.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 4 MB size limit." },
      { status: 413 }
    );
  }

  const declaredMime = entry.type.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(declaredMime)) {
    return NextResponse.json(
      { error: "Only PNG and JPEG images are allowed." },
      { status: 415 }
    );
  }

  const arrayBuffer = await entry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 4 MB size limit." },
      { status: 413 }
    );
  }

  const detectedMime = detectImageMimeType(buffer);
  if (!detectedMime || detectedMime !== declaredMime) {
    return NextResponse.json(
      { error: "File contents do not match a valid PNG or JPEG image." },
      { status: 415 }
    );
  }

  const name = deriveBlueprintName(formData.get("name"), entry.name);
  const imageBase64 = buffer.toString("base64");

  let extractedPlan;
  try {
    extractedPlan = await extractPlan(imageBase64, detectedMime);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Floor plan extraction failed. You can retry or load the sample plan.",
        code: "EXTRACTION_FAILED",
      },
      { status: 502 }
    );
  }

  const validation = validatePlan(extractedPlan);
  if (!validation.valid || !validation.plan) {
    return NextResponse.json(
      {
        error: `Extracted layout failed validation: ${validation.errors.join(" ")}`,
        code: "INVALID_PLAN",
      },
      { status: 502 }
    );
  }

  const validatedPlan = validation.plan;
  const extension = detectedMime === "image/png" ? "png" : "jpg";
  const imagePath = `${user.id}/${randomUUID()}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from(STORAGE_BUCKET)
    .upload(imagePath, buffer, {
      contentType: detectedMime,
      upsert: false,
    });

  if (uploadError) {
    return NextResponse.json(
      { error: "Failed to save the floor plan image to storage." },
      { status: 500 }
    );
  }

  const { data: blueprint, error: insertError } = await supabase
    .from("blueprints")
    .insert({
      user_id: user.id,
      name,
      image_path: imagePath,
      plan_json: validatedPlan,
    })
    .select("id, user_id, name, image_path, plan_json, created_at")
    .single();

  if (insertError || !blueprint) {
    // Clean up orphaned image if DB insert fails.
    await supabase.storage.from(STORAGE_BUCKET).remove([imagePath]);
    return NextResponse.json(
      { error: "Failed to save the extracted layout to your account." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      id: blueprint.id,
      plan: blueprint.plan_json,
      blueprint,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let body: {
    id?: string;
    arPlacement?: {
      lat?: number;
      lng?: number;
      headingDeg?: number;
      scale?: number;
      accuracy?: number;
      savedAt?: string;
    };
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const placement = body.arPlacement;
  if (
    !id ||
    !placement ||
    typeof placement.lat !== "number" ||
    !Number.isFinite(placement.lat) ||
    typeof placement.lng !== "number" ||
    !Number.isFinite(placement.lng) ||
    typeof placement.headingDeg !== "number" ||
    !Number.isFinite(placement.headingDeg)
  ) {
    return NextResponse.json(
      { error: "Valid blueprint id and GPS arPlacement are required." },
      { status: 400 }
    );
  }

  const { data: existing, error: fetchError } = await supabase
    .from("blueprints")
    .select("id, plan_json")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (fetchError || !existing) {
    return NextResponse.json(
      { error: "Blueprint not found." },
      { status: 404 }
    );
  }

  const nextPlan = {
    ...(typeof existing.plan_json === "object" && existing.plan_json !== null
      ? existing.plan_json
      : {}),
    arPlacement: {
      lat: placement.lat,
      lng: placement.lng,
      headingDeg: placement.headingDeg,
      scale:
        typeof placement.scale === "number" &&
        Number.isFinite(placement.scale) &&
        placement.scale > 0
          ? placement.scale
          : undefined,
      accuracy:
        typeof placement.accuracy === "number" &&
        Number.isFinite(placement.accuracy)
          ? placement.accuracy
          : undefined,
      savedAt: placement.savedAt ?? new Date().toISOString(),
    },
  };

  const { error: updateError } = await supabase
    .from("blueprints")
    .update({ plan_json: nextPlan })
    .eq("id", id)
    .eq("user_id", user.id);

  if (updateError) {
    return NextResponse.json(
      { error: "Failed to save AR GPS placement." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    { id, arPlacement: nextPlan.arPlacement },
    { status: 200 }
  );
}
