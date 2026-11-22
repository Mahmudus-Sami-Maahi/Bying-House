import { getSiteBlocks } from "@/lib/content/loaders";
import { RememberTheme } from "./remember-theme";

/*
 * Website colours from the Theme block (Admin → Header & footer → Theme colours). The design
 * tokens are CSS variables (app/globals.css); this overrides them on the public site only.
 *
 * The theme arrives with the site data, a moment after the static page shell. So that a changed
 * theme does not flash the original colours on every visit, the browser remembers the theme's CSS
 * (RememberTheme) and a tiny pre-paint script (ThemeScript) applies it before the first paint.
 */

export async function SiteTheme() {
  let css = "";
  try {
    css = (await getSiteBlocks()).themeCss;
  } catch {
    // API unreachable: keep the original colours rather than failing the page.
    return null;
  }
  return (
    <>
      {css && <style id="mmf-theme">{css}</style>}
      <RememberTheme css={css} />
    </>
  );
}
