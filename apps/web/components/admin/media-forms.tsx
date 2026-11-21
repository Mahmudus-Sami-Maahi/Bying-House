"use client";

import { useActionState } from "react";
import { updateMediaAlt } from "@/lib/admin/media-actions";
import { idleForm } from "@/lib/admin/form-state";
import { TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert } from "./ui";

/** The image description (alt text) read to visitors who cannot see the image. */
export function MediaAltForm({ id, alt, readOnly }: { id: string; alt: string; readOnly?: boolean }) {
  const [state, action] = useActionState(updateMediaAlt.bind(null, id), idleForm);
  return (
    <form action={action} noValidate className="space-y-4">
      <TextArea
        name="alt"
        label="Description (alt text)"
        state={state}
        defaultValue={alt}
        rows={3}
        hint="What the image shows, in one sentence. Screen readers read it aloud and search engines use it."
      />
      <FormAlert state={state} />
      {!readOnly && <SubmitButton pendingText="Saving…">Save description</SubmitButton>}
    </form>
  );
}
