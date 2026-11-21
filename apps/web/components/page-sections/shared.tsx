import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { SectionHeading } from "@/components/sections/blocks";
import { button } from "@/components/ui";

/*
 * Helpers shared by the page-section components. Section data arrives from
 * the API already validated against its type (apps/api …/section-types.ts),
 * with image fields resolved to { url, alt }. The components still read it
 * defensively: a missing optional field must never break a page.
 */

export interface MediaRef {
  id: string;
  url: string;
  alt: string;
}

export type Data = Record<string, unknown>;

export interface SectionProps {
  /** Section key: stable id within the page, used for anchors and heading ids. */
  id: string;
  data: Data;
  /** Key of the next section (for the hero's scroll cue). */
  nextId?: string;
}

// --- Reading data ---------------------------------------------------------------------

export const str = (data: Data, name: string): string => (typeof data[name] === "string" ? (data[name] as string) : "");
export const bool = (data: Data, name: string): boolean => data[name] === true;
export const num = (data: Data, name: string): number | null => (typeof data[name] === "number" ? (data[name] as number) : null);
export const strings = (data: Data, name: string): string[] =>
  Array.isArray(data[name]) ? (data[name] as unknown[]).filter((v): v is string => typeof v === "string" && v !== "") : [];
export const items = (data: Data, name: string): Data[] =>
  Array.isArray(data[name]) ? (data[name] as unknown[]).filter((v): v is Data => typeof v === "object" && v !== null) : [];
export const image = (data: Data, name: string): MediaRef | null => {
  const value = data[name];
  return value && typeof value === "object" && typeof (value as MediaRef).url === "string" ? (value as MediaRef) : null;
};
/** Images of a list field ({ image, alt }[]), skipping deleted ones. */
export const imageList = (data: Data, name: string): { url: string; alt: string }[] =>
  items(data, name).flatMap((item) => {
    const ref = image(item, "image");
    return ref ? [{ url: ref.url, alt: str(item, "alt") }] : [];
  });

// --- Placeholders ------------------------------------------------------------------------

export interface PlaceholderValues {
  company: string;
  categoryCount?: number;
  mdName?: string | null;
}

const NUMBER_WORDS = [
  "Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty",
];

/** Which placeholder data a page needs, so only that data is loaded. */
export function placeholdersUsed(sections: unknown): { categories: boolean; md: boolean } {
  const json = JSON.stringify(sections);
  return { categories: json.includes("{categoryCount"), md: json.includes("{mdName}") };
}

/** Replaces {company}, {categoryCount}, {categoryCountWord} and {mdName} in every text of `value`. */
export function fillPlaceholders<T>(value: T, values: PlaceholderValues): T {
  const count = values.categoryCount;
  const replace = (text: string) =>
    text
      .replaceAll("{company}", values.company)
      .replaceAll("{categoryCountWord}", count === undefined ? "Our" : (NUMBER_WORDS[count] ?? String(count)))
      .replaceAll("{categoryCount}", count === undefined ? "" : String(count))
      .replaceAll("{mdName}", values.mdName ?? "our Managing Director");
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.includes("{") ? replace(v) : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, inner]) => [k, walk(inner)]));
    return v;
  };
  return walk(value) as T;
}

// --- Layout -----------------------------------------------------------------------------------

export type Background = "default" | "surface" | "muted" | "dark";

export const BACKGROUND: Record<Background, string> = {
  default: "",
  surface: "bg-surface",
  muted: "bg-surface-muted",
  dark: "grain bg-night text-white",
};

export function backgroundOf(data: Data, fallback: Background = "default"): Background {
  const value = str(data, "background");
  return value in BACKGROUND ? (value as Background) : fallback;
}

/** The standard section heading, with an id for aria-labelledby. Renders nothing without a title. */
export function Heading({
  id,
  data,
  tone = "dark",
  align,
  className,
}: {
  id: string;
  data: Data;
  tone?: "dark" | "light";
  align?: "left" | "center";
  className?: string;
}) {
  const title = str(data, "title");
  if (!title) return null;
  return (
    <SectionHeading
      id={`${id}-heading`}
      kicker={str(data, "kicker")}
      title={title}
      accent={strings(data, "accent")}
      description={str(data, "description") || undefined}
      align={align ?? (str(data, "align") === "center" ? "center" : "left")}
      tone={tone}
      className={className}
    />
  );
}

export const headingId = (id: string, data: Data) => (str(data, "title") ? `${id}-heading` : undefined);

// --- Buttons ------------------------------------------------------------------------------------

type ButtonStyle = "primary" | "secondary";

function variantFor(style: ButtonStyle, tone: "dark" | "light") {
  if (tone === "light") return style === "primary" ? "light" : "outlineLight";
  return style === "primary" ? "primary" : "outline";
}

function external(href: string) {
  return /^https:\/\//.test(href);
}

/** One of a section's "Buttons" (actions). Primary buttons point up-right, as before. */
export function ActionButton({
  action,
  tone = "dark",
  size = "lg",
}: {
  action: Data;
  tone?: "dark" | "light";
  size?: "md" | "lg";
}) {
  const label = str(action, "label");
  const href = str(action, "href");
  if (!label || !href) return null;
  const style: ButtonStyle = str(action, "style") === "secondary" ? "secondary" : "primary";
  const content = (
    <>
      {label}
      {style === "primary" && (
        <ArrowUpRight
          className="size-4 transition-transform group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5"
          aria-hidden="true"
        />
      )}
    </>
  );
  const className = button(variantFor(style, tone), size);
  return external(href) ? (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {content}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}

export function Actions({ data, tone = "dark", size = "lg", className = "" }: { data: Data; tone?: "dark" | "light"; size?: "md" | "lg"; className?: string }) {
  const list = items(data, "actions");
  if (list.length === 0) return null;
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:flex-wrap ${className}`}>
      {list.map((action, i) => (
        <ActionButton key={i} action={action} tone={tone} size={size} />
      ))}
    </div>
  );
}

/** The single "link button" of a section (ctaLabel/ctaHref/ctaStyle), with an arrow. */
export function CtaLink({
  data,
  tone = "dark",
  className = "",
  size = "md",
}: {
  data: Data;
  tone?: "dark" | "light";
  className?: string;
  size?: "md" | "lg";
}) {
  const label = str(data, "ctaLabel");
  const href = str(data, "ctaHref");
  if (!label || !href) return null;
  const style: ButtonStyle = str(data, "ctaStyle") === "primary" ? "primary" : "secondary";
  const classes = button(variantFor(style, tone), size, className);
  const content = (
    <>
      {label} <ArrowRight className="size-4" aria-hidden="true" />
    </>
  );
  return external(href) ? (
    <a href={href} className={classes} target="_blank" rel="noopener noreferrer">
      {content}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <Link href={href} className={classes}>
      {content}
    </Link>
  );
}

/** Heading on the left, link button on the right (wide screens). */
export function HeadingRow({ id, data, tone = "dark" }: { id: string; data: Data; tone?: "dark" | "light" }) {
  const hasCta = Boolean(str(data, "ctaLabel") && str(data, "ctaHref"));
  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
      <Heading id={id} data={data} tone={tone} />
      {hasCta && (
        <Reveal>
          <CtaLink data={data} tone={tone} className="shrink-0" />
        </Reveal>
      )}
    </div>
  );
}

export function Skeleton({ className = "h-96" }: { className?: string }) {
  return <div className={`animate-pulse rounded-[1.5rem] bg-surface-muted ${className}`} aria-hidden="true" />;
}
