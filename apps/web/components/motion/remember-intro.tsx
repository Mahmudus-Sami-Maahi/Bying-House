"use client";

import { useEffect } from "react";

/** localStorage key read by the intro script (intro-script.tsx) before first paint. */
export const INTRO_OFF_KEY = "mmf:intro-off";

/**
 * Remembers in this browser whether the intro screen is switched off (Admin → Header & footer →
 * Intro screen), so on later visits the pre-paint script skips the curtain straight away instead
 * of showing it briefly until the setting arrives.
 */
export function RememberIntro({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    try {
      if (enabled) localStorage.removeItem(INTRO_OFF_KEY);
      else localStorage.setItem(INTRO_OFF_KEY, "1");
    } catch {
      // Storage blocked (private mode, settings): nothing to remember.
    }
  }, [enabled]);
  return null;
}
