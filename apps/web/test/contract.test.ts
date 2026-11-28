import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COLLECTIONS } from "@/lib/admin/content-config";
import { ICON_KEYS } from "@/lib/icons";
import { MEDIA_FOLDERS } from "@/lib/admin/media-folders";

/*
 * Contract checks between the website and the API (Phase 13). The request and response types are
 * already generated from apps/api/openapi.json (CI fails when they drift); these tests cover the
 * parts that are plain strings on one side: field names of the generic collection editor, the
 * section types the website can render, and the icon keys stored in the content.
 */

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const openapi = JSON.parse(read("../../api/openapi.json")) as {
  paths: Record<string, Record<string, { requestBody?: { content: { "application/json": { schema: { properties?: object } } } } }>>;
};

describe("collection editor ↔ API", () => {
  it.each(COLLECTIONS.map((c) => [c.key, c] as const))("%s: the admin form edits exactly the API's fields", (key, collection) => {
    const create = openapi.paths[`/api/v1/admin/${key}`]?.post;
    expect(create, `POST /api/v1/admin/${key} exists`).toBeDefined();
    const apiFields = Object.keys(create!.requestBody!.content["application/json"].schema.properties ?? {}).filter((f) => f !== "status");
    expect(collection.fields.map((f) => f.name).sort()).toEqual(apiFields.sort());
  });

  it("covers every collection the API offers", () => {
    const apiCollections = Object.keys(openapi.paths)
      .map((p) => /^\/api\/v1\/admin\/([a-z-]+)\/order$/.exec(p)?.[1])
      .filter((k): k is string => Boolean(k) && !["navigation", "catalog"].includes(k!));
    expect(COLLECTIONS.map((c) => c.key).sort()).toEqual([...new Set(apiCollections)].sort());
  });
});

describe("image sections ↔ API", () => {
  it("knows the same admin sections (folders) as the API", () => {
    const api = read("../../api/src/modules/media/media-folders.ts");
    const list = /MEDIA_FOLDERS = \[([^\]]+)\]/.exec(api)?.[1] ?? "";
    expect([...list.matchAll(/'([a-z]+)'/g)].map((m) => m[1])).toEqual([...MEDIA_FOLDERS]);
  });

  it.each(COLLECTIONS.filter((c) => c.fields.some((f) => f.kind === "image")).map((c) => [c.key, c] as const))(
    "%s: its image fields offer the images of its own section",
    (_key, collection) => {
      expect(collection.imageFolder).toBeDefined();
      expect(collection.imageFolder).not.toBe("general");
    },
  );
});

describe("page sections ↔ API", () => {
  it("renders every section type the API accepts (none is silently skipped)", () => {
    const apiTypes = [...read("../../api/src/modules/pages/section-types.ts").matchAll(/^ {4}type: '([a-z_]+)',$/gm)].map((m) => m[1]);
    const registry = read("../components/page-sections/page-view.tsx");
    const block = registry.slice(registry.indexOf("const REGISTRY"), registry.indexOf("};", registry.indexOf("const REGISTRY")));
    const rendered = [...block.matchAll(/^ {2}([a-z_]+): [A-Z]\w+,$/gm)].map((m) => m[1]);
    expect(apiTypes.length).toBeGreaterThan(20);
    expect(rendered.sort()).toEqual(apiTypes.sort());
  });
});

describe("icons ↔ content", () => {
  it("has an icon for every icon key in the imported content", () => {
    const snapshot = read("../../api/src/database/import/web-content.snapshot.ts");
    const used = new Set([...snapshot.matchAll(/iconKey: ["']([a-z0-9-]+)["']/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(5);
    expect([...used].filter((key) => !ICON_KEYS.includes(key))).toEqual([]);
  });
});
