import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { DeleteUserForm, ResetPasswordForm } from "@/components/admin/user-danger-forms";
import { EditUserForm } from "@/components/admin/user-form";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Edit user" };

export default function UserPage({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading user…</p>}>
      <User params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function User({ params, searchParams }: PageProps<"/admin/users/[id]">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.usersManage)) return <Forbidden permission={PERMISSIONS.usersManage} />;

  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const created = (await searchParams).created === "1";

  const token = await sessionToken();
  const [user, roles] = await Promise.all([
    api("get", "/api/v1/admin/users/{id}", { token, params: { id } }),
    api("get", "/api/v1/admin/roles", { token }),
  ]);
  if (!user.ok) {
    if (user.error.status === 404) notFound();
    return <Notice tone="danger">This user could not be loaded ({user.error.code}).</Notice>;
  }
  const u = user.data;
  const self = u.id === admin.id;
  const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();

  return (
    <>
      <PageHeader
        title={u.name}
        description={u.email}
        crumbs={[{ href: "/admin/users", label: "Admin users" }]}
        action={
          <span className="flex flex-wrap gap-1">
            <Badge tone="gold">{u.role.name}</Badge>
            {u.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}
            {locked && <Badge tone="danger">Locked</Badge>}
          </span>
        }
      />
      {created && (
        <div className="mb-6">
          <Notice tone="success">The user has been created. Share their initial password securely; they should change it after signing in.</Notice>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="space-y-6">
          <Card title="Details">
            {roles.ok ? <EditUserForm user={u} roles={roles.data} self={self} /> : <Notice tone="danger">Roles are not available right now.</Notice>}
          </Card>

          {!self && (
            <Card
              title="Set a new password"
              description={locked ? "This account is locked after failed sign-ins. Setting a password unlocks it." : "For when someone has forgotten their password."}
            >
              <ResetPasswordForm userId={u.id} />
            </Card>
          )}

          {!self && (
            <Card title="Delete user" description="The account is signed out immediately and can no longer sign in. Audit history is kept.">
              <DeleteUserForm userId={u.id} email={u.email} />
            </Card>
          )}
        </div>

        <Card title="Activity">
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-muted">Last sign-in</dt>
              <dd className="font-medium">
                <DateTime value={u.lastLoginAt} />
              </dd>
            </div>
            {locked && (
              <div>
                <dt className="text-muted">Locked until</dt>
                <dd className="font-medium">
                  <DateTime value={u.lockedUntil} />
                </dd>
              </div>
            )}
            <div>
              <dt className="text-muted">Created</dt>
              <dd className="font-medium">
                <DateTime value={u.createdAt} />
              </dd>
            </div>
            <div>
              <dt className="text-muted">Last changed</dt>
              <dd className="font-medium">
                <DateTime value={u.updatedAt} />
              </dd>
            </div>
          </dl>
          {self && <p className="mt-5 text-xs text-muted">This is your own account. Change your password under My account.</p>}
        </Card>
      </div>
    </>
  );
}
