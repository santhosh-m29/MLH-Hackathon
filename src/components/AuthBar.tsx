"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

interface AuthBarProps {
  userEmail: string | null;
}

export default function AuthBar({ userEmail }: AuthBarProps) {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!userEmail) {
    return (
      <Link
        href="/login"
        className="rounded border border-neutral-400 px-3 py-1.5 text-sm font-medium"
      >
        Sign In
      </Link>
    );
  }

  async function handleSignOut() {
    setIsSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-neutral-600">{userEmail}</span>
      <button
        type="button"
        onClick={handleSignOut}
        disabled={isSigningOut}
        className="rounded border border-neutral-400 px-3 py-1.5 text-sm font-medium disabled:opacity-50"
      >
        {isSigningOut ? "Signing out..." : "Sign Out"}
      </button>
    </div>
  );
}
