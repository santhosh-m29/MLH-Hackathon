"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useScrollReveal } from "@/components/useScrollReveal";

const DEMO_KEY = "ar-buildvision-demo";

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

const specs = ["PNG / JPG", "METRES", "ANDROID CHROME + WEBXR", "2-TAP ALIGNMENT"];

export default function HomePage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  useScrollReveal();

  useEffect(() => {
    let mounted = true;

    async function checkAuth() {
      try {
        if (window.sessionStorage.getItem(DEMO_KEY) === "1") {
          if (mounted) setIsLoggedIn(true);
          return;
        }
      } catch {
        // ignore storage errors
      }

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
      <header className="border-b border-[rgba(26,26,26,0.14)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-3">
            <span className="inline-flex h-7 w-7 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                <path d="M4 5h16M4 12h16M4 19h16M8 3v18M16 3v18" />
                <path d="M8 8h8v8H8z" strokeWidth="1.4" />
              </svg>
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A]">AR BuildVision</span>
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
            <Link href="/ar/sample" className="rounded-none border border-[rgba(26,26,26,0.14)] px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[#0A0A0A] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03]">
              Sample AR
            </Link>
          </nav>
        </div>
      </header>

      <section className="border-b border-[rgba(26,26,26,0.14)]">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-end">
          <div className="scroll-reveal">
            <h1 className="max-w-4xl text-[2.6rem] font-semibold leading-[0.92] tracking-[-0.045em] text-[#0A0A0A] sm:text-6xl lg:text-7xl">
              Upload a floor plan.
              <br />
              Walk through it in AR.
            </h1>
            <p className="mt-6 max-w-xl text-[15px] leading-7 text-[#3F3F3D] sm:text-base">
              AR BuildVision turns a 2D blueprint into a measured 3D outline you can place on real ground.
              Upload, verify the layout, then align it on site from your phone.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {isLoggedIn ? (
                <Link
                  href="/dashboard"
                  className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto sm:py-4"
                >
                  Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto sm:py-4"
                  >
                    Get Started
                  </Link>
                  <Link
                    href="/ar/sample"
                    className="inline-flex w-full items-center justify-center rounded-none border border-[rgba(26,26,26,0.14)] bg-transparent px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] transition-all duration-200 hover:bg-[#0A0A0A]/[0.03] sm:w-auto sm:py-4"
                  >
                    Open Sample in AR
                  </Link>
                </>
              )}
            </div>
          </div>

          <div className="scroll-reveal border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/70 p-5 sm:p-6">
            <div className="flex items-center justify-between border-b border-[rgba(26,26,26,0.14)] pb-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">System Spec</p>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] tabular-nums">v0.1 / Web</p>
            </div>
            <dl className="mt-4 grid grid-cols-1 gap-0">
              {specs.map((spec, i) => (
                <div key={spec} className="flex items-baseline justify-between border-b border-[rgba(26,26,26,0.1)] py-3 last:border-b-0">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">0{i + 1}</dt>
                  <dd className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#0A0A0A]">{spec}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-6 border border-[rgba(26,26,26,0.14)] bg-white/50 p-4">
              <svg aria-hidden="true" viewBox="0 0 320 140" className="h-auto w-full" fill="none">
                <defs>
                  <pattern id="heroGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M 20 0 L 0 0 0 20" stroke="rgba(26,26,26,0.08)" strokeWidth="0.8" />
                  </pattern>
                </defs>
                <rect x="0" y="0" width="320" height="140" fill="url(#heroGrid)" />
                <rect x="40" y="28" width="240" height="84" stroke="rgba(26,26,26,0.22)" strokeWidth="1" />
                <path d="M40 28H160V70H280V112H40Z" stroke="#0A0A0A" strokeWidth="2.2" />
                <path d="M160 28V70M120 70V112" stroke="#0A0A0A" strokeWidth="1.4" />
                <path d="M40 122H280" stroke="rgba(26,26,26,0.35)" strokeWidth="0.8" />
                <path d="M40 118V126M280 118V126" stroke="rgba(26,26,26,0.35)" strokeWidth="0.8" />
                <text x="160" y="134" textAnchor="middle" fontSize="8" fill="#5A5A58" fontFamily="ui-monospace, SFMono-Regular, monospace">12.0 M</text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-[rgba(26,26,26,0.14)]">
        <div className="border-t border-[rgba(26,26,26,0.14)]">
          {steps.map((step) => (
            <div
              key={step.index}
              className="scroll-reveal border-b border-[rgba(26,26,26,0.14)]"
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
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="scroll-reveal grid gap-6 border border-[rgba(26,26,26,0.14)] bg-white/40 p-6 sm:grid-cols-[1fr_auto] sm:items-end sm:p-8">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.04em] text-[#0A0A0A] sm:text-4xl">
              See the outline on real ground.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-[#3F3F3D] sm:text-[15px]">
              Start with the sample plan, or sign in to upload your own blueprint.
            </p>
          </div>
          <Link
            href="/ar/sample"
            className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] sm:w-auto sm:py-4"
          >
            Open Sample AR
          </Link>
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
