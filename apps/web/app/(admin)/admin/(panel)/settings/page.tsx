import type { Metadata } from "next";
import { Suspense } from "react";
import { Forbidden } from "@/components/admin/forbidden";
import { SettingsForm } from "@/components/admin/site-forms";
import { Card, Notice, PageHeader } from "@/components/admin/ui";
import { mediaOptions } from "@/lib/admin/media";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Site settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading settings…</p>}>
      <Settings />
    </Suspense>
  );
}

async function Settings() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.settingsManage)) return <Forbidden permission={PERMISSIONS.settingsManage} />;

  const token = await sessionToken();
  const [settings, media] = await Promise.all([api("get", "/api/v1/admin/settings", { token }), mediaOptions(token)]);

  return (
    <>
      <PageHeader
        title="Site settings"
        description="Company name, contact details and address used in the header, footer, Contact page and search results."
      />
      {!settings.ok ? (
        <Notice tone="danger">
          {settings.error.code === "SETTINGS_MISSING"
            ? "Settings have not been set up yet: run the content import on the server (npm run db:import-content)."
            : `Settings are not available right now (${settings.error.code}).`}
        </Notice>
      ) : (
        <Card>
          <SettingsForm settings={settings.data} media={media} />
        </Card>
      )}
    </>
  );
}
