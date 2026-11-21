"use client";

import { useActionState } from "react";
import { changePassword } from "@/lib/admin/actions";
import { idleForm } from "@/lib/admin/form-state";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input } from "./ui";

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePassword, idleForm);
  return (
    <form action={action} noValidate className="space-y-5" key={state.status === "success" ? "done" : "editing"}>
      <Input name="currentPassword" label="Current password" type="password" autoComplete="current-password" state={state} />
      <Input
        name="newPassword"
        label="New password"
        type="password"
        autoComplete="new-password"
        state={state}
        hint="At least 12 characters. A sentence or a few unrelated words works well; common passwords are refused."
      />
      <Input name="confirmPassword" label="Repeat new password" type="password" autoComplete="new-password" state={state} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Changing…">Change password</SubmitButton>
    </form>
  );
}
