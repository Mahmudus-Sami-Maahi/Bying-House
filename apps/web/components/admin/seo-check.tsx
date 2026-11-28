import { AlertTriangle, ArrowRight, CheckCircle2, EyeOff, Info } from "lucide-react";
import Link from "next/link";
import { Badge, Notice } from "@/components/admin/ui";
import { sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";
import { absoluteUrl } from "@/lib/site";
import { SearchPreview } from "./seo-forms";

type Issue = { level: "warning" | "info"; message: string };

function IssueList({ issues }: { issues: Issue[] }) {
  if (issues.length === 0) {
    return (
      <p className="flex items-center gap-2 text-sm text-success">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" /> Nothing to improve.
      </p>
    );
  }
  // Warnings first: they are what to fix.
  const sorted = [...issues].sort((a, b) => (a.level === b.level ? 0 : a.level === "warning" ? -1 : 1));
  return (
    <ul className="space-y-1.5 text-sm">
      {sorted.map((issue) => (
        <li key={issue.message} className={`flex gap-2 ${issue.level === "warning" ? "text-ink" : "text-muted"}`}>
          {issue.level === "warning" ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="To improve" />
          ) : (
            <Info className="mt-0.5 size-4 shrink-0" aria-label="Note" />
          )}
          <span>{issue.message}</span>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, tone = "neutral" }: { label: string; value: number; tone?: "neutral" | "warning" }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4 shadow-card">
      <p className="text-xs font-medium tracking-wide text-muted uppercase">{label}</p>
      <p className={`mt-1 font-display text-3xl tabular-nums ${tone === "warning" && value > 0 ? "text-amber-700" : "text-ink"}`}>{value}</p>
    </div>
  );
}

/**
 * Admin → SEO → SEO check: every page and product category as it appears in search results, with
 * what is worth improving (the rules are in the API, apps/api …/seo/seo-check.ts).
 */
export async function SeoCheck() {
  const result = await api("get", "/api/v1/admin/seo/overview", { token: await sessionToken() });
  if (!result.ok) return <Notice tone="danger">The SEO check is not available right now ({result.error.code}).</Notice>;
  const { site, items, summary } = result.data;
  const warnings = (item: (typeof items)[number]) => item.issues.filter((i) => i.level === "warning").length;
  // What needs attention first; drafts and hidden items last.
  const ordered = [...items].sort((a, b) => Number(b.indexable) - Number(a.indexable) || warnings(b) - warnings(a));

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Pages and categories" value={summary.total} />
        <Stat label="Listed by search engines" value={summary.indexable} />
        <Stat label="Worth improving" value={summary.withWarnings} tone="warning" />
      </div>

      {site.issues.length > 0 && (
        <section aria-labelledby="seo-site" className="rounded-2xl border border-amber-300/60 bg-amber-50/60 p-5">
          <h2 id="seo-site" className="mb-3 font-medium">Whole website</h2>
          <IssueList issues={site.issues} />
          <p className="mt-3 text-xs text-muted">
            Change these under{" "}
            <Link href="/admin/seo/general" className="font-medium text-gold hover:underline">
              General
            </Link>{" "}
            and{" "}
            <Link href="/admin/seo/search-engines" className="font-medium text-gold hover:underline">
              Search engines
            </Link>
            .
          </p>
        </section>
      )}

      <ul className="space-y-4">
        {ordered.map((item) => {
          const href = item.kind === "page" ? `/admin/pages/${item.id}` : `/admin/catalog/${item.id}`;
          return (
            <li key={`${item.kind}-${item.id}`} className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-medium">{item.name}</h2>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{item.kind === "page" ? "Page" : "Product category"}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.path}</span>
                    {!item.published && <Badge>Draft</Badge>}
                    {item.noIndex && (
                      <Badge tone="danger">
                        <EyeOff className="mr-1 inline size-3" aria-hidden="true" />
                        Hidden from search engines
                      </Badge>
                    )}
                  </p>
                </div>
                <Link
                  href={href}
                  className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-medium text-ink-soft transition-colors hover:border-gold/50 hover:text-gold"
                >
                  Edit {item.kind === "page" ? "page" : "category"} <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <SearchPreview url={absoluteUrl(item.path)} title={item.title} description={item.description} />
                <IssueList issues={item.issues} />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
