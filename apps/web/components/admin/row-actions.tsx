import { ArrowDown, ArrowUp } from "lucide-react";
import { SubmitButton } from "./submit-button";

/*
 * Small form buttons for list rows. Each is its own <form> bound to a Server
 * Action, so they work without client JavaScript.
 */

export function MoveButtons({
  up,
  down,
  label,
}: {
  up: (() => Promise<void>) | null;
  down: (() => Promise<void>) | null;
  label: string;
}) {
  return (
    <span className="inline-flex gap-1">
      <form action={up ?? undefined}>
        <button
          type="submit"
          disabled={!up}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-ink-soft hover:bg-surface-muted disabled:opacity-30"
        >
          <ArrowUp className="size-4" aria-hidden="true" />
          <span className="sr-only">Move {label} up</span>
        </button>
      </form>
      <form action={down ?? undefined}>
        <button
          type="submit"
          disabled={!down}
          className="inline-flex size-8 items-center justify-center rounded-lg border border-line text-ink-soft hover:bg-surface-muted disabled:opacity-30"
        >
          <ArrowDown className="size-4" aria-hidden="true" />
          <span className="sr-only">Move {label} down</span>
        </button>
      </form>
    </span>
  );
}

export function StatusToggle({ published, action, label }: { published: boolean; action: () => Promise<void>; label: string }) {
  return (
    <form action={action}>
      <SubmitButton variant="outline" size="sm" pendingText="…" className="!h-8 !px-3">
        {published ? "Unpublish" : "Publish"}
        <span className="sr-only"> {label}</span>
      </SubmitButton>
    </form>
  );
}
