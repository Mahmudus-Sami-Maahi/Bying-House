"use client";

import { Building2, FileText, ListChecks, Palette, PanelBottom, PanelTop, Search, Sparkles, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS = {
  header: PanelTop,
  footer: PanelBottom,
  intro: Sparkles,
  theme: Palette,
  check: ListChecks,
  general: FileText,
  search: Search,
  organization: Building2,
} satisfies Record<string, LucideIcon>;

export type AreaIconKey = keyof typeof ICONS;

export interface AreaNavItem {
  href: string;
  label: string;
  /** One line under the label on wide screens. */
  summary: string;
  icon: AreaIconKey;
}

export function AreaIcon({ icon, className = "size-4" }: { icon: AreaIconKey; className?: string }) {
  const Icon = ICONS[icon];
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * The section menu of an admin area with one page per section (Site blocks, SEO): a column beside
 * the editor on wide screens, a row of tabs above it on smaller ones. The current section comes
 * from the URL, so it survives a refresh and every section can be linked to directly.
 */
export function AreaNav({ label, items }: { label: string; items: readonly AreaNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="-mx-5 min-w-0 sm:mx-0 xl:sticky xl:top-10">
      <ul className="flex snap-x gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:px-0 xl:flex-col xl:gap-1 xl:overflow-visible xl:rounded-2xl xl:border xl:border-line xl:bg-surface xl:p-2 xl:shadow-card">
        {items.map((item) => {
          const active = pathname === item.href;
          return (
            <li key={item.href} className="shrink-0 snap-start">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition-[background-color,border-color,color,box-shadow] duration-200 ease-(--ease-luxe) focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-canvas focus-visible:outline-none xl:border-transparent xl:py-3 ${
                  active
                    ? "border-night bg-night text-white shadow-lift"
                    : "border-line bg-surface text-ink-soft hover:border-gold/40 hover:text-ink xl:bg-transparent xl:hover:bg-surface-muted/70"
                }`}
              >
                <span
                  className={`grid size-8 shrink-0 place-items-center rounded-lg transition-colors duration-200 xl:size-9 ${
                    active ? "bg-white/10 text-gold-bright" : "bg-surface-muted text-ink-soft group-hover:bg-gold-soft group-hover:text-gold"
                  }`}
                >
                  <AreaIcon icon={item.icon} />
                </span>
                <span className="min-w-0">
                  <span className="block font-medium whitespace-nowrap">{item.label}</span>
                  <span className={`hidden truncate text-xs xl:block ${active ? "text-white/60" : "text-muted"}`}>{item.summary}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
