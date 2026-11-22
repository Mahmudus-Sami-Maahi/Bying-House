"use client";

import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ViewTransition, type PointerEvent } from "react";
import type { CategoryShowcaseData } from "@/lib/content/loaders";
import { photo } from "@/lib/site";
import { categoryCoverTransition } from "./transition-names";

/**
 * A large, image-led category card for the Collections page.
 * Hover (or focus): the banner slowly zooms and crossfades into a second photo, a soft spotlight
 * follows the pointer, the tagline unfolds and the gold rule extends. On touch screens the tagline
 * is always shown. Clicking opens the category with a morph from this photo into the page banner.
 */
export function CategoryShowcaseCard({ category: c, index, sizes }: { category: CategoryShowcaseData; index: number; sizes: string }) {
  const track = (event: PointerEvent<HTMLAnchorElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--spot-x", `${event.clientX - box.left}px`);
    event.currentTarget.style.setProperty("--spot-y", `${event.clientY - box.top}px`);
  };
  const second = c.hoverImage && c.hoverImage !== c.cover ? c.hoverImage : "";

  return (
    <Link
      href={`/products/${c.slug}`}
      transitionTypes={["nav-forward"]}
      onPointerMove={track}
      className="group relative isolate flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-[1.75rem] bg-night p-6 text-white shadow-card transition-[box-shadow,translate] duration-700 ease-[var(--ease-luxe)] hover:-translate-y-1.5 hover:shadow-lift focus-visible:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold sm:p-7 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      {/* Photos: the banner, crossfading into a second photo on hover. */}
      <ViewTransition name={categoryCoverTransition(c.slug)} share="morph" default="none">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          {c.cover && (
            <Image
              src={photo(c.cover, 1200)}
              alt=""
              fill
              sizes={sizes}
              className={`object-cover transition-[scale,opacity] duration-[1.6s] ease-[var(--ease-luxe)] group-hover:scale-[1.07] group-focus-visible:scale-[1.07] motion-reduce:transition-none ${
                second ? "group-hover:opacity-0 group-focus-visible:opacity-0" : ""
              }`}
            />
          )}
          {second && (
            <Image
              src={photo(second, 1200)}
              alt=""
              fill
              sizes={sizes}
              className="scale-[1.08] object-cover opacity-0 transition-[scale,opacity] duration-[1.4s] ease-[var(--ease-luxe)] group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
            />
          )}
        </div>
      </ViewTransition>

      {/* Legibility: a deep fade from the bottom for the title, a light one at the top for the labels. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-t from-night via-night/45 to-night/5 transition-opacity duration-700 group-hover:opacity-95"
      />
      <span aria-hidden="true" className="absolute inset-x-0 top-0 -z-10 h-32 bg-gradient-to-b from-night/60 to-transparent" />
      {/* Spotlight that follows the pointer. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{ background: "radial-gradient(28rem circle at var(--spot-x, 50%) var(--spot-y, 30%), rgb(255 255 255 / 0.12), transparent 60%)" }}
      />
      {/* Hairline frame that warms to gold on hover. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-white/10 transition duration-700 ring-inset group-hover:ring-gold-bright/45"
      />

      <div className="flex items-start justify-between gap-4">
        <span className="font-display text-lg text-white/70 tabular-nums">{String(index + 1).padStart(2, "0")}</span>
        {c.styleCount > 0 && (
          <span className="rounded-full border border-white/25 bg-night/40 px-3 py-1 text-[0.7rem] font-semibold tracking-[0.14em] uppercase backdrop-blur-md">
            {c.styleCount} {c.styleCount === 1 ? "style" : "styles"}
          </span>
        )}
      </div>

      <div>
        <span className="block h-px w-8 bg-gold-bright transition-[width] duration-700 ease-[var(--ease-luxe)] group-hover:w-16 group-focus-visible:w-16" />
        <h3 className="mt-5 font-display text-3xl leading-[1.05] font-medium tracking-[-0.01em] sm:text-[2.1rem]">{c.name}</h3>
        <p className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-700 ease-[var(--ease-luxe)] group-hover:grid-rows-[1fr] group-focus-visible:grid-rows-[1fr] [@media(hover:none)]:grid-rows-[1fr]">
          <span className="overflow-hidden">
            <span className="block pt-3 text-sm leading-6 text-white/75">{c.tagline}</span>
          </span>
        </p>
        <span className="mt-6 flex items-center justify-between gap-4 border-t border-white/15 pt-5">
          <span className="text-[0.7rem] font-semibold tracking-[0.2em] text-gold-bright uppercase">
            MOQ {c.moq.replace(/ per (style|colour)$/i, "")}
          </span>
          <span className="inline-flex items-center gap-2 text-sm font-medium">
            <span className="hidden xl:inline">Explore</span>
            <span className="inline-flex size-10 items-center justify-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition-all duration-500 group-hover:rotate-45 group-hover:border-gold-bright group-hover:bg-gold-bright group-hover:text-night">
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </span>
          </span>
        </span>
      </div>
    </Link>
  );
}
