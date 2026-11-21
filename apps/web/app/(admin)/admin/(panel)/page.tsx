import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge, Card, PageHeader } from "@/components/admin/ui";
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

const upcoming = [
  { label: "Site settings & navigation", phase: 7 },
  { label: "Collections & catalogue", phase: 7 },
  { label: "Page sections", phase: 8 },
  { label: "Media library", phase: 9 },
  { label: "Buyer inquiries", phase: 10 },
];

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

        <Card title="Coming next" description="Planned areas of this panel, in build order." className="md:col-span-2">
          <ul className="grid gap-2 sm:grid-cols-2">
            {upcoming.map((item) => (
              <li key={item.label} className="flex items-center justify-between rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted">
                {item.label}
                <Badge>Phase {item.phase}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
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
