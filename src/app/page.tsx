"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useScrollReveal } from "@/components/useScrollReveal";

const steps = [
  {
    index: "01",
    title: "Upload Plan",
    detail: "Drop a PNG or JPG floor plan. Add a name and submit in seconds.",
  },
  {
    index: "02",
    title: "Gemini Extracts 3D Layout",
    detail: "The server reads walls, scale, and levels into a clean plan model.",
  },
  {
    index: "03",
    title: "Align on Site in AR",
    detail: "Open on Android Chrome and place the outline on real ground with two taps.",
  },
];

const specs = ["PNG / JPG", "METRES", "ANDROID CHROME + WEBXR"];

export default function HomePage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useScrollReveal();

  useEffect(() => {
    let mounted = true;

    async function checkAuth() {
      if (
        !process.env.NEXT_PUBLIC_SUPABASE_URL ||
        !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
      ) {
        return;
      }

      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getUser();
        if (mounted && data.user) {
          setIsLoggedIn(true);
        }
      } catch {
        // ignore auth check errors on home page
      }
    }

    void checkAuth();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <main className="blueprint-grid min-h-screen bg-[#F7F7F5] text-[#0A0A0A] pb-24 sm:pb-0">
      <header className="border-b border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/90 backdrop-blur-[2px]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
<<<<<<< Updated upstream
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/favicon.png" alt="AR BuildVision" className="h-12 w-12 object-contain" />
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A]">AR BuildVision</span>
=======
            <span className="inline-flex h-8 w-8 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.2">
                <path d="M4 5h16M4 12h16M4 19h16M8 3v18M16 3v18" />
                <path d="M8 8h8v8H8z" strokeWidth="1.4" />
              </svg>
            </span>
            <span className="font-mono text-lg font-semibold uppercase tracking-[0.24em] text-[#0A0A0A] sm:text-xl">PURP</span>
