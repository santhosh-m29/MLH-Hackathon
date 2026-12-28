"use client";

import { useRef, useState, type FormEvent } from "react";
import type { BlueprintRecord, FloorPlan } from "@/types/plan";

const MAX_FILE_SIZE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);

interface UploadFormProps {
  onUploaded?: (blueprint: BlueprintRecord) => void;
  onLoadSample?: (plan: FloorPlan) => void;
}

interface UploadApiResponse {
  id?: string;
  plan?: FloorPlan;
  blueprint?: BlueprintRecord;
  error?: string;
  code?: string;
}

export default function UploadForm({
  onUploaded,
  onLoadSample,
}: UploadFormProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offerSampleFallback, setOfferSampleFallback] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  function validateSelectedFile(file: File): string | null {
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return "Only PNG and JPEG images are supported.";
    }
    if (file.size === 0) {
      return "Selected file is empty.";
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return "File is larger than the 4 MB limit.";
    }
    return null;
  }

  function handleFileChange(file: File | null) {
    setError(null);
    setStatusMessage(null);
    setOfferSampleFallback(false);

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const validationError = validateSelectedFile(file);
    if (validationError) {
      setSelectedFile(null);
      setError(validationError);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setSelectedFile(file);
  }

  async function handleLoadSample() {
    setError(null);
    setStatusMessage(null);
    setIsLoadingSample(true);
    try {
      const response = await fetch("/sample_plan.json", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Could not load the sample plan.");
      }
      const plan = (await response.json()) as FloorPlan;
      onLoadSample?.(plan);
      setStatusMessage("Loaded sample plan for preview.");
      setOfferSampleFallback(false);
    } catch {
      setError("Failed to load sample plan.");
    } finally {
      setIsLoadingSample(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);
    setOfferSampleFallback(false);

    if (!selectedFile) {
      setError("Choose a PNG or JPEG floor plan image first.");
      return;
    }

    const validationError = validateSelectedFile(selectedFile);
    if (validationError) {
      setError(validationError);
      return;
    }

    const formData = new FormData();
    formData.append("file", selectedFile);
    if (name.trim().length > 0) {
      formData.append("name", name.trim());
    }

    setIsUploading(true);
    try {
      const response = await fetch("/api/blueprints", {
        method: "POST",
        body: formData,
      });

      let payload: UploadApiResponse = {};
      try {
        payload = (await response.json()) as UploadApiResponse;
      } catch {
        payload = {};
      }

      if (!response.ok) {
        const message =
          payload.error ?? `Upload failed with status ${response.status}.`;
        setError(message);

        const isGeminiOrExtractionFailure =
          response.status === 429 ||
          response.status === 502 ||
          response.status === 504 ||
          response.status === 500 ||
          payload.code === "MISSING_API_KEY" ||
          payload.code === "TIMEOUT" ||
          payload.code === "RATE_LIMIT" ||
          payload.code === "INVALID_JSON" ||
          payload.code === "INVALID_PLAN" ||
          payload.code === "EXTRACTION_FAILED" ||
          payload.code === "API_ERROR";

        if (isGeminiOrExtractionFailure) {
          setOfferSampleFallback(true);
        }
        return;
      }

      if (payload.blueprint) {
        onUploaded?.(payload.blueprint);
        const wallCount = payload.blueprint.plan_json.walls.length;
        setStatusMessage(
          wallCount > 0
            ? `Saved "${payload.blueprint.name}" with ${wallCount} wall segment(s).`
            : `Saved "${payload.blueprint.name}", but no walls were extracted. Check the warnings below.`
        );
      } else {
        setStatusMessage("Floor plan uploaded and extracted.");
      }

      setName("");
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch {
      setError("Network error while uploading the floor plan. Please try again.");
      setOfferSampleFallback(true);
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="rounded-lg border border-neutral-300 p-4">
      <h2 className="text-lg font-semibold">Upload Floor Plan</h2>
      <p className="mt-1 text-sm text-neutral-600">
        PNG or JPEG, max 4 MB. Gemini extracts wall geometry in metres.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Blueprint name (optional)</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Ground floor plan"
            maxLength={120}
            disabled={isUploading}
            className="rounded border border-neutral-300 px-3 py-2 text-sm disabled:opacity-60"
          />
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Floor plan image</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg"
            disabled={isUploading}
            onChange={(event) =>
              handleFileChange(event.target.files?.[0] ?? null)
            }
            className="rounded border border-neutral-300 px-3 py-2 text-sm disabled:opacity-60"
          />
        </label>

        {selectedFile ? (
          <p className="text-xs text-neutral-600">
            Selected: {selectedFile.name} (
            {(selectedFile.size / 1024 / 1024).toFixed(2)} MB)
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isUploading || !selectedFile}
            className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isUploading ? "Extracting layout..." : "Upload & Extract"}
          </button>

          {offerSampleFallback ? (
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={isLoadingSample || isUploading}
              className="rounded border border-neutral-400 px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              {isLoadingSample ? "Loading sample..." : "Load sample plan"}
            </button>
          ) : null}
        </div>
      </form>

      {isUploading ? (
        <p className="mt-3 text-sm text-neutral-700" role="status">
          Uploading image and extracting walls with Gemini. This may take a moment...
        </p>
      ) : null}

      {error ? (
        <div
          className="mt-3 rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800"
          role="alert"
        >
          <p>{error}</p>
          {offerSampleFallback ? (
            <p className="mt-1 text-xs text-red-700">
              You can use &ldquo;Load sample plan&rdquo; above to continue previewing.
            </p>
          ) : null}
        </div>
      ) : null}

      {statusMessage ? (
        <p
          className="mt-3 rounded border border-neutral-300 bg-neutral-50 p-3 text-sm text-neutral-800"
          role="status"
        >
          {statusMessage}
        </p>
      ) : null}
    </section>
  );
}
