import { ViewTransition } from "react";

const DIRECTIONS = { "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" } as const;

/**
 * Wraps a page's content so it slides in the direction of travel on links tagged with
 * `transitionTypes={["nav-forward"]}` or `["nav-back"]` (see globals.css). Other updates
 * (browser back/forward, refreshes, Suspense reveals) do not animate. Use it in page.tsx,
 * not in a layout: layouts persist across navigations, so they never enter or exit.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter={DIRECTIONS} exit={DIRECTIONS} default="none">
      {children}
    </ViewTransition>
  );
}
