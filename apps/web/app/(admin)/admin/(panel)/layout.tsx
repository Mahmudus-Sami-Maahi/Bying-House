import { LogOut } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { SidebarNav, type NavItem } from "@/components/admin/sidebar-nav";
import { logout } from "@/lib/admin/actions";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { SEO_HOME } from "@/lib/admin/seo-sections";
import { SITE_BLOCKS_HOME } from "@/lib/admin/site-block-sections";
import { api } from "@/lib/api/client";

/*
 * Panel shell: sidebar with the navigation the signed-in admin may use.
 * The session is read inside Suspense boundaries (Cache Components), so the
 * static frame renders at once and the personalised parts stream in.
 */
/**
 * Every admin screen reads the session, so none can be prerendered into an
 * instant static shell. As the Next.js "authentication with Cache Components"
 * guide recommends, the panel opts out of instant-navigation validation and
 * renders on the server per request (it is never cached for other users).
 */
export const instant = false;

export default function PanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <aside className="flex flex-col gap-6 bg-night p-4 text-white md:sticky md:top-0 md:h-svh md:w-64 md:shrink-0 md:p-6">
        <Link href="/admin" className="flex items-center gap-3" aria-label="MetaMax Admin — dashboard">
          <LogoMark className="size-9 text-white" />
          <span className="flex flex-col leading-none">
            <span className="text-[1.05rem] font-extrabold">MetaMax</span>
            <span className="mt-1 text-[0.6rem] font-semibold tracking-[0.42em] text-gold-bright uppercase">Admin</span>
          </span>
        </Link>

        <Suspense fallback={<NavSkeleton />}>
          <Navigation />
        </Suspense>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-white/10 pt-4">
          <Suspense fallback={<div className="h-9 w-32 animate-pulse rounded-lg bg-white/10" />}>
            <WhoAmI />
          </Suspense>
          <form action={logout}>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/5 hover:text-white"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <main id="main" className="flex-1 px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}

async function Navigation() {
  const admin = await requireAdmin();
  const items: NavItem[] = [{ href: "/admin", label: "Dashboard", icon: "dashboard" }];
  if (can(admin, PERMISSIONS.inquiriesRead)) {
    const stats = await api("get", "/api/v1/admin/inquiries/stats", { token: await sessionToken() });
    items.push({ href: "/admin/inquiries", label: "Inquiries", icon: "inquiries", badge: stats.ok ? stats.data.byStatus.NEW : undefined });
  }
  if (can(admin, PERMISSIONS.contentWrite)) {
    items.push({ href: "/admin/pages", label: "Pages", icon: "pages" });
    items.push({ href: "/admin/content", label: "Website content", icon: "content" });
    items.push({ href: "/admin/navigation", label: "Navigation", icon: "navigation" });
    items.push({ href: "/admin/media", label: "Media library", icon: "media" });
  }
  if (can(admin, PERMISSIONS.catalogWrite)) items.push({ href: "/admin/catalog", label: "Catalog", icon: "catalog" });
  // SEO: the check for content editors, the site-wide settings for settings.manage.
  if (can(admin, PERMISSIONS.contentWrite) || can(admin, PERMISSIONS.settingsManage)) {
    items.push({ href: can(admin, PERMISSIONS.contentWrite) ? SEO_HOME : "/admin/seo/general", section: "/admin/seo", label: "SEO", icon: "seo" });
  }
  if (can(admin, PERMISSIONS.settingsManage)) {
    items.push({ href: SITE_BLOCKS_HOME, section: "/admin/site-blocks", label: "Site blocks", icon: "chrome" });
    items.push({ href: "/admin/settings", label: "Site settings", icon: "settings" });
  }
  if (can(admin, PERMISSIONS.usersManage)) items.push({ href: "/admin/users", label: "Admin users", icon: "users" });
  items.push({ href: "/admin/profile", label: "My account", icon: "profile" });
  return <SidebarNav items={items} />;
}

async function WhoAmI() {
  const admin = await requireAdmin();
  return (
    <Link href="/admin/profile" className="min-w-0 text-sm leading-tight hover:underline">
      <span className="block truncate font-medium">{admin.name}</span>
      <span className="block truncate text-xs text-white/55">{admin.role.name}</span>
    </Link>
  );
}

function NavSkeleton() {
  return (
    <div className="flex gap-1 md:flex-col" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-10 w-28 animate-pulse rounded-xl bg-white/10 md:w-full" />
      ))}
    </div>
  );
}
