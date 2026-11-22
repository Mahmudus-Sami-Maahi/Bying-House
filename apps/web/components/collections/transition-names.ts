/**
 * View-transition names shared by server and client components (kept out of "use client" files,
 * whose exports cannot be called on the server).
 */

/** A category card's photo morphs into the category page's banner (CategoryShowcaseCard → PageHero). */
export const categoryCoverTransition = (slug: string) => `category-cover-${slug}`;
