"use client";

import { FileText, Gauge, Images, LayoutList, Menu, Settings, Shirt, UserCircle, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: string;
  label: string;
  icon: "dashboard" | "users" | "profile" | "settings" | "navigation" | "content" | "catalog" | "pages" | "media";
}

const icons: Record<NavItem["icon"], LucideIcon> = {
  pages: FileText,
  media: Images,
  dashboard: Gauge,
  users: Users,
  profile: UserCircle,
  settings: Settings,
  navigation: Menu,
  content: LayoutList,
  catalog: Shirt,
};

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map((item) => {
        const Icon = icons[item.icon];
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
              active ? "bg-white/10 text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon className={`size-4 shrink-0 ${active ? "text-gold-bright" : ""}`} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
