"use client";

import { useActionState, useState } from "react";
import { idleForm } from "@/lib/admin/form-state";
import { updateSeoDefaults } from "@/lib/admin/site-actions";
import { type MediaOption, MediaPicker, TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input } from "./ui";

/** Search results show about this many characters (same limits as the API's SEO check). */
const TITLE_MAX = 60;
const DESCRIPTION_MIN = 70;
const DESCRIPTION_MAX = 160;

export interface SeoDefaults {
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  seoKeywords: string[];
  defaultOgImage: { id: string } | null;
}

/** Character count under a field: gold within the advised range, red outside it. */
function Count({ length, min = 1, max }: { length: number; min?: number; max: number }) {
  const ok = length >= min && length <= max;
  return (
    <p className={`mt-1 text-right text-xs tabular-nums ${ok ? "text-muted" : "font-medium text-danger"}`} aria-live="polite">
      {length} / {max} characters{length < min ? ` (at least ${min} advised)` : ""}
    </p>
  );
}

/**
 * How a result looks in Google (simplified): the address, the title in blue and the description.
 * Long texts are cut like search engines do.
 */
export function SearchPreview({ url, title, description }: { url: string; title: string; description: string }) {
  const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
  return (
    <figure className="rounded-xl border border-line bg-white p-4 text-left shadow-card" aria-label="Preview of a search result">
      <p className="truncate text-xs text-[#4d5156]">{url}</p>
      <p className="mt-1 truncate text-lg leading-snug text-[#1a0dab]">{cut(title || "(no title)", TITLE_MAX)}</p>
      <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[#4d5156]">{cut(description || "(no description)", DESCRIPTION_MAX)}</p>
    </figure>
  );
}

/** Admin → SEO → General: what search engines and social media show when a page has nothing of its own. */
export function SeoDefaultsForm({ defaults, media, siteUrl }: { defaults: SeoDefaults; media: MediaOption[]; siteUrl: string }) {
  const [state, action] = useActionState(updateSeoDefaults, idleForm);
  const [title, setTitle] = useState(defaults.defaultSeoTitle);
  const [description, setDescription] = useState(defaults.defaultSeoDescription);

  return (
    <form
      action={action}
      noValidate
      className="space-y-6"
      // The preview follows what is typed (the fields keep their own state, as in every admin form).
      onInput={(event) => {
        const target = event.target as HTMLInputElement | HTMLTextAreaElement;
        if (target.name === "defaultSeoTitle") setTitle(target.value);
        if (target.name === "defaultSeoDescription") setDescription(target.value);
      }}
    >
      <div>
        <p className="mb-2 text-[0.8125rem] font-medium text-ink-soft">Home page in Google</p>
        <SearchPreview url={siteUrl} title={title.trim()} description={description.trim()} />
      </div>

      <div>
        <Input
          name="defaultSeoTitle"
          label="Default title"
          state={state}
          defaultValue={defaults.defaultSeoTitle}
          hint="The home page's title in search results, and the browser tab title of pages without one."
          autoComplete="off"
        />
        <Count length={title.trim().length} max={TITLE_MAX} />
      </div>

      <div>
        <TextArea
          name="defaultSeoDescription"
          label="Default description"
          state={state}
          defaultValue={defaults.defaultSeoDescription}
          hint="Shown under the title for every page that has no description of its own. One or two sentences."
          rows={3}
        />
        <Count length={description.trim().length} min={DESCRIPTION_MIN} max={DESCRIPTION_MAX} />
      </div>

      <TextArea
        name="seoKeywords"
        label="Keywords"
        state={state}
        defaultValue={defaults.seoKeywords.join("\n")}
        hint="One per line. Google ignores keywords; some other search engines and tools still read them."
        rows={5}
        optional
      />

      <MediaPicker
        name="defaultOgImageId"
        label="Default sharing image"
        state={state}
        media={media}
        folder="site"
        defaultValue={defaults.defaultOgImage?.id ?? null}
        optional
        hint="Shown when a link to the site is shared on WhatsApp, LinkedIn or Facebook and the page has no image of its own. Landscape, about 1200 × 630 px."
      />

      <div className="sticky bottom-0 -mx-6 space-y-3 border-t border-line bg-surface/95 px-6 py-4 backdrop-blur">
        <FormAlert state={state} />
        <SubmitButton pendingText="Saving…">Save</SubmitButton>
      </div>
    </form>
  );
}
