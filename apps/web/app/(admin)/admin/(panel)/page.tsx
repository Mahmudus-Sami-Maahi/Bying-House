import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, DateTime, PageHeader } from "@/components/admin/ui";
import { refreshWebsiteCache } from "@/lib/admin/content-actions";
import { button } from "@/components/ui";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const admin = await requireAdmin();
  const manageUsers = can(admin, PERMISSIONS.usersManage);

  return (
    <>
      <PageHeader
        title={`Welcome, ${admin.name.split(" ")[0]}`}
        description="This is the control panel for the MetaMax Fashions website. More areas open as the project progresses."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <Card title="Your account" description={`Signed in as ${admin.email}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gold">{admin.role.name}</Badge>
            {admin.permissions.map((p) => (
              <Badge key={p}>{p}</Badge>
            ))}
          </div>
          <Link href="/admin/profile" className={`${button("outline", "sm")} mt-5`}>
            Password & devices
          </Link>
        </Card>

        {manageUsers && (
          <Card title="Admin users" description="People who can sign in here, and what they may do.">
            <Suspense fallback={<p className="text-sm text-muted">Counting…</p>}>
              <UserCount />
            </Suspense>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href="/admin/users" className={button("primary", "sm")}>
                Manage users
              </Link>
              <Link href="/admin/users/new" className={button("outline", "sm")}>
                Add a user
              </Link>
            </div>
          </Card>
        )}

        {can(admin, PERMISSIONS.contentWrite) && (
          <Card title="Website" description="Content you manage here and how fresh the public site is.">
            <ul className="space-y-2 text-sm">
              <li>
                <Link href="/admin/pages" className="font-medium text-gold hover:underline">Pages</Link>
                <span className="text-muted"> — the sections of every page, page titles and descriptions</span>
              </li>
              <li>
                <Link href="/admin/content" className="font-medium text-gold hover:underline">Website content</Link>
                <span className="text-muted"> — services, figures, testimonials, certifications and more</span>
              </li>
              <li>
                <Link href="/admin/media" className="font-medium text-gold hover:underline">Media library</Link>
                <span className="text-muted"> — upload images and see where each one is used</span>
              </li>
              <li>
                <Link href="/admin/navigation" className="font-medium text-gold hover:underline">Navigation</Link>
                <span className="text-muted"> — header and footer links</span>
              </li>
              {can(admin, PERMISSIONS.catalogWrite) && (
                <li>
                  <Link href="/admin/catalog" className="font-medium text-gold hover:underline">Catalog</Link>
                  <span className="text-muted"> — product categories and styles</span>
                </li>
              )}
            </ul>
            <Suspense fallback={<p className="mt-5 text-sm text-muted">Checking the website cache…</p>}>
              <CacheStatus />
            </Suspense>
          </Card>
        )}

        {can(admin, PERMISSIONS.inquiriesRead) && (
          <Card title="Inquiries" description="Requests from buyers through the website.">
            <Suspense fallback={<p className="text-sm text-muted">Counting…</p>}>
              <InquirySummary />
            </Suspense>
            <Link href="/admin/inquiries" className={button("primary", "sm", "mt-5")}>
              Open the inbox
            </Link>
          </Card>
        )}
      </div>
    </>
  );
}

async function CacheStatus() {
  const result = await api("get", "/api/v1/admin/revalidation", { token: await sessionToken() });
  if (!result.ok) return null;
  const s = result.data;
  return (
    <div className="mt-5 border-t border-line pt-4 text-sm">
      {!s.configured ? (
        <p className="text-danger">The website is not being notified of changes (REVALIDATE_URL / REVALIDATE_SECRET not set on the API). Edits appear within a few hours.</p>
      ) : s.lastFailure ? (
        <p className="text-danger">
          The last website update failed (<DateTime value={s.lastFailure.at} />). If a change is not visible, refresh the website below.
        </p>
      ) : (
        <p className="text-muted">
          The website updates automatically after each change{s.lastSentAt ? <>; last update <DateTime value={s.lastSentAt} /></> : null}.
        </p>
      )}
      <form action={refreshWebsiteCache} className="mt-3">
        <SubmitButton variant="outline" size="sm" pendingText="Refreshing…">
          Refresh the whole website
        </SubmitButton>
      </form>
    </div>
  );
}

async function InquirySummary() {
  const result = await api("get", "/api/v1/admin/inquiries/stats", { token: await sessionToken() });
  if (!result.ok) return <p className="text-sm text-muted">The inquiry figures are not available right now.</p>;
  const { byStatus, newLast7Days, emails } = result.data;
  return (
    <div className="space-y-2">
      <p className="font-display text-4xl font-medium">
        {byStatus.NEW} <span className="text-base font-normal text-muted">new, waiting for a reply</span>
      </p>
      <p className="text-sm text-muted">
        {newLast7Days} received in the last 7 days · {byStatus.IN_PROGRESS + byStatus.QUOTED} in progress
      </p>
      {emails.transport === "disabled" && (
        <p className="text-sm text-danger">E-mail sending is not set up on the server; {emails.pending} e-mail(s) are waiting.</p>
      )}
      {emails.failed > 0 && <p className="text-sm text-danger">{emails.failed} e-mail(s) could not be sent.</p>}
    </div>
  );
}

async function UserCount() {
  const token = await sessionToken();
  const result = await api("get", "/api/v1/admin/users", { token, query: { pageSize: 1 } });
  if (!result.ok) return <p className="text-sm text-muted">The user list is not available right now.</p>;
  const total = result.data.meta.total;
  return (
    <p className="font-display text-4xl font-medium">
      {total} <span className="text-base font-normal text-muted">active admin {total === 1 ? "account" : "accounts"}</span>
    </p>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-hidden="true" className="animate-pulse">
      <div className="h-9 w-64 rounded-lg bg-surface-muted" />
      <div className="mt-3 h-4 w-96 rounded bg-surface-muted" />
      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="h-44 rounded-2xl bg-surface-muted" />
        <div className="h-44 rounded-2xl bg-surface-muted" />
      </div>
    </div>
  );
}
