import type { NextConfig } from "next";
import { IMAGE_SOURCES } from "./src/config/image-sources";
import { securityHeaders } from "./src/config/security-headers";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  // Don't advertise the framework in an "X-Powered-By" header.
  poweredByHeader: false,
  env: {
    // When this build was made. Prerendered output that depends on the date (the
    // sitemap's list of current events) uses it instead of reading the clock.
    BUILD_TIME: new Date().toISOString(),
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders({ dev: process.env.NODE_ENV !== "production" }) }];
  },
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
