"use client";

import { useEffect, useRef, useState } from "react";
import type { BlueprintRecord, FloorPlan } from "@/types/plan";

interface UploadFormProps {
  onCreated?: (id: string) => void;
  demoMode?: boolean;
  onDemoCreated?: (record: BlueprintRecord) => void;
}

const MAX_BYTES = 4 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/jpg"];

function formatBytes(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function makeDemoPlan(): FloorPlan {
  return {
    floorHeight: 3,
    floors: 1,
    walls: [
      { start: [0, 0], end: [9, 0], thickness: 0.23 },
      { start: [9, 0], end: [9, 6], thickness: 0.23 },
      { start: [9, 6], end: [0, 6], thickness: 0.23 },
      { start: [0, 6], end: [0, 0], thickness: 0.23 },
      { start: [3.5, 0], end: [3.5, 3.5], thickness: 0.15 },
      { start: [3.5, 3.5], end: [0, 3.5], thickness: 0.15 },
      { start: [6, 3.5], end: [9, 3.5], thickness: 0.15 },
      { start: [6, 3.5], end: [6, 6], thickness: 0.15 },
    ],
    warnings: ["Demo mode: this is a sample extracted layout (backend not connected)."],
  };
}

function makeDemoRecord(name: string, fileName: string): BlueprintRecord {
  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return {
    id,
    user_id: "demo-user",
    name,
    image_path: `demo/${fileName}`,
    plan_json: makeDemoPlan(),
    created_at: new Date().toISOString(),
  };
}

export default function UploadForm({ onCreated, demoMode = false, onDemoCreated }: UploadFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function setSelectedFile(next: File | null) {
    setError(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    if (!next) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }

    if (!ACCEPTED_TYPES.includes(next.type)) {
      setFile(null);
      setPreviewUrl(null);
      setError("Please choose a PNG or JPG image.");
      return;
    }

    if (next.size > MAX_BYTES) {
      setFile(null);
      setPreviewUrl(null);
      setError(`File is too large (${formatBytes(next.size)}). Maximum size is 4 MB.`);
      return;
    }

    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
    if (!name.trim()) {
      const base = next.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
      if (base) setName(base);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!file) {
      setError("Select a floor plan image to continue.");
      return;
    }
    if (!trimmedName) {
      setError("Enter a blueprint name.");
      return;
    }

    setLoading(true);
    try {
      if (demoMode) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        const record = makeDemoRecord(trimmedName, file.name);
        setName("");
        setSelectedFile(null);
        if (inputRef.current) inputRef.current.value = "";
        onDemoCreated?.(record);
        onCreated?.(record.id);
        return;
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("name", trimmedName);

      const res = await fetch("/api/blueprints", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json().catch(() => null)) as
        | { id?: string; error?: string; message?: string }
        | null;

      if (!res.ok) {
        throw new Error(data?.error || data?.message || "Upload failed. Please try again.");
      }

      if (!data?.id) {
        throw new Error("The server did not return a blueprint ID.");
      }

      setName("");
      setSelectedFile(null);
      if (inputRef.current) inputRef.current.value = "";
      onCreated?.(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="scroll-reveal rounded-none border border-[rgba(26,26,26,0.14)] bg-white/55 p-4 sm:p-5">
      <div className="mb-5 flex items-start justify-between gap-4 border-b border-[rgba(26,26,26,0.14)] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Input / Floor Plan</p>
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] text-[#0A0A0A]">Upload blueprint</h2>
        </div>
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] tabular-nums">Max 4 MB</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-2 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
            Plan image
          </label>
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setDragActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const dropped = e.dataTransfer.files?.[0] ?? null;
              setSelectedFile(dropped);
            }}
            className={[
              "relative rounded-none border border-dashed bg-[#F7F7F5] px-4 py-6 transition-all duration-200 sm:px-5 sm:py-7",
              dragActive ? "border-[#0A0A0A] bg-[#EFEFED]" : "border-[rgba(26,26,26,0.28)] hover:border-[rgba(26,26,26,0.5)]",
            ].join(" ")}
          >
            {/* corner marks */}
            <span aria-hidden="true" className="pointer-events-none absolute left-2 top-2 h-3 w-3 border-l border-t border-[rgba(26,26,26,0.35)]" />
            <span aria-hidden="true" className="pointer-events-none absolute right-2 top-2 h-3 w-3 border-r border-t border-[rgba(26,26,26,0.35)]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b border-l border-[rgba(26,26,26,0.35)]" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b border-r border-[rgba(26,26,26,0.35)]" />

            <input
              ref={inputRef}
              id="plan-file"
              type="file"
              accept="image/png,image/jpeg"
              className="sr-only"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            />

            <label htmlFor="plan-file" className="flex cursor-pointer flex-col items-center justify-center gap-3 text-center">
              <span className="inline-flex h-10 w-10 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-white/70 text-[#0A0A0A]">
                <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.2">
                  <path d="M12 16V4m0 0 4 4m-4-4-4 4" />
                  <path d="M4 16v3h16v-3" />
                </svg>
              </span>
              <span className="block">
                <span className="block text-sm font-medium text-[#0A0A0A]">
                  {file ? "Replace floor plan image" : "Drop floor plan image here"}
                </span>
                <span className="mt-1 block text-sm text-[#5A5A58]">or tap to browse</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
                PNG / JPG / <span className="tabular-nums">4 MB</span> max
              </span>
            </label>
          </div>

          {previewUrl && file ? (
            <div className="mt-3 border border-[rgba(26,26,26,0.14)] bg-white/70 p-2">
              <div className="flex items-center gap-3">
                <div className="h-16 w-16 shrink-0 overflow-hidden border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={previewUrl} alt="Selected floor plan preview" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-[#0A0A0A]">{file.name}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58] tabular-nums">
                    {formatBytes(file.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFile(null);
                    if (inputRef.current) inputRef.current.value = "";
                  }}
                  className="rounded-none border border-[rgba(26,26,26,0.14)] px-3 py-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03] hover:text-[#0A0A0A]"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="plan-name" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
            Blueprint name
          </label>
          <input
            id="plan-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Plot 14 — 2BHK Ground Floor"
            maxLength={80}
            className="w-full rounded-none border border-[rgba(26,26,26,0.2)] bg-white/70 px-3 py-3.5 text-sm text-[#0A0A0A] outline-none transition-all duration-200 placeholder:text-[#8A8A86] focus:border-[#0A0A0A] focus:ring-1 focus:ring-[#0A0A0A]"
          />
        </div>

        {error ? (
          <div className="border border-[#D8B4AE] bg-[#F9EFEE] px-3 py-3 text-sm leading-6 text-[#8E2F25]" role="alert">
            {error}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="inline-flex w-full items-center justify-center gap-3 rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <svg aria-hidden="true" className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
                <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="1.5" />
              </svg>
              {demoMode ? "Generating demo plan..." : "Gemini is reading your blueprint..."}
            </>
          ) : (
            demoMode ? "Generate Demo Plan" : "Generate 3D Plan"
          )}
        </button>

        <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#6A6A66]">
          {demoMode ? "Demo / Local preview only / No backend call" : "Output / Walls · Floors · Warnings · AR-ready"}
        </p>
      </form>
    </section>
  );
}
