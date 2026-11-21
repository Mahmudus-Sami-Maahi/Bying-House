import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { Card, PageHeader } from "@/components/admin/ui";
import { COLLECTIONS } from "@/lib/admin/content-config";
import { can, PERMISSIONS, requireAdmin } from "@/lib/admin/session";

export const metadata: Metadata = { title: "Website content" };

export default function ContentIndexPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <ContentIndex />
    </Suspense>
  );
}

async function ContentIndex() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;

  return (
    <>
      <PageHeader
        title="Website content"
        description="Lists that appear on several pages of the website. Changes are live as soon as you save a published item."
      />
      <ul className="grid gap-4 md:grid-cols-2">
        {COLLECTIONS.map((c) => (
          <li key={c.key}>
            <Link href={`/admin/content/${c.key}`} className="group block h-full">
              <Card className="h-full transition-colors group-hover:border-gold">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="font-display text-xl font-medium">{c.title}</h2>
                    <p className="mt-1 text-sm text-muted">{c.description}</p>
                    <p className="mt-3 text-xs text-ink-soft">Shown on: {c.usedOn}</p>
                  </div>
                  <ArrowRight className="mt-1 size-4 shrink-0 text-gold transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </div>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
