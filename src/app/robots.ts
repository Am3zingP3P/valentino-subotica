import type { MetadataRoute } from "next";
import { getSiteUrl, isIndexable } from "@/lib/seo/site";

/**
 * While salon.sampleContent is true (or on Vercel previews / SEO_NOINDEX=1) the whole site is closed to
 * crawlers: `Disallow: /` here AND `noindex, nofollow` in every page's metadata (see buildMetadata).
 * The domain has never been indexed, so blocking crawling is safe. When the owners approve the real
 * content, set salon.sampleContent = false and both switch automatically (see docs/SEO.md).
 */
export default function robots(): MetadataRoute.Robots {
  const site = getSiteUrl();
  if (!isIndexable()) {
    return { rules: [{ userAgent: "*", disallow: "/" }], sitemap: `${site}/sitemap.xml` };
  }
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/api/",
          // private booking-management links (token in the URL)
          "/*/foglalas/kezeles/",
          "/*/zakazivanje/upravljanje/",
          "/*/book/manage/",
        ],
      },
    ],
    sitemap: `${site}/sitemap.xml`,
    host: site,
  };
}
