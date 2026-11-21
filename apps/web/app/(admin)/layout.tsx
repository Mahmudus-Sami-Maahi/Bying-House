import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Geist } from "next/font/google";
import "../globals.css";

/*
 * Root layout of the admin panel (design §4.3): its own <html>, no public-site
 * chrome, never indexed. Navigating between the site and the panel is a full
 * page load, which keeps the two bundles apart.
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
  title: { default: "MetaMax Admin", template: "%s | MetaMax Admin" },
  robots: { index: false, follow: false, nocache: true },
  applicationName: "MetaMax Admin",
};

export const viewport: Viewport = {
  themeColor: "#0c1015",
};

export default function AdminRootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${cormorant.variable} h-full antialiased`}>
      <body className="min-h-full bg-canvas text-ink">{children}</body>
    </html>
  );
}
