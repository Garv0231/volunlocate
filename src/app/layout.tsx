import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import { BackToTop } from "@/components/back-to-top";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SaveWarning } from "@/components/save-warning";
import { SiteAnalytics } from "@/components/site-analytics";
import { TabBar } from "@/components/tab-bar";
import { site } from "@/config/site";
import { googleSiteVerification, siteUrl } from "@/config/site-url";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// The display face, for headings, day markers and big numbers only (the
// font-display utility). Variable weight plus optical size, so large headings
// tighten up on their own.
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  axes: ["opsz"],
});

// Set GOOGLE_SITE_VERIFICATION where the site is built to add Search Console's
// verification tag (docs/maintaining.md "Deploying"). Nothing is added until it's set.
const googleVerification = googleSiteVerification();

export const metadata: Metadata = {
  // Relative URLs in metadata (canonical links, previews) resolve against the production site.
  metadataBase: new URL(siteUrl()),
  applicationName: site.name,
  title: { default: site.searchTitle, template: `%s | ${site.name}` },
  description: site.searchDescription,
  keywords: [...site.keywords],
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_US",
    url: "/",
    title: site.searchTitle,
    description: site.searchDescription,
  },
  twitter: { card: "summary", title: site.searchTitle, description: site.searchDescription },
  ...(googleVerification ? { verification: { google: googleVerification } } : {}),
};

// The site is dark-only (see globals.css); this matches the browser chrome.
export const viewport: Viewport = {
  themeColor: "#0b0d10",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        {/* Keyboard users can jump past the header to the page's content. */}
        <a
          href="#main"
          className="sr-only rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          Skip to main content
        </a>
        <Header />
        <SaveWarning />
        {/* overflow-x-clip: full-bleed bands (a listing's photo backdrop) never widen
            the page, without making main a scroll container (sticky still works). */}
        <main id="main" tabIndex={-1} className="flex-1 overflow-x-clip outline-none">
          {children}
        </main>
        <Footer />
        <BackToTop />
        <TabBar />
        {/* Page-view counts, production builds only: in development the package loads
            a debug script from another host, which the content policy blocks.
            It reads the current route, so it renders behind its own boundary. */}
        {process.env.NODE_ENV === "production" && (
          <Suspense fallback={null}>
            <SiteAnalytics />
          </Suspense>
        )}
      </body>
    </html>
  );
}
