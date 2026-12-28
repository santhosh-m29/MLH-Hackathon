import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    { blueprints: [], message: "Blueprints GET stub" },
    { status: 200 }
  );
}

export async function POST() {
  return NextResponse.json(
    { message: "Blueprints POST stub — upload and Gemini extraction pending" },
    { status: 501 }
  );
}
