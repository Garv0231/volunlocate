import type { Metadata } from "next";
import { absoluteUrl } from "@/config/site-url";

/**
 * A canonical link for a page, as page metadata to spread in. Empty until the
 * site URL is configured: a canonical link has to be absolute to mean anything.
 */
export function canonical(path: string): Pick<Metadata, "alternates"> {
  const url = absoluteUrl(path);
  return url ? { alternates: { canonical: url } } : {};
}
