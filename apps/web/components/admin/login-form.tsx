"use client";

import { useActionState } from "react";
import { login } from "@/lib/admin/actions";
import { idleForm } from "@/lib/admin/form-state";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input } from "./ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(login, idleForm);
  return (
    <form action={action} noValidate className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <Input name="email" label="Email" type="email" autoComplete="username" required state={state} autoFocus />
      <Input name="password" label="Password" type="password" autoComplete="current-password" required state={state} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Signing in…" size="lg" className="w-full">
        Sign in
      </SubmitButton>
    </form>
  );
}
