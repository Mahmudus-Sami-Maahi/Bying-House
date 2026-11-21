import { cmsPageMetadata, PageView } from "@/components/page-sections/page-view";
import { site } from "@/lib/site";

/* Home page: its sections are edited in Admin → Pages → Home. */

export function generateMetadata() {
  return cmsPageMetadata("home", { title: site.name, description: site.description });
}

export default function HomePage() {
  return <PageView slug="home" />;
}
