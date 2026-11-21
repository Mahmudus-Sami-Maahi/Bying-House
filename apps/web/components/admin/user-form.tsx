"use client";

import { useActionState } from "react";
import { createUser, updateUser } from "@/lib/admin/actions";
import { idleForm } from "@/lib/admin/form-state";
import type { AdminUser, Role } from "@/lib/admin/types";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input, Select } from "./ui";

const roleOptions = (roles: Role[]) => roles.map((r) => ({ value: r.key, label: r.name, description: r.description ?? undefined }));

export function CreateUserForm({ roles }: { roles: Role[] }) {
  const [state, action] = useActionState(createUser, idleForm);
  return (
    <form action={action} noValidate className="space-y-5">
      <Input name="name" label="Full name" autoComplete="off" state={state} />
      <Input name="email" label="Email" type="email" autoComplete="off" state={state} hint="Used to sign in. Stored in lowercase." />
      <Select name="roleKey" label="Role" state={state} options={roleOptions(roles)} />
      <Input
        name="password"
        label="Initial password"
        type="password"
        autoComplete="new-password"
        state={state}
        hint="At least 12 characters. Share it securely; the person should change it after their first sign-in."
      />
      <Input name="confirmPassword" label="Repeat password" type="password" autoComplete="new-password" state={state} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Creating…">Create user</SubmitButton>
    </form>
  );
}

export function EditUserForm({ user, roles, self }: { user: AdminUser; roles: Role[]; self: boolean }) {
  const [state, action] = useActionState(updateUser.bind(null, user.id), idleForm);
  return (
    <form action={action} noValidate className="space-y-5">
      <Input name="name" label="Full name" defaultValue={user.name} state={state} />
      <Select
        name="roleKey"
        label="Role"
        state={state}
        options={roleOptions(roles)}
        defaultValue={user.role.key}
        disabled={self}
        hint={self ? "You cannot change your own role. Ask another Owner." : undefined}
      />
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="isActive"
          defaultChecked={user.isActive}
          disabled={self}
          className="mt-0.5 size-4 accent-gold"
        />
        <span>
          <span className="font-medium text-ink">Active</span>
          <span className="block text-muted">
            {self ? "You cannot deactivate your own account." : "Inactive users cannot sign in and are signed out everywhere."}
          </span>
        </span>
      </label>
      <FormAlert state={state} />
      <SubmitButton>Save changes</SubmitButton>
    </form>
  );
}
