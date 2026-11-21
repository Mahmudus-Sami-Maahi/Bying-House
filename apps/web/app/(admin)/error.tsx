"use client";

import Link from "next/link";
import { useEffect } from "react";
import { button } from "@/components/ui";

export default function AdminError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold tracking-[0.28em] text-danger uppercase">Something went wrong</p>
        <h1 className="mt-4 font-display text-4xl font-medium">The panel hit an error</h1>
        <p className="mt-3 text-muted">
          The page could not be loaded. Try again; if it keeps happening, note the time and tell the site owner.
          {error.digest && <span className="mt-2 block font-mono text-xs text-muted">Reference: {error.digest}</span>}
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => retry()} className={button("primary", "md")}>
            Try again
          </button>
          <Link href="/admin" className={button("outline", "md")}>
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
