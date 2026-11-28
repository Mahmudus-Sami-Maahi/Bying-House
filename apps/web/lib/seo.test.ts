import { describe, expect, it } from "vitest";
import { readOrganization, readSearch } from "./content/site-blocks";
import { pageMetadata, robotsFor, siteMetadata, type SeoContext } from "./seo";

const seo: SeoContext = {
  siteName: "MetaMax Fashions",
  defaultTitle: "MetaMax Fashions — Buying House",
  defaultDescription: "A Dhaka-based garments buying house.",
  keywords: ["buying house"],
  defaultImage: "/media/2026/11/default.webp",
  allowIndexing: true,
  googleVerification: "aBc-123_XyZ456",
  bingVerification: "",
};

describe("SEO metadata", () => {
  it("lets search engines list a page unless the page or the whole site is hidden", () => {
    expect(robotsFor(seo)).toEqual({ index: true, follow: true });
    expect(robotsFor(seo, true)).toEqual({ index: false, follow: true });
    expect(robotsFor({ allowIndexing: false })).toEqual({ index: false, follow: false });
    expect(robotsFor({ allowIndexing: false }, false)).toEqual({ index: false, follow: false });
  });

  it("builds the site defaults from Admin → SEO, with verification codes only when set", () => {
    const meta = siteMetadata(seo, { title: "Fallback", description: "Fallback" });
    expect(meta.title).toEqual({ default: "MetaMax Fashions — Buying House", template: "%s | MetaMax Fashions" });
    expect(meta.description).toBe("A Dhaka-based garments buying house.");
    expect(meta.keywords).toEqual(["buying house"]);
    expect(meta.verification).toEqual({ google: "aBc-123_XyZ456" });
    expect(meta.openGraph?.images).toEqual([{ url: "/media/2026/11/default.webp", width: 1200, height: 630, alt: "MetaMax Fashions" }]);

    const empty = siteMetadata({ ...seo, defaultTitle: "", defaultDescription: "", keywords: [], defaultImage: null, googleVerification: "" }, { title: "Fallback title", description: "Fallback text" });
    expect(empty).toMatchObject({ title: { default: "Fallback title" }, description: "Fallback text", verification: {} });
    expect(empty).not.toHaveProperty("keywords");
  });

  it("gives a page the default sharing image when it has none, and its own noindex", () => {
    const meta = pageMetadata({ title: "About", description: "About us.", path: "/about", noIndex: true, seo });
    expect(meta.openGraph?.images).toEqual([{ url: "/media/2026/11/default.webp", width: 1200, height: 630, alt: "About" }]);
    expect(meta.robots).toEqual({ index: false, follow: true });
    expect(meta.alternates).toEqual({ canonical: "/about" });
    const own = pageMetadata({ title: "About", description: "d", path: "/about", image: "/media/own.webp", seo: { ...seo, defaultImage: null } });
    expect(own.openGraph?.images).toEqual([{ url: "/media/own.webp", width: 1200, height: 630, alt: "About" }]);
    expect(pageMetadata({ title: "X", description: "d", path: "/x", seo: { ...seo, defaultImage: null } }).openGraph?.images).toBeUndefined();
  });
});

describe("SEO block readers", () => {
  it("switch indexing on by default and keep only valid verification codes", () => {
    expect(readSearch(undefined)).toEqual({ allowIndexing: true, googleVerification: "", bingVerification: "" });
    expect(readSearch({ allowIndexing: false, googleVerification: '"><script>', bingVerification: "0123456789ABCDEF" })).toEqual({
      allowIndexing: false,
      googleVerification: "",
      bingVerification: "0123456789ABCDEF",
    });
  });

  it("read the company profiles, keeping https:// addresses only", () => {
    expect(readOrganization(undefined)).toEqual({ type: "Organization", useFooterSocial: true, profiles: [] });
    expect(
      readOrganization({ type: "LocalBusiness", useFooterSocial: false, profiles: [{ url: "https://g.page/x" }, { url: "/about" }, { url: "javascript:x" }, null] }),
    ).toEqual({ type: "LocalBusiness", useFooterSocial: false, profiles: ["https://g.page/x"] });
    expect(readOrganization({ type: "Restaurant" }).type).toBe("Organization");
  });
});
