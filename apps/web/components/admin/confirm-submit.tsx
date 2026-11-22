"use client";

import { AlertTriangle } from "lucide-react";
import { useId, useRef } from "react";
import { useFormStatus } from "react-dom";
import { button } from "@/components/ui";

const DANGER = "border-danger/40 text-danger hover:border-danger hover:bg-danger hover:text-white";

/**
 * A destructive submit button that asks for confirmation in a styled dialog
 * (the native <dialog> element: focus is trapped, Esc cancels). Place it inside
 * the <form> it submits. Without JavaScript the form submits directly.
 */
export function ConfirmSubmit({
  children,
  message,
  confirmLabel = "Delete",
  pendingText = "Deleting…",
  size = "sm",
  className = "",
  title,
}: {
  children: React.ReactNode;
  message: string;
  confirmLabel?: string;
  pendingText?: string;
  size?: "sm" | "md";
  /** Extra classes for the trigger button (e.g. a solid background over an image). */
  className?: string;
  /** Tooltip for icon-only triggers. */
  title?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { pending } = useFormStatus();
  const titleId = useId();

  return (
    <>
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        title={title}
        className={button("outline", size, `${DANGER} ${className}`)}
        onClick={(event) => {
          if (!dialog.current) return; // no JavaScript dialog support: submit as is
          event.preventDefault();
          dialog.current.showModal();
        }}
      >
        {pending ? pendingText : children}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-surface p-6 text-ink shadow-lift backdrop:bg-night/60"
      >
        <div className="flex gap-4">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger">
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id={titleId} className="font-display text-xl font-medium">
              Are you sure?
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted">{message}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button type="button" autoFocus className={button("outline", "sm")} onClick={() => dialog.current?.close()}>
            Cancel
          </button>
          <button type="submit" className={button("outline", "sm", DANGER)} onClick={() => dialog.current?.close()}>
            {confirmLabel}
          </button>
        </div>
      </dialog>
    </>
  );
}
