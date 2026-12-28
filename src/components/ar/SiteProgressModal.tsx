"use client";

import { useEffect, useRef } from "react";
import type { ProgressReport } from "@/types/progress";

interface SiteProgressModalProps {
  open: boolean;
  loading: boolean;
  loadingMessage?: string;
  error: string | null;
  report: ProgressReport | null;
  frameCount: number;
  onClose: () => void;
  onReanalyze: () => void;
}

export default function SiteProgressModal({
  open,
  loading,
  loadingMessage,
  error,
  report,
  frameCount,
  onClose,
  onReanalyze,
}: SiteProgressModalProps) {
  const sheetRef = useRef<HTMLDivElement>(null);

  // Prevent taps inside the report sheet from triggering WebXR select
  useEffect(() => {
    const el = sheetRef.current;
    if (!el || !open) return;
    const prevent = (e: Event) => e.preventDefault();
    el.addEventListener("beforexrselect", prevent);
    return () => el.removeEventListener("beforexrselect", prevent);
  }, [open]);

  if (!open) return null;

  const confidenceBadgeClass =
    report?.analysis.confidence === "high"
      ? "border-[#5DCAA5]/50 bg-[#5DCAA5]/15 text-[#5DCAA5]"
      : report?.analysis.confidence === "medium"
      ? "border-[#EF9F27]/50 bg-[#EF9F27]/15 text-[#EF9F27]"
      : "border-[#EAF2FB]/25 bg-white/5 text-[#EAF2FB]/80";

  return (
    <div
      ref={sheetRef}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-0 z-50 flex items-end justify-center bg-[#0B1420]/75 p-0 font-sans text-sm text-[#EAF2FB] backdrop-blur-sm md:items-center md:p-6"
    >
      <div
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#EAF2FB]/15 bg-[#132033] shadow-2xl md:rounded-2xl"
        style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#EAF2FB]/12 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[#EAF2FB]">
              Site progress analysis
            </h2>
            <p className="text-sm text-[#EAF2FB]/65">
              {loading
                ? loadingMessage || "Analysing live AR frames…"
                : report
                ? `Computed from ${frameCount} AR frame${frameCount === 1 ? "" : "s"}`
                : "Inspection report"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close site progress analysis"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#EAF2FB]/15 text-base text-[#EAF2FB] transition hover:bg-white/10"
          >
            ✕
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-4 py-12 text-center">
              <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#EAF2FB]/20 border-t-[#EF9F27]" />
              <div>
                <p className="text-base font-medium text-[#EAF2FB]">
                  {loadingMessage || "Analysing 3 AR screenshots…"}
                </p>
                <p className="mt-1 text-sm text-[#EAF2FB]/70">
                  Identifying visible stage and applying IS 456:2000 rules.
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="space-y-4 py-4">
              <div
                role="alert"
                className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-3 text-sm text-rose-200"
              >
                {error}
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onReanalyze}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#EF9F27] px-5 text-sm font-semibold text-[#0B1420]"
                >
                  Try again
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#EAF2FB]/20 px-5 text-sm font-medium text-[#EAF2FB]"
                >
                  Close
                </button>
              </div>
            </div>
          ) : report ? (
            <div className="space-y-5">
              {/* 1. Current stage and confidence */}
              <section className="rounded-2xl border border-[#EAF2FB]/12 bg-[#0B1420]/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-semibold text-[#EAF2FB]">
                    Current stage: {report.stageLabel}
                  </h3>
                  <span
                    className={`rounded-full border px-3 py-1 text-sm font-medium capitalize ${confidenceBadgeClass}`}
                  >
                    Confidence: {report.analysis.confidence}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[#EAF2FB]/85">
                  {report.summaryLine}
                </p>
                {report.analysis.evidence.length > 0 ? (
                  <ul className="mt-2.5 list-disc space-y-1 pl-5 text-sm text-[#EAF2FB]/75">
                    {report.analysis.evidence.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : null}
              </section>

              {/* 2. Completed work */}
              <section>
                <h3 className="font-semibold text-[#EAF2FB]">Completed work</h3>
                {report.analysis.completed.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#EAF2FB]/85">
                    {report.analysis.completed.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm text-[#EAF2FB]/65">
                    No completed work clearly visible in these frames.
                  </p>
                )}
              </section>

              {/* 3. In progress */}
              <section>
                <h3 className="font-semibold text-[#EAF2FB]">In progress</h3>
                {report.analysis.inProgress.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#EAF2FB]/85">
                    {report.analysis.inProgress.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm text-[#EAF2FB]/65">
                    No active work clearly visible in these frames.
                  </p>
                )}
              </section>

              {/* 4. Next activities, in order */}
              <section>
                <h3 className="font-semibold text-[#EAF2FB]">
                  Next activities, in order
                </h3>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-[#EAF2FB]/85">
                  {report.nextActivities.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ol>
              </section>

              {/* 5. Waiting periods and source */}
              {report.timings.length > 0 ? (
                <section>
                  <h3 className="font-semibold text-[#EAF2FB]">
                    Waiting periods and schedule guidance
                  </h3>
                  {report.cementNote ? (
                    <p className="mt-2 rounded-xl border border-[#EF9F27]/35 bg-[#EF9F27]/10 px-3.5 py-2.5 text-sm text-[#EF9F27]">
                      {report.cementNote}
                    </p>
                  ) : null}
                  <div className="mt-2.5 space-y-2.5">
                    {report.timings.map((t, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#EAF2FB]/12 bg-[#0B1420]/60 p-3.5"
                      >
                        <p className="font-medium text-[#EAF2FB]">
                          {t.activity}
                        </p>
                        <p className="mt-1 text-sm text-[#EAF2FB]/80">
                          Waiting period: {t.waitingPeriod}
                        </p>
                        <p className="mt-1 text-sm text-[#EAF2FB]/65">
                          Source: {t.source}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* 6. Checks before starting */}
              <section>
                <h3 className="font-semibold text-[#EAF2FB]">
                  Checks before starting
                </h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#EAF2FB]/85">
                  {report.checksBeforeStarting.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                  {report.analysis.safetyObservations.map((obs, idx) => (
                    <li key={`safety-${idx}`} className="text-[#EF9F27]">
                      Safety observation: {obs}
                    </li>
                  ))}
                </ul>
              </section>

              {/* 7. Not visible */}
              <section>
                <h3 className="font-semibold text-[#EAF2FB]">
                  Not visible in these frames
                </h3>
                {report.analysis.notVisible.length > 0 ? (
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[#EAF2FB]/75">
                    {report.analysis.notVisible.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-sm text-[#EAF2FB]/65">
                    Hidden structural elements, curing history, and concrete
                    strength cannot be verified from camera frames alone.
                  </p>
                )}
              </section>

              {/* 8. Re-analyse */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onReanalyze}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#EF9F27] px-5 text-sm font-semibold text-[#0B1420] shadow transition hover:brightness-105"
                >
                  Re-analyse
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-[#EAF2FB]/20 px-5 text-sm font-medium text-[#EAF2FB] hover:bg-white/10"
                >
                  Close
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Mandatory engineering disclaimer footer */}
        <div className="border-t border-[#EAF2FB]/12 bg-[#0B1420]/80 px-5 py-3 text-sm text-[#EAF2FB]/70">
          AI estimate from AR camera frames. Confirm with a qualified site
          engineer before starting or removing any structural work.
        </div>
      </div>
    </div>
  );
}
