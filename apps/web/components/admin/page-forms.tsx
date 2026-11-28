"use client";

import { useActionState } from "react";
import { updatePageSeo } from "@/lib/admin/page-actions";
import { idleForm } from "@/lib/admin/form-state";
import { Checkbox, type MediaOption, MediaPicker, TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input } from "./ui";

interface PageSeo {
  id: string;
  slug: string;
  title: string;
  seoTitle: string | null;
  seoDescription: string | null;
  ogImageId: string | null;
  noIndex: boolean;
}

/** Page name, search-engine title/description and the image used when the page is shared. */
export function PageSeoForm({ page, media }: { page: PageSeo; media: MediaOption[] }) {
  const [state, action] = useActionState(updatePageSeo.bind(null, page.id, page.slug), idleForm);
  return (
    <form action={action} noValidate className="space-y-5">
      <Input name="title" label="Page name" state={state} defaultValue={page.title} hint="Used in the breadcrumb and as the browser tab title." autoComplete="off" />
      <Input
        name="seoTitle"
        label="Search engine title (optional)"
        state={state}
        defaultValue={page.seoTitle ?? ""}
        hint="Shown in Google results; defaults to the page name. About 60 characters."
        autoComplete="off"
      />
      <TextArea
        name="seoDescription"
        label="Search engine description"
        state={state}
        defaultValue={page.seoDescription ?? ""}
        hint="One or two sentences shown under the title in search results. About 155 characters."
        rows={3}
        optional
      />
      <MediaPicker name="ogImageId" label="Image when shared on social media" state={state} media={media} folder="pages" defaultValue={page.ogImageId} optional />
      <Checkbox
        name="noIndex"
        label="Hide this page from search engines"
        defaultChecked={page.noIndex}
        hint="The page stays on the website, but asks Google and others not to list it, and is left out of the sitemap."
      />
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">Save</SubmitButton>
    </form>
  );
}
