import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { STATUS_LABELS } from "@/lib/admin/content-config";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Pages" };

export default function PagesIndexPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <PagesIndex />
    </Suspense>
  );
}

async function PagesIndex() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;
  const result = await api("get", "/api/v1/admin/pages", { token: await sessionToken() });

  return (
    <>
      <PageHeader
        title="Pages"
        description="Every page of the website is a list of sections. Edit the text and images of a section, change their order, hide them or add new ones."
      />
      {!result.ok ? (
        <Notice tone="danger">The pages could not be loaded ({result.error.code}).</Notice>
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {result.data.map((page) => (
              <li key={page.id} className="flex flex-wrap items-center gap-4 py-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/pages/${page.id}`} className="font-medium hover:underline">
                    {page.title}
                  </Link>
                  <p className="text-xs text-muted">
                    {page.path} · {page.sectionCount} {page.sectionCount === 1 ? "section" : "sections"} · updated <DateTime value={page.updatedAt} />
                  </p>
                </div>
                <Badge tone={page.status === "PUBLISHED" ? "success" : "neutral"}>{STATUS_LABELS[page.status]}</Badge>
                {page.status === "PUBLISHED" && (
                  <Link href={page.path} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm text-gold hover:underline">
                    View <ExternalLink className="size-3.5" aria-hidden="true" />
                    <span className="sr-only"> {page.title} (opens in a new tab)</span>
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
