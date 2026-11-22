import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { PageTransition } from "@/components/motion/page-transition";
import { cmsPageMetadata, PageView } from "@/components/page-sections/page-view";
import { getCategories } from "@/lib/content/loaders";
import { absoluteUrl, site } from "@/lib/site";

/* Sections are edited in Admin → Pages → Products; categories in Catalog. */

export function generateMetadata() {
  return cmsPageMetadata("products", { title: "Products & Apparel Collections", description: site.description });
}

export default function ProductsPage() {
  return (
    <PageTransition>
      <PageView slug="products">
        <Suspense>
          <CollectionsJsonLd />
        </Suspense>
      </PageView>
    </PageTransition>
  );
}

async function CollectionsJsonLd() {
  const categories = await getCategories();
  return (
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
  );
}
