import { Globe } from "lucide-react";
import type { SocialPlatform } from "@/lib/content/site-blocks";

/*
 * Social network glyphs drawn in the same 24px line style as the lucide icons used on the site
 * (lucide no longer ships brand logos). Simplified marks, recognisable at icon size.
 */
const PATHS: Record<Exclude<SocialPlatform, "website">, React.ReactNode> = {
  facebook: <path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z" />,
  instagram: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </>
  ),
  linkedin: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M8 10.5V16M12 16v-5.5M12 13a2.5 2.5 0 0 1 5 0v3" />
      <circle cx="8" cy="7.75" r="0.6" fill="currentColor" />
    </>
  ),
  youtube: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="4" />
      <path d="m10.5 9.5 4.5 2.5-4.5 2.5z" fill="currentColor" />
    </>
  ),
  x: <path d="M4 4h4.5L20 20h-4.5zM19.5 4 13.2 11M4.5 20l6.3-7" />,
  tiktok: <path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5M14 3c.6 2.6 2.6 4.4 5 4.6" />,
};

export const SOCIAL_LABELS: Record<SocialPlatform, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  x: "X",
  tiktok: "TikTok",
  website: "Website",
};

export function SocialIcon({ platform, className = "size-4" }: { platform: SocialPlatform; className?: string }) {
  if (platform === "website") return <Globe className={className} aria-hidden="true" />;
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {PATHS[platform]}
    </svg>
  );
}

/** A row of round social links (footer and mobile menu). */
export function SocialLinks({ links, className = "" }: { links: { platform: SocialPlatform; url: string }[]; className?: string }) {
  if (links.length === 0) return null;
  return (
    <ul className={`flex flex-wrap gap-2 ${className}`}>
      {links.map((s, i) => (
        <li key={`${s.platform}-${i}`}>
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex size-10 items-center justify-center rounded-full border border-white/20 text-white/75 transition-colors duration-300 hover:border-gold-bright hover:bg-gold-bright hover:text-night"
          >
            <SocialIcon platform={s.platform} />
            <span className="sr-only">
              {SOCIAL_LABELS[s.platform]} (opens in a new tab)
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
