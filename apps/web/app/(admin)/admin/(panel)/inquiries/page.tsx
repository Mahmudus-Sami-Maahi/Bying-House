import { Download, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { INQUIRY_STATUS, INQUIRY_STATUS_KEYS, INQUIRY_TYPE, type InquiryStatusKey } from "@/lib/admin/inquiry-labels";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Inquiries" };

const PAGE_SIZE = 25;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function InquiriesPage({ searchParams }: PageProps<"/admin/inquiries">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <Inquiries searchParams={searchParams} />
    </Suspense>
  );
}

async function Inquiries({ searchParams }: Pick<PageProps<"/admin/inquiries">, "searchParams">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.inquiriesRead)) return <Forbidden permission={PERMISSIONS.inquiriesRead} />;
  const canManage = can(admin, PERMISSIONS.inquiriesManage);

  const sp = await searchParams;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const status = INQUIRY_STATUS_KEYS.includes(str(sp.status) as InquiryStatusKey) ? (str(sp.status) as InquiryStatusKey) : undefined;
  const type = Object.keys(INQUIRY_TYPE).includes(str(sp.type)) ? str(sp.type) : undefined;
  const q = str(sp.q).slice(0, 100);
  const from = DATE.test(str(sp.from)) ? str(sp.from) : undefined;
  const to = DATE.test(str(sp.to)) ? str(sp.to) : undefined;
  const page = Math.max(1, Number.parseInt(str(sp.page), 10) || 1);
  const filters = { ...(status ? { status } : {}), ...(type ? { type } : {}), ...(q ? { q } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}) };

  const token = await sessionToken();
  const [result, stats] = await Promise.all([
    api("get", "/api/v1/admin/inquiries", {
      token,
      query: { ...filters, page, pageSize: PAGE_SIZE } as never,
    }),
    api("get", "/api/v1/admin/inquiries/stats", { token }),
  ]);
  const href = (patch: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams(filters as Record<string, string>);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "" || (k === "page" && v === 1)) params.delete(k);
      else params.set(k, String(v));
    }
    const s = params.toString();
    return `/admin/inquiries${s ? `?${s}` : ""}`;
  };
  const exportHref = `/admin/inquiries/export${Object.keys(filters).length ? `?${new URLSearchParams(filters as Record<string, string>)}` : ""}`;

  return (
    <>
      <PageHeader
        title="Inquiries"
        description="Quotation, sample, partnership and general requests from the website. Buyers get an automatic acknowledgement; your team is notified by e-mail."
        action={
          canManage ? (
            <a href={exportHref} className={button("outline", "sm")} download>
              <Download className="size-4" aria-hidden="true" /> Export CSV
            </a>
          ) : undefined
        }
      />
      {sp.notice === "deleted" && (
        <div className="mb-6">
          <Notice tone="success">The inquiry and its notes and e-mails were erased.</Notice>
        </div>
      )}
      {stats.ok && stats.data.emails.transport === "disabled" && (
        <div className="mb-6">
          <Notice tone="danger">
            E-mail sending is not set up on the server (MAIL_TRANSPORT): notifications and acknowledgements wait in the queue ({stats.data.emails.pending}).
          </Notice>
        </div>
      )}
      {stats.ok && stats.data.emails.failed > 0 && (
        <div className="mb-6">
          <Notice tone="danger">
            {stats.data.emails.failed} e-mail{stats.data.emails.failed === 1 ? "" : "s"} could not be sent. Open the inquiry to send again.
          </Notice>
        </div>
      )}

      <nav aria-label="Filter by status" className="mb-4 flex flex-wrap gap-1">
        <Link
          href={href({ status: undefined, page: 1 })}
          aria-current={!status ? "page" : undefined}
          className={`rounded-full px-4 py-2 text-sm ${!status ? "bg-ink text-white" : "text-ink-soft hover:bg-surface-muted"}`}
        >
          All (not spam)
        </Link>
        {INQUIRY_STATUS_KEYS.map((key) => (
          <Link
            key={key}
            href={href({ status: key, page: 1 })}
            aria-current={status === key ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm ${status === key ? "bg-ink text-white" : "text-ink-soft hover:bg-surface-muted"}`}
          >
            {INQUIRY_STATUS[key].label}
            {stats.ok ? <span className="ml-1 text-xs opacity-70">{stats.data.byStatus[key]}</span> : null}
          </Link>
        ))}
      </nav>

      <form method="get" action="/admin/inquiries" className="mb-6 grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] sm:items-end" role="search">
        {status && <input type="hidden" name="status" value={status} />}
        <div>
          <label htmlFor="inq-q" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
            Search
          </label>
          <input id="inq-q" name="q" defaultValue={q} placeholder="Name, company, e-mail or message" className="field" />
        </div>
        <div>
          <label htmlFor="inq-type" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
            Type
          </label>
          <select id="inq-type" name="type" defaultValue={type ?? ""} className="field">
            <option value="">All types</option>
            {Object.entries(INQUIRY_TYPE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inq-from" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
            From
          </label>
          <input id="inq-from" name="from" type="date" defaultValue={from} className="field" />
        </div>
        <div>
          <label htmlFor="inq-to" className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
            To
          </label>
          <input id="inq-to" name="to" type="date" defaultValue={to} className="field" />
        </div>
        <button type="submit" className={button("primary", "md")}>
          <Search className="size-4" aria-hidden="true" /> Filter
        </button>
      </form>

      {!result.ok ? (
        <Notice tone="danger">The inquiries could not be loaded ({result.error.code}).</Notice>
      ) : result.data.items.length === 0 ? (
        <Card>
          <p className="py-6 text-center text-sm text-muted">{Object.keys(filters).length ? "No inquiry matches these filters." : "No inquiries yet."}</p>
        </Card>
      ) : (
        <>
          <Card>
            <ul className="divide-y divide-line">
              {result.data.items.map((i) => (
                <li key={i.id}>
                  <Link href={`/admin/inquiries/${i.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-canvas">
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate ${i.status === "NEW" ? "font-semibold" : "font-medium"}`}>
                        {i.name}
                        {i.company ? <span className="font-normal text-muted"> · {i.company}</span> : null}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {INQUIRY_TYPE[i.type] ?? i.type}
                        {i.category ? ` · ${i.category}` : ""}
                        {i.country ? ` · ${i.country}` : ""}
                        {i.handledBy ? ` · handled by ${i.handledBy.name}` : ""}
                        {i.noteCount ? ` · ${i.noteCount} note${i.noteCount === 1 ? "" : "s"}` : ""}
                      </span>
                    </span>
                    <Badge tone={INQUIRY_STATUS[i.status as InquiryStatusKey]?.tone ?? "neutral"}>
                      {INQUIRY_STATUS[i.status as InquiryStatusKey]?.label ?? i.status}
                    </Badge>
                    <span className="w-40 text-right text-xs text-muted">
                      <DateTime value={i.createdAt} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          {result.data.meta.totalPages > 1 && (
            <nav aria-label="Pages" className="mt-6 flex items-center justify-between text-sm">
              {page > 1 ? (
                <Link href={href({ page: page - 1 })} className={button("outline", "sm")}>
                  Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted">
                Page {page} of {result.data.meta.totalPages} · {result.data.meta.total} inquiries
              </span>
              {page < result.data.meta.totalPages ? (
                <Link href={href({ page: page + 1 })} className={button("outline", "sm")}>
                  Next
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </>
      )}
    </>
  );
}
