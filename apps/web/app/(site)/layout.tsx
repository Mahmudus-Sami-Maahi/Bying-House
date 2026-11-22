import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Geist } from "next/font/google";
import { Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Footer, Header, OrganizationJsonLd, WhatsApp } from "@/components/layout/site-chrome";
import { IntroLoader } from "@/components/motion/intro-loader";
import { IntroScript } from "@/components/motion/intro-script";
import { ThemeScript } from "@/components/layout/remember-theme";
import { SiteTheme } from "@/components/layout/site-theme";
import { MotionProvider } from "@/components/motion/reveal";
import { SectionBoundary } from "@/components/section-boundary";
import { button } from "@/components/ui";
import { site } from "@/lib/site";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

const defaultTitle = `${site.name} — Garments Buying House & Apparel Sourcing in Bangladesh`;

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: defaultTitle, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "garments buying house",
    "buying house Bangladesh",
    "apparel sourcing Bangladesh",
    "clothing manufacturer Bangladesh",
    "private label clothing",
    "OEM apparel manufacturing",
    "knitwear sourcing",
    "denim manufacturing",
    "garment sourcing agent Dhaka",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_US",
    url: "/",
    title: defaultTitle,
    description: site.description,
  },
  twitter: { card: "summary_large_image", title: defaultTitle, description: site.description },
  robots: { index: true, follow: true },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0c1015",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${cormorant.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Marks first-visit sessions before paint so the intro curtain never flashes. */}
        <IntroScript />
        {/* Applies the remembered website colours before paint (Admin → Header & footer → Theme colours). */}
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">
        {/* The current website colours, first in the stream so the page content arrives in them. */}
        <SectionBoundary name="theme">
          <Suspense>
            <SiteTheme />
          </Suspense>
        </SectionBoundary>
        <a
          href="#main"
          className="sr-only z-[110] rounded-full bg-ink px-5 py-2.5 text-sm text-white focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
        >
          Skip to content
        </a>
        <SectionBoundary name="organization data">
          <Suspense>
            <OrganizationJsonLd />
          </Suspense>
        </SectionBoundary>
        <IntroLoader />
        <MotionProvider>
          {/* Header, footer and WhatsApp link come from the CMS at request time (design D14). */}
          {/* Each piece of chrome has its own error boundary (Phase 11): if the menu cannot load, a simple header is shown. */}
          <SectionBoundary name="header" fallback={<HeaderFallback />}>
            <Suspense fallback={<HeaderPlaceholder />}>
              <Header />
            </Suspense>
          </SectionBoundary>
          <main id="main" className="flex-1">
            {children}
          </main>
          <SectionBoundary name="footer" fallback={<FooterFallback />}>
            <Suspense fallback={<footer className="min-h-[36rem] bg-night" aria-hidden="true" />}>
              <Footer />
            </Suspense>
          </SectionBoundary>
          <SectionBoundary name="WhatsApp button">
            <Suspense>
              <WhatsApp />
            </Suspense>
          </SectionBoundary>
        </MotionProvider>
      </body>
    </html>
  );
}

/** Same height and logo as the real header, so nothing moves when the menu arrives. */
function HeaderPlaceholder() {
  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="container-page flex h-20 items-center">
        <Logo tone="light" />
      </div>
    </header>
  );
}

/** Shown only if the real header fails: the logo and a way to reach the team. */
function HeaderFallback() {
  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="container-page flex h-20 items-center justify-between">
        {/* The logo links to the home page itself. */}
        <Logo tone="light" />
        <Link href="/contact" className={button("light", "sm")}>
          Contact us
        </Link>
      </div>
    </header>
  );
}

/** Shown only if the real footer fails. */
function FooterFallback() {
  return (
    <footer className="bg-night py-12 text-sm text-white/60">
      <div className="container-page flex flex-wrap justify-between gap-4">
        <span>© {site.name}</span>
        <Link href="/contact" className="text-white hover:underline">
          Contact us
        </Link>
      </div>
    </footer>
  );
}
