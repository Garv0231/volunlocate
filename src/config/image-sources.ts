// Hosts and paths that listing photos may be loaded from. Each is an official
// website of an organization in the catalog. next.config.ts passes these to
// next/image, and the catalog tests check every listing image against them.
// Keep this file free of imports: next.config.ts loads it directly.
export const IMAGE_SOURCES = [
  // Trees Atlanta serves its event photos through this image CDN.
  { protocol: "https", hostname: "e1.nmcdn.io", pathname: "/treesatl/**" },
  { protocol: "https", hostname: "www.acfb.org", pathname: "/wp-content/uploads/**", search: "" },
  { protocol: "https", hostname: "nfcchelp.org", pathname: "/wp-content/uploads/**", search: "" },
  { protocol: "https", hostname: "lifelineanimal.org", pathname: "/wp-content/uploads/**", search: "" },
  { protocol: "https", hostname: "mealsbygrace.org", pathname: "/images/**", search: "" },
  // Keep Forsyth County Beautiful's site is on Wix, which serves each site's own
  // uploads under its account prefix (0f9e47_) on this shared media host.
  { protocol: "https", hostname: "static.wixstatic.com", pathname: "/media/0f9e47_**", search: "" },
] as const;
