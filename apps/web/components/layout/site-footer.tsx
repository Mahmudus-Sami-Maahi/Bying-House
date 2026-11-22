import { cacheLife } from "next/cache";
import Link from "next/link";
import { ArrowUpRight, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { BrandLogo, FooterBlock } from "@/lib/content/site-blocks";
import { Logo } from "../brand/logo";
import { SocialLinks } from "../brand/social-icon";

async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

export interface FooterLink {
  label: string;
  href: string;
}

export interface FooterData {
  description: string;
  legalName: string;
  email: string;
  phones: { display: string; e164: string }[];
  whatsappUrl: string | null;
  address: { lines: string[]; cityLine: string };
  company: FooterLink[];
  expertise: FooterLink[];
  collections: FooterLink[];
}

/**
 * All content comes from the CMS: settings, footer menus, published categories and the Footer
 * block (Admin → Header & footer), which holds the texts, switches and social links.
 */
export function SiteFooter({ data, options, brand }: { data: FooterData; options: FooterBlock; brand: BrandLogo | null }) {
  const [firstWord, ...restWords] = options.ctaLabel.split(" ");
  return (
    <footer className="grain relative overflow-hidden bg-night text-white">
      <div className={`container-page pb-10 ${options.showTagline ? "pt-20" : "pt-4"}`}>
        {options.showTagline && (
        <div className="flex flex-col gap-10 border-b border-white/10 pb-16 lg:flex-row lg:items-end lg:justify-between">
          <p className="max-w-3xl font-display text-4xl leading-[1.05] font-medium sm:text-5xl lg:text-6xl">
            {options.tagline}
            {options.taglineHighlight && <span className="text-gold-bright italic"> {options.taglineHighlight}</span>}
          </p>
          {options.showCta && (
          <Link
            href={options.ctaHref}
            className="group inline-flex size-36 shrink-0 items-center justify-center rounded-full border border-white/20 px-4 text-center text-sm font-semibold tracking-wide transition-colors duration-500 hover:border-gold-bright hover:bg-gold-bright hover:text-night"
          >
            <span>
              {firstWord}
              {restWords.length > 0 && (
                <>
                  {" "}
                  <br /> {restWords.join(" ")}
                </>
              )}
              <ArrowUpRight className="mx-auto mt-1 size-5 transition-transform group-hover:rotate-45" aria-hidden="true" />
            </span>
          </Link>
          )}
        </div>
        )}

        <div className="grid gap-12 py-16 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div className="max-w-sm">
            <Logo tone="light" brand={brand} />
            <p className="mt-6 text-sm leading-7 text-white/60">{data.description}</p>
            {options.showSocial && <SocialLinks links={options.social} className="mt-6" />}
          </div>

          <FooterColumn title={options.companyHeading} links={data.company} />
          <FooterColumn title={options.expertiseHeading} links={data.expertise} />

          <div>
            <h2 className="text-xs font-semibold tracking-[0.24em] text-gold-bright uppercase">{options.officeHeading}</h2>
            <ul className="mt-6 space-y-4 text-sm text-white/70">
              <li className="flex gap-3">
                <MapPin className="mt-0.5 size-4 shrink-0 text-gold-bright" aria-hidden="true" />
                <address className="not-italic">
                  {data.address.lines.join(", ")}
                  <br />
                  {data.address.cityLine}
                </address>
              </li>
              <li className="flex gap-3">
                <Mail className="mt-0.5 size-4 shrink-0 text-gold-bright" aria-hidden="true" />
                <a href={`mailto:${data.email}`} className="hover:text-white">
                  {data.email}
                </a>
              </li>
              <li className="flex gap-3">
                <Phone className="mt-0.5 size-4 shrink-0 text-gold-bright" aria-hidden="true" />
                <span className="flex flex-col gap-1">
                  {data.phones.map((p) => (
                    <a key={p.e164} href={`tel:${p.e164}`} className="hover:text-white">
                      {p.display}
                    </a>
                  ))}
                </span>
              </li>
              {data.whatsappUrl && (
                <li className="flex gap-3">
                  <MessageCircle className="mt-0.5 size-4 shrink-0 text-gold-bright" aria-hidden="true" />
                  <a href={data.whatsappUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                    {options.whatsappLabel}<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 pt-8">
          {options.showCollections && data.collections.length > 0 && (
            <>
              <h2 className="sr-only">Collections</h2>
              <ul className="mb-8 flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/50">
                {data.collections.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href} className="hover:text-white">
                      {c.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="flex flex-col gap-2 text-xs text-white/45 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © <CopyrightYear /> {data.legalName}. {options.copyright}
            </p>
            {options.bottomNote && <p>{options.bottomNote}</p>}
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: FooterLink[] }) {
  return (
    <div>
      <h2 className="text-xs font-semibold tracking-[0.24em] text-gold-bright uppercase">{title}</h2>
      <ul className="mt-6 space-y-3 text-sm">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="text-white/70 transition-colors hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