>>>>>>> Stashed changes
          </Link>
          <nav className="hidden items-center gap-5 sm:flex">
            {!isLoggedIn ? (
              <Link href="/login" className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] transition-colors duration-200 hover:text-[#0A0A0A]">
                Login
              </Link>
            ) : null}
            <Link href="/dashboard" className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] transition-colors duration-200 hover:text-[#0A0A0A]">
              Plans
            </Link>
            <Link href="/ar/sample" className="inline-flex items-center justify-center rounded-none border border-[rgba(26,26,26,0.14)] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#0A0A0A] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03]">
              Sample AR
            </Link>
          </nav>
        </div>
      </header>

      <section className="flex min-h-[calc(100svh-4rem)] items-center border-b border-[rgba(26,26,26,0.14)]">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12 lg:py-16">
          <div className="scroll-reveal">
            <p className="mb-4 font-mono text-[10px] uppercase tracking-[0.16em] text-[#5A5A58]">
              Blueprint to on-site AR
            </p>
            <h1 className="max-w-4xl text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.045em] text-[#0A0A0A] sm:text-5xl lg:text-[3.25rem] xl:text-6xl">
              Upload a floor plan.
              <br />
              Walk through it in AR.
            </h1>
            <p className="mt-6 max-w-xl text-[15px] leading-7 text-[#3F3F3D] sm:text-base">
              PURP turns a 2D blueprint into a measured 3D outline you can place on real ground.
              Upload, verify the layout, then align it on site from your phone.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              {isLoggedIn ? (
                <Link
                  href="/dashboard"
                  className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto sm:min-w-[170px]"
                >
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto sm:min-w-[170px]"
                  >
                    Get Started
                  </Link>
                  <Link
                    href="/ar/sample"
                    className="inline-flex w-full items-center justify-center rounded-none border border-[rgba(26,26,26,0.14)] bg-transparent px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03] sm:w-auto sm:min-w-[170px]"
                  >
                    Open Sample in AR
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="scroll-reveal border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/80 p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-[rgba(26,26,26,0.14)] pb-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">System Spec</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] tabular-nums">v0.1 / Web</p>
            </div>
            <dl className="mt-4">
              {specs.map((spec, i) => (
                <div key={spec} className="flex items-baseline justify-between gap-4 border-b border-[rgba(26,26,26,0.1)] py-3 last:border-b-0">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">0{i + 1}</dt>
                  <dd className="text-right font-mono text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A]">{spec}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 border border-[rgba(26,26,26,0.14)] bg-white/60 p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">Live Plan Preview</p>
                <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.1em] text-[#5A5A58]">
                  <span className="hero-pulse-dot inline-block h-1.5 w-1.5 rounded-full bg-[#0A0A0A]" aria-hidden="true" />
                  <span className="tabular-nums">Scale 1:1</span>
                </span>
              </div>
              <svg aria-hidden="true" viewBox="0 0 320 160" className="hero-plan h-auto w-full" fill="none">
                <defs>
                  <pattern id="heroGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M 20 0 L 0 0 0 20" stroke="rgba(26,26,26,0.075)" strokeWidth="0.8" />
                  </pattern>
                  <linearGradient id="heroScanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgba(10,10,10,0)" />
                    <stop offset="50%" stopColor="rgba(10,10,10,0.045)" />
                    <stop offset="100%" stopColor="rgba(10,10,10,0)" />
                  </linearGradient>
                </defs>
                <rect x="0" y="0" width="320" height="160" fill="url(#heroGrid)" />
                <rect x="0.5" y="0.5" width="319" height="159" stroke="rgba(26,26,26,0.1)" />

                {/* Ambient scan sweep */}
                <rect className="hero-scan" x="0" y="0" width="320" height="28" fill="url(#heroScanGrad)" />

                {/* Origin (0,0) at bottom-left — every wall extends out from here */}
                <circle cx="42" cy="126" r="3" fill="none" stroke="rgba(26,26,26,0.45)" strokeWidth="0.8" />
                <circle cx="42" cy="126" r="1" fill="#0A0A0A" />

                {/* Outer walls and interior partitions, drawn sequentially from the origin */}
                <g stroke="#0A0A0A" strokeLinecap="square">
                  <path className="hero-wall hero-wall-1" d="M42 126H278" strokeWidth="2.2" />
                  <path className="hero-wall hero-wall-2" d="M278 126V34" strokeWidth="2.2" />
                  <path className="hero-wall hero-wall-3" d="M278 34H42" strokeWidth="2.2" />
                  <path className="hero-wall hero-wall-4" d="M42 34V126" strokeWidth="2.2" />
                  <path className="hero-wall hero-wall-5" d="M170 126V76" strokeWidth="1.5" />
                  <path className="hero-wall hero-wall-6" d="M170 62V34" strokeWidth="1.5" />
                  <path className="hero-wall hero-wall-7" d="M42 74H90" strokeWidth="1.5" />
                  <path className="hero-wall hero-wall-8" d="M104 74H170" strokeWidth="1.5" />
                </g>

                {/* Door leaves and swing arcs */}
                <g className="hero-fade hero-fade-1" stroke="rgba(26,26,26,0.45)" strokeWidth="0.9">
                  <path d="M90 74V88" />
                  <path d="M90 88A14 14 0 0 0 104 74" />
                  <path d="M170 62H184" />
                  <path d="M184 62A14 14 0 0 1 170 76" />
                </g>

                {/* Room labels */}
                <text className="hero-fade hero-fade-2" x="106" y="57" textAnchor="middle" fontSize="7" fill="#5A5A58" fontFamily="ui-monospace, SFMono-Regular, monospace" letterSpacing="0.5">LIVING</text>
                <text className="hero-fade hero-fade-2" x="106" y="103" textAnchor="middle" fontSize="7" fill="#5A5A58" fontFamily="ui-monospace, SFMono-Regular, monospace" letterSpacing="0.5">BEDROOM</text>
                <text className="hero-fade hero-fade-2" x="224" y="83" textAnchor="middle" fontSize="7" fill="#5A5A58" fontFamily="ui-monospace, SFMono-Regular, monospace" letterSpacing="0.5">KITCHEN</text>

                {/* Dimension lines */}
                <g className="hero-fade hero-fade-3" stroke="rgba(26,26,26,0.4)" strokeWidth="0.8">
                  <line x1="42" y1="142" x2="278" y2="142" />
                  <line x1="42" y1="138" x2="42" y2="146" />
                  <line x1="278" y1="138" x2="278" y2="146" />
                  <line x1="28" y1="34" x2="28" y2="126" />
                  <line x1="24" y1="34" x2="32" y2="34" />
                  <line x1="24" y1="126" x2="32" y2="126" />
                </g>
                <text className="hero-fade hero-fade-3" x="160" y="154" textAnchor="middle" fontSize="7.5" fill="#5A5A58" fontFamily="ui-monospace, SFMono-Regular, monospace">12.0 M</text>
                <text className="hero-fade hero-fade-3" x="18" y="82" textAnchor="middle" fontSize="7.5" fill="#5A5A58" fontFamily="ui-monospace, SFMono-Regular, monospace" transform="rotate(-90 18 82)">4.6 M</text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      <section>
        {steps.map((step, idx) => (
          <div
            key={step.index}
            className={[
              "scroll-reveal border-b border-[rgba(26,26,26,0.14)]",
              idx === 0 ? "border-t border-[rgba(26,26,26,0.14)]" : "",
            ].join(" ")}
          >
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3 px-4 py-8 sm:grid-cols-[120px_minmax(0,280px)_1fr] sm:items-start sm:gap-6 sm:px-6 sm:py-10">
              <p className="font-mono text-5xl font-semibold leading-none tracking-[-0.045em] text-[#0A0A0A] tabular-nums sm:text-7xl">
                {step.index}
              </p>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#0A0A0A] sm:pt-2 sm:text-2xl">
                {step.title}
              </h2>
              <p className="max-w-2xl text-sm leading-7 text-[#3F3F3D] sm:pt-3 sm:text-[15px]">
                {step.detail}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="scroll-reveal grid gap-6 border border-[rgba(26,26,26,0.14)] bg-white/45 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-8 sm:p-8">
          <div className="max-w-2xl">
            <p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Ready to place it on site</p>
            <h2 className="text-3xl font-semibold tracking-[-0.04em] text-[#0A0A0A] sm:text-4xl">
              See the outline on real ground.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-[#3F3F3D] sm:text-[15px]">
              Start with the sample plan, or sign in to upload your own blueprint.
            </p>
          </div>
          <div className="sm:justify-self-end">
            <Link
              href="/ar/sample"
              className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto sm:min-w-[190px]"
            >
              Open Sample AR
            </Link>
          </div>
        </div>
      </section>

      {/* Fixed bottom mobile navigation dock */}
      <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/95 backdrop-blur sm:hidden">
        <div className={`grid ${isLoggedIn ? "grid-cols-3" : "grid-cols-4"}`}>
          <Link href="/" className="flex min-h-[64px] flex-col items-center justify-center gap-1 border-r border-[rgba(26,26,26,0.14)] px-2 py-3 text-[#0A0A0A]">
            <span className="font-mono text-[9px] uppercase tracking-[0.1em]">Home</span>
            <span className="mt-0.5 h-px w-6 bg-[#0A0A0A]" />
          </Link>
          {!isLoggedIn ? (
            <Link href="/login" className="flex min-h-[64px] flex-col items-center justify-center gap-1 border-r border-[rgba(26,26,26,0.14)] px-2 py-3 text-[#5A5A58] transition-colors duration-200">
              <span className="font-mono text-[9px] uppercase tracking-[0.1em]">Login</span>
              <span className="mt-0.5 h-px w-6 bg-transparent" />
            </Link>
          ) : null}
          <Link href="/dashboard" className="flex min-h-[64px] flex-col items-center justify-center gap-1 border-r border-[rgba(26,26,26,0.14)] px-2 py-3 text-[#5A5A58] transition-colors duration-200">
            <span className="font-mono text-[9px] uppercase tracking-[0.1em]">Dashboard</span>
            <span className="mt-0.5 h-px w-6 bg-transparent" />
          </Link>
          <Link href="/ar/sample" className="flex min-h-[64px] flex-col items-center justify-center gap-1 px-2 py-3 text-[#5A5A58] transition-colors duration-200">
            <span className="font-mono text-[9px] uppercase tracking-[0.1em]">AR</span>
            <span className="mt-0.5 h-px w-6 bg-transparent" />
          </Link>
        </div>
      </nav>
    </main>
  );
}
