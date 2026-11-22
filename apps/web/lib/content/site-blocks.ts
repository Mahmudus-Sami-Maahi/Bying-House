/*
 * Typed readers for the header / footer / intro blocks of GET /public/site (edited in Admin →
 * Header & footer). The API already fills in defaults; these readers repeat them defensively so
 * the site chrome always renders, even with an older API or a partly missing block.
 */

export interface BlockImage {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

export interface HeaderBlock {
  logoMode: "builtin" | "image";
  logoLight: BlockImage | null;
  logoDark: BlockImage | null;
  showCta: boolean;
  ctaLabel: string;
  ctaHref: string;
  showMobileContacts: boolean;
  mobileWhatsappLabel: string;
  showWhatsappButton: boolean;
  whatsappButtonLabel: string;
  whatsappMessage: string;
}

export type SocialPlatform = "facebook" | "instagram" | "linkedin" | "youtube" | "x" | "tiktok" | "website";

export interface SocialLink {
  platform: SocialPlatform;
  url: string;
}

export interface FooterBlock {
  showTagline: boolean;
  tagline: string;
  taglineHighlight: string;
  showCta: boolean;
  ctaLabel: string;
  ctaHref: string;
  companyHeading: string;
  expertiseHeading: string;
  officeHeading: string;
  whatsappLabel: string;
  showSocial: boolean;
  social: SocialLink[];
  showCollections: boolean;
  copyright: string;
  bottomNote: string;
}

export interface IntroBlock {
  enabled: boolean;
  logo: BlockImage | null;
  text: string;
  duration: "short" | "normal" | "long";
}

/** The logo chosen in the header block (null = the built-in logo). */
export interface BrandLogo {
  light: BlockImage;
  dark: BlockImage;
}

type Raw = Record<string, unknown> | undefined;

const str = (raw: Raw, key: string, fallback: string) => {
  const v = raw?.[key];
  return typeof v === "string" && v.trim() ? v : fallback;
};
const bool = (raw: Raw, key: string, fallback: boolean) => (typeof raw?.[key] === "boolean" ? (raw[key] as boolean) : fallback);
const image = (raw: Raw, key: string): BlockImage | null => {
  const v = raw?.[key] as Partial<BlockImage> | null | undefined;
  return v && typeof v.url === "string" ? { url: v.url, alt: v.alt ?? "", width: v.width ?? null, height: v.height ?? null } : null;
};
const oneOf = <T extends string>(raw: Raw, key: string, values: readonly T[], fallback: T): T =>
  values.includes(raw?.[key] as T) ? (raw![key] as T) : fallback;

const PLATFORMS: readonly SocialPlatform[] = ["facebook", "instagram", "linkedin", "youtube", "x", "tiktok", "website"];

export function readHeader(raw: Raw): HeaderBlock {
  return {
    logoMode: oneOf(raw, "logoMode", ["builtin", "image"] as const, "builtin"),
    logoLight: image(raw, "logoLight"),
    logoDark: image(raw, "logoDark"),
    showCta: bool(raw, "showCta", true),
    ctaLabel: str(raw, "ctaLabel", "Request a Quote"),
    ctaHref: str(raw, "ctaHref", "/contact?type=quotation"),
    showMobileContacts: bool(raw, "showMobileContacts", true),
    mobileWhatsappLabel: str(raw, "mobileWhatsappLabel", "WhatsApp us"),
    showWhatsappButton: bool(raw, "showWhatsappButton", true),
    whatsappButtonLabel: str(raw, "whatsappButtonLabel", "WhatsApp"),
    whatsappMessage: str(raw, "whatsappMessage", "Hello MetaMax Fashions, I would like to discuss a sourcing inquiry."),
  };
}

export function readFooter(raw: Raw): FooterBlock {
  const social = Array.isArray(raw?.social) ? (raw.social as Record<string, unknown>[]) : [];
  return {
    showTagline: bool(raw, "showTagline", true),
    tagline: str(raw, "tagline", "Reliable apparel sourcing,"),
    taglineHighlight: str(raw, "taglineHighlight", "from Bangladesh to the world."),
    showCta: bool(raw, "showCta", true),
    ctaLabel: str(raw, "ctaLabel", "Start a project"),
    ctaHref: str(raw, "ctaHref", "/contact"),
    companyHeading: str(raw, "companyHeading", "Company"),
    expertiseHeading: str(raw, "expertiseHeading", "Expertise"),
    officeHeading: str(raw, "officeHeading", "Head office"),
    whatsappLabel: str(raw, "whatsappLabel", "WhatsApp Business"),
    showSocial: bool(raw, "showSocial", true),
    social: social
      .map((s) => ({ platform: oneOf(s, "platform", PLATFORMS, "website"), url: typeof s.url === "string" ? s.url : "" }))
      .filter((s) => s.url),
    showCollections: bool(raw, "showCollections", true),
    copyright: str(raw, "copyright", "All rights reserved."),
    bottomNote: typeof raw?.bottomNote === "string" ? raw.bottomNote : "Garments Buying House · Dhaka, Bangladesh",
  };
}

export function readIntro(raw: Raw): IntroBlock {
  return {
    enabled: bool(raw, "enabled", true),
    logo: image(raw, "logo"),
    text: str(raw, "text", "MetaMax Fashions"),
    duration: oneOf(raw, "duration", ["short", "normal", "long"] as const, "normal"),
  };
}

/** The uploaded logo, when the header block uses one and at least a light version is set. */
export function brandLogo(header: HeaderBlock): BrandLogo | null {
  if (header.logoMode !== "image" || !header.logoLight) return null;
  return { light: header.logoLight, dark: header.logoDark ?? header.logoLight };
}
