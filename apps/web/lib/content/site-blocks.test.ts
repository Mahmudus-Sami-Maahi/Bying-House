import { describe, expect, it } from "vitest";
import { brandLogo, readFooter, readHeader, readIntro, themeCss } from "./site-blocks";

/*
 * The website reads the header, footer, intro and theme blocks defensively: whatever the API
 * sends (an older API, a half-saved block, nothing at all), the layout gets complete values.
 */
describe("site block readers", () => {
  it("fall back to the original wording when a block is missing or empty", () => {
    expect(readHeader(undefined)).toMatchObject({ logoMode: "builtin", showCta: true, ctaLabel: "Request a Quote", ctaHref: "/contact?type=quotation" });
    expect(readFooter({ tagline: "   " }).tagline).toBe("Reliable apparel sourcing,");
    expect(readIntro({})).toEqual({ enabled: true, logo: null, text: "MetaMax Fashions", duration: "normal" });
  });

  it("use saved values, and ignore values of the wrong type or outside the allowed set", () => {
    const header = readHeader({ showCta: false, ctaLabel: "Talk to us", logoMode: "svg", showWhatsappButton: "no" });
    expect(header).toMatchObject({ showCta: false, ctaLabel: "Talk to us", logoMode: "builtin", showWhatsappButton: true });
    expect(readIntro({ duration: "forever", enabled: false }).duration).toBe("normal");
  });

  it("keep only social links with an address, and unknown networks become 'website'", () => {
    const footer = readFooter({
      social: [{ platform: "linkedin", url: "https://linkedin.example/metamax" }, { platform: "myspace", url: "https://x.example" }, { platform: "x" }, "junk"],
    });
    expect(footer.social).toEqual([
      { platform: "linkedin", url: "https://linkedin.example/metamax" },
      { platform: "website", url: "https://x.example" },
    ]);
  });

  it("let the bottom note be emptied on purpose (an empty string hides it)", () => {
    expect(readFooter({ bottomNote: "" }).bottomNote).toBe("");
    expect(readFooter({}).bottomNote).toBe("Garments Buying House · Dhaka, Bangladesh");
  });

  it("use an uploaded logo only in image mode with a light version; the dark one falls back to it", () => {
    const light = { url: "/media/l.webp", alt: "Logo", width: 200, height: 60 };
    expect(brandLogo(readHeader({ logoMode: "image" }))).toBeNull();
    expect(brandLogo(readHeader({ logoMode: "builtin", logoLight: light }))).toBeNull();
    expect(brandLogo(readHeader({ logoMode: "image", logoLight: light }))).toEqual({ light, dark: light });
  });
});

describe("themeCss", () => {
  it("is empty for the original colours or no theme", () => {
    expect(themeCss(undefined)).toBe("");
    expect(themeCss({ palette: { canvas: "#F7F4EE", gold: "#a9834c" } })).toBe("");
  });

  it("writes only changed, valid hex colours (safe inside a <style> element)", () => {
    const css = themeCss({
      palette: { gold: "#1D4ED8", ink: "red", night: "#000000;}body{display:none", canvas: "#ffffff", unknown: "#123456" },
    });
    expect(css).toBe(":root{--canvas:#ffffff;--gold:#1d4ed8}");
  });
});
