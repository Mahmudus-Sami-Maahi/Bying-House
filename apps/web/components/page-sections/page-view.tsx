import type { Metadata } from "next";
import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { SectionBoundary } from "@/components/section-boundary";
import { getCategories, getManagingDirector, getPage, getSeoContext, getSite, type PageSection } from "@/lib/content/loaders";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import {
  CategoryGridSection,
  CertificationsSection,
  ContactFormSection,
  DirectorMessageSection,
  DirectorProfileSection,
  FeatureListSection,
  MapSection,
  MarqueeSection,
  PillarsSection,
  ServiceListSection,
  SplitWithLists,
  StatsSection,
  StepsSection,
  StyleGallerySection,
  TestimonialsSection,
} from "./collection-sections";
import {
  GallerySection,
  InquiryBannerSection,
  IntroSection,
  MaterialsSection,
  NumberedCardsSection,
  PaletteSection,
  PrinciplesSection,
  RegionListSection,
  RichTextSection,
  ShowcaseSection,
  StatementCardsSection,
  StatementSection,
} from "./content-sections";
import { HeroSection } from "./hero";
import { fillPlaceholders, placeholdersUsed, str, type Data, type SectionProps } from "./shared";

/*
 * Section registry (design §10.3): section type → component. A redesign
 * replaces these components; the API and the stored content stay the same.
 * Types the website does not know are skipped (and logged), never fatal.
 */
type SectionComponent = (props: SectionProps & { pageTitle: string }) => React.ReactNode | Promise<React.ReactNode>;

const REGISTRY: Record<string, SectionComponent> = {
  hero: HeroSection,
  marquee: MarqueeSection,
  split: SplitWithLists,
  category_grid: CategoryGridSection,
  style_gallery: StyleGallerySection,
  showcase: ShowcaseSection,
  feature_list: FeatureListSection,
  steps: StepsSection,
  numbered_cards: NumberedCardsSection,
  pillars: PillarsSection,
  stats: StatsSection,
  gallery: GallerySection,
  palette: PaletteSection,
  region_list: RegionListSection,
  testimonials: TestimonialsSection,
  cta: InquiryBannerSection,
  intro: IntroSection,
  statement_cards: StatementCardsSection,
  statement: StatementSection,
  principles: PrinciplesSection,
  md_profile: DirectorProfileSection,
  md_message: DirectorMessageSection,
  service_list: ServiceListSection,
  materials: MaterialsSection,
  certifications: CertificationsSection,
  contact_form: ContactFormSection,
  map: MapSection,
  rich_text: RichTextSection,
};

/** Placeholder heights while a section's shared data streams in. */
const FALLBACK_HEIGHT: Record<string, string> = {
  hero: "min-h-[560px] bg-night",
  md_profile: "min-h-svh bg-night",
  service_list: "h-[60rem]",
  style_gallery: "h-[40rem]",
  category_grid: "h-[52rem]",
};

/** Renders a page's sections from the CMS; for use as the whole body of a public page route. */
export function PageView({ slug, children }: { slug: string; children?: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-[620px] bg-night" aria-hidden="true" />}>
      <PageContent slug={slug} />
      {children}
    </Suspense>
  );
}

async function PageContent({ slug }: { slug: string }) {
  const page = await getPage(slug);
  const used = placeholdersUsed(page.sections);
  const [{ settings }, categories, md] = await Promise.all([
    getSite(),
    used.categories ? getCategories() : Promise.resolve(undefined),
    used.md ? getManagingDirector() : Promise.resolve(undefined),
  ]);
  const sections = fillPlaceholders(page.sections, {
    company: settings.siteName,
    categoryCount: categories?.length,
    mdName: md?.name ?? null,
  });

  const hero = sections.find((s) => s.type === "hero");
  const crumb = (hero && str(hero.data as Data, "breadcrumb")) || page.title;

  return (
    <>
      {slug !== "home" && <JsonLd data={breadcrumbJsonLd([{ name: crumb, path: page.path }])} />}
      {sections.map((section, i) => (
        <SectionSlot key={section.id} section={section} nextKey={sections[i + 1]?.key} pageTitle={page.title} />
      ))}
    </>
  );
}

function SectionSlot({ section, nextKey, pageTitle }: { section: PageSection; nextKey?: string; pageTitle: string }) {
  const Component = REGISTRY[section.type];
  if (!Component) {
    // The API knows a type this website version does not render yet.
    console.warn(`[page-sections] unknown section type "${section.type}" (key "${section.key}") skipped`);
    return null;
  }
  return (
    <div id={section.key} className="scroll-mt-24">
      {/* One failing section is left out; the rest of the page still renders (Phase 11). */}
      <SectionBoundary name={`section #${section.key} (${section.type})`}>
        <Suspense fallback={<div className={`${FALLBACK_HEIGHT[section.type] ?? "h-96"}`} aria-hidden="true" />}>
          <Component id={section.key} data={section.data as Data} nextId={nextKey} pageTitle={pageTitle} />
        </Suspense>
      </SectionBoundary>
    </div>
  );
}

/** Page metadata from the CMS (title, description, social image), with defaults. */
export async function cmsPageMetadata(slug: string, fallback: { title: string; description: string }): Promise<Metadata> {
  const [page, seo] = await Promise.all([getPage(slug), getSeoContext()]);
  // Without its own description a page uses the default one (Admin → SEO → General).
  const description = page.seoDescription || seo.defaultDescription || fallback.description;
  if (page.path === "/") {
    // The home page keeps the site's full title (no "| MetaMax Fashions" suffix): its own, else the default title.
    const meta = pageMetadata({ title: page.seoTitle || seo.defaultTitle || fallback.title, description, path: "/", image: page.ogImage?.url, noIndex: page.noIndex, seo });
    return { ...meta, title: { absolute: meta.title as string } };
  }
  return pageMetadata({
    title: page.seoTitle || page.title || fallback.title,
    description,
    path: page.path,
    image: page.ogImage?.url,
    noIndex: page.noIndex,
    seo,
  });
}
