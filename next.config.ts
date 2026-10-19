import type { NextConfig } from "next";
import { IMAGE_SOURCES } from "./src/config/image-sources";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Only official organization image paths may be optimized.
    remotePatterns: IMAGE_SOURCES.map((source) => ({ ...source })),
    // Listing photos are small; refuse anything unexpectedly large.
    maximumResponseBody: 5_000_000,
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
