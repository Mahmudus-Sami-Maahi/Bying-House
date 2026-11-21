import { Suspense } from "react";
import { CategoryCard } from "@/components/collections/category-card";
import { CollectionsExplorer } from "@/components/collections/collections-explorer";
import { JsonLd } from "@/components/json-ld";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { InquiryCta, SectionHeading } from "@/components/sections/blocks";
import { PageHero } from "@/components/sections/page-hero";
import { getAllStyles, getCategories } from "@/lib/content/loaders";
import { img } from "@/lib/images";
import { breadcrumbJsonLd, pageMetadata } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Products & Apparel Collections",
  description:
    "Explore apparel we source and manufacture in Bangladesh: T-shirts, polos, shirts, knitwear, wovens, denim, outerwear, sweaters, hoodies, trousers, activewear, kidswear and fashion wear.",
  path: "/products",
  image: img.rackShowroom,
});

const numberWords = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen", "Twenty"];

export default function ProductsPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Collections", path: "/products" }])} />
      <Suspense fallback={<HeroWithCount count={null} />}>
        <HeroWithLiveCount />
      </Suspense>

      <section className="container-page py-20 lg:py-28" aria-labelledby="styles-heading">
        <SectionHeading
          id="styles-heading"
          kicker="Style gallery"
          title="Browse by category."
          accent={["category."]}
          className="mb-12"
        />
        <Suspense fallback={<div className="h-[40rem] animate-pulse rounded-2xl bg-surface-muted" aria-hidden="true" />}>
          <Explorer />
        </Suspense>
      </section>

      <section className="bg-surface py-24 lg:py-32" aria-labelledby="categories-heading">
        <div className="container-page">
          <SectionHeading
            id="categories-heading"
            kicker="All collections"
            title="Explore each category in depth."
            accent={["depth."]}
            description="Fabrics, finishes, minimum order quantities and lead times for every product family."
          />
          <Suspense fallback={<div className="mt-14 h-[52rem] animate-pulse rounded-2xl bg-surface-muted" aria-hidden="true" />}>
            <CategoryGrid />
          </Suspense>
        </div>
      </section>

      <InquiryCta image={img.teesRack} title="Can't see your product? We probably make it." />
    </>
  );
}

/** "Twelve categories. Endless possibilities." with the real number (Phase 1: counts were hard-coded). */
async function HeroWithLiveCount() {
  const categories = await getCategories();
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Apparel collections",
          itemListElement: categories.map((c, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: c.name,
            url: absoluteUrl(`/products/${c.slug}`),
          })),
        }}
      />
      <HeroWithCount count={categories.length} />
    </>
  );
}

function HeroWithCount({ count }: { count: number | null }) {
  const word = count === null ? "Our" : (numberWords[count] ?? String(count));
  return (
    <PageHero
      eyebrow="Products & apparel collections"
      title={`${word} categories. Endless possibilities.`}
      accent={[word, "Endless"]}
      description="A snapshot of the styles we develop and produce for international brands. Every programme is customised — fabric, fit, colour, trims and packaging."
      image={img.rackShowroom}
      crumbs={[{ label: "Collections" }]}
    />
  );
}

async function Explorer() {
  const [styles, categories] = await Promise.all([getAllStyles(), getCategories()]);
  return <CollectionsExplorer styles={styles} categories={categories.map((c) => ({ slug: c.slug, short: c.short }))} />;
}

async function CategoryGrid() {
  const categories = await getCategories();
  return (
    <Stagger as="ul" className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {categories.map((c, i) => (
        <StaggerItem as="li" key={c.slug}>
          <CategoryCard category={c} index={i} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
        </StaggerItem>
      ))}
    </Stagger>
  );
}
