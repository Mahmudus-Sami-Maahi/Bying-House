import { Suspense } from "react";
import { JsonLd } from "@/components/json-ld";
import { cmsPageMetadata, PageView } from "@/components/page-sections/page-view";
import { getServices, getSite } from "@/lib/content/loaders";
import { absoluteUrl, site } from "@/lib/site";

/* Sections are edited in Admin → Pages → Services; the services themselves in Website content. */

export function generateMetadata() {
  return cmsPageMetadata("services", { title: "Services", description: site.description });
}

export default function ServicesPage() {
  return (
    <PageView slug="services">
      <Suspense>
        <ServicesJsonLd />
      </Suspense>
    </PageView>
  );
}

async function ServicesJsonLd() {
  const [services, { settings }] = await Promise.all([getServices(), getSite()]);
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "ItemList",
        itemListElement: services.map((s, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "Service",
            name: s.title,
            description: s.body,
            provider: { "@id": absoluteUrl("/#organization"), name: settings.siteName },
            areaServed: "Worldwide",
            url: absoluteUrl(`/services#${s.slug}`),
          },
        })),
      }}
    />
  );
}
