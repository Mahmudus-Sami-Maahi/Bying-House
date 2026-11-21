import { cmsPageMetadata, PageView } from "@/components/page-sections/page-view";
import { site } from "@/lib/site";

/* Sections are edited in Admin → Pages; this file only places the page. */

export function generateMetadata() {
  return cmsPageMetadata("partnerships", { title: "Global Partnerships", description: site.description });
}

export default function PartnershipsPage() {
  return <PageView slug="partnerships" />;
}
