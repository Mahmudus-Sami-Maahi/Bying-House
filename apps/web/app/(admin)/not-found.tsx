import type { Metadata } from "next";
import Link from "next/link";
import { button } from "@/components/ui";

export const metadata: Metadata = { title: "Not found" };

export default function AdminNotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold tracking-[0.28em] text-gold uppercase">Error 404</p>
        <h1 className="mt-4 font-display text-4xl font-medium">Nothing here</h1>
        <p className="mt-3 text-muted">This admin page does not exist or has moved.</p>
        <Link href="/admin" className={`${button("primary", "md")} mt-8`}>
          Back to the dashboard
        </Link>
      </div>
    </main>
  );
}
