import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { CreateUserForm } from "@/components/admin/user-form";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Add a user" };

export default function NewUserPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
      <NewUser />
    </Suspense>
  );
}

async function NewUser() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.usersManage)) return <Forbidden permission={PERMISSIONS.usersManage} />;

  const roles = await api("get", "/api/v1/admin/roles", { token: await sessionToken() });

  return (
    <>
      <PageHeader
        title="Add a user"
        description="Create a sign-in for a colleague. You choose their first password and share it with them securely."
        crumbs={[{ href: "/admin/users", label: "Admin users" }]}
      />
      <Card className="max-w-xl">
        {roles.ok ? <CreateUserForm roles={roles.data} /> : <Notice tone="danger">Roles are not available right now; try again shortly.</Notice>}
      </Card>
    </>
  );
}
