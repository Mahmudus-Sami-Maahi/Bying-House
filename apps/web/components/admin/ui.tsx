import Link from "next/link";
import type { AdminFormState } from "@/lib/admin/form-state";

/* Small, server-safe building blocks for admin screens. */

export function PageHeader({
  title,
  description,
  action,
  crumbs,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  crumbs?: { href: string; label: string }[];
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-2 text-xs text-muted">
            <ol className="flex flex-wrap items-center gap-1.5">
              {crumbs.map((c) => (
                <li key={c.href} className="flex items-center gap-1.5">
                  <Link href={c.href} className="hover:text-ink">
                    {c.label}
                  </Link>
                  <span aria-hidden="true">/</span>
                </li>
              ))}
            </ol>
          </nav>
        )}
        <h1 className="font-display text-3xl font-medium tracking-[-0.01em] sm:text-4xl">{title}</h1>
        {description && <p className="mt-2 max-w-2xl text-sm text-muted">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export function Card({ title, description, children, className = "" }: { title?: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-6 shadow-card ${className}`}>
      {title && <h2 className="font-display text-xl font-medium">{title}</h2>}
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      <div className={title || description ? "mt-5" : ""}>{children}</div>
    </section>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "gold" | "success" | "danger" }) {
  const tones = {
    neutral: "bg-surface-muted text-ink-soft",
    gold: "bg-gold-soft text-gold",
    success: "bg-success/10 text-success",
    danger: "bg-danger/10 text-danger",
  };
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

/** The outcome of a form action, announced to screen readers. */
export function FormAlert({ state }: { state: AdminFormState }) {
  if (state.status === "idle" || !state.message) return <div aria-live="polite" role="status" />;
  const error = state.status === "error";
  return (
    <div aria-live="polite" role="status">
      <p
        className={`rounded-xl border px-4 py-3 text-sm font-medium ${
          error ? "border-danger/30 bg-danger/10 text-danger" : "border-success/30 bg-success/10 text-success"
        }`}
      >
        {state.message}
      </p>
    </div>
  );
}

export function Notice({ children, tone = "neutral" }: { children: React.ReactNode; tone?: "neutral" | "success" | "danger" }) {
  const tones = {
    neutral: "border-line bg-surface-muted text-ink-soft",
    success: "border-success/30 bg-success/10 text-success",
    danger: "border-danger/30 bg-danger/10 text-danger",
  };
  return <p className={`rounded-xl border px-4 py-3 text-sm font-medium ${tones[tone]}`}>{children}</p>;
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  name: string;
  label: string;
  state: AdminFormState;
  hint?: string;
}

/** Label + input + error, wired for assistive technology. */
export function Input({ name, label, state, hint, className = "", id, defaultValue, ...rest }: InputProps) {
  const fieldId = id ?? `f-${name}`;
  const error = state.errors[name];
  const describedBy = [hint && `${fieldId}-hint`, error && `${fieldId}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
        {label}
      </label>
      <input
        id={fieldId}
        name={name}
        className="field"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        defaultValue={state.values?.[name] ?? defaultValue}
        {...rest}
      />
      {hint && !error && (
        <p id={`${fieldId}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${fieldId}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Select({
  name,
  label,
  state,
  options,
  defaultValue,
  hint,
  disabled,
}: {
  name: string;
  label: string;
  state: AdminFormState;
  options: { value: string; label: string; description?: string }[];
  defaultValue?: string;
  hint?: string;
  disabled?: boolean;
}) {
  const fieldId = `f-${name}`;
  const error = state.errors[name];
  return (
    <div>
      <label htmlFor={fieldId} className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
        {label}
      </label>
      <select
        id={fieldId}
        name={name}
        className="field"
        defaultValue={state.values?.[name] ?? defaultValue ?? ""}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        disabled={disabled}
      >
        <option value="" disabled>
          Choose…
        </option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
            {o.description ? ` — ${o.description}` : ""}
          </option>
        ))}
      </select>
      {hint && !error && (
        <p id={`${fieldId}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${fieldId}-error`} className="mt-1.5 text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

/** "18 Nov 2026, 14:05" in Bangladesh time, with the exact instant as a tooltip. */
export function DateTime({ value }: { value: string | null | undefined }) {
  if (!value) return <span className="text-muted">—</span>;
  return (
    <time dateTime={value} title={value}>
      {dateTime.format(new Date(value))}
    </time>
  );
}
