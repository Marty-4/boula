import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

const SITE_URL = env.appUrl.replace(/\/+$/, "");

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${SITE_URL}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1,
    },
  ];
}
