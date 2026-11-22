"use client";

import { useSyncExternalStore } from "react";

/*
 * Marks first-visit sessions on <html data-intro> before first paint, so the intro curtain never flashes.
 *
 * The inline script only matters in the server-rendered HTML of the first page load. React never runs a
 * <script> it creates in the browser, and warns about it, which happens when a visitor navigates into the
 * site from another root layout (e.g. from the admin panel). So the tag is rendered on the server and kept
 * during hydration (where it matches the server HTML), but never created on the client.
 */
// Skipped when the intro was switched off (remembered by RememberIntro, key "mmf:intro-off").
const SCRIPT = `try{var k="mmf:intro";if(!sessionStorage.getItem(k)&&localStorage.getItem("mmf:intro-off")!=="1"&&!matchMedia("(prefers-reduced-motion: reduce)").matches){document.documentElement.dataset.intro="1";sessionStorage.setItem(k,"1")}}catch(e){}`;

const subscribe = () => () => {};

export function IntroScript() {
  // true while rendering on the server and while hydrating; false for any render created in the browser.
  const fromServer = useSyncExternalStore(subscribe, () => false, () => true);
  return fromServer ? <script dangerouslySetInnerHTML={{ __html: SCRIPT }} /> : null;
}
