import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { button } from "@/components/ui";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Admin users" };

export default function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading users…</p>}>
      <Users searchParams={searchParams} />
    </Suspense>
  );
}

async function Users({ searchParams }: Pick<PageProps<"/admin/users">, "searchParams">) {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.usersManage)) return <Forbidden permission={PERMISSIONS.usersManage} />;

  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const page = Math.max(1, Number.parseInt(typeof params.page === "string" ? params.page : "1", 10) || 1);
  const deleted = params.deleted === "1";

  const token = await sessionToken();
  const [users, roles] = await Promise.all([
    api("get", "/api/v1/admin/users", { token, query: { q: q || undefined, page, pageSize: 20 } }),
    api("get", "/api/v1/admin/roles", { token }),
  ]);

  return (
    <>
      <PageHeader
        title="Admin users"
        description="Everyone who can sign in to this panel. Roles decide what each person may do."
        action={
          <Link href="/admin/users/new" className={button("primary", "md")}>
            Add a user
          </Link>
        }
      />
      {deleted && (
        <div className="mb-6">
          <Notice tone="success">The user has been deleted.</Notice>
        </div>
      )}

      <Card>
        <form method="get" action="/admin/users" className="mb-5 flex gap-2">
          <label htmlFor="q" className="sr-only">
            Search by name or email
          </label>
          <input id="q" name="q" type="search" defaultValue={q} placeholder="Search by name or email" className="field max-w-sm" />
          <button type="submit" className={button("outline", "md")}>
            Search
          </button>
          {q && (
            <Link href="/admin/users" className={button("outline", "md")}>
              Clear
            </Link>
          )}
        </form>

        {!users.ok ? (
          <Notice tone="danger">The user list is not available right now ({users.error.code}).</Notice>
        ) : users.data.items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{q ? `No users match "${q}".` : "No users yet."}</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs tracking-wide text-muted uppercase">
                  <tr>
                    <th className="pb-2 pr-4 font-medium">Name</th>
                    <th className="pb-2 pr-4 font-medium">Role</th>
                    <th className="pb-2 pr-4 font-medium">Status</th>
                    <th className="pb-2 pr-4 font-medium">Last sign-in</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {users.data.items.map((u) => {
                    const locked = u.lockedUntil && new Date(u.lockedUntil) > new Date();
                    return (
                      <tr key={u.id}>
                        <td className="py-3 pr-4">
                          <Link href={`/admin/users/${u.id}`} className="font-medium hover:underline">
                            {u.name}
                          </Link>
                          {u.id === admin.id && <span className="ml-2 text-xs text-muted">(you)</span>}
                          <span className="block text-xs text-muted">{u.email}</span>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone="gold">{u.role.name}</Badge>
                        </td>
                        <td className="py-3 pr-4">
                          <span className="flex flex-wrap gap-1">
                            {u.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="danger">Inactive</Badge>}
                            {locked && <Badge tone="danger">Locked</Badge>}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <DateTime value={u.lastLoginAt} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={users.data.meta.page} totalPages={users.data.meta.totalPages} total={users.data.meta.total} q={q} />
          </>
        )}
      </Card>

      <Card title="Roles" description="What each role may do. Roles are fixed in this version." className="mt-6">
        {!roles.ok ? (
          <Notice tone="danger">Roles are not available right now.</Notice>
        ) : (
          <ul className="grid gap-4 md:grid-cols-3">
            {roles.data.map((r) => (
              <li key={r.key} className="rounded-xl border border-line p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium">{r.name}</h3>
                  <span className="text-xs text-muted">
                    {r.userCount} {r.userCount === 1 ? "user" : "users"}
                  </span>
                </div>
                {r.description && <p className="mt-1 text-xs text-muted">{r.description}</p>}
                <div className="mt-3 flex flex-wrap gap-1">
                  {r.permissions.map((p) => (
                    <Badge key={p}>{p}</Badge>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function Pagination({ page, totalPages, total, q }: { page: number; totalPages: number; total: number; q: string }) {
  if (totalPages <= 1) return <p className="mt-4 text-xs text-muted">{total} {total === 1 ? "user" : "users"}</p>;
  const href = (p: number) => `/admin/users?${new URLSearchParams({ ...(q ? { q } : {}), page: String(p) })}`;
  return (
    <nav aria-label="Pages" className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted">
        Page {page} of {totalPages} · {total} users
      </span>
      <span className="flex gap-2">
        {page > 1 && (
          <Link href={href(page - 1)} className={button("outline", "sm")}>
            Previous
          </Link>
        )}
        {page < totalPages && (
          <Link href={href(page + 1)} className={button("outline", "sm")}>
            Next
          </Link>
        )}
      </span>
    </nav>
  );
}
