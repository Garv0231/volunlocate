// HTTP security headers sent with every page (wired up in next.config.ts).
// Keep this file free of imports: next.config.ts loads it directly.
//
// The Content-Security-Policy allows only what the site uses: its own scripts,
// styles, fonts and images (listing photos are served through /_next/image, so
// they're same-origin too), and no frames, plugins or outside connections.
// 'unsafe-inline' is needed for scripts and styles because pages are prerendered:
// Next.js's inline hydration scripts can't carry a per-request nonce without
// giving up static pages (see the Next.js CSP guide, "Without Nonces"). The site
// has no user-generated HTML, takes no accounts and sets no cookies, and every
// other source is locked down.

export interface Header {
  key: string;
  value: string;
}

export function contentSecurityPolicy({ dev }: { dev: boolean }): string {
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    // Development needs eval for React's debugging tools and a websocket for reloads.
    ["script-src", ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(dev ? ["ws:"] : [])]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    // Nobody may embed the site in a frame (clickjacking).
    ["frame-ancestors", ["'none'"]],
    ["frame-src", ["'none'"]],
    ["manifest-src", ["'self'"]],
    ["worker-src", ["'self'", "blob:"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

export function securityHeaders({ dev }: { dev: boolean }): Header[] {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ dev }) },
    // For browsers that predate frame-ancestors.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    // Organizers see which site sent a visitor, but never the page or search they came from.
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // The site asks for none of these; ZIP codes are typed in, never read from the device.
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()",
    },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    // Production is served over HTTPS; browsers ignore this header on plain HTTP
    // (such as `next start` on localhost). Subdomains aren't included and the
    // domain isn't preloaded: those are decisions for whoever owns the domain.
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000" }]),
  ];
}
