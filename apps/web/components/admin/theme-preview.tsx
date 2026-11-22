"use client";

import { useEffect, useState } from "react";

type Palette = Record<string, string>;

const VARIABLES: Record<string, string> = {
  canvas: "--canvas",
  surface: "--surface",
  surfaceMuted: "--surface-muted",
  ink: "--ink",
  inkSoft: "--ink-soft",
  muted: "--muted",
  line: "--line",
  gold: "--gold",
  goldBright: "--gold-bright",
  goldSoft: "--gold-soft",
  night: "--night",
  nightSoft: "--night-soft",
};

const HEX = /^#[0-9a-f]{6}$/i;

/** Sets an input's value the way a user would, so the form keeps it (no extra events fired). */
function setInputValue(input: HTMLInputElement, value: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
}

/**
 * Live preview of the website colours beside the Theme editor (the block with id `formId`).
 * Picking a colour scheme fills the colour fields with its colours; changing a colour updates the
 * preview at once. Nothing is saved until "Save theme colours".
 */
export function ThemePreview({ formId, palette, presets }: { formId: string; palette: Palette; presets: Record<string, Palette> }) {
  const [colors, setColors] = useState<Palette>(palette);

  useEffect(() => {
    const root = document.getElementById(formId);
    if (!root) return;
    const onChange = (event: Event) => {
      const target = event.target as HTMLInputElement | HTMLSelectElement;
      if (!target.name?.startsWith("d.")) return;
      const key = target.name.slice(2);
      if (key === "preset") {
        const preset = presets[target.value];
        if (!preset) return; // "custom": keep the colours as they are
        for (const [name, value] of Object.entries(preset)) {
          const input = root.querySelector<HTMLInputElement>(`input[name="d.${name}"]`);
          if (input) setInputValue(input, value);
        }
        setColors({ ...preset });
        return;
      }
      if (key in VARIABLES && HEX.test(target.value)) {
        setColors((c) => ({ ...c, [key]: target.value }));
        // Editing one colour means the scheme is now custom.
        const select = root.querySelector<HTMLSelectElement>('select[name="d.preset"]');
        if (select && select.value !== "custom") select.value = "custom";
      }
    };
    root.addEventListener("input", onChange);
    root.addEventListener("change", onChange);
    return () => {
      root.removeEventListener("input", onChange);
      root.removeEventListener("change", onChange);
    };
  }, [formId, presets]);

  const style = Object.fromEntries(Object.entries(colors).filter(([k]) => k in VARIABLES).map(([k, v]) => [VARIABLES[k], v])) as React.CSSProperties;

  return (
    <figure className="mb-8">
      <figcaption className="mb-2 text-xs font-medium tracking-wide text-muted uppercase">Preview (not saved yet)</figcaption>
      <div style={style} className="overflow-hidden rounded-2xl border border-line text-[13px] shadow-card" aria-hidden="true">
        <div className="flex items-center justify-between bg-night px-5 py-3 text-white">
          <span className="font-display text-lg">MetaMax Fashions</span>
          <span className="rounded-full bg-gold-bright px-3 py-1 text-[11px] font-semibold text-night">Request a Quote</span>
        </div>
        <div className="bg-night px-5 pt-6 pb-8 text-white">
          <p className="text-[10px] font-semibold tracking-[0.22em] text-gold-bright uppercase">Garments buying house</p>
          <p className="mt-2 font-display text-2xl leading-tight">
            Sourcing made <span className="text-gold-bright italic">simple.</span>
          </p>
          <p className="mt-2 max-w-sm text-white/70">Dark sections show white text on this colour.</p>
        </div>
        <div className="grid gap-4 bg-canvas p-5 sm:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.22em] text-gold uppercase">Our collections</p>
            <p className="mt-2 font-display text-xl text-ink">Page heading in the text colour</p>
            <p className="mt-1 text-ink-soft">Secondary text for navigation and descriptions.</p>
            <p className="mt-1 text-xs text-muted">Muted caption · 1,000 pcs per style</p>
            <div className="mt-3 flex gap-2">
              <span className="rounded-full bg-ink px-3 py-1.5 text-[11px] font-semibold text-white">Primary button</span>
              <span className="rounded-full border border-line px-3 py-1.5 text-[11px] font-semibold text-ink">Outline</span>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <div className="aspect-[4/3] rounded-lg bg-surface-muted" />
            <p className="mt-2 font-medium text-ink">Card title</p>
            <span className="mt-1 inline-block rounded-full bg-gold-soft px-2 py-0.5 text-[11px] text-ink">Soft accent</span>
          </div>
        </div>
        <div className="flex items-center justify-between bg-night-soft px-5 py-3 text-[11px] text-white/60">
          <span>© MetaMax Fashions</span>
          <span className="text-gold-bright">Footer link</span>
        </div>
      </div>
    </figure>
  );
}
