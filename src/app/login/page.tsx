import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

function getSafeNextPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = getSafeNextPath(params.next);
  const initialError =
    params.error === "auth_callback_failed"
      ? "That sign-in or confirmation link is invalid or has expired. Please try again."
      : null;

  const isSupabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );

  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      redirect(nextPath);
    }
  }

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-8">
      <div>
        <h1 className="text-2xl font-bold">AR BuildVision</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Sign in or create an account to upload floor plans and view them in AR.
        </p>
      </div>
      <AuthForm nextPath={nextPath} initialError={initialError} />
    </main>
  );
}
