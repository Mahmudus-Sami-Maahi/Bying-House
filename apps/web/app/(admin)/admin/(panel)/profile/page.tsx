import type { Metadata } from "next";
import { Suspense } from "react";
import { ChangePasswordForm } from "@/components/admin/change-password-form";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, DateTime, Notice, PageHeader } from "@/components/admin/ui";
import { revokeSession } from "@/lib/admin/actions";
import { requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "My account" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading your account…</p>}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const admin = await requireAdmin();
  return (
    <>
      <PageHeader title="My account" description="Your sign-in details, password and the devices you are signed in on." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt className="text-muted">Name</dt>
            <dd className="font-medium">{admin.name}</dd>
            <dt className="text-muted">Email</dt>
            <dd className="font-medium">{admin.email}</dd>
            <dt className="text-muted">Role</dt>
            <dd>
              <Badge tone="gold">{admin.role.name}</Badge>
            </dd>
          </dl>
          <p className="mt-5 text-xs text-muted">Name and role are changed by an Owner under Admin users.</p>
        </Card>

        <Card title="Change password" description="Your other devices are signed out; this one stays signed in.">
          <ChangePasswordForm />
        </Card>

        <Card
          title="Signed-in devices"
          description="Sessions end after 2 hours without activity or 12 hours after sign-in. Sign out any device you do not recognise."
          className="lg:col-span-2"
        >
          <Suspense fallback={<p className="text-sm text-muted">Loading sessions…</p>}>
            <Sessions />
          </Suspense>
        </Card>
      </div>
    </>
  );
}

async function Sessions() {
  const token = await sessionToken();
  const result = await api("get", "/api/v1/admin/auth/sessions", { token });
  if (!result.ok) return <Notice tone="danger">The session list is not available right now.</Notice>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs tracking-wide text-muted uppercase">
          <tr>
            <th className="pb-2 pr-4 font-medium">Device</th>
            <th className="pb-2 pr-4 font-medium">IP address</th>
            <th className="pb-2 pr-4 font-medium">Signed in</th>
            <th className="pb-2 pr-4 font-medium">Last activity</th>
            <th className="pb-2 font-medium">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {result.data.map((s) => (
            <tr key={s.id}>
              <td className="max-w-xs py-3 pr-4">
                <span className="block truncate" title={s.userAgent ?? undefined}>
                  {describeUserAgent(s.userAgent)}
                </span>
                {s.current && <Badge tone="success">This device</Badge>}
              </td>
              <td className="py-3 pr-4 font-mono text-xs">{s.ip ?? "—"}</td>
              <td className="py-3 pr-4">
                <DateTime value={s.createdAt} />
              </td>
              <td className="py-3 pr-4">
                <DateTime value={s.lastSeenAt} />
              </td>
              <td className="py-3 text-right">
                {!s.current && (
                  <form action={revokeSession.bind(null, s.id)}>
                    <SubmitButton variant="outline" size="sm" pendingText="Signing out…">
                      Sign out
                    </SubmitButton>
                  </form>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "Chrome on Windows" from a user-agent string; falls back to the raw start. */
function describeUserAgent(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Firefox\//.test(ua)
          ? "Firefox"
          : /Safari\//.test(ua)
            ? "Safari"
            : undefined;
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : undefined;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? ua.slice(0, 40);
}
