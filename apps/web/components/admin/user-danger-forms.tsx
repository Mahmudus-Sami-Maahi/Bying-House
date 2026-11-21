"use client";

import { useActionState } from "react";
import { deleteUser, resetUserPassword } from "@/lib/admin/actions";
import { idleForm } from "@/lib/admin/form-state";
import { ConfirmSubmit } from "./confirm-submit";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input } from "./ui";

export function ResetPasswordForm({ userId }: { userId: string }) {
  const [state, action] = useActionState(resetUserPassword.bind(null, userId), idleForm);
  return (
    <form action={action} noValidate className="space-y-5" key={state.status === "success" ? "done" : "editing"}>
      <Input
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        state={state}
        hint="At least 12 characters. This also unlocks the account and signs it out on every device."
      />
      <Input name="confirmPassword" label="Repeat new password" type="password" autoComplete="new-password" state={state} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Setting…" variant="outline">
        Set new password
      </SubmitButton>
    </form>
  );
}

export function DeleteUserForm({ userId, email }: { userId: string; email: string }) {
  const [state, action] = useActionState(deleteUser.bind(null, userId), idleForm);
  return (
    <form action={action} className="space-y-4">
      <FormAlert state={state} />
      <ConfirmSubmit
        size="md"
        confirmLabel="Delete user"
        message={`Delete the admin account ${email}? They are signed out immediately and cannot sign in again.`}
      >
        Delete this user
      </ConfirmSubmit>
    </form>
  );
}
