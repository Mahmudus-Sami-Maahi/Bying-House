"use client";

import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { submitInquiry } from "@/app/actions";
import { INQUIRY_TYPES, inquiryLabels, type InquiryType } from "@/lib/inquiry";
import { initialFormState, type FormState } from "@/lib/validation";
import { button } from "../ui";
import { Field, FormMessage, FormSuccess, Honeypot } from "./fields";

interface Props {
  categories: { slug: string; name: string }[];
  /** Link to the published privacy policy, if there is one. */
  privacyHref?: string | null;
}

const asType = (v: string | null | undefined): InquiryType =>
  INQUIRY_TYPES.includes(v as InquiryType) ? (v as InquiryType) : "quotation";

/** Professional B2B inquiry form. `?type=` and `?category=` preselect options. */
export function InquiryForm({ categories, privacyHref = null }: Props) {
  const params = useSearchParams();
  const [state, action, pending] = useActionState(submitInquiry, initialFormState);
  const [type, setType] = useState<InquiryType>(() => asType(params.get("type")));
  const [dismissed, setDismissed] = useState<FormState | null>(null);
  const pathname = usePathname();
  // One key per submission attempt series: a double click or a retry after a
  // network error sends the same key, so the API stores the inquiry once.
  const submissionId = useRef<string | null>(null);
  const presetCategory = categories.some((c) => c.slug === params.get("category")) ? params.get("category")! : "";

  if (state.status === "success" && state !== dismissed) {
    return (
      <FormSuccess
        message={state.message}
        onReset={() => {
          submissionId.current = null;
          setDismissed(state);
        }}
      />
    );
  }

  const copy = inquiryLabels[type];

  return (
    <form
      action={action}
      noValidate
      className="relative space-y-6"
      onSubmit={(event) => {
        submissionId.current ??= crypto.randomUUID();
        const field = event.currentTarget.elements.namedItem("submissionId");
        if (field instanceof HTMLInputElement) field.value = submissionId.current;
      }}
    >
      <Honeypot />
      <input type="hidden" name="submissionId" defaultValue="" />
      <input type="hidden" name="sourcePath" value={pathname} />
      <fieldset>
        <legend className="mb-3 block text-[0.8125rem] font-medium text-ink-soft">What can we help you with?</legend>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {INQUIRY_TYPES.map((t) => {
            const on = type === t;
            return (
              <label
                key={t}
                className={`relative flex cursor-pointer items-center justify-center rounded-xl border px-3 py-3 text-center text-[0.8125rem] font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-gold ${
                  on ? "border-ink text-white" : "border-line text-ink-soft hover:border-ink/40"
                }`}
              >
                {on && (
                  <motion.span
                    layoutId="inquiry-type"
                    className="absolute inset-0 rounded-[0.65rem] bg-ink"
                    transition={{ type: "spring", stiffness: 400, damping: 34 }}
                  />
                )}
                <input
                  type="radio"
                  name="inquiryType"
                  value={t}
                  checked={on}
                  onChange={() => setType(t)}
                  className="sr-only"
                />
                <span className="relative">{inquiryLabels[t].tab}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label="Full name" state={state}>
          {(p) => <input type="text" autoComplete="name" required {...p} />}
        </Field>
        <Field name="company" label="Company / brand" state={state}>
          {(p) => <input type="text" autoComplete="organization" required {...p} />}
        </Field>
        <Field name="email" label="Business email" state={state}>
          {(p) => <input type="email" autoComplete="email" required {...p} />}
        </Field>
        <Field name="phone" label="Phone / WhatsApp" state={state} optional>
          {(p) => <input type="tel" autoComplete="tel" {...p} />}
        </Field>
        <Field name="country" label="Country" state={state}>
          {(p) => <input type="text" autoComplete="country-name" required {...p} />}
        </Field>
        <Field name="category" label="Product category" state={state} optional defaultValue={presetCategory}>
          {(p) => (
            <select {...p}>
              <option value="">Select a category</option>
              {categories.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {type !== "general" && (
          <Field
            name="quantity"
            label={type === "partnership" ? "Estimated annual volume" : "Estimated quantity"}
            state={state}
            optional
            className="sm:col-span-2"
          >
            {(p) => (
              <input
                type="text"
                placeholder={type === "partnership" ? "e.g. 200,000 pcs / year" : "e.g. 3,000 pcs across 2 colours"}
                {...p}
              />
            )}
          </Field>
        )}
      </div>

      <Field name="message" label="Project details" state={state} hint={copy.prompt}>
        {(p) => <textarea rows={6} required {...p} />}
      </Field>

      <div>
        <label className="flex items-start gap-3 text-sm leading-6 text-ink-soft">
          <input
            type="checkbox"
            name="consent"
            value="yes"
            defaultChecked={state.values?.consent === "yes"}
            aria-invalid={state.errors.consent ? true : undefined}
            aria-describedby={state.errors.consent ? "consent-error" : undefined}
            className="mt-1 size-4 accent-gold"
          />
          <span>
            I agree that MetaMax Fashions may store and use these details to respond to my inquiry.
            {privacyHref && (
              <>
                {" "}
                See our{" "}
                <a href={privacyHref} target="_blank" rel="noopener" className="font-medium text-gold underline-offset-2 hover:underline">
                  privacy policy<span className="sr-only"> (opens in a new tab)</span>
                </a>
                .
              </>
            )}
          </span>
        </label>
        {state.errors.consent && (
          <p id="consent-error" className="mt-1.5 text-xs font-medium text-danger">
            Please confirm so we can respond to your inquiry.
          </p>
        )}
      </div>

      <FormMessage state={state} />
      <button type="submit" disabled={pending} className={button("primary", "lg", "w-full sm:w-auto")}>
        {pending ? "Sending…" : copy.title}
        {!pending && <ArrowUpRight className="size-4" aria-hidden="true" />}
      </button>
    </form>
  );
}
