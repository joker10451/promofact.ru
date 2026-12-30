import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // Keep faceted/search URLs blocked, but allow actual rendering assets:
        // Next's optimizer and generated share images use query parameters.
        allow: [
          "/",
          "/_next/static/",
          "/_next/image?",
          "/opengraph-image?",
          "/sovety/*/opengraph-image?",
        ],
        disallow: [
          "/admin/",
          "/admin",
          "/api/",
          "/go/",
          "/stats/",
          "/*?*q=",
          "/*?*search=",
          "/*?*sort=",
          "/*?*filter=",
          "/*?*",
        ],
      },
      {
        userAgent: [
          "Bytespider",
          "GPTBot",
          "ChatGPT-User",
          "ClaudeBot",
          "Anthropic-AI",
          "PetalBot",
          "AhrefsBot",
          "SemrushBot",
          "DotBot",
          "MJ12bot",
          "BLEXBot",
          "DataForSeoBot",
        ],
        disallow: ["/"],
      },
    ],
    sitemap: [
      `${SITE_URL}/sitemap.xml`,
      `${SITE_URL}/sitemap-images.xml`,
    ],
    host: SITE_URL,
  };
}
