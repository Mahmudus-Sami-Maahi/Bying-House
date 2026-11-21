import { cmsPageMetadata, PageView } from "@/components/page-sections/page-view";
import { site } from "@/lib/site";

/* Sections are edited in Admin → Pages; this file only places the page. */

export function generateMetadata() {
  return cmsPageMetadata("privacy", { title: "Privacy Policy", description: site.description });
}

export default function PrivacyPage() {
  return <PageView slug="privacy" />;
}
