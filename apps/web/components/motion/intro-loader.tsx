import { Suspense } from "react";
import { getSiteBlocks } from "@/lib/content/loaders";
import { brandLogo } from "@/lib/content/site-blocks";
import { photo } from "@/lib/site";
import { LogoMark } from "../brand/logo";
import { RememberIntro } from "./remember-intro";

/*
 * Branded curtain shown once per browser session. A tiny inline script marks
 * <html data-intro> before first paint (so there is no flash), and the curtain
 * animates away purely in CSS — it can never get stuck, even without JS.
 * Reduced-motion users and repeat visits skip it entirely.
 *
 * The curtain itself is part of the static page shell (it must cover the page
 * before anything paints). Its contents — logo, text and how long it stays —
 * come from the Intro block (Admin → Header & footer) and stream in a moment
 * later, during the curtain's own entrance. When the intro is switched off the
 * curtain hides itself, and the browser remembers that for later visits.
 */

const HOLD = { short: "0.6s", normal: "1.5s", long: "2.6s" } as const;

export function IntroLoader() {
  return (
    <div
      aria-hidden="true"
      className="mmf-intro pointer-events-none fixed inset-0 z-[100] hidden items-center justify-center bg-night [html[data-intro]_&]:flex [html[data-intro]_&]:animate-[intro-out_0.9s_cubic-bezier(0.76,0,0.24,1)_var(--intro-hold,1.5s)_forwards]"
    >
      <Suspense fallback={null}>
        <IntroContent />
      </Suspense>
    </div>
  );
}

async function IntroContent() {
  let blocks: Awaited<ReturnType<typeof getSiteBlocks>> | null = null;
  try {
    blocks = await getSiteBlocks();
  } catch {
    // The API is unreachable: show the original intro rather than failing the page.
  }
  const intro = blocks?.intro ?? { enabled: true, logo: null, text: "MetaMax Fashions", duration: "normal" as const };
  if (!intro.enabled) {
    return (
      <>
        <style>{`html[data-intro] .mmf-intro{display:none!important}`}</style>
        <RememberIntro enabled={false} />
      </>
    );
  }
  // Intro logo, else the uploaded header logo (light version), else the built-in mark.
  const brand = blocks ? brandLogo(blocks.header) : null;
  const candidate = intro.logo ?? brand?.light ?? null;
  // A plain <img> bypasses the image optimiser's allow-list, so allow only our own media (Phase 12).
  const logo = candidate && (candidate.url.startsWith("/media/") || candidate.url.startsWith("https://images.unsplash.com/")) ? candidate : null;
  return (
    <>
      {intro.duration !== "normal" && <style>{`.mmf-intro{--intro-hold:${HOLD[intro.duration]}}`}</style>}
      <RememberIntro enabled />
      <div className="flex flex-col items-center gap-5 animate-[intro-in_0.8s_cubic-bezier(0.22,1,0.36,1)_both]">
        {logo ? (
          // A plain <img>: the curtain disappears within seconds, so no image optimisation round trip.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo(logo.url, 480)} alt="" className="h-20 w-auto max-w-[16rem] object-contain" />
        ) : (
          <LogoMark className="size-16 text-gold-bright" />
        )}
        {intro.text && <span className="px-6 text-center font-display text-3xl tracking-[0.12em] text-white">{intro.text}</span>}
        <span className="h-px w-40 origin-left animate-[intro-line_1.2s_cubic-bezier(0.65,0,0.35,1)_0.2s_both] bg-gold-bright" />
      </div>
    </>
  );
}
