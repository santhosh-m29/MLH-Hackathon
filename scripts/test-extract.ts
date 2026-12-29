import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { extractPlan } from "../src/lib/gemini";

async function loadEnvFile(filename: string) {
  try {
    const content = await readFile(path.resolve(process.cwd(), filename), "utf-8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIndex = line.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      let value = line.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = value;
      }
    }
  } catch {
    // Env file is optional
  }
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  throw new Error(`Unsupported image extension "${ext}". Use PNG, JPG, or WEBP.`);
}

async function main() {
  const imageArg = process.argv[2];
  if (!imageArg) {
    console.error("Usage: npx tsx scripts/test-extract.ts <path-to-floorplan-image>");
    process.exit(1);
  }

  await loadEnvFile(".env.local");
  await loadEnvFile(".env");

  const resolvedPath = path.resolve(process.cwd(), imageArg);
  const mimeType = getMimeType(resolvedPath);
  const imageBuffer = await readFile(resolvedPath);
  const imageBase64 = imageBuffer.toString("base64");

  console.log(`Extracting floor plan from ${path.basename(resolvedPath)}...`);
  const plan = await extractPlan(imageBase64, mimeType);

  const outPath = path.resolve(process.cwd(), "public", "test_plan.json");
  await writeFile(outPath, JSON.stringify(plan, null, 2) + "\n", "utf-8");

  console.log(`Saved validated plan to public/test_plan.json`);
  console.log(
    `Summary: ${plan.walls.length} walls, ${plan.openings.length} openings, ${plan.rooms.length} rooms, ${plan.floors} floor(s) @ ${plan.floorHeight} m`
  );
  if (plan.warnings.length > 0) {
    console.log("Warnings:");
    for (const warning of plan.warnings) {
      console.log(`  - ${warning}`);
    }
  }
  console.log("Open /ar/test in the browser to view it.");
}

main().catch((err) => {
  if (err instanceof Error) {
    console.error(err.message);
    const cause = (err as { cause?: unknown }).cause;
    if (cause instanceof Error) {
      const code = (cause as { code?: string }).code;
      console.error(`Cause${code ? ` (${code})` : ""}: ${cause.message}`);
    }
  } else {
    console.error(String(err));
  }
  process.exit(1);
});
