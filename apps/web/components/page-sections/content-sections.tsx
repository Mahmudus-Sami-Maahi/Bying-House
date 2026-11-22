import { BadgeCheck, Check, Quote } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { DesignShowcase } from "@/components/home/design-showcase";
import { ParallaxImage } from "@/components/motion/parallax-image";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { FeatureGrid, InquiryCta, Marquee, Split } from "@/components/sections/blocks";
import { lead } from "@/components/ui";
import { iconFor } from "@/lib/icons";
import { motionStrength } from "@/lib/motion";
import { photo } from "@/lib/site";
import {
  Actions,
  BACKGROUND,
  backgroundOf,
  CtaLink,
  Heading,
  HeadingRow,
  headingId,
  image,
  imageList,
  items,
  str,
  strings,
  type SectionProps,
} from "./shared";

/*
 * Section types whose content is entirely in the section's own data. Types
 * that also show shared lists (values, services, figures…) are in
 * collection-sections.tsx.
 */

const vertical = (bg: string) => (bg === "default" ? "py-24 lg:py-36" : "py-24 lg:py-32");

// --- marquee (custom words) -------------------------------------------------------------

export function MarqueeBand({ words, label }: { words: string[]; label: string }) {
  if (words.length === 0) return null;
  return (
    <div className="border-b border-line bg-surface">
      <Marquee items={words} label={label} />
    </div>
  );
}

// --- showcase ------------------------------------------------------------------------------

export function ShowcaseSection({ id, data }: SectionProps) {
  const stages = items(data, "stages").flatMap((s) => {
    const img = image(s, "image");
    return img ? [{ title: str(s, "title"), body: str(s, "body"), image: img.url, alt: str(s, "alt") || img.alt }] : [];
  });
  return (
    <section className="grain relative overflow-hidden bg-night py-24 text-white lg:py-36" aria-labelledby={headingId(id, data)}>
      <div
        aria-hidden="true"
        className="absolute top-1/4 -left-40 size-[34rem] animate-[drift_22s_ease-in-out_infinite] rounded-full bg-gold/15 blur-3xl"
      />
      <div className="container-page relative">
        <HeadingRow id={id} data={data} tone="light" />
        {stages.length > 0 && (
          <div className="mt-16">
            <DesignShowcase stages={stages} />
          </div>
        )}
      </div>
    </section>
  );
}

// --- numbered_cards --------------------------------------------------------------------------

export function NumberedCardsSection({ id, data }: SectionProps) {
  const bg = backgroundOf(data);
  const style = str(data, "style");
  const list = items(data, "items");
  const linkLabel = str(data, "linkLabel");
  const linkHref = str(data, "linkHref");
  const n = (i: number) => String(i + 1).padStart(2, "0");

  let grid: React.ReactNode;
  if (style === "joined") {
    grid = (
      <Stagger as="ol" className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-2 lg:grid-cols-4">
        {list.map((m, i) => (
          <StaggerItem as="li" key={i} className="bg-surface p-8 lg:p-10">
            <span className="font-display text-5xl text-gold/70">{n(i)}</span>
            <h3 className="mt-6 text-lg font-semibold text-ink">{str(m, "title")}</h3>
            <p className="mt-3 text-[0.9375rem] leading-7 text-muted">{str(m, "body")}</p>
          </StaggerItem>
        ))}
      </Stagger>
    );
  } else if (style === "link-cards") {
    grid = (
      <Stagger as="ol" className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {list.map((m, i) => (
          <StaggerItem
            as="li"
            key={i}
            className="group flex flex-col rounded-[1.5rem] border border-line bg-surface p-8 transition-colors duration-500 hover:bg-ink"
          >
            <span className="font-display text-4xl text-gold/70 group-hover:text-gold-bright">{n(i)}</span>
            <h3 className="mt-6 font-display text-2xl font-medium text-ink group-hover:text-white">{str(m, "title")}</h3>
            <p className="mt-3 flex-1 text-[0.9375rem] leading-7 text-muted group-hover:text-white/70">{str(m, "body")}</p>
            {linkLabel && linkHref && (
              <Link href={linkHref} className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-gold group-hover:text-gold-bright">
                {linkLabel} <ArrowUpRight className="size-4" aria-hidden="true" />
                <span className="sr-only">: {str(m, "title")}</span>
              </Link>
            )}
          </StaggerItem>
        ))}
      </Stagger>
    );
  } else {
    grid = (
      <Stagger as="ol" className="mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {list.map((p, i) => (
          <StaggerItem as="li" key={i} className="rounded-[1.5rem] border border-line bg-surface p-8 shadow-card">
            <span className="font-display text-5xl text-gold/60">{n(i)}</span>
            <h3 className="mt-6 font-display text-2xl font-medium text-ink">{str(p, "title")}</h3>
            <p className="mt-3 text-[0.9375rem] leading-7 text-muted">{str(p, "body")}</p>
          </StaggerItem>
        ))}
      </Stagger>
    );
  }

  return (
    <section className={`${BACKGROUND[bg]} ${vertical(bg)}`} aria-labelledby={headingId(id, data)}>
      <div className="container-page">
        <Heading id={id} data={data} />
        {grid}
      </div>
    </section>
  );
}

