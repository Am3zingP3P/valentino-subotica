import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Each agent / process may use its own build dir to avoid clashes: NEXT_DIST_DIR=.next-a
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Cache Components is intentionally OFF (see docs/CONTRACT.md §Rendering). Static pages use generateStaticParams + revalidate.
  poweredByHeader: false,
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
