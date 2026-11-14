// The site's public address, e.g. "https://volunlocate.example". It isn't known
// until the site is deployed to its real domain, so it comes from the environment
// at build time and nothing is made up when it's missing: canonical links, the
// sitemap and the sitemap line in robots.txt are simply left out.
// Keep this file free of imports: next.config.ts loads it directly.

type Env = Record<string, string | undefined>;

/**
 * The production origin without a trailing slash, or null when it isn't configured.
 * Set SITE_URL where the site is built. On Vercel, the project's production domain
 * (VERCEL_PROJECT_PRODUCTION_URL, set automatically) is used when SITE_URL isn't.
 * Anything that isn't a plain https origin is ignored.
 */
export function siteUrl(env: Env = process.env): string | null {
  const candidates = [env.SITE_URL, env.VERCEL_PROJECT_PRODUCTION_URL && `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`];
  for (const raw of candidates) {
    if (!raw?.trim()) continue;
    try {
      const url = new URL(raw.trim());
      const bare = url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password;
      if (url.protocol === "https:" && bare) return url.origin;
    } catch {
      // Not a URL: ignored.
    }
  }
  return null;
}

/** An absolute URL for a path on the site, or null when the site URL isn't configured. */
export function absoluteUrl(path: string, env: Env = process.env): string | null {
  const origin = siteUrl(env);
  return origin ? `${origin}${path.startsWith("/") ? path : `/${path}`}` : null;
}
