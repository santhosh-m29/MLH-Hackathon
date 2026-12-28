import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <h1 className="text-3xl font-bold">AR BuildVision</h1>
      <p className="text-neutral-600">
        Upload a 2D floor plan, generate a 3D outline, and align it on site in WebXR AR.
      </p>
      <nav className="flex flex-wrap gap-3">
        <Link href="/login" className="rounded border border-neutral-400 px-4 py-2 text-sm">
          Sign In
        </Link>
        <Link href="/dashboard" className="rounded border border-neutral-400 px-4 py-2 text-sm">
          Dashboard
        </Link>
        <Link href="/ar/sample" className="rounded border border-neutral-400 px-4 py-2 text-sm">
          Open Sample AR Plan
        </Link>
      </nav>
    </main>
  );
}
