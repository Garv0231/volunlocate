import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { SampleBanner } from "@/components/sample-banner";
import { site } from "@/config/site";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const defaultTitle = site.samplePreview
  ? `${site.name} (Sample) · ${site.tagline}`
  : `${site.name} · ${site.tagline}`;
const description = site.samplePreview
  ? `Sample preview with fictional events. ${site.description}`
  : site.description;

export const metadata: Metadata = {
  title: { default: defaultTitle, template: `%s · ${site.name}` },
  description,
  openGraph: { title: defaultTitle, description, siteName: site.name, type: "website" },
  twitter: { card: "summary", title: defaultTitle, description },
  // Keep fictional sample events out of search engines.
  robots: site.samplePreview ? { index: false, follow: false } : undefined,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col font-sans">
        <SampleBanner />
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
