import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/*
 * Unit tests of the website's own logic (Phase 13): the API client and its fallback copies,
 * the readers for CMS data, form helpers and link rules. Pages and components are covered by
 * the browser tests in e2e/ (Playwright), which run the real Next.js server.
 */
export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: {
      // "server-only" throws outside a React Server Components build; in unit tests it is a no-op.
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    include: ["{lib,components,test}/**/*.test.ts"],
    environment: "node",
    restoreMocks: true,
  },
});
