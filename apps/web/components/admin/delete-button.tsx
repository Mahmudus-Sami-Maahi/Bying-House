"use client";

import { SubmitButton } from "./submit-button";

/** A form with one destructive button that asks for confirmation first. */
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
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(confirm)) event.preventDefault();
      }}
    >
      <SubmitButton
        pendingText="Deleting…"
        variant="outline"
        size="sm"
        className="border-danger/40 text-danger hover:border-danger hover:bg-danger"
      >
        {children}
      </SubmitButton>
    </form>
  );
}
