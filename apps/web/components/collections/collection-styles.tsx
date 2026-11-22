"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Search, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { photo } from "@/lib/site";

export interface CollectionStyle {
  name: string;
  image: string;
  fabric: string;
  detail: string;
}

const FIRST_PAGE = 24;
const ease = [0.22, 1, 0.36, 1] as const;

/** "Men's jogger · P77" → { title: "Men's jogger", code: "P77" }; names without a code keep their title only. */
function splitName(name: string) {
  const at = name.lastIndexOf(" · ");
  return at > 0 ? { title: name.slice(0, at), code: name.slice(at + 3) } : { title: name, code: "" };
}

/**
 * The styles of one category: count, search (for large ranges), a gently revealed grid and
 * "show all" for long lists. Cards show the style number, fabric and, on hover or focus,
 * the construction detail.
 */
export function CollectionStyles({ styles, heading, kicker }: { styles: CollectionStyle[]; heading: string; kicker: string }) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? styles.filter((s) => `${s.name} ${s.fabric} ${s.detail}`.toLowerCase().includes(q)) : styles;
  }, [styles, query]);
  const shown = expanded || query ? matches : matches.slice(0, FIRST_PAGE);
  const hidden = matches.length - shown.length;

  return (
    <div>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <Link
            href="/products"
            transitionTypes={["nav-back"]}
            className="group inline-flex items-center gap-2 text-sm font-medium text-ink-soft transition-colors hover:text-ink"
          >
            <ArrowLeft className="size-4 transition-transform duration-500 group-hover:-translate-x-1" aria-hidden="true" />
            All collections
          </Link>
          <p className="mt-8 flex items-center gap-3 text-[0.7rem] font-semibold tracking-[0.24em] text-gold uppercase">
            <span className="h-px w-8 bg-gold" aria-hidden="true" />
            {kicker}
          </p>
          <h2 id="styles-heading" className="mt-4 font-display text-4xl leading-[1.05] font-medium tracking-[-0.02em] text-ink sm:text-5xl">
            {heading}
          </h2>
        </div>
        <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center lg:w-auto">
          <p className="text-sm whitespace-nowrap text-muted" aria-live="polite">
            {query ? `${matches.length} of ${styles.length} styles` : `${styles.length} ${styles.length === 1 ? "style" : "styles"}`}
          </p>
          {styles.length > 8 && (
            <div className="relative w-full sm:w-72">
              <label htmlFor="collection-search" className="sr-only">
                Search this collection
              </label>
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                id="collection-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search style no., fabric, wash…"
                className="field !rounded-full !pl-11"
                autoComplete="off"
              />
            </div>
          )}
        </div>
      </div>

      <ul className="mt-14 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((s, i) => (
            <motion.li
              // Names can repeat (the same cut in two washes); the image is unique per style.
              key={`${s.image}-${i}`}
              layout="position"
              initial={{ opacity: 0, y: 28 }}
              whileInView={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.2 } }}
              viewport={{ once: true, margin: "-8% 0px" }}
              transition={{ duration: 0.8, ease, delay: (i % 4) * 0.07 }}
            >
              <StyleCard style={s} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      {matches.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-line p-12 text-center">
          <p className="font-display text-2xl text-ink">No styles match “{query}”.</p>
          <p className="mt-2 text-muted">Tell us what you need — we develop far more than we can show.</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="mt-6 inline-flex items-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:bg-surface-muted"
          >
            <X className="size-4" aria-hidden="true" /> Clear search
          </button>
        </div>
      )}

      {hidden > 0 && (
        <div className="mt-14 flex flex-col items-center gap-3">
          <span className="h-px w-24 bg-line" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="group inline-flex items-center gap-3 rounded-full border border-line bg-surface px-7 py-3.5 text-sm font-medium text-ink shadow-card transition-all duration-500 hover:-translate-y-0.5 hover:border-gold hover:shadow-lift"
          >
            Show all {matches.length} styles
            <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-xs text-muted transition-colors group-hover:bg-gold group-hover:text-white">+{hidden}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function StyleCard({ style: s }: { style: CollectionStyle }) {
  const { title, code } = splitName(s.name);
  return (
    <article className="group" tabIndex={0} aria-label={`${s.name}, ${s.fabric}. ${s.detail}`}>
      <div className="relative aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-surface-muted ring-1 ring-line transition-[box-shadow] duration-700 ring-inset group-hover:shadow-lift">
        <Image
          src={photo(s.image, 900)}
          alt={`${s.name} in ${s.fabric}`}
          fill
          sizes="(min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
          className="object-cover transition-transform duration-[1.4s] ease-[var(--ease-luxe)] group-hover:scale-[1.06] group-focus-visible:scale-[1.06] motion-reduce:transition-none"
        />
        {code && (
          <span className="absolute top-4 left-4 rounded-full bg-surface/90 px-3 py-1 font-mono text-[0.68rem] font-medium tracking-wide text-ink shadow-card backdrop-blur">
            {code}
          </span>
        )}
        <div className="absolute inset-x-3 bottom-3 translate-y-3 rounded-2xl bg-night/85 [@media(hover:none)]:hidden p-4 text-white opacity-0 backdrop-blur-md transition-all duration-500 ease-[var(--ease-luxe)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
          <p className="text-[0.62rem] font-semibold tracking-[0.22em] text-gold-bright uppercase">Construction</p>
          <p className="mt-1 text-sm leading-6">{s.detail}</p>
        </div>
      </div>
      <div className="mt-5 flex items-start gap-3">
        <span className="mt-2.5 h-px w-5 shrink-0 bg-gold transition-[width] duration-500 group-hover:w-8" aria-hidden="true" />
        <div className="min-w-0">
          <h3 className="font-display text-xl leading-snug font-medium text-ink">{title}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{s.fabric}</p>
          {/* Touch screens have no hover: show the construction detail here instead of the overlay. */}
          <p className="mt-0.5 hidden text-sm leading-6 text-ink-soft [@media(hover:none)]:block">{s.detail}</p>
        </div>
      </div>
    </article>
  );
}
