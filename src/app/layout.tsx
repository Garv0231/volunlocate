import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { BackToTop } from "@/components/back-to-top";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SaveWarning } from "@/components/save-warning";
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

// Set GOOGLE_SITE_VERIFICATION where the site is built to add Search Console's
// verification tag (README "Deploying"). Nothing is added until it's set.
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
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
        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <Footer />
        <BackToTop />
      </body>
    </html>
  );
}
