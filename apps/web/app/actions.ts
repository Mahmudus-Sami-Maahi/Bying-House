"use server";

import { api } from "@/lib/api/client";
import { CONSENT_VERSION, INQUIRY_TYPES, type InquiryType } from "@/lib/inquiry";
import { validate, type FormState } from "@/lib/validation";

/*
 * Inquiry form (quotation, sample, partnership, general). The fields are
 * checked here first for instant feedback, then sent to the API, which checks
 * everything again, stores the inquiry and queues the e-mails (design §7.4).
 */

/** API field → form field, so the API's messages land on the right input. */
const FIELD_FROM_API: Record<string, string> = { type: "inquiryType", categorySlug: "category" };

const WHAT: Record<InquiryType, string> = {
  quotation: "quotation request",
  sample: "sample request",
  partnership: "partnership inquiry",
  general: "message",
};

export async function submitInquiry(_prev: FormState, formData: FormData): Promise<FormState> {
  const { values, errors, ok } = validate(formData, {
    inquiryType: { required: true, oneOf: INQUIRY_TYPES, label: "Inquiry type" },
    name: { required: true, min: 2, max: 80, label: "Full name" },
    company: { required: true, min: 2, max: 120, label: "Company" },
    email: { required: true, email: true, max: 120, label: "Business email" },
    phone: { phone: true, label: "Phone / WhatsApp" },
    country: { required: true, max: 60, label: "Country" },
    category: { max: 100, label: "Product category" },
    quantity: { max: 60, label: "Estimated quantity" },
    message: { required: true, min: 15, max: 3000, label: "Message" },
    consent: { required: true, label: "Consent" },
  });
  if (values.category && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values.category)) errors.category = "Choose a valid product category.";
  if (!ok || Object.keys(errors).length > 0) {
    return { status: "error", message: "Please review the highlighted fields and try again.", errors, values };
  }

  const text = (name: string) => {
    const raw = formData.get(name);
    return typeof raw === "string" ? raw : "";
  };
  const idempotencyKey = text("submissionId");
  const sourcePath = text("sourcePath");

  const result = await api("post", "/api/v1/public/inquiries", {
    body: {
      type: values.inquiryType as InquiryType,
      name: values.name,
      company: values.company,
      email: values.email,
      phone: values.phone || undefined,
      country: values.country,
      categorySlug: values.category || undefined,
      quantity: values.quantity || undefined,
      message: values.message,
      consent: true,
      consentTextVersion: CONSENT_VERSION,
      // Honeypot: the API keeps such submissions as spam and sends nothing.
      website: text("company_website"),
      ...(/^\/(?!\/)[^\s\\]{0,499}$/.test(sourcePath) ? { sourcePath } : {}),
    },
    headers: /^[A-Za-z0-9_-]{8,128}$/.test(idempotencyKey) ? { "idempotency-key": idempotencyKey } : {},
  });

  if (!result.ok) {
    const { error } = result;
    if (error.status === 422) {
      const fieldErrors: Record<string, string> = {};
      for (const [path, message] of Object.entries(error.fieldErrors)) fieldErrors[FIELD_FROM_API[path] ?? path] = message;
      return { status: "error", message: "Please review the highlighted fields and try again.", errors: fieldErrors, values };
    }
    if (error.status === 429) return { status: "error", message: error.message, errors: {}, values };
    return {
      status: "error",
      message: "Your inquiry could not be sent right now. Please try again in a few minutes, or contact us by e-mail or WhatsApp.",
      errors: {},
      values,
    };
  }

  const firstName = values.name.split(" ")[0];
  const what = WHAT[values.inquiryType as InquiryType] ?? "message";
  return {
    status: "success",
    message: `Thank you, ${firstName}. We have received your ${what} and will reply to ${values.email} within one business day.`,
    errors: {},
  };
}
