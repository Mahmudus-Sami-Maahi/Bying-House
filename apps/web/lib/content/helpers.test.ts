import { describe, expect, it, vi } from "vitest";
import { motionStrength } from "@/lib/motion";
import { absoluteUrl, photo } from "@/lib/site";

// shared.tsx also holds React helpers; the data readers tested here do not need them.
vi.mock("@/components/sections/blocks", () => ({ SectionHeading: () => null }));
vi.mock("@/components/motion/reveal", () => ({ Reveal: () => null }));
const { fillPlaceholders, image, imageList, items, placeholdersUsed, str, strings, backgroundOf } = await import(
  "@/components/page-sections/shared"
);

describe("section data readers", () => {
  it("never throw on missing or wrongly typed fields", () => {
    const data = { title: 7, list: ["a", "", 3, "b"], cards: [{ t: 1 }, null, "x"], photo: { url: 5 } };
    expect(str(data, "title")).toBe("");
    expect(strings(data, "list")).toEqual(["a", "b"]);
    expect(items(data, "cards")).toEqual([{ t: 1 }]);
    expect(image(data, "photo")).toBeNull();
    expect(backgroundOf({ background: "neon" }, "muted")).toBe("muted");
  });

  it("skip deleted images in image lists", () => {
    const data = { slides: [{ image: { id: "1", url: "/media/a.webp", alt: "A" }, alt: "First" }, { image: null, alt: "Deleted" }] };
    expect(imageList(data, "slides")).toEqual([{ url: "/media/a.webp", alt: "First" }]);
  });
});

describe("placeholders", () => {
  const sections = [{ data: { title: "{company} works with {categoryCountWord} categories", items: ["Led by {mdName}", 4] } }];

  it("say which data a page needs", () => {
    expect(placeholdersUsed(sections)).toEqual({ categories: true, md: true });
    expect(placeholdersUsed([{ data: { title: "{company}" } }])).toEqual({ categories: false, md: false });
  });

  it("fill every text, deep inside lists and objects", () => {
    const filled = fillPlaceholders(sections, { company: "MetaMax", categoryCount: 12, mdName: "Anna" });
    expect(filled[0].data).toEqual({ title: "MetaMax works with Twelve categories", items: ["Led by Anna", 4] });
  });

  it("read naturally when the data is missing", () => {
    expect(fillPlaceholders("{categoryCountWord} ranges, {categoryCount} total, by {mdName}", { company: "M" })).toBe(
      "Our ranges,  total, by our Managing Director",
    );
    expect(fillPlaceholders("{categoryCountWord}", { company: "M", categoryCount: 42 })).toBe("42");
  });
});

describe("site helpers", () => {
  it("build image URLs for uploads, full URLs and Unsplash ids", () => {
    expect(photo("/media/2026/a.webp", 800)).toBe("/media/2026/a.webp");
    expect(photo("https://images.unsplash.com/photo-1?w=200&q=80", 800)).toBe("https://images.unsplash.com/photo-1?w=800&q=80");
    expect(photo("https://cdn.example/a.jpg", 800)).toBe("https://cdn.example/a.jpg");
    expect(photo("1520975954732-35dd22299614", 640)).toBe("https://images.unsplash.com/photo-1520975954732-35dd22299614?auto=format&fit=crop&w=640&q=80");
  });

  it("build absolute URLs on the canonical site address", () => {
    expect(absoluteUrl("contact")).toMatch(/^https?:\/\/[^/]+\/contact$/);
    expect(absoluteUrl()).toMatch(/\/$/);
  });

  it("scale image motion by the section's setting", () => {
    expect([motionStrength(40, "off"), motionStrength(40, "subtle"), motionStrength(40, "strong"), motionStrength(40, "weird")]).toEqual([0, 20, 68, 40]);
  });
});
