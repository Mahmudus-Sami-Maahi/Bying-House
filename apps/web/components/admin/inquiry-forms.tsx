"use client";

import { useActionState } from "react";
import { addInquiryNote } from "@/lib/admin/inquiry-actions";
import { idleForm } from "@/lib/admin/form-state";
import { TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert } from "./ui";

/** Internal note on an inquiry (visible to admins only). */
export function InquiryNoteForm({ id }: { id: string }) {
  const [state, action] = useActionState(addInquiryNote.bind(null, id), idleForm);
  return (
    // React resets the form after a successful action, so the box empties for the next note.
    <form action={action} noValidate className="space-y-3">
      <TextArea name="body" label="Add a note" state={state} rows={3} hint="Only admins see notes, e.g. what was agreed on a call." />
      <FormAlert state={state} />
      <SubmitButton size="sm" pendingText="Adding…">
        Add note
      </SubmitButton>
    </form>
  );
}
