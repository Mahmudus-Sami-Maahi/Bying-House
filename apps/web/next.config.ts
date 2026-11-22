import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/*
 * Content Security Policy (Phase 12). Nonces are not used: they would force every page to be
 * rendered per request, which Next.js documents as incompatible with Partial Prerendering
 * (cacheComponents). So inline scripts and styles stay allowed ('unsafe-inline', needed by the
 * framework's own streaming scripts), and everything else is locked down:
 * - scripts, fonts and connections only from this site (no third-party script can be loaded);
 * - images from this site, data:/blob: (noise texture, upload previews) and the one external
 *   image host still in use (images.unsplash.com, until those images are copied to the server);
 * - frames only for the Google Maps embed; this site can only be framed by itself;
 * - no plugins, no <base> hijacking, forms only post back to this site.
 * Dev adds 'unsafe-eval' and websockets for hot reloading.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://images.unsplash.com",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "frame-src https://www.google.com https://maps.google.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
  },
  // HTTPS only (browsers ignore it over plain HTTP); Nginx sends the same in production (Phase 14).
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (apps/web/Dockerfile).
  output: "standalone",
  experimental: {
    agentFeedback: true,
    // One 404 document for URLs outside both root layouts ((site) and (admin)).
    globalNotFound: true,
    // The proxy runs on /admin/*: let image uploads (10 MB + form overhead) through whole.
    proxyClientMaxBodySize: "12mb",
  },
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    // Uploaded media is served under /media (Nginx in production, app/media/[...key] for the optimizer).
    localPatterns: [{ pathname: "/media/**" }],
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/**" },
    ],
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async redirects() {
    // Admin → Site blocks has one page per section; the bare URL opens the first (Header).
    return [{ source: "/admin/site-blocks", destination: "/admin/site-blocks/header", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
