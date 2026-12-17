import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Each agent / process may use its own build dir to avoid clashes: NEXT_DIST_DIR=.next-a
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Cache Components is intentionally OFF (see docs/CONTRACT.md §Rendering). Static pages use generateStaticParams + revalidate.
  poweredByHeader: false,
  // Booking demo mode runs PGlite (Postgres in WASM) inside the serverless functions. Keep it external so
  // Node loads it from node_modules with its wasm/data files instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Make sure the WASM binary, the data bundle and the btree_gist extension are traced into every function
  // (they are loaded via new URL(..., import.meta.url) at runtime, which tracing may miss).
  outputFileTracingIncludes: {
    "/**": [
      "./node_modules/@electric-sql/pglite/dist/*.{js,cjs,wasm,data}",
      "./node_modules/@electric-sql/pglite/dist/btree_gist.tar.gz",
      "./node_modules/@electric-sql/pglite/dist/contrib/btree_gist.{js,cjs}",
      "./node_modules/@electric-sql/pglite/package.json",
    ],
  },
  async headers() {
    const base = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ];
    const noindex = { key: "X-Robots-Tag", value: "noindex, nofollow" };
    return [
      { source: "/:path*", headers: base },
      { source: "/admin/:path*", headers: [noindex] },
      { source: "/admin", headers: [noindex] },
      { source: "/api/:path*", headers: [noindex] },
    ];
  },
  images: {
    formats: ["image/avif", "image/webp"],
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

export default withNextIntl(nextConfig);
