"use client";

import "./globals.css";

/*
 * Last line of defence (Phase 11, design §12): shown when an error escapes
 * every other boundary, including one thrown by a root layout. It replaces the
 * whole document, so it brings its own <html>, <body> and styles, and depends
 * on nothing that could itself be failing (no API data, no fonts from the layout).
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest) : null;
  return (
    // suppressHydrationWarning: browser extensions may add attributes to <html> (see app/(admin)/layout.tsx).
    <html lang="en" suppressHydrationWarning>
      <body className="flex min-h-svh items-center bg-night font-sans text-white">
        <title>Something went wrong | MetaMax Fashions</title>
        <main className="mx-auto w-full max-w-2xl px-6 py-20">
          <p className="text-xs font-semibold tracking-[0.28em] text-gold-bright uppercase">MetaMax Fashions</p>
          <h1 className="mt-6 font-serif text-5xl font-medium">Something went wrong.</h1>
          <p className="mt-5 text-lg leading-8 text-white/70">
            The website could not be shown just now. Please try again in a moment. If you were sending an inquiry, you can also e-mail us
            directly.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => retry()}
              className="inline-flex h-12 items-center rounded-full bg-white px-7 text-sm font-semibold text-night hover:bg-gold-bright"
            >
              Try again
            </button>
            {/* A plain link on purpose: a full page load, in case client navigation is what failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className="inline-flex h-12 items-center rounded-full border border-white/30 px-7 text-sm font-semibold hover:bg-white hover:text-night">
              Home page
            </a>
          </div>
          {digest && <p className="mt-10 text-xs text-white/40">Reference: {digest}</p>}
        </main>
      </body>
    </html>
  );
}
