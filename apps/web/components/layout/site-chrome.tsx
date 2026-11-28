import { JsonLd } from "@/components/json-ld";
import { getCategories, getSite, getSiteBlocks, type MenuItem, type SiteSettings, whatsappLink } from "@/lib/content/loaders";
import { brandLogo } from "@/lib/content/site-blocks";
import { absoluteUrl } from "@/lib/site";
import { type HeaderNavItem, SiteHeader } from "./site-header";
import { SiteFooter, type FooterData } from "./site-footer";
import { WhatsAppButton } from "./whatsapp-button";

/*
 * Server wrappers that load the CMS-driven site chrome at request time. The
 * root layout renders each inside a <Suspense> boundary, with a placeholder
 * of the same size, so the static page shell is never held up by the API.
 */

export async function Header() {
  const [{ settings, menus }, { header, footer }] = await Promise.all([getSite(), getSiteBlocks()]);
  const phone = settings.phones[0];
  return (
    <SiteHeader
      nav={toHeaderNav(menus.header ?? [])}
      contact={{
        email: settings.primaryEmail,
        phone: phone ? { display: phone.display, e164: phone.e164 } : null,
        whatsappUrl: whatsappLink(settings, header.whatsappMessage),
      }}
      options={{
        cta: header.showCta ? { label: header.ctaLabel, href: header.ctaHref } : null,
        showContacts: header.showMobileContacts,
        whatsappLabel: header.mobileWhatsappLabel,
        social: footer.showSocial ? footer.social : [],
        brand: brandLogo(header),
      }}
    />
  );
}

export async function Footer() {
  const [{ settings, menus }, categories, { header, footer }] = await Promise.all([getSite(), getCategories(), getSiteBlocks()]);
  const data: FooterData = {
    description: settings.description,
    legalName: settings.legalName,
    email: settings.primaryEmail,
    phones: settings.phones.map((p) => ({ display: p.display, e164: p.e164 })),
    whatsappUrl: whatsappLink(settings, header.whatsappMessage),
    address: {
      lines: [settings.addressLine1, settings.addressLine2].filter((l): l is string => Boolean(l)),
      cityLine: `${settings.city}${settings.postalCode ? `-${settings.postalCode}` : ""}, ${settings.country}`,
    },
    company: links(menus.footer_company ?? []),
    expertise: links(menus.footer_expertise ?? []),
    collections: categories.map((c) => ({ label: c.name, href: `/products/${c.slug}` })),
  };
  return <SiteFooter data={data} options={footer} brand={brandLogo(header)} />;
}

export async function WhatsApp() {
  const [{ settings }, { header }] = await Promise.all([getSite(), getSiteBlocks()]);
  if (!header.showWhatsappButton) return null;
  return <WhatsAppButton href={whatsappLink(settings, header.whatsappMessage)} label={header.whatsappButtonLabel} />;
}

/** Organization structured data from Site settings and Admin → SEO → Company profiles. */
export async function OrganizationJsonLd() {
  const [{ settings }, { organization, footer }] = await Promise.all([getSite(), getSiteBlocks()]);
  const footerProfiles = organization.useFooterSocial && footer.showSocial ? footer.social.map((s) => s.url) : [];
  // Other profiles of the company (absolute https:// addresses only), once each.
  const sameAs = [...new Set([...footerProfiles, ...organization.profiles].filter((url) => url.startsWith("https://")))];
  return <JsonLd data={organizationJsonLd(settings, organization.type, sameAs)} />;
}

function toHeaderNav(items: MenuItem[]): HeaderNavItem[] {
  return items.flatMap<HeaderNavItem>((item) => {
    if (item.children.length > 0) {
      const children = item.children
        .filter((c): c is typeof c & { href: string } => Boolean(c.href))
        .map((c) => ({ label: c.label, href: c.href, description: c.description ?? "" }));
      return children.length > 0 ? [{ label: item.label, children }] : [];
    }
    return item.href ? [{ label: item.label, href: item.href }] : [];
  });
}

function links(items: MenuItem[]) {
  return items.filter((i): i is MenuItem & { href: string } => Boolean(i.href)).map((i) => ({ label: i.label, href: i.href }));
}

function organizationJsonLd(s: SiteSettings, type: "Organization" | "LocalBusiness", sameAs: string[]) {
  const phone = s.phones[0];
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": absoluteUrl("/#organization"),
    name: s.siteName,
    legalName: s.legalName,
    url: absoluteUrl("/"),
    logo: s.logo?.url ?? absoluteUrl("/icon.svg"),
    description: s.description,
    email: s.primaryEmail,
    ...(phone ? { telephone: phone.e164 } : {}),
    address: {
      "@type": "PostalAddress",
      streetAddress: [s.addressLine1, s.addressLine2].filter(Boolean).join(", "),
      addressLocality: s.city,
      ...(s.postalCode ? { postalCode: s.postalCode } : {}),
      addressCountry: s.countryCode,
    },
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "sales",
        email: s.primaryEmail,
        ...(phone ? { telephone: phone.e164 } : {}),
        availableLanguage: ["English", "Bengali"],
        areaServed: "Worldwide",
      },
    ],
    ...(sameAs.length > 0 ? { sameAs } : {}),
    knowsAbout: ["Apparel sourcing", "Garment manufacturing", "Product development", "Quality assurance", "Textile compliance"],
  };
}
