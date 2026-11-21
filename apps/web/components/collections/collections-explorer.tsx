"use client";

import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { photo } from "@/lib/site";

export interface ExplorerStyle {
  /** Unique per style; names can repeat (e.g. the same cut in two washes). */
  id: string;
  name: string;
  image: string;
  fabric: string;
  detail: string;
  category: string;
  categoryName: string;
}

interface Props {
  styles: ExplorerStyle[];
  categories: { slug: string; short: string; name: string }[];
}

/** Space taken at the top by the fixed site header (h-20) plus the sticky category bar. */
const HEADER_PX = 80;
const sectionId = (slug: string) => `styles-${slug}`;

/**
 * All product styles, grouped by category. The category bar sticks under the header while you scroll,
 * highlights the category you are looking at, and jumps to a category when clicked. `?category=` in the
 * URL opens the page at that category (and is kept up to date when a category is clicked).
 */
export function CollectionsExplorer({ styles, categories }: Props) {
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("all");
  const root = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const chips = useRef(new Map<string, HTMLButtonElement>());
  // While a click-triggered scroll runs, the highlight stays on the clicked category instead of
  // flickering through every section passed on the way.
  const jumpingTo = useRef<string | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return categories
      .map((c) => ({
        ...c,
        items: styles.filter(
          (s) => s.category === c.slug && (!q || `${s.name} ${s.fabric} ${s.detail} ${s.categoryName}`.toLowerCase().includes(q)),
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [styles, categories, query]);
  const total = groups.reduce((n, g) => n + g.items.length, 0);

  /** The y position (from the top of the window) below which a section counts as "being read". */
  const readingLine = useCallback(() => HEADER_PX + (bar.current?.offsetHeight ?? 0) + 24, []);

  // Scroll spy: the active category is the last section whose top has passed the reading line.
  // Runs directly on each scroll event (a handful of position reads), so it never lags behind,
  // even when animation frames are throttled.
  useEffect(() => {
    const update = () => {
      if (jumpingTo.current) return;
      const line = readingLine();
      let current = "all";
      for (const g of groups) {
        const el = document.getElementById(sectionId(g.slug));
        if (el && el.getBoundingClientRect().top - line <= 0) current = g.slug;
      }
      setActive(current);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [groups, readingLine]);

  // Keep the highlighted chip visible inside the (sideways-scrolling) bar, without moving the page.
  useEffect(() => {
    const chip = chips.current.get(active);
    const strip = chip?.parentElement;
    if (!chip || !strip) return;
    const left = chip.offsetLeft - strip.clientWidth / 2 + chip.offsetWidth / 2;
    strip.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active]);

  const jump = useCallback(
    (slug: string, smooth = true) => {
      const target = slug === "all" ? root.current : document.getElementById(sectionId(slug));
      if (!target) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const offset = slug === "all" ? HEADER_PX + 16 : readingLine() - 8;
      const top = target.getBoundingClientRect().top + window.scrollY - offset;
      jumpingTo.current = slug;
      setActive(slug);
      // "instant", not "auto": the site sets `scroll-behavior: smooth`, which "auto" would follow.
      window.scrollTo({ top, behavior: smooth && !reduce ? "smooth" : "instant" });
      const release = () => {
        jumpingTo.current = null;
        window.removeEventListener("scrollend", release);
      };
      window.addEventListener("scrollend", release);
      window.setTimeout(release, 1200); // browsers without "scrollend"
    },
    [readingLine],
  );

  const choose = (slug: string) => {
    jump(slug);
    // Shareable link to the category, without a navigation or re-render of the page.
    const next = new URLSearchParams(params);
    if (slug === "all") next.delete("category");
    else next.set("category", slug);
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `${window.location.pathname}?${qs}` : window.location.pathname);
  };

  // Opened with ?category=…: start at that category.
  const initial = params.get("category");
  useEffect(() => {
    if (initial && categories.some((c) => c.slug === initial)) jump(initial, false);
    // Only on first render: later clicks update the URL themselves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={root}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted" aria-live="polite">
          {query ? `${total} ${total === 1 ? "style matches" : "styles match"} “${query}”` : `${total} styles in ${groups.length} categories`}
        </p>
        <div className="relative w-full sm:w-72">
          <label htmlFor="style-search" className="sr-only">
            Search styles and fabrics
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            id="style-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search styles, fabrics…"
            className="field !rounded-full !pl-11"
            autoComplete="off"
          />
        </div>
      </div>

      <nav
        ref={bar}
        aria-label="Jump to a category"
        className="sticky top-20 z-30 -mx-5 mt-6 border-b border-line bg-canvas/90 px-5 py-3 backdrop-blur-xl sm:-mx-8 sm:px-8 lg:mx-0 lg:rounded-full lg:border lg:px-2 lg:py-2"
      >
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[{ slug: "all", short: "All" }, ...groups].map((c) => {
            const on = active === c.slug;
            return (
              <button
                key={c.slug}
                ref={(el) => {
                  if (el) chips.current.set(c.slug, el);
                  else chips.current.delete(c.slug);
                }}
                type="button"
                aria-current={on ? "true" : undefined}
                onClick={() => choose(c.slug)}
                className={`relative shrink-0 rounded-full px-5 py-2.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors ${
                  on ? "text-white" : "text-ink-soft hover:text-ink"
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="category-pill"
                    className="absolute inset-0 -z-0 rounded-full bg-ink"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                  />
                )}
                {!on && <span className="absolute inset-0 rounded-full border border-line" aria-hidden="true" />}
                <span className="relative">{c.short}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="mt-10 space-y-20">
        {groups.map((g) => (
          <section key={g.slug} id={sectionId(g.slug)} aria-labelledby={`${sectionId(g.slug)}-heading`}>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
              <h3 id={`${sectionId(g.slug)}-heading`} className="font-display text-3xl font-medium text-ink">
                {g.name} <span className="text-lg text-muted">({g.items.length})</span>
              </h3>
              <Link href={`/products/${g.slug}`} className="inline-flex items-center gap-2 text-sm font-medium text-gold hover:underline">
                View collection<span className="sr-only"> {g.name}</span> <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {g.items.map((s) => (
                <li key={s.id}>
                  <StyleCard style={s} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {total === 0 && (
        <div className="mt-10 rounded-2xl border border-dashed border-line p-12 text-center">
          <p className="font-display text-2xl text-ink">No styles match “{query}”.</p>
          <p className="mt-2 text-muted">We develop far more than we can show — tell us what you need.</p>
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => setQuery("")}
              className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:bg-surface-muted"
            >
              <X className="size-4" aria-hidden="true" /> Clear search
            </button>
            <Link href="/contact?type=quotation" className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white hover:bg-gold">
              Send an inquiry
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

function StyleCard({ style: s }: { style: ExplorerStyle }) {
  return (
    <article className="group relative overflow-hidden rounded-[1.25rem] bg-surface shadow-card transition-shadow duration-500 hover:shadow-lift">
      <div className="relative aspect-[4/5] overflow-hidden bg-surface-muted">
        <Image
          src={photo(s.image, 900)}
          alt={`${s.name} — ${s.fabric}`}
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-[1.2s] ease-[var(--ease-luxe)] group-hover:scale-110"
        />
        <div className="absolute inset-x-3 bottom-3 translate-y-4 rounded-xl bg-night/85 p-4 text-white opacity-0 backdrop-blur transition-all duration-500 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
          <p className="text-[0.65rem] font-semibold tracking-[0.2em] text-gold-bright uppercase">Construction</p>
          <p className="mt-1 text-sm">{s.detail}</p>
        </div>
      </div>
      <div className="flex items-start justify-between gap-3 p-5">
        <div>
          <h4 className="font-display text-xl leading-tight font-medium text-ink">
            <Link
              href={`/products/${s.category}`}
              className="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-[1.25rem] focus-visible:after:outline-2 focus-visible:after:outline-gold"
            >
              {s.name}
            </Link>
          </h4>
          <p className="mt-1 text-sm text-muted">{s.fabric}</p>
        </div>
        <ArrowUpRight className="mt-1 size-5 shrink-0 text-gold transition-transform duration-500 group-hover:rotate-45" aria-hidden="true" />
      </div>
    </article>
  );
}
