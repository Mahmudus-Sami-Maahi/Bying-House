import { cmsPageMetadata, PageView } from "@/components/page-sections/page-view";
import { site } from "@/lib/site";

/* Sections are edited in Admin → Pages; this file only places the page. */

export function generateMetadata() {
  return cmsPageMetadata("sustainability", { title: "Sustainability", description: site.description });
}

export default function SustainabilityPage() {
  return <PageView slug="sustainability" />;
}
