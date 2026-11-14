import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SaveWarning } from "@/components/save-warning";
import { site } from "@/config/site";
import { siteUrl } from "@/config/site-url";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const defaultTitle = `${site.name} · ${site.tagline}`;

const origin = siteUrl();

export const metadata: Metadata = {
  // Only when the production URL is configured; relative links work without it.
  ...(origin ? { metadataBase: new URL(origin) } : {}),
  title: { default: defaultTitle, template: `%s · ${site.name}` },
  description: site.description,
  openGraph: { title: defaultTitle, description: site.description, siteName: site.name, type: "website" },
  twitter: { card: "summary", title: defaultTitle, description: site.description },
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
        <Header />
        <SaveWarning />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
