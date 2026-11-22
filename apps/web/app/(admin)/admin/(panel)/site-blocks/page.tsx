import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { BlockForm } from "@/components/admin/section-form";
import { ThemePreview } from "@/components/admin/theme-preview";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import type { FieldDescriptor } from "@/lib/admin/section-types";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Header & footer" };

/*
 * The site-wide blocks ("chunks") outside the pages: Header, Footer, the first-visit Intro
 * screen and the Theme colours. Each is its own editor; their fields come from the API (block-types.ts). Menu links stay
 * under Navigation, company details under Site settings.
 */

export default function SiteBlocksPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <SiteBlocks />
    </Suspense>
  );
}

async function SiteBlocks() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.settingsManage)) return <Forbidden permission={PERMISSIONS.settingsManage} />;

  const token = await sessionToken();
  const [blocks, media] = await Promise.all([api("get", "/api/v1/admin/site-blocks", { token }), mediaOptions(token)]);
  if (!blocks.ok) return <Notice tone="danger">The header and footer settings are not available right now ({blocks.error.code}).</Notice>;

  // The picker lists the newest images; make sure every image a block uses is among them.
  const used = blocks.data.flatMap((b) =>
    b.fields.filter((f) => f.kind === "image").map((f) => b.data[f.name]).filter((v): v is string => typeof v === "string"),
  );
  const missing = used.filter((id) => !media.some((m) => m.id === id));
  const extra = await Promise.all(missing.map((id) => api("get", "/api/v1/admin/media/{id}", { token, params: { id } })));
  for (const r of extra) if (r.ok) media.unshift({ id: r.data.id, url: r.data.url, alt: r.data.alt });

  return (
    <>
      <PageHeader
        title="Header & footer"
        description="The parts shown on every page: the header, the footer, the intro screen and the website colours. Leave a text empty to use the original wording; use the switches to hide a part."
      />
      <nav aria-label="Blocks on this page" className="mb-6 flex flex-wrap gap-2 text-sm">
        {blocks.data.map((b) => (
          <a key={b.key} href={`#block-${b.key}`} className="rounded-full border border-line px-4 py-2 text-ink-soft hover:border-gold hover:text-ink">
            {b.name}
          </a>
        ))}
        <span className="ml-auto self-center text-xs text-muted">
          Menu links: <Link href="/admin/navigation" className="text-gold hover:underline">Navigation</Link> · Address and phones:{" "}
          <Link href="/admin/settings" className="text-gold hover:underline">Site settings</Link>
        </span>
      </nav>
      <div className="space-y-6">
        {blocks.data.map((b) => (
          <section key={b.key} id={`block-${b.key}`} className="scroll-mt-24">
            <Card title={b.name} description={b.description}>
              {b.key === "theme" && b.palette && b.presets && <ThemePreview formId="block-theme" palette={b.palette} presets={b.presets} />}
              <BlockForm block={{ key: b.key, name: b.name, fields: b.fields as FieldDescriptor[], data: b.data, updatedAt: b.updatedAt }} media={media} />
            </Card>
          </section>
        ))}
      </div>
    </>
  );
}
