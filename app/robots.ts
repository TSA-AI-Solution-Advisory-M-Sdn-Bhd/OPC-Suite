import type { MetadataRoute } from "next";

// Self-hosted business app: nothing here is meant for search engines.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", disallow: "/" }],
  };
}
