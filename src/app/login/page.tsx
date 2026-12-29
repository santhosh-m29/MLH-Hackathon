"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useScrollReveal } from "@/components/useScrollReveal";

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
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(callbackError);
  const [notice, setNotice] = useState<string | null>(null);

  const isBusy = loading || googleLoading;

  useScrollReveal();

  useEffect(() => {
    try {
      const supabase = createClient();
      supabase.auth.getUser().then(({ data }) => {
        if (data.user) router.replace(nextPath);
      });
    } catch {
      // ignore auth check errors on login page
    }
  }, [nextPath, router]);

  async function handleGoogleSignIn() {
    setError(null);
    setNotice(null);

    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
        },
      });

      if (oauthError) {
        setError(oauthError.message);
        setGoogleLoading(false);
      }
      // On success, the browser redirects to Google OAuth.
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    setLoading(true);
    try {
      const supabase = createClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
        router.push(nextPath);
        router.refresh();
        return;
      }

      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo },
      });
      if (signUpError) throw signUpError;

      if (data.session) {
        router.push(nextPath);
        router.refresh();
      } else {
        setNotice("Account created. Check your email to confirm your account, then sign in.");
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/favicon.png" alt="PURP" className="h-12 w-12 object-contain" />
            <span className="font-mono text-lg font-semibold uppercase tracking-[0.24em] text-[#0A0A0A] sm:text-xl">PURP</span>
          </Link>
          <Link href="/" className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58] transition-colors duration-200 hover:text-[#0A0A0A]">
            Back
          </Link>
        </div>

        <div className="scroll-reveal rounded-none border border-[rgba(26,26,26,0.14)] bg-[#F7F7F5]/90 p-6 sm:p-8">
          <h1 className="text-3xl font-semibold tracking-[-0.04em] text-[#0A0A0A] sm:text-4xl">
            {mode === "signin" ? "Sign in" : "Create account"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-[#3F3F3D]">
            {mode === "signin"
              ? "Access your saved blueprints and open them in AR."
              : "Create an account to save plans and view them on site."}
          </p>

          <div className="mt-8">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isBusy}
              className="inline-flex w-full items-center justify-center gap-3 rounded-none border border-[rgba(26,26,26,0.2)] bg-white/80 px-5 py-3.5 font-mono text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] transition-all duration-200 hover:border-[#0A0A0A] hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="h-4 w-4 shrink-0"
              >
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>
                {googleLoading ? "Redirecting to Google..." : "Continue with Google"}
              </span>
            </button>

            <div className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-[rgba(26,26,26,0.14)]" />
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
                Or with email
              </span>
              <span className="h-px flex-1 bg-[rgba(26,26,26,0.14)]" />
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="email" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.12em] text-[#5A5A58]">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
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
                required
                minLength={6}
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
              disabled={isBusy}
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
