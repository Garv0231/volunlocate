"use client";

import { Analytics } from "@vercel/analytics/next";
import { redactPageView } from "@/lib/analytics";

/**
 * Vercel Web Analytics: page-view counts with no cookies from us and nothing after
 * "?" in the address (redactPageView). Its script and endpoints are on the site's
 * own domain, so the content security policy doesn't change. It's a client
 * component because beforeSend is a function, which can't be passed down from the
 * server-rendered layout.
 */
export function SiteAnalytics() {
  return <Analytics beforeSend={redactPageView} />;
}
