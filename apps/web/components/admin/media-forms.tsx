"use client";

import { useActionState } from "react";
import { updateMediaAlt, updateMediaFolder } from "@/lib/admin/media-actions";
import { MEDIA_FOLDER_DESCRIPTIONS, MEDIA_FOLDER_LABELS, MEDIA_FOLDERS, type MediaFolder } from "@/lib/admin/media-folders";
import { idleForm } from "@/lib/admin/form-state";
import { TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert, Select } from "./ui";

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

/** Moves the image to another admin section: only that section's editors offer it then. */
export function MediaFolderForm({ id, folder, readOnly }: { id: string; folder: MediaFolder; readOnly?: boolean }) {
  const [state, action] = useActionState(updateMediaFolder.bind(null, id), idleForm);
  return (
    <form action={action} noValidate className="space-y-4">
      <Select
        name="folder"
        label="Section"
        state={state}
        defaultValue={folder}
        options={MEDIA_FOLDERS.map((f) => ({ value: f, label: `${MEDIA_FOLDER_LABELS[f]} — ${MEDIA_FOLDER_DESCRIPTIONS[f]}` }))}
        hint="Image fields only offer the images of their own section. Where the image is already used does not change."
        disabled={readOnly}
      />
      <FormAlert state={state} />
      {!readOnly && <SubmitButton pendingText="Moving…">Move image</SubmitButton>}
    </form>
  );
}
