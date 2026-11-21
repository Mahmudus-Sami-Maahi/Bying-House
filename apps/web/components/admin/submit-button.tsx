"use client";

import { useFormStatus } from "react-dom";
import { button } from "@/components/ui";

export function SubmitButton({
  children,
  pendingText = "Saving…",
  variant = "primary",
  size = "md",
  className = "",
}: {
  children: React.ReactNode;
  pendingText?: string;
  variant?: Parameters<typeof button>[0];
  size?: Parameters<typeof button>[1];
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-busy={pending} className={button(variant, size, className)}>
      {pending ? pendingText : children}
    </button>
  );
}
