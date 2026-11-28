"use client";

import type { SiteBlockSection } from "@/lib/admin/site-block-sections";
import { AreaIcon, AreaNav } from "./area-nav";

export function SiteBlockIcon({ icon, className = "size-4" }: { icon: SiteBlockSection["icon"]; className?: string }) {
  return <AreaIcon icon={icon} className={className} />;
}

/** The section menu of Site blocks (see AreaNav). */
export function SiteBlocksNav({ sections }: { sections: readonly SiteBlockSection[] }) {
  return (
    <AreaNav
      label="Site blocks"
      items={sections.map((s) => ({ href: `/admin/site-blocks/${s.slug}`, label: s.label, summary: s.summary, icon: s.icon }))}
    />
  );
}