// --- gallery -----------------------------------------------------------------------------------

const MOSAIC = [
  { cls: "col-span-2 row-span-2", sizes: "(min-width: 1024px) 50vw, 100vw" },
  { cls: "", sizes: "(min-width: 1024px) 25vw, 50vw" },
  { cls: "", sizes: "(min-width: 1024px) 25vw, 50vw" },
  { cls: "col-span-2 lg:col-span-1", sizes: "(min-width: 1024px) 25vw, 50vw" },
  { cls: "col-span-2 lg:col-span-1", sizes: "(min-width: 1024px) 25vw, 50vw" },
];

export function GallerySection({ id, data }: SectionProps) {
  const bg = backgroundOf(data);
  const images = imageList(data, "images");
  if (str(data, "layout") === "triptych") {
    return (
      <section className={`${BACKGROUND[bg]} py-24 lg:py-32`} aria-labelledby={headingId(id, data)}>
        <div className="container-page grid items-center gap-14 lg:grid-cols-[1.1fr_1fr]">
          <div className="grid grid-cols-3 gap-4">
            {images.slice(0, 3).map((img, i) => (
              <Reveal key={`${img.url}-${i}`} delay={i * 0.1} className={i === 1 ? "mt-12" : ""}>
                <div className="relative aspect-[3/5] overflow-hidden rounded-[1.25rem]">
                  <Image src={photo(img.url, 700)} alt={img.alt} fill sizes="(min-width: 1024px) 18vw, 33vw" className="object-cover" />
                </div>
              </Reveal>
            ))}
          </div>
          <div>
            <Heading id={id} data={data} />
            <Reveal delay={0.2} className="mt-10">
              <Actions data={data} size="md" />
            </Reveal>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className={`container-page ${vertical("default")}`} aria-labelledby={headingId(id, data)}>
      <Heading id={id} data={data} />
      <div className="mt-16 grid auto-rows-[220px] grid-cols-2 gap-4 sm:auto-rows-[260px] lg:grid-cols-4">
        {images.slice(0, MOSAIC.length).map((tile, i) => (
          <Reveal key={`${tile.url}-${i}`} delay={i * 0.08} className={MOSAIC[i].cls}>
            <ParallaxImage id={tile.url} alt={tile.alt} strength={motionStrength(10, data.motion)} className="h-full rounded-[1.25rem]" sizes={MOSAIC[i].sizes} width={1200} />
          </Reveal>
        ))}
      </div>
      {items(data, "actions").length > 0 && (
        <Reveal className="mt-12 flex justify-center">
          <Actions data={data} size="md" />
        </Reveal>
      )}
    </section>
  );
}

// --- palette -----------------------------------------------------------------------------------

export function PaletteSection({ id, data }: SectionProps) {
  const colours = items(data, "colours");
  const images = imageList(data, "images");
  return (
    <section className="grain bg-night py-24 text-white lg:py-32" aria-labelledby={headingId(id, data)}>
      <div className="container-page grid gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <Heading id={id} data={data} tone="light" />
          <Stagger as="ul" className="mt-12 grid grid-cols-3 gap-3 sm:grid-cols-6">
            {colours.map((c, i) => (
              <StaggerItem as="li" key={i} className="text-center">
                <span
                  className="block aspect-[3/4] rounded-xl border border-white/10 transition-transform duration-500 hover:-translate-y-2"
                  style={{ background: /^#[0-9a-f]{6}$/i.test(str(c, "hex")) ? str(c, "hex") : undefined }}
                />
                <span className="mt-2 block text-xs text-white/60">{str(c, "name")}</span>
              </StaggerItem>
            ))}
          </Stagger>
        </div>
        <ImageTrio images={images} motion={data.motion} />
      </div>
    </section>
  );
}

/** One tall image beside two square ones (palette); the region list uses a wide one above two squares. */
function ImageTrio({ images, wideFirst = false, motion }: { images: { url: string; alt: string }[]; wideFirst?: boolean; motion?: unknown }) {
  const strength = motionStrength(14, motion);
  if (images.length === 0) return null;
  const [first, ...rest] = images;
  return (
    <div className="grid grid-cols-2 gap-4">
      <ParallaxImage
        id={first.url}
        alt={first.alt}
        className={wideFirst ? "col-span-2 aspect-[16/10] rounded-[1.5rem]" : "row-span-2 aspect-[3/5] rounded-[1.5rem]"}
        sizes={wideFirst ? "(min-width: 1024px) 45vw, 100vw" : "25vw"}
        strength={strength}
      />
      {rest.slice(0, 2).map((img, i) => (
        <ParallaxImage key={`${img.url}-${i}`} id={img.url} alt={img.alt} className="aspect-square rounded-[1.5rem]" sizes="25vw" width={900} strength={strength} />
      ))}
    </div>
  );
}

// --- region_list ---------------------------------------------------------------------------------

export function RegionListSection({ id, data }: SectionProps) {
  const regions = items(data, "regions");
  return (
    <section className="grain bg-night py-24 text-white lg:py-32" aria-labelledby={headingId(id, data)}>
      <div className="container-page grid gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <Heading id={id} data={data} tone="light" />
          <ul className="mt-12 divide-y divide-white/10 border-y border-white/10">
            {regions.map((r, i) => (
              <Reveal as="li" key={i} delay={i * 0.08} className="flex items-baseline justify-between gap-6 py-6">
                <span className="font-display text-3xl">{str(r, "name")}</span>
                <span className="text-right text-sm text-white/60">{str(r, "detail")}</span>
              </Reveal>
            ))}
          </ul>
        </div>
        <ImageTrio images={imageList(data, "images")} wideFirst motion={data.motion} />
      </div>
    </section>
  );
}

// --- cta (inquiry banner) -------------------------------------------------------------------------

export function InquiryBannerSection({ data }: SectionProps) {
  const img = image(data, "image");
  return (
    <InquiryCta
      kicker={str(data, "kicker") || undefined}
      title={str(data, "title") || undefined}
      accent={strings(data, "accent")}
      description={str(data, "description") || undefined}
      image={img?.url ?? ""}
      motion={str(data, "motion")}
    />
  );
}

// --- intro ------------------------------------------------------------------------------------------

export function IntroSection({ id, data }: SectionProps) {
  return (
    <section className="container-page py-24 lg:py-32" aria-labelledby={headingId(id, data)}>
      <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
        <Heading id={id} data={data} />
        <Reveal delay={0.1} className="space-y-5 text-lg leading-8 text-muted">
          {strings(data, "paragraphs").map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

// --- statement_cards / statement ---------------------------------------------------------------------

export function StatementCardsSection({ data }: SectionProps) {
  const cards = items(data, "items");
  return (
    <section className="grain bg-night py-24 text-white lg:py-32" aria-label={cards.map((c) => str(c, "label")).join(" and ") || undefined}>
      <div className="container-page grid gap-6 lg:grid-cols-2">
        {cards.map((card, i) => {
          const Icon = iconFor(str(card, "icon"));
          return (
            <Reveal key={i} delay={i * 0.12} className="rounded-[1.75rem] border border-white/10 bg-night-soft p-10 lg:p-14">
              <Icon className="size-9 text-gold-bright" strokeWidth={1.25} aria-hidden="true" />
              <h2 className="mt-8 text-xs font-semibold tracking-[0.24em] text-gold-bright uppercase">{str(card, "label")}</h2>
              <p className="mt-5 font-display text-3xl leading-snug font-medium sm:text-4xl">{str(card, "text")}</p>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

export function StatementSection({ id, data }: SectionProps) {
  return (
    <section className="grain bg-night py-24 text-white lg:py-32" aria-labelledby={headingId(id, data)}>
      <div className="container-page grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
        <Heading id={id} data={data} tone="light" />
        <Reveal delay={0.15}>
          <p className="font-display text-3xl leading-snug sm:text-4xl">{str(data, "text")}</p>
        </Reveal>
      </div>
    </section>
  );
}

// --- principles -----------------------------------------------------------------------------------------

export function PrinciplesSection({ id, data }: SectionProps) {
  return (
    <section className="bg-surface-muted py-24 lg:py-32" aria-labelledby={headingId(id, data)}>
      <div className="container-page grid gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <Heading id={id} data={data} />
          {str(data, "ctaLabel") && (
            <Reveal delay={0.2} className="mt-10">
              <CtaLink data={data} />
            </Reveal>
          )}
        </div>
        <Stagger as="ul" className="space-y-4 self-center">
          {strings(data, "items").map((p, i) => (
            <StaggerItem as="li" key={i} className="rounded-2xl border border-line bg-surface p-7 font-display text-2xl leading-snug text-ink">
              {p}
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

// --- materials --------------------------------------------------------------------------------------------

export function MaterialsSection({ id, data }: SectionProps) {
  const words = strings(data, "items");
  return (
    <section className="grain bg-night py-24 text-white lg:py-32" aria-labelledby={headingId(id, data)}>
      <div className="container-page">
        <Heading id={id} data={data} tone="light" />
      </div>
      {words.length > 0 && (
        <div className="mt-14 border-y border-white/10">
          <Marquee items={words} tone="light" label={str(data, "title") || "Materials"} />
        </div>
      )}
      <Stagger as="ul" className="container-page mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {items(data, "facts").map((c, i) => (
          <StaggerItem as="li" key={i} className="border-t border-white/15 pt-6">
            <p className="font-display text-4xl text-gold-bright">{str(c, "value")}</p>
            <p className="mt-3 text-sm leading-6 text-white/65">{str(c, "label")}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// --- md_message --------------------------------------------------------------------------------------------

export function MessageSection({ id, data, signature }: SectionProps & { signature: React.ReactNode }) {
  return (
    <section className="container-page py-24 lg:py-36" aria-labelledby={`${id}-heading`}>
      <div className="mx-auto max-w-4xl">
        <Reveal>
          <Quote className="size-14 text-gold" strokeWidth={1} aria-hidden="true" />
          <h2 id={`${id}-heading`} className="sr-only">
            Leadership message
          </h2>
          <p className="mt-6 font-display text-3xl leading-snug font-medium text-ink sm:text-4xl lg:text-5xl">{str(data, "headline")}</p>
        </Reveal>
        <div className="mt-14 grid gap-6 text-lg leading-8 text-ink-soft md:grid-cols-2 md:gap-x-12">
          {strings(data, "paragraphs").map((p, i) => (
            <Reveal key={i} delay={i * 0.08}>
              <p>{p}</p>
            </Reveal>
          ))}
        </div>
        {signature}
      </div>
    </section>
  );
}

// --- rich_text ----------------------------------------------------------------------------------------------

export function RichTextSection({ id, data }: SectionProps) {
  return (
    <section className="container-page py-20 lg:py-28" aria-labelledby={headingId(id, data)}>
      <div className="mx-auto max-w-3xl">
        <Heading id={id} data={data} />
        <div className="space-y-5 text-[1.0625rem] leading-8 text-ink-soft [&:not(:first-child)]:mt-10">
          {strings(data, "intro").map((p, i) => (
            <p key={i} className={i === 0 ? lead : undefined}>
              {p}
            </p>
          ))}
        </div>
        {items(data, "blocks").map((block, i) => (
          <div key={i} className="mt-12">
            {str(block, "heading") && <h2 className="font-display text-3xl font-medium text-ink">{str(block, "heading")}</h2>}
            <div className="mt-4 space-y-4 text-[1.0625rem] leading-8 text-ink-soft">
              {strings(block, "paragraphs").map((p, j) => (
                <p key={j}>{p}</p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// --- split (only the parts that are pure content; lists come from collection-sections) ------------------------

export function SplitSection({
  id,
  data,
  list,
  badgeValue,
  certifications,
}: SectionProps & { list?: React.ReactNode; badgeValue?: React.ReactNode; certifications?: React.ReactNode }) {
  const bg = backgroundOf(data);
  const img = image(data, "image");
  const paragraphs = strings(data, "paragraphs");
  const facts = items(data, "facts");
  const badgeStyle = str(data, "badgeStyle");
  const badgeText = str(data, "badgeText");

  const badge =
    badgeStyle === "card" ? (
      <div className="absolute -right-4 -bottom-8 hidden w-60 rounded-2xl bg-ink p-6 text-white shadow-lift sm:block lg:-right-10">
        <p className="font-display text-5xl">{badgeValue ?? str(data, "badgeValue")}</p>
        {badgeText && <p className="mt-2 text-sm leading-6 text-white/70">{badgeText}</p>}
      </div>
    ) : badgeStyle === "pill" && badgeText ? (
      <div className="absolute -bottom-6 -left-4 hidden items-center gap-3 rounded-full bg-surface px-5 py-3 shadow-lift sm:flex lg:-left-8">
        <BadgeCheck className="size-6 text-gold" aria-hidden="true" />
        <span className="text-sm font-semibold text-ink">{badgeText}</span>
      </div>
    ) : undefined;

  const content = (
    <Split image={img?.url ?? ""} imageAlt={str(data, "imageAlt") || img?.alt || ""} reverse={str(data, "imageSide") === "right"} badge={badge} motion={str(data, "motion")}>
      <Heading id={id} data={data} />
      {paragraphs.length > 0 && (
        <Reveal delay={0.15}>
          {paragraphs.map((p, i) => (
            <p key={i} className={i === 0 ? `mt-6 ${lead}` : "mt-5 leading-7 text-muted"}>
              {p}
            </p>
          ))}
        </Reveal>
      )}
      {facts.length > 0 && (
        <Reveal delay={0.25} className="mt-10 grid grid-cols-3 gap-4 border-t border-line pt-8">
          {facts.map((fact, i) => (
            <div key={i}>
              <p className="font-display text-4xl text-ink">{str(fact, "value")}</p>
              <p className="mt-1 text-xs leading-5 text-muted">{str(fact, "label")}</p>
            </div>
          ))}
        </Reveal>
      )}
      {list}
      {str(data, "ctaLabel") && (
        <Reveal delay={0.2} className="mt-12">
          <CtaLink data={data} />
        </Reveal>
      )}
    </Split>
  );

  if (bg === "default") {
    return (
      <section className="container-page py-24 lg:py-36" aria-labelledby={headingId(id, data)}>
        {content}
        {certifications}
      </section>
    );
  }
  return (
    <section className={`${BACKGROUND[bg]} py-24 lg:py-32`} aria-labelledby={headingId(id, data)}>
      <div className="container-page">
        {content}
        {certifications}
      </div>
    </section>
  );
}

/** A static list for the split section ("The items below"). */
export function SplitCustomList({ data }: SectionProps) {
  const style = str(data, "listStyle");
  const list = items(data, "listItems");
  if (list.length === 0) return null;
  if (style === "check-cards") {
    return (
      <Stagger as="ul" className="mt-10 grid gap-3 sm:grid-cols-2">
        {list.map((t, i) => (
          <StaggerItem as="li" key={i} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-[0.9375rem] text-ink-soft">
            <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
            <span>
              {str(t, "title")}
              {str(t, "body") && <span className="mt-1 block text-sm text-muted">{str(t, "body")}</span>}
            </span>
          </StaggerItem>
        ))}
      </Stagger>
    );
  }
  return <SplitList style={style} entries={list.map((t) => ({ title: str(t, "title"), body: str(t, "body") }))} />;
}

/** Renders split-section list entries in the chosen style (shared with lists from Website content). */
export function SplitList({ style, entries }: { style: string; entries: { title: string; body?: string }[] }) {
  if (entries.length === 0) return null;
  switch (style) {
    case "numbered":
      return (
        <Stagger as="ol" className="mt-10 space-y-6">
          {entries.map((q, i) => (
            <StaggerItem as="li" key={i} className="flex gap-5 border-b border-line pb-6 last:border-0">
              <span className="font-display text-2xl text-gold">{String(i + 1).padStart(2, "0")}</span>
              <span>
                <span className="block font-semibold text-ink">{q.title}</span>
                {q.body && <span className="mt-1 block text-[0.9375rem] leading-7 text-muted">{q.body}</span>}
              </span>
            </StaggerItem>
          ))}
        </Stagger>
      );
    case "step-cards":
      return (
        <Stagger as="ol" className="mt-10 grid gap-4 sm:grid-cols-2">
          {entries.map((q, i) => (
            <StaggerItem as="li" key={i} className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-xs font-semibold tracking-[0.2em] text-gold uppercase">Step {i + 1}</p>
              <p className="mt-2 font-semibold text-ink">{q.title}</p>
              {q.body && <p className="mt-1 text-sm leading-6 text-muted">{q.body}</p>}
            </StaggerItem>
          ))}
        </Stagger>
      );
    case "cards":
      return (
        <Stagger as="ul" className="mt-10 space-y-4">
          {entries.map((r, i) => (
            <StaggerItem as="li" key={i} className="rounded-2xl border border-line bg-surface p-5">
              <p className="font-display text-2xl text-ink">{r.title}</p>
              {r.body && <p className="mt-1 text-sm leading-6 text-muted">{r.body}</p>}
            </StaggerItem>
          ))}
        </Stagger>
      );
    case "check-cards":
      return (
        <Stagger as="ul" className="mt-10 grid gap-3 sm:grid-cols-2">
          {entries.map((t, i) => (
            <StaggerItem as="li" key={i} className="flex items-start gap-3 rounded-xl border border-line bg-surface p-4 text-[0.9375rem] text-ink-soft">
              <Check className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden="true" />
              {t.title}
            </StaggerItem>
          ))}
        </Stagger>
      );
    default:
      return (
        <Stagger as="ul" className="mt-10 grid gap-4 sm:grid-cols-2">
          {entries.map((v, i) => (
            <StaggerItem as="li" key={i} className="flex gap-3">
              <span className="mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-gold-soft text-gold">
                <Check className="size-3" aria-hidden="true" />
              </span>
              <span className="text-[0.9375rem] font-medium text-ink">{v.title}</span>
            </StaggerItem>
          ))}
        </Stagger>
      );
  }
}

// --- feature_list (static cards) --------------------------------------------------------------------------

export function FeatureCards({ data }: SectionProps) {
  const cards = items(data, "items").map((c) => ({ icon: iconFor(str(c, "icon")), title: str(c, "title"), body: str(c, "body") }));
  return <FeatureGridFor data={data} cards={cards} />;
}

/** FeatureGrid with the section's column / numbering options. */
export function FeatureGridFor({ data, cards }: { data: SectionProps["data"]; cards: { icon: ReturnType<typeof iconFor>; title: string; body: string }[] }) {
  const columns = Number(str(data, "columns")) as 2 | 3 | 4;
  return <FeatureGrid items={cards} columns={[2, 3, 4].includes(columns) ? columns : 3} numbered={data.numbered === true} />;
}
