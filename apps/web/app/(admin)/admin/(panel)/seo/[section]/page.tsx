import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BlockEditor, BlockEditorSkeleton } from "@/components/admin/block-editor";
import { Forbidden } from "@/components/admin/forbidden";
import { SeoCheck } from "@/components/admin/seo-check";
import { SeoDefaultsForm } from "@/components/admin/seo-forms";
import { Card, Notice } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import { seoSection } from "@/lib/admin/seo-sections";
import { can, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";
import { absoluteUrl } from "@/lib/site";

// A fixed title: reading the address in generateMetadata() would block prefetching ("Blocking Route").
export const metadata: Metadata = { title: "SEO" };

/** One SEO section: the check, the site-wide defaults, search engines or company profiles. */
export default function SeoSectionPage({ params }: PageProps<"/admin/seo/[section]">) {
  return (
    <Suspense fallback={<BlockEditorSkeleton />}>
      <Section params={params} />
    </Suspense>
  );
}

async function Section({ params }: Pick<PageProps<"/admin/seo/[section]">, "params">) {
  const section = seoSection((await params).section);
  if (!section) notFound();
  const admin = await requireAdmin();
  if (!can(admin, section.permission)) return <Forbidden permission={section.permission} />;

  switch (section.slug) {
    case "check":
      return <SeoCheck />;
    case "general":
      return <General />;
    case "search-engines":
      return (
        <BlockEditor blockKey="search" icon="search">
          <SearchFiles />
        </BlockEditor>
      );
    case "company-profiles":
      return (
        <BlockEditor
          blockKey="organization"
          icon="organization"
          related={[
            { href: "/admin/settings", label: "Site settings", text: "Name, logo, address and phone" },
            { href: "/admin/site-blocks/footer", label: "Footer", text: "Social media links" },
          ]}
        />
      );
  }
}

async function General() {
  const token = await sessionToken();
  const [settings, media] = await Promise.all([api("get", "/api/v1/admin/settings", { token }), mediaOptions(token)]);
  if (!settings.ok) return <Notice tone="danger">The settings are not available right now ({settings.error.code}).</Notice>;
  const s = settings.data;
  // The picker lists the newest images; keep the current one selectable.
  if (s.defaultOgImage && !media.some((m) => m.id === s.defaultOgImage!.id)) {
    media.unshift({ id: s.defaultOgImage.id, url: s.defaultOgImage.url, alt: s.defaultOgImage.alt });
  }
  return (
    <Card
      title="Site-wide defaults"
      description="Used by every page and category that has no title, description or sharing image of its own."
    >
      <SeoDefaultsForm defaults={s} media={media} siteUrl={absoluteUrl("/")} />
    </Card>
  );
}

/** The two files search engines read first, with the current website's addresses. */
function SearchFiles() {
  const files = [
    { href: "/robots.txt", label: "robots.txt", text: "Tells search engines which parts of the site they may visit." },
    { href: "/sitemap.xml", label: "sitemap.xml", text: "The list of pages search engines should know about. Submit this address in Search Console." },
  ];
  return (
    <ul className="mb-5 grid gap-3 sm:grid-cols-2">
      {files.map((f) => (
        <li key={f.href} className="rounded-xl border border-dashed border-line px-4 py-3 text-xs text-muted">
          <a href={f.href} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-mono text-sm font-medium text-gold hover:underline">
            {f.label} <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <p className="mt-1">{f.text}</p>
          <p className="mt-1 truncate font-mono">{absoluteUrl(f.href)}</p>
        </li>
      ))}
    </ul>
  );
}
