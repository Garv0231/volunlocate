// The site's public address. The production site is https://volunlocate.vercel.app,
// so canonical links, the sitemap, robots.txt and social previews use it unless a
// build says otherwise: SITE_URL (for a custom domain) wins, then Vercel's own
// production domain (set automatically, and it follows a custom domain once one
// is added), then the known production address.
// Keep this file free of imports: next.config.ts loads it directly.

type Env = Record<string, string | undefined>;

/** The public production site, used when the build doesn't name another. */
export const PRODUCTION_ORIGIN = "https://volunlocate.vercel.app";

/**
 * The production origin without a trailing slash. Set SITE_URL where the site is
 * built to use another domain; on Vercel, VERCEL_PROJECT_PRODUCTION_URL is used
 * when SITE_URL isn't set. Anything that isn't a plain https origin is ignored.
 */
export function siteUrl(env: Env = process.env): string {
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
  return PRODUCTION_ORIGIN;
}

/** An absolute URL for a path on the site. */
export function absoluteUrl(path: string, env: Env = process.env): string {
  return `${siteUrl(env)}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * The Google Search Console verification token, from GOOGLE_SITE_VERIFICATION
 * where the site is built, or null when it isn't set. It's the `content` value of
 * the <meta name="google-site-verification"> tag Search Console gives you; pasting
 * the whole tag works too. Anything that doesn't look like a token is ignored, so
 * no malformed tag is ever published.
 */
export function googleSiteVerification(env: Env = process.env): string | null {
  const raw = env.GOOGLE_SITE_VERIFICATION?.trim();
  if (!raw) return null;
  const token = /content\s*=\s*["']([^"']+)["']/i.exec(raw)?.[1] ?? raw;
  return /^[A-Za-z0-9_-]{20,100}$/.test(token) ? token : null;
}

/**
 * Where visitors can report a problem with a listing, from REPORT_EMAIL where the
 * site is built, or null when it isn't set. Nothing is shown until it's set, so no
 * address is published by default. Anything that isn't a plain email address is ignored.
 */
export function reportEmail(env: Env = process.env): string | null {
  const raw = env.REPORT_EMAIL?.trim();
  return raw && /^[^\s@<>"'()]+@[^\s@<>"'()]+\.[a-z]{2,}$/i.test(raw) ? raw : null;
}

/** A mailto: link that starts a problem report for one listing, or null without an address. */
export function reportHref(listing: { title: string; url: string }, env: Env = process.env): string | null {
  const email = reportEmail(env);
  if (!email) return null;
  const subject = `Problem with a listing: ${listing.title}`;
  const body = `Listing: ${listing.url}\n\nWhat's wrong or out of date:\n`;
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
