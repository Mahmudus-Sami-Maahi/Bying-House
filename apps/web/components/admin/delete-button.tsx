"use client";

import { ConfirmSubmit } from "./confirm-submit";

/** A form with one destructive button that asks for confirmation first (styled dialog). */
export function DeleteButton({
  action,
  confirm,
  children,
}: {
  action: () => Promise<void>;
  confirm: string;
  children: React.ReactNode;
}) {
  return (
    <form action={action}>
      <ConfirmSubmit message={confirm}>{children}</ConfirmSubmit>
    </form>
  );
}
