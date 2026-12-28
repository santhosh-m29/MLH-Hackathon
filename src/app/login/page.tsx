"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useScrollReveal } from "@/components/useScrollReveal";
import { createClient } from "@/lib/supabase/client";

const DEMO_KEY = "ar-buildvision-demo";

function getSafeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const callbackError =
    searchParams.get("error") === "auth_callback_failed"
      ? "That sign-in or confirmation link is invalid or has expired. Please try again."
      : null;

  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(callbackError);
  const [notice, setNotice] = useState<string | null>(null);

  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );

  useScrollReveal([mode, error, notice, supabaseConfigured]);

  useEffect(() => {
    if (!supabaseConfigured) return;
    let active = true;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      if (active && data.user) {
        router.replace(nextPath);
      }
    });
    return () => {
      active = false;
    };
  }, [nextPath, router, supabaseConfigured]);

  function continueToDemo() {
    try {
      window.sessionStorage.setItem(DEMO_KEY, "1");
    } catch {
      // ignore storage errors
    }
    router.push("/dashboard");
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!supabaseConfigured) {
      setNotice("Backend is not connected yet. Use demo mode to preview the full UI flow.");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (signInError) throw signInError;
        router.replace(nextPath);
        router.refresh();
        return;
      }

      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: { emailRedirectTo },
      });
      if (signUpError) throw signUpError;

      if (data.session) {
        router.replace(nextPath);
        router.refresh();
      } else {
        setNotice("Account created. Check your email to confirm your account, then sign in.");
        setPassword("");
        setMode("signin");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="blueprint-grid flex min-h-screen items-center justify-center bg-[#F7F7F5] px-4 py-10 text-[#0A0A0A] sm:py-16">
      <div className="w-full max-w-md">
        <div className="scroll-reveal mb-6 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-3">
            <span className="inline-flex h-7 w-7 items-center justify-center border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.2">
                <path d="M4 5h16M4 12h16M4 19h16M8 3v18M16 3v18" />
                <path d="M8 8h8v8H8z" strokeWidth="1.4" />
              </svg>
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em]">AR BuildVision</span>
          </Link>
          <Link href="/" className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] transition-colors duration-200 hover:text-[#0A0A0A]">
            Back
          </Link>
        </div>

        <div className="scroll-reveal rounded-none border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/90 p-6 sm:p-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#5A5A58]">Account / Access</p>
          <h1 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-[#0A0A0A] sm:text-4xl">
            {mode === "signin" ? "Sign in" : "Create account"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#3F3F3D]">
            {mode === "signin"
              ? "Access your saved blueprints and open them in AR."
              : "Create an account to save plans and view them on site."}
          </p>

          {!supabaseConfigured ? (
            <div className="mt-6 border border-[rgba(26,26,26,0.14)] bg-white/70 px-4 py-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">Demo mode / Backend not connected</p>
              <p className="mt-2 text-sm leading-6 text-[#3F3F3D]">
                Supabase keys are not configured yet. You can still preview the full UI flow with local sample data.
              </p>
              <button
                type="button"
                onClick={continueToDemo}
                className="mt-4 inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A]"
              >
                Continue to Demo Dashboard
              </button>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="email" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required={supabaseConfigured}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-none border border-[rgba(26,26,26,0.2)] bg-white/70 px-3 py-3.5 text-sm text-[#0A0A0A] outline-none transition-all duration-200 placeholder:text-[#8A8A86] focus:border-[#0A0A0A] focus:ring-1 focus:ring-[#0A0A0A]"
                placeholder="you@example.com"
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required={supabaseConfigured}
                minLength={mode === "signup" ? 6 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-none border border-[rgba(26,26,26,0.2)] bg-white/70 px-3 py-3.5 text-sm text-[#0A0A0A] outline-none transition-all duration-200 placeholder:text-[#8A8A86] focus:border-[#0A0A0A] focus:ring-1 focus:ring-[#0A0A0A]"
                placeholder="Minimum 6 characters"
              />
            </div>

            {error ? (
              <div className="border border-[#D8B4AE] bg-[#F9EFEE] px-3 py-3 text-sm text-[#8E2F25]" role="alert">
                {error}
              </div>
            ) : null}

            {notice ? (
              <div className="border border-[rgba(26,26,26,0.14)] bg-white/70 px-3 py-3 text-sm text-[#3F3F3D]" role="status">
                {notice}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center rounded-none bg-[#0A0A0A] px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#F7F7F5] transition-all duration-200 hover:bg-[#2A2A2A] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? "Please wait..." : mode === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className="mt-6 border-t border-[rgba(26,26,26,0.14)] pt-5">
            <p className="text-sm text-[#5A5A58]">
              {mode === "signin" ? "No account yet?" : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setMode(mode === "signin" ? "signup" : "signin");
                  setError(null);
                  setNotice(null);
                }}
                className="font-medium text-[#0A0A0A] underline decoration-[rgba(26,26,26,0.35)] underline-offset-4 transition-colors duration-200 hover:decoration-[#0A0A0A]"
              >
                {mode === "signin" ? "Create one" : "Sign in"}
              </button>
            </p>
          </div>
        </div>

        <p className="scroll-reveal mt-6 font-mono text-[10px] uppercase tracking-[0.12em] text-[#6A6A66]">
          {supabaseConfigured ? "Private / Your blueprints only" : "Demo / Local preview only"}
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-[#F7F7F5]" />}>
      <LoginFormInner />
    </Suspense>
  );
}
