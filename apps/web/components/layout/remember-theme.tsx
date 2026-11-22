"use client";

import { useEffect, useSyncExternalStore } from "react";

/** localStorage key holding the theme's CSS between visits. */
const KEY = "mmf:theme";

/** Only the CSS that SiteTheme itself writes: `:root{--name:#hex;…}`. Anything else is ignored. */
const SAFE = "^:root\\{(--[a-z-]+:#[0-9a-f]{6};?)+\\}$";

/**
 * Applies the remembered theme before first paint (static page shell, rendered on the server and
 * kept during hydration only — see intro-script.tsx for why scripts are never created in the browser).
 */
const SCRIPT = `try{var c=localStorage.getItem("${KEY}");if(c&&new RegExp(${JSON.stringify(SAFE)}).test(c)){var s=document.createElement("style");s.id="mmf-theme-cache";s.textContent=c;document.head.appendChild(s)}}catch(e){}`;

const subscribe = () => () => {};

export function ThemeScript() {
  const fromServer = useSyncExternalStore(subscribe, () => false, () => true);
  return fromServer ? <script dangerouslySetInnerHTML={{ __html: SCRIPT }} /> : null;
}

/** Stores the current theme for the next visit, and drops a remembered one that no longer applies. */
export function RememberTheme({ css }: { css: string }) {
  useEffect(() => {
    try {
      if (css) localStorage.setItem(KEY, css);
      else localStorage.removeItem(KEY);
    } catch {
      // Storage blocked: the theme still applies, it just may show the original colours briefly.
    }
    // The fresh <style id="mmf-theme"> now applies; a remembered copy is no longer needed.
    document.getElementById("mmf-theme-cache")?.remove();
  }, [css]);
  return null;
}
