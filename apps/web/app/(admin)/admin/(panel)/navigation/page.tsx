import { EyeOff } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Forbidden } from "@/components/admin/forbidden";
import { MoveButtons } from "@/components/admin/row-actions";
import { NavItemForm } from "@/components/admin/site-forms";
import { SubmitButton } from "@/components/admin/submit-button";
import { Badge, Card, Notice, PageHeader } from "@/components/admin/ui";
import { deleteNavItem, moveNavItem, toggleNavItem } from "@/lib/admin/site-actions";
import { can, PERMISSIONS, requireAdmin, sessionToken } from "@/lib/admin/session";
import { api } from "@/lib/api/client";

export const metadata: Metadata = { title: "Navigation" };

const MENU_HELP: Record<string, string> = {
  header: "The main menu at the top of every page. Items with sub-links become a dropdown.",
  footer_company: "The “Company” column in the footer.",
  footer_expertise: "The “Expertise” column in the footer.",
};

export default function NavigationPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading menus…</p>}>
      <Navigation />
    </Suspense>
  );
}

async function Navigation() {
  const admin = await requireAdmin();
  if (!can(admin, PERMISSIONS.contentWrite)) return <Forbidden permission={PERMISSIONS.contentWrite} />;

  const result = await api("get", "/api/v1/admin/navigation", { token: await sessionToken() });
  if (!result.ok) return <Notice tone="danger">Menus are not available right now ({result.error.code}).</Notice>;
  const order = ["header", "footer_company", "footer_expertise"];
  const menus = [...result.data].sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

  return (
    <>
      <PageHeader title="Navigation" description="Links in the website's header and footer. Changes are live immediately." />
      <div className="space-y-8">
        {menus.map((menu) => {
          const topIds = menu.items.map((i) => i.id);
          const parents = menu.key === "header" ? menu.items.map((i) => ({ id: i.id, label: i.label })) : [];
          return (
            <Card key={menu.key} title={menu.name} description={MENU_HELP[menu.key]}>
              {menu.items.length === 0 ? (
                <p className="py-4 text-sm text-muted">No links yet.</p>
              ) : (
                <ol className="space-y-3">
                  {menu.items.map((item, i) => {
                    const childIds = item.children.map((c) => c.id);
                    return (
                      <li key={item.id} className="rounded-xl border border-line">
                        <ItemRow
                          menuKey={menu.key}
                          item={item}
                          parents={parents}
                          up={i > 0 ? moveNavItem.bind(null, menu.key, null, topIds, item.id, "up") : null}
                          down={i < topIds.length - 1 ? moveNavItem.bind(null, menu.key, null, topIds, item.id, "down") : null}
                        />
                        {item.children.length > 0 && (
                          <ol className="space-y-2 border-t border-line bg-canvas/60 p-3 pl-10">
                            {item.children.map((child, j) => (
                              <li key={child.id} className="rounded-lg border border-line bg-surface">
                                <ItemRow
                                  menuKey={menu.key}
                                  item={{ ...child, children: [] }}
                                  parents={parents}
                                  up={j > 0 ? moveNavItem.bind(null, menu.key, item.id, childIds, child.id, "up") : null}
                                  down={j < childIds.length - 1 ? moveNavItem.bind(null, menu.key, item.id, childIds, child.id, "down") : null}
                                />
                              </li>
                            ))}
                          </ol>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
              <details className="mt-5 rounded-xl border border-dashed border-line p-4">
                <summary className="cursor-pointer text-sm font-semibold text-gold">Add a link to {menu.name}</summary>
                <div className="mt-4">
                  <NavItemForm menuKey={menu.key} item={null} parents={parents} compact />
                </div>
              </details>
            </Card>
          );
        })}
      </div>
    </>
  );
}

type Item = {
  id: string;
  label: string;
  href: string | null;
  description: string | null;
  parentId: string | null;
  isVisible: boolean;
  children: unknown[];
};

function ItemRow({
  menuKey,
  item,
  parents,
  up,
  down,
}: {
  menuKey: string;
  item: Item;
  parents: { id: string; label: string }[];
  up: (() => Promise<void>) | null;
  down: (() => Promise<void>) | null;
}) {
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
        <MoveButtons label={item.label} up={up} down={down} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.label}</span>
          <span className="block truncate text-xs text-muted">{item.href ?? (item.children.length > 0 ? "Dropdown" : "No link")}</span>
        </span>
        {!item.isVisible && (
          <Badge>
            <EyeOff className="mr-1 size-3" aria-hidden="true" /> Hidden
          </Badge>
        )}
        <span className="text-xs font-semibold text-gold group-open:hidden">Edit</span>
        <span className="hidden text-xs font-semibold text-gold group-open:inline">Close</span>
      </summary>
      <div className="space-y-4 border-t border-line p-4">
        <NavItemForm menuKey={menuKey} item={item} parents={parents} />
        <div className="flex flex-wrap gap-3 border-t border-line pt-4">
          <form action={toggleNavItem.bind(null, item.id, !item.isVisible)}>
            <SubmitButton variant="outline" size="sm" pendingText="…">
              {item.isVisible ? "Hide" : "Show"} on website
            </SubmitButton>
          </form>
          <DeleteButton
            action={deleteNavItem.bind(null, item.id)}
            confirm={`Delete "${item.label}"${item.children.length > 0 ? " and its sub-links" : ""}?`}
          >
            Delete link
          </DeleteButton>
        </div>
      </div>
    </details>
  );
}
