"use client";

import { catchError, type ErrorInfo } from "next/error";

interface Props {
  /** What is inside, for the browser console (e.g. "section #story"). */
  name: string;
  /** Shown instead of the failed part; nothing by default. */
  fallback?: React.ReactNode;
}

/**
 * Per-part error boundary (Phase 11, design §12): if one section or one piece
 * of the site chrome fails to render, only that part disappears (or shows its
 * fallback) and the rest of the page still works. The server logs the full
 * error; in production the browser only receives a digest to match it.
 */
function SectionFallback({ name, fallback }: Props, { error }: ErrorInfo) {
  const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest) : undefined;
  console.error(`[page] ${name} could not be shown and was left out`, digest ? { digest } : error);
  return <>{fallback ?? null}</>;
}

export const SectionBoundary = catchError(SectionFallback);
