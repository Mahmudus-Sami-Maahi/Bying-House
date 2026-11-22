import type { Metadata } from "next";
import { Cormorant_Garamond, Geist } from "next/font/google";
import Link from "next/link";
import { button, eyebrowLight } from "@/components/ui";
import "./globals.css";

/*
 * 404 for URLs that match neither root layout ((site) nor (admin)).
 * Rendered without any layout, so it carries its own <html> and fonts.
 */

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "swap" });
const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Page not found | MetaMax Fashions",
  robots: { index: false },
};

export default function GlobalNotFound() {
  return (
    // suppressHydrationWarning: browser extensions may add attributes to <html> (see app/(admin)/layout.tsx).
    <html lang="en" className={`${geistSans.variable} ${cormorant.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <main className="grain relative flex flex-1 items-center overflow-hidden bg-night text-white">
          <div className="container-page relative py-24">
            <p className={eyebrowLight}>Error 404</p>
            <h1 className="mt-6 max-w-3xl font-display text-6xl leading-[1] font-medium sm:text-7xl">
              This page is out of <span className="text-gold-bright italic">stock.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-white/70">
              The link may be outdated or the page has moved. Explore our collections or get in touch with our team.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Link href="/products" className={button("light", "lg")}>
                View collections
              </Link>
              <Link href="/" className={button("outlineLight", "lg")}>
                Back to home
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
