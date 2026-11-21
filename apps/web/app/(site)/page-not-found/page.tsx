import { notFound } from "next/navigation";

/** This route always 404s on purpose, so there is no page for instant-navigation validation to check. */
export const instant = false;

/*
 * Target of the proxy's rewrite for unknown categories and unpublished pages
 * (proxy.ts). notFound() runs while the page is prerendered, before anything
 * streams, so the response carries status 404 (a status set on a rewrite is
 * not applied by Next.js). The site's 404 page (app/(site)/not-found.tsx, with
 * header and footer) is delivered in the page data and shown by the browser.
 */
export default function PageNotFound() {
  notFound();
}
