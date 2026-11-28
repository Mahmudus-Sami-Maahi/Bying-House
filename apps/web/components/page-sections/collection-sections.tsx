import { Check, Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import Image from "next/image";
import { LogoMark } from "@/components/brand/logo";
import { CategoryCard } from "@/components/collections/category-card";
import { CategoryShowcaseCard } from "@/components/collections/category-showcase-card";
import { CollectionsExplorer } from "@/components/collections/collections-explorer";
import { InquiryForm } from "@/components/forms/inquiry-form";
import { JsonLd } from "@/components/json-ld";
import { AnimatedHeading } from "@/components/motion/animated-heading";
import { Counter } from "@/components/motion/counter";
import { ParallaxImage } from "@/components/motion/parallax-image";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { TestimonialCarousel } from "@/components/motion/testimonials";
import { Marquee, StatsBand } from "@/components/sections/blocks";
import { button, eyebrowLight } from "@/components/ui";
import {
  findPage,
  getAllStyles,
  getCapabilities,
  getCategories,
  getCategoryShowcase,
  getManagingDirector,
  getMarkets,
  getProcess,
  getQualitySteps,
  getServices,
  getSite,
  getSiteBlocks,
  getStandards,
  getStats,
  getSustainability,
  getTestimonials,
  getValues,
  whatsappLink,
} from "@/lib/content/loaders";
import { motionStrength } from "@/lib/motion";
import { absoluteUrl, photo } from "@/lib/site";
import { FeatureCards, FeatureGridFor, MarqueeBand, MessageSection, SplitCustomList, SplitList, SplitSection } from "./content-sections";
import {
  BACKGROUND,
  backgroundOf,
  CtaLink,
  Heading,
  HeadingRow,
  headingId,
  image,
  num,
  str,
  strings,
  type SectionProps,
} from "./shared";

/*
 * Section types that show lists managed elsewhere in the admin (values,
 * services, figures, categories…). Each reads its list through the cached
 * loaders, so an edit to the list refreshes every page that shows it.
 */

const statsGroupOf = (value: string): "HEADLINE" | "CAPACITY" | null =>
  value === "HEADLINE" || value === "CAPACITY" ? value : null;

// --- marquee -------------------------------------------------------------------------------------

export async function MarqueeSection({ data }: SectionProps) {
  const words = str(data, "source") === "markets" ? await getMarkets() : strings(data, "items");
  return <MarqueeBand words={words} label={str(data, "label")} />;
}

// --- split -----------------------------------------------------------------------------------------

export async function SplitWithLists(props: SectionProps) {
  const { data } = props;
  const source = str(data, "listSource");
  const limit = num(data, "listLimit") ?? undefined;
  let list: React.ReactNode = null;
  if (source === "custom") list = <SplitCustomList {...props} />;
  else if (source === "values") {
    const values = (await getValues()).slice(0, limit);
    list = <SplitList style={str(data, "listStyle")} entries={values.map((v) => ({ title: v.title }))} />;
  } else if (source === "quality-steps") {
    const steps = (await getQualitySteps()).slice(0, limit);
    list = <SplitList style={str(data, "listStyle")} entries={steps} />;
  }
  const caption = str(data, "certificationsCaption");
  const certifications = caption ? (
    <Reveal className="mt-20">
      <p className="text-center text-xs font-semibold tracking-[0.24em] text-muted uppercase">{caption}</p>
      <CertificationStrip />
    </Reveal>
  ) : undefined;
  return <SplitSection {...props} list={list} certifications={certifications} />;
}

async function CertificationStrip() {
  const standards = await getStandards();
  return (
    <ul className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
      {standards.map((s, i) => (
        <li key={`${i}-${s.name}`} className="bg-surface px-6 py-7 text-center">
          <p className="font-display text-2xl font-medium text-ink">{s.name}</p>
          <p className="mt-1 text-xs text-muted">{s.note}</p>
        </li>
      ))}
    </ul>
  );
}

// --- certifications ----------------------------------------------------------------------------------

export async function CertificationsSection({ id, data }: SectionProps) {
  const standards = await getStandards();
  return (
    <section className="container-page py-24 lg:py-32" aria-labelledby={headingId(id, data)}>
      <Heading id={id} data={data} />
      <Stagger as="ul" className="mt-14 grid grid-cols-2 gap-4 md:grid-cols-4">
        {standards.map((s, i) => (
          <StaggerItem
            as="li"
            key={`${i}-${s.name}`}
            className="group rounded-2xl border border-line bg-surface p-6 transition-colors duration-500 hover:border-gold hover:bg-gold-soft"
          >
            <p className="font-display text-2xl font-medium text-ink">{s.name}</p>
            <p className="mt-2 text-sm text-muted">{s.note}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// --- category_grid / style_gallery ------------------------------------------------------------------------

export async function CategoryGridSection(props: SectionProps) {
  // "Three columns" (the Collections page) is the image-led showcase; "Featured mosaic" (home) keeps its tiles.
  if (str(props.data, "layout") !== "featured") return <CategoryShowcaseSection {...props} />;
  const { id, data } = props;
  const bg = backgroundOf(data, "surface");
  const categories = (await getCategories()).slice(0, num(data, "limit") ?? undefined);
  const featured = true;
  // Featured mosaic, 4 columns: double-width tiles are added only where they
  // complete the last row (10 cards → tiles 1 and 8 wide; 7 or 11 → tile 1
  // wide). Any other count keeps every card single so no row has a gap.
  const n = categories.length;
  const wideTiles = n === 10 ? [0, 7] : (n + 1) % 4 === 0 ? [0] : [];
  const wide = (i: number) => featured && wideTiles.includes(i);
  return (
    <section className={`${BACKGROUND[bg]} py-24 lg:py-32`} aria-labelledby={headingId(id, data)}>
      <div className="container-page">
        <HeadingRow id={id} data={data} />
        <Stagger as="ul" className={`mt-14 grid gap-5 sm:grid-cols-2 ${featured ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {categories.map((c, i) => (
            <StaggerItem as="li" key={c.slug} className={wide(i) ? "sm:col-span-2 lg:col-span-2" : ""}>
              <CategoryCard
                category={c}
                index={i}
                sizes={
                  wide(i)
                    ? "(min-width: 1024px) 50vw, 100vw"
                    : featured
                      ? undefined
                      : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                }
                className={featured ? "h-full" : undefined}
              />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

/**
 * Collections showcase: one large card per published category (nothing else). Each card opens the
 * category's own page, where its styles are listed.
 */
async function CategoryShowcaseSection({ id, data }: SectionProps) {
  const bg = backgroundOf(data, "surface");
  const categories = (await getCategoryShowcase()).slice(0, num(data, "limit") ?? undefined);
  const sizes = "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";
  return (
    <section className={`${BACKGROUND[bg]} py-24 lg:py-32`} aria-labelledby={headingId(id, data)}>
      <div className="container-page">
        <HeadingRow id={id} data={data} />
        <Stagger as="ul" className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {categories.map((c, i) => (
            <StaggerItem as="li" key={c.slug}>
              <CategoryShowcaseCard category={c} index={i} sizes={sizes} />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

export async function StyleGallerySection({ id, data }: SectionProps) {
  const [styles, categories] = await Promise.all([getAllStyles(), getCategories()]);
  return (
    <section className="container-page py-20 lg:py-28" aria-labelledby={headingId(id, data)}>
      <Heading id={id} data={data} className="mb-12" />
      <CollectionsExplorer styles={styles} categories={categories.map((c) => ({ slug: c.slug, short: c.short, name: c.name }))} />
    </section>
  );
}

// --- feature_list ------------------------------------------------------------------------------------------

export async function FeatureListSection(props: SectionProps) {
  const { id, data } = props;
  const bg = backgroundOf(data);
  const source = str(data, "source");
  const cards = source === "capabilities" ? await getCapabilities() : source === "values" ? await getValues() : null;
  const grid = cards ? <FeatureGridFor data={data} cards={cards} /> : <FeatureCards {...props} />;
  const statsGroup = statsGroupOf(str(data, "statsPanel"));
  const panel = statsGroup ? (
    <div className="mt-24 rounded-[2rem] bg-night p-10 lg:p-16">
      <StatsBand stats={await getStats(statsGroup)} />
    </div>
  ) : null;

  if (str(data, "layout") === "side") {
    return (
      <section className={`${BACKGROUND[bg]} py-24 lg:py-36`} aria-labelledby={headingId(id, data)}>
        <div className="container-page">
          <div className="grid gap-12 lg:grid-cols-[1fr_1.6fr] lg:gap-20">
            <div className="lg:sticky lg:top-32 lg:self-start">
              <Heading id={id} data={data} />
              {str(data, "ctaLabel") && (
                <Reveal delay={0.2} className="mt-10">
                  <CtaLink data={data} />
                </Reveal>
              )}
            </div>
            {grid}
          </div>
          {panel}
        </div>
      </section>
    );
  }
  return (
    <section className={`${BACKGROUND[bg]} ${bg === "default" ? "py-24 lg:py-36" : "py-24 lg:py-32"}`} aria-labelledby={headingId(id, data)}>
      <div className="container-page">
        <HeadingRow id={id} data={data} />
        <div className="mt-16">{grid}</div>
        {panel}
      </div>
    </section>
  );
}

// --- steps ---------------------------------------------------------------------------------------------------

export async function StepsSection({ id, data }: SectionProps) {
  const process = await getProcess();
  if (str(data, "style") === "dark") {
    return (
      <section className="grain bg-night py-24 text-white lg:py-32" aria-labelledby={headingId(id, data)}>
        <div className="container-page">
          <Heading id={id} data={data} tone="light" />
          <Stagger as="ol" className="relative mt-16 grid gap-10 md:grid-cols-2 lg:grid-cols-3">
            {process.map((p) => (
              <StaggerItem as="li" key={p.step} className="relative border-t border-white/15 pt-8">
                <span className="absolute -top-px left-0 h-px w-16 bg-gold-bright" aria-hidden="true" />
                <span className="font-display text-5xl text-white/20">{p.step}</span>
                <h3 className="mt-4 text-xl font-semibold">{p.title}</h3>
                <p className="mt-3 leading-7 text-white/65">{p.body}</p>
              </StaggerItem>
            ))}
          </Stagger>
          {str(data, "ctaLabel") && (
            <Reveal className="mt-16">
              <CtaLink data={data} tone="light" size="lg" />
            </Reveal>
          )}
        </div>
      </section>
    );
  }
  return (
    <section className="container-page py-24 lg:py-32" aria-labelledby={headingId(id, data)}>
      <Heading id={id} data={data} />
      <Stagger as="ol" className="mt-16 grid gap-px overflow-hidden rounded-2xl border border-line bg-line md:grid-cols-2 lg:grid-cols-3">
        {process.map((p) => (
          <StaggerItem as="li" key={p.step} className="bg-surface p-8 lg:p-10">
            <span className="font-display text-4xl text-gold/70">{p.step}</span>
            <h3 className="mt-5 text-lg font-semibold text-ink">{p.title}</h3>
            <p className="mt-3 text-[0.9375rem] leading-7 text-muted">{p.body}</p>
          </StaggerItem>
        ))}
      </Stagger>
      {str(data, "ctaLabel") && (
        <Reveal className="mt-16">
          <CtaLink data={data} size="lg" />
        </Reveal>
      )}
    </section>
  );
}

// --- pillars ---------------------------------------------------------------------------------------------------

export async function PillarsSection({ id, data }: SectionProps) {
  const pillars = (await getSustainability()).slice(0, num(data, "limit") ?? undefined);
  if (str(data, "layout") === "alternating") {
    return (
      <section className="pb-12" aria-labelledby={headingId(id, data)} aria-label={str(data, "title") ? undefined : "Pillars of our sustainability programme"}>
        {str(data, "title") && (
          <div className="container-page pt-24 pb-14 lg:pt-32">
            <Heading id={id} data={data} />
          </div>
        )}
        <ul className="container-page space-y-6">
          {pillars.map(({ icon: Icon, title, body, image: img }, i) => (
            <Reveal as="li" key={`${i}-${title}`}>
              <article className={`grid overflow-hidden rounded-[2rem] bg-surface shadow-card md:grid-cols-2 ${i % 2 ? "md:[&>*:first-child]:order-2" : ""}`}>
                <div className="relative min-h-[18rem] bg-surface-muted md:min-h-[26rem]">
                  {img && <Image src={photo(img, 1400)} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />}
                </div>
                <div className="flex flex-col justify-center p-8 sm:p-12 lg:p-16">
                  <span className="font-display text-xl text-gold">{String(i + 1).padStart(2, "0")}</span>
                  <Icon className="mt-6 size-9 text-gold" strokeWidth={1.25} aria-hidden="true" />
                  <h2 className="mt-6 font-display text-4xl font-medium text-ink">{title}</h2>
                  <p className="mt-4 text-[1.0625rem] leading-8 text-muted">{body}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section className="container-page py-24 lg:py-36" aria-labelledby={headingId(id, data)}>
      <HeadingRow id={id} data={data} />
      <Stagger as="ul" className="mt-16 grid gap-6 md:grid-cols-3">
        {pillars.map(({ icon: Icon, title, body, image: img }, i) => (
          <StaggerItem as="li" key={`${i}-${title}`} className="group">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[1.5rem] bg-surface-muted">
              {img && (
                <Image
                  src={photo(img, 1000)}
                  alt=""
                  fill
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="object-cover transition-transform duration-[1.4s] ease-[var(--ease-luxe)] group-hover:scale-105"
                />
              )}
              <span className="absolute top-5 left-5 inline-flex size-12 items-center justify-center rounded-full bg-surface/90 text-gold backdrop-blur">
                <Icon className="size-5" aria-hidden="true" />
              </span>
            </div>
            <h3 className="mt-6 font-display text-2xl font-medium text-ink">{title}</h3>
            <p className="mt-2 text-[0.9375rem] leading-7 text-muted">{body}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

// --- stats --------------------------------------------------------------------------------------------------------

export async function StatsSection({ id, data }: SectionProps) {
  const group = statsGroupOf(str(data, "group")) ?? "HEADLINE";
  const stats = await getStats(group);
  if (str(data, "variant") !== "feature") {
    return (
      <section className="border-b border-line bg-surface py-16" aria-labelledby={headingId(id, data)} aria-label={str(data, "title") ? undefined : "Key figures"}>
        {str(data, "title") && (
          <div className="container-page mb-12">
            <Heading id={id} data={data} />
          </div>
        )}
        <Stagger as="ul" className="container-page grid grid-cols-2 gap-10 lg:grid-cols-4">
          {stats.map((c, i) => (
            <StaggerItem as="li" key={`${i}-${c.label}`}>
              <p className="font-display text-5xl text-ink tabular-nums sm:text-6xl">
                <Counter value={c.value} decimals={c.decimals} suffix={c.suffix} />
              </p>
              <p className="mt-2 text-sm text-muted">{c.label}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </section>
    );
  }
  const bgImage = image(data, "image");
  const markets = data.showMarkets === true ? await getMarkets() : [];
  const closing = str(data, "closingText");
  return (
    <section className="grain relative isolate overflow-hidden bg-night py-24 text-white lg:py-32" aria-labelledby={headingId(id, data)}>
      {bgImage && <ParallaxImage id={bgImage.url} alt="" className="absolute inset-0 -z-10 opacity-25" strength={motionStrength(20, data.motion)} />}
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-night via-night/80 to-night" />
      <div className="container-page">
        <Heading id={id} data={data} tone="light" />
        <div className={str(data, "title") ? "mt-20" : ""}>
          <StatsBand stats={stats} />
        </div>
      </div>
      {markets.length > 0 && (
        <div className="mt-20 border-y border-white/10">
          <Marquee items={markets} tone="light" label="Markets we export to" />
        </div>
      )}
      {(closing || str(data, "ctaLabel")) && (
        <div className="container-page mt-16 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          {closing && <p className="max-w-xl text-white/70">{closing}</p>}
          <CtaLink data={data} tone="light" className="shrink-0" />
        </div>
      )}
    </section>
  );
}

// --- testimonials --------------------------------------------------------------------------------------------------

export async function TestimonialsSection({ id, data }: SectionProps) {
  const testimonials = await getTestimonials();
  // The carousel needs at least one item (Phase 1 finding: it crashed on an empty list).
  const carousel = testimonials.length > 0 ? <TestimonialCarousel items={testimonials} /> : null;
  const headingIdValue = `${id}-heading`;
  if (str(data, "variant") === "night") {
    const group = statsGroupOf(str(data, "statsGroup"));
    return (
      <section className="grain bg-night py-24 text-white lg:py-32" aria-labelledby={headingIdValue}>
        <div className="container-page">
          {group && <StatsBand stats={await getStats(group)} />}
          <div className={`grid gap-14 lg:grid-cols-[1fr_2fr] ${group ? "mt-24" : ""}`}>
            <div>
              {str(data, "kicker") && <p className={eyebrowLight}>{str(data, "kicker")}</p>}
              <h2 id={headingIdValue} className="font-display text-4xl leading-tight font-medium sm:text-5xl">
                {str(data, "title")}
              </h2>
              {str(data, "description") && <p className="mt-6 text-white/60">{str(data, "description")}</p>}
            </div>
            {carousel}
          </div>
          {str(data, "ctaLabel") && (
            <Reveal className="mt-16">
              <CtaLink data={data} tone="light" size="lg" />
            </Reveal>
          )}
        </div>
      </section>
    );
  }
  return (
    <section className="bg-ink py-24 text-white lg:py-32" aria-labelledby={headingIdValue}>
      <div className="container-page grid gap-14 lg:grid-cols-[1fr_2fr] lg:gap-20">
        <div>
          {str(data, "kicker") && <p className={eyebrowLight}>{str(data, "kicker")}</p>}
          <h2 id={headingIdValue} className="mt-5 font-display text-4xl leading-tight font-medium sm:text-5xl">
            {str(data, "title")}
          </h2>
          {str(data, "description") && <p className="mt-6 text-white/60">{str(data, "description")}</p>}
          {str(data, "ctaLabel") && <CtaLink data={data} tone="light" className="mt-10" />}
        </div>
        {carousel}
      </div>
    </section>
  );
}

// --- service_list ------------------------------------------------------------------------------------------------------

export async function ServiceListSection() {
  const services = await getServices();
  return (
    <section className="container-page py-24 lg:py-32" aria-label="Service details">
      <ul className="divide-y divide-line border-y border-line">
        {services.map(({ icon: Icon, title, body, points, slug }, i) => (
          <li key={slug} id={slug} className="scroll-mt-28">
            <Reveal className="group grid gap-8 py-12 lg:grid-cols-[auto_1.1fr_1fr] lg:items-start lg:gap-16 lg:py-16">
              <span className="font-display text-2xl text-gold/70">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <span className="inline-flex size-14 items-center justify-center rounded-full border border-line text-gold transition-colors duration-500 group-hover:border-gold group-hover:bg-gold group-hover:text-white">
                  <Icon className="size-6" strokeWidth={1.5} aria-hidden="true" />
                </span>
                <h2 className="mt-6 font-display text-3xl font-medium text-ink sm:text-4xl">{title}</h2>
                <p className="mt-4 max-w-xl text-[1.0625rem] leading-8 text-muted">{body}</p>
              </div>
              <ul className="space-y-3 lg:pt-20">
                {points.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-[0.9375rem] text-ink-soft">
                    <Check className="mt-1 size-4 shrink-0 text-gold" aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  );
}

// --- md_profile / md_message ------------------------------------------------------------------------------------------

/** The featured team member with the site's contact details; renders nothing if no one is featured. */
async function directorDetails() {
  const [director, { settings }] = await Promise.all([getManagingDirector(), getSite()]);
  if (!director) return null;
  return {
    settings,
    md: {
      ...director,
      nickname: director.nickname ?? director.name.split(" ")[0],
      email: director.email ?? settings.primaryEmail,
    },
  };
}

/** "Part of the photo to keep in view" (md_profile section). */
const IMAGE_POSITION: Record<string, string> = { top: "object-top", center: "object-center", bottom: "object-bottom" };

export async function DirectorProfileSection({ data }: SectionProps) {
  const details = await directorDetails();
  if (!details) return null;
  const { md, settings } = details;
  const phone = settings.phones[0];
  const whatsapp = whatsappLink(settings, `Hello ${md.nickname}, I would like to discuss a sourcing partnership.`);
  // Shown unless switched off (sections saved before the switch existed keep their badge).
  const showBadge = data.showBadge !== false;
  const personLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: md.name,
    alternateName: md.nickname,
    jobTitle: md.title,
    email: `mailto:${md.email}`,
    worksFor: { "@id": absoluteUrl("/#organization"), name: settings.siteName },
    url: absoluteUrl("/managing-director"),
  };
  return (
    <section className="grain relative isolate overflow-hidden bg-night pt-32 pb-20 text-white lg:pt-40 lg:pb-28">
      <JsonLd data={personLd} />
      <div aria-hidden="true" className="absolute -top-40 right-0 -z-10 size-[40rem] animate-[drift_20s_ease-in-out_infinite] rounded-full bg-gold/20 blur-3xl" />
      <div className="container-page grid items-end gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <Reveal>
          {/* The badge is placed against the photo alone, so a caption below never moves it. */}
          <div className="relative">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-white/10 bg-night-soft">
              {md.portrait ? (
                <Image
                  src={photo(md.portrait, 1200)}
                  alt={str(data, "imageAlt") || `Portrait of ${md.name}`}
                  fill
                  preload
                  sizes="(min-width: 1024px) 40vw, 100vw"
                  className={`object-cover ${IMAGE_POSITION[str(data, "imagePosition")] ?? "object-center"}`}
                />
              ) : (
                // Placeholder until a portrait is set on the team member (Website content → Team).
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-night-soft via-night to-[#1d1912]">
                  <LogoMark className="size-28 text-gold-bright/80" />
                  <p className="mt-8 font-display text-5xl tracking-[0.08em] text-white/90">{md.nickname}</p>
                  <p className="mt-3 text-xs font-semibold tracking-[0.3em] text-gold-bright uppercase">{md.title}</p>
                </div>
              )}
            </div>
            {showBadge && (
              <div className="absolute -right-3 -bottom-6 rounded-2xl bg-gold px-6 py-4 text-night shadow-lift sm:-right-8">
                {str(data, "badgeLabel") && <p className="text-[0.65rem] font-bold tracking-[0.24em] uppercase">{str(data, "badgeLabel")}</p>}
                <p className="font-display text-xl font-semibold">{str(data, "badgeTitle") || settings.siteName}</p>
              </div>
            )}
          </div>
          {str(data, "caption") && (
            // Below the badge, which hangs over the photo's lower edge.
            <p className={`text-sm leading-6 text-white/65 ${showBadge ? "mt-12" : "mt-4"}`}>{str(data, "caption")}</p>
          )}
        </Reveal>

        <div>
          {str(data, "eyebrow") && (
            <Reveal y={12}>
              <p className={eyebrowLight}>{str(data, "eyebrow")}</p>
            </Reveal>
          )}
          <AnimatedHeading
            as="h1"
            immediate
            delay={0.15}
            text={md.name}
            className="mt-6 font-display text-5xl leading-[1] font-medium tracking-[-0.02em] sm:text-6xl lg:text-7xl"
          />
          <Reveal delay={0.4}>
            <p className="mt-4 font-display text-2xl text-gold-bright italic">
              “{md.nickname}” · {md.title}
            </p>
            <p className="mt-8 max-w-xl text-lg leading-8 text-white/75">{str(data, "intro")}</p>
          </Reveal>
          <Reveal delay={0.55} className="mt-10 flex flex-wrap gap-3 text-sm">
            <a href={`mailto:${md.email}`} className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 hover:border-gold-bright hover:text-gold-bright">
              <Mail className="size-4" aria-hidden="true" /> {md.email}
            </a>
            {phone && (
              <a href={`tel:${phone.e164}`} className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 hover:border-gold-bright hover:text-gold-bright">
                <Phone className="size-4" aria-hidden="true" /> {phone.display}
              </a>
            )}
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-3 hover:border-gold-bright hover:text-gold-bright"
              >
                <MessageCircle className="size-4" aria-hidden="true" /> WhatsApp<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export async function DirectorMessageSection(props: SectionProps) {
  const details = await directorDetails();
  const signature = details ? (
    <Reveal className="mt-14 flex items-center gap-5 border-t border-line pt-8">
      <span className="font-display text-4xl text-ink italic">{details.md.nickname}</span>
      <span className="h-10 w-px bg-line" />
      <span>
        <span className="block font-semibold text-ink">{details.md.name}</span>
        <span className="text-sm text-muted">
          {details.md.title}, {details.settings.siteName}
        </span>
      </span>
    </Reveal>
  ) : null;
  return <MessageSection {...props} signature={signature} />;
}

// --- contact_form / map -------------------------------------------------------------------------------------------------

export async function ContactFormSection({ data }: SectionProps) {
  const [categories, privacy] = await Promise.all([getCategories(), findPage("privacy")]);
  return (
    <section className="container-page py-20 lg:py-28" aria-label="Inquiry form and contact details">
      <div className="grid gap-10 lg:grid-cols-[1.45fr_1fr] lg:gap-14">
        <Reveal className="rounded-[2rem] border border-line bg-surface p-6 shadow-card sm:p-10 lg:p-12">
          <h2 className="font-display text-4xl font-medium text-ink">{str(data, "title")}</h2>
          {str(data, "note") && <p className="mt-2 text-muted">{str(data, "note")}</p>}
          <div className="mt-10">
            <InquiryForm categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} privacyHref={privacy ? privacy.path : null} />
          </div>
        </Reveal>
        <div className="space-y-6">
          <HeadOffice />
          <ManagingDirectorCard />
        </div>
      </div>
    </section>
  );
}

async function HeadOffice() {
  const [{ settings: s }, { header }] = await Promise.all([getSite(), getSiteBlocks()]);
  const whatsapp = whatsappLink(s, header.whatsappMessage);
  return (
    <Reveal delay={0.1} className="grain relative overflow-hidden rounded-[2rem] bg-night p-8 text-white sm:p-10">
      <h2 className="text-xs font-semibold tracking-[0.24em] text-gold-bright uppercase">Head office</h2>
      <ul className="mt-8 space-y-6">
        <ContactRow icon={MapPin} label="Address">
          <address className="not-italic">
            {[s.addressLine1, s.addressLine2].filter(Boolean).map((l) => (
              <span key={l} className="block">
                {l}
              </span>
            ))}
            {s.city}
            {s.postalCode ? `-${s.postalCode}` : ""}, {s.country}
          </address>
        </ContactRow>
        <ContactRow icon={Mail} label="Email">
          <a href={`mailto:${s.primaryEmail}`} className="block hover:text-gold-bright">
            {s.primaryEmail}
          </a>
          {s.secondaryEmail && (
            <a href={`mailto:${s.secondaryEmail}`} className="block text-white/60 hover:text-gold-bright">
              {s.secondaryEmail}
            </a>
          )}
        </ContactRow>
        {s.phones.length > 0 && (
          <ContactRow icon={Phone} label="Phone">
            {s.phones.map((p) => (
              <a key={p.e164} href={`tel:${p.e164}`} className="block hover:text-gold-bright">
                {p.display}
              </a>
            ))}
          </ContactRow>
        )}
        {s.businessHours && (
          <ContactRow icon={Clock} label="Office hours">
            {s.businessHours}
          </ContactRow>
        )}
      </ul>
      {whatsapp && (
        <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={button("light", "lg", "mt-10 w-full")}>
          <MessageCircle className="size-5" aria-hidden="true" />
          Chat on WhatsApp Business
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}
    </Reveal>
  );
}

async function ManagingDirectorCard() {
  const md = await getManagingDirector();
  if (!md) return null;
  return (
    <Reveal delay={0.2} className="rounded-[2rem] border border-line bg-surface p-8">
      <p className="text-xs font-semibold tracking-[0.24em] text-gold uppercase">{md.title}</p>
      <p className="mt-3 font-display text-2xl text-ink">
        {md.name}
        {md.nickname ? ` (${md.nickname})` : ""}
      </p>
      {md.email && (
        <p className="mt-1 text-sm text-muted">
          For partnership discussions, contact our Managing Director directly at{" "}
          <a href={`mailto:${md.email}`} className="font-medium text-gold hover:underline">
            {md.email}
          </a>
          .
        </p>
      )}
    </Reveal>
  );
}

function ContactRow({ icon: Icon, label, children }: { icon: typeof Mail; label: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-gold-bright">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-xs tracking-wide text-white/50">{label}</p>
        <div className="mt-1 text-[0.9375rem] leading-7 text-white/90">{children}</div>
      </div>
    </li>
  );
}

export async function MapSection() {
  const { settings } = await getSite();
  if (!settings.mapQuery) return null;
  const query = encodeURIComponent(settings.mapQuery);
  return (
    <section className="container-page pb-24" aria-labelledby="map-heading">
      <h2 id="map-heading" className="sr-only">
        Office location map
      </h2>
      <Reveal className="overflow-hidden rounded-[2rem] border border-line bg-surface-muted shadow-card">
        <iframe
          title={`Map showing the ${settings.siteName} office in ${settings.city}`}
          src={`https://www.google.com/maps?q=${query}&z=16&output=embed`}
          loading="lazy"
          // The site's referrer policy applies (only the origin is sent), and the embed is sandboxed (Phase 12).
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          className="block h-[420px] w-full grayscale-[0.4]"
        />
      </Reveal>
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${query}`}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 inline-flex text-sm font-semibold text-gold hover:underline"
      >
        Open in Google Maps<span className="sr-only"> (opens in a new tab)</span>
      </a>
    </section>
  );
}

