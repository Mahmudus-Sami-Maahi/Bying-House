"use client";

import { useActionState } from "react";
import { type AdminFormState, idleForm } from "@/lib/admin/form-state";
import { saveCategory, saveNavItem, saveStyle, updateSettings } from "@/lib/admin/site-actions";
import { Checkbox, type MediaOption, MediaPicker, StatusSelect, TextArea } from "./fields";
import { SubmitButton } from "./submit-button";
import { FormAlert, Input } from "./ui";

/* Forms for settings, menu items, categories and styles (Phase 7). */

// ----------------------------------------------------------------- settings

export interface SettingsValues {
  siteName: string;
  shortName: string;
  legalName: string;
  tagline: string;
  description: string;
  primaryEmail: string;
  secondaryEmail: string | null;
  whatsappNumber: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  postalCode: string | null;
  country: string;
  countryCode: string;
  mapQuery: string | null;
  businessHours: string | null;
  defaultSeoTitle: string;
  defaultSeoDescription: string;
  seoKeywords: string[];
  logo: { id: string } | null;
  defaultOgImage: { id: string } | null;
  phones: { display: string; e164: string }[];
}

export function SettingsForm({ settings, media }: { settings: SettingsValues; media: MediaOption[] }) {
  const [state, action] = useActionState(updateSettings, idleForm);
  const s = settings;
  return (
    <form action={action} noValidate className="space-y-10">
      <Section title="Company">
        <div className="grid gap-5 sm:grid-cols-2">
          <Input name="siteName" label="Website name" state={state} defaultValue={s.siteName} />
          <Input name="shortName" label="Short name" state={state} defaultValue={s.shortName} />
          <Input name="legalName" label="Legal name" state={state} defaultValue={s.legalName} hint="Shown in the footer copyright." />
          <Input name="tagline" label="Tagline" state={state} defaultValue={s.tagline} />
        </div>
        <TextArea name="description" label="Company description" state={state} defaultValue={s.description} hint="Footer text and default search-engine description." />
      </Section>

      <Section title="Contact">
        <div className="grid gap-5 sm:grid-cols-2">
          <Input name="primaryEmail" label="Main email" type="email" state={state} defaultValue={s.primaryEmail} />
          <Input name="secondaryEmail" label="Second email (optional)" type="email" state={state} defaultValue={s.secondaryEmail ?? ""} />
          <Input
            name="whatsappNumber"
            label="WhatsApp number (optional)"
            state={state}
            defaultValue={s.whatsappNumber ?? ""}
            hint="Country code and number, digits only, e.g. 8801712803762. Empty hides WhatsApp buttons."
          />
          <Input name="businessHours" label="Office hours (optional)" state={state} defaultValue={s.businessHours ?? ""} />
        </div>
        <fieldset>
          <legend className="mb-2 text-[0.8125rem] font-medium text-ink-soft">Phone numbers (first one is shown in the menu)</legend>
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-2">
                <Input name={`phoneDisplay${i}`} label={`Phone ${i + 1}: as shown`} state={state} defaultValue={s.phones[i]?.display ?? ""} placeholder="+880 1712-803762" />
                <Input name={`phoneE164${i}`} label={`Phone ${i + 1}: for dialling`} state={state} defaultValue={s.phones[i]?.e164 ?? ""} placeholder="+8801712803762" />
              </div>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="Address">
        <div className="grid gap-5 sm:grid-cols-2">
          <Input name="addressLine1" label="Address line 1" state={state} defaultValue={s.addressLine1} />
          <Input name="addressLine2" label="Address line 2 (optional)" state={state} defaultValue={s.addressLine2 ?? ""} />
          <Input name="city" label="City" state={state} defaultValue={s.city} />
          <Input name="postalCode" label="Postal code (optional)" state={state} defaultValue={s.postalCode ?? ""} />
          <Input name="country" label="Country" state={state} defaultValue={s.country} />
          <Input name="countryCode" label="Country code" state={state} defaultValue={s.countryCode} hint="Two letters, e.g. BD." />
        </div>
        <Input name="mapQuery" label="Map search text (optional)" state={state} defaultValue={s.mapQuery ?? ""} hint="What Google Maps should search for on the Contact page. Empty hides the map." />
      </Section>

      <Section title="Search engines">
        <Input name="defaultSeoTitle" label="Default page title" state={state} defaultValue={s.defaultSeoTitle} />
        <TextArea name="defaultSeoDescription" label="Default description" state={state} defaultValue={s.defaultSeoDescription} rows={3} />
        <TextArea name="seoKeywords" label="Keywords" state={state} defaultValue={s.seoKeywords.join("\n")} hint="One per line." rows={5} />
        <p className="text-xs text-muted">
          The website will start using these values when pages move to the CMS (Phase 8); until then the page titles in the code apply.
        </p>
      </Section>

      <Section title="Images">
        <MediaPicker name="logoId" label="Logo" state={state} media={media} defaultValue={s.logo?.id ?? null} optional hint="Used in structured data for search engines." />
        <MediaPicker name="defaultOgImageId" label="Default sharing image" state={state} media={media} defaultValue={s.defaultOgImage?.id ?? null} optional />
      </Section>

      <div className="sticky bottom-0 -mx-6 space-y-3 border-t border-line bg-surface/95 px-6 py-4 backdrop-blur">
        <FormAlert state={state} />
        <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="space-y-5">
      <legend className="font-display text-xl font-medium">{title}</legend>
      {children}
    </fieldset>
  );
}

// ---------------------------------------------------------------- navigation

export interface NavItemValues {
  id: string;
  label: string;
  href: string | null;
  description: string | null;
  parentId: string | null;
  isVisible: boolean;
}

export function NavItemForm({
  menuKey,
  item,
  parents,
  compact = false,
}: {
  menuKey: string;
  item: NavItemValues | null;
  parents: { id: string; label: string }[];
  compact?: boolean;
}) {
  const [state, action] = useActionState(saveNavItem.bind(null, menuKey, item?.id ?? null), idleForm);
  const prefix = `${menuKey}-${item?.id ?? "new"}`;
  return (
    <form action={action} noValidate className={compact ? "grid gap-3 sm:grid-cols-2" : "space-y-4"} key={item ? undefined : state.status === "success" ? state.message : "new"}>
      <Input id={`${prefix}-label`} name="label" label="Label" state={state} defaultValue={item?.label} />
      <Input
        id={`${prefix}-href`}
        name="href"
        label="Link"
        state={state}
        defaultValue={item?.href ?? ""}
        placeholder="/about or https://…"
        hint={item && !item.href ? "Empty for a dropdown heading." : undefined}
      />
      <Input id={`${prefix}-description`} name="description" label="Short description (optional)" state={state} defaultValue={item?.description ?? ""} />
      {parents.length > 0 && (
        <ParentSelect id={`${prefix}-parent`} state={state} parents={parents.filter((p) => p.id !== item?.id)} defaultValue={item?.parentId ?? ""} />
      )}
      <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <Checkbox name="isVisible" label="Visible on the website" defaultChecked={item ? item.isVisible : true} />
        <SubmitButton size="sm" pendingText="Saving…">
          {item ? "Save" : "Add link"}
        </SubmitButton>
      </div>
      <div className="sm:col-span-2">
        <FormAlert state={state} />
      </div>
    </form>
  );
}

function ParentSelect({ id, state, parents, defaultValue }: { id: string; state: AdminFormState; parents: { id: string; label: string }[]; defaultValue: string }) {
  const error = state.errors.parentId;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.8125rem] font-medium text-ink-soft">
        Inside dropdown
      </label>
      <select id={id} name="parentId" className="field" defaultValue={state.values?.parentId ?? defaultValue} aria-invalid={error ? true : undefined}>
        <option value="">— Top level —</option>
        {parents.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
      {error && <p className="mt-1.5 text-xs font-medium text-danger">{error}</p>}
    </div>
  );
}

// ------------------------------------------------------------------- catalog

export interface CategoryValues {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  cover: { id: string } | null;
  fabrics: string[];
  finishes: string[];
  moq: string;
  leadTime: string;
  sizes: string;
  seoTitle: string | null;
  seoDescription: string | null;
  status: string;
}

export function CategoryForm({ category, media }: { category: CategoryValues | null; media: MediaOption[] }) {
  const [state, action] = useActionState(saveCategory.bind(null, category?.id ?? null), idleForm);
  const c = category;
  return (
    <form action={action} noValidate className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Input name="name" label="Name" state={state} defaultValue={c?.name} />
        <Input name="shortName" label="Short name" state={state} defaultValue={c?.shortName} hint="Used on filter buttons, e.g. Denim." />
        <Input name="slug" label="Web address" state={state} defaultValue={c?.slug} hint="/products/… — lowercase letters, numbers and hyphens." />
        <Input name="tagline" label="Tagline" state={state} defaultValue={c?.tagline} />
      </div>
      <TextArea name="description" label="Description" state={state} defaultValue={c?.description} />
      <div className="grid gap-5 sm:grid-cols-3">
        <Input name="moq" label="Minimum order" state={state} defaultValue={c?.moq} placeholder="1,000 pcs per style" />
        <Input name="leadTime" label="Lead time" state={state} defaultValue={c?.leadTime} placeholder="45–60 days" />
        <Input name="sizes" label="Size range" state={state} defaultValue={c?.sizes} placeholder="XS–3XL" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <TextArea name="fabrics" label="Fabric options" state={state} defaultValue={c?.fabrics.join("\n")} hint="One per line." rows={6} />
        <TextArea name="finishes" label="Finishes & value-add" state={state} defaultValue={c?.finishes.join("\n")} hint="One per line." rows={6} />
      </div>
      <MediaPicker
        name="coverId"
        label="Banner image"
        hint="Shown at the top of the category page and on its card. Choose “No image” for a plain dark banner."
        optional
        state={state}
        media={media}
        defaultValue={c?.cover?.id ?? null}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input name="seoTitle" label="Search title (optional)" state={state} defaultValue={c?.seoTitle ?? ""} />
        <Input name="seoDescription" label="Search description (optional)" state={state} defaultValue={c?.seoDescription ?? ""} />
      </div>
      <StatusSelect state={state} defaultValue={c?.status ?? "DRAFT"} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">{c ? "Save changes" : "Create category"}</SubmitButton>
    </form>
  );
}

export interface StyleValues {
  id: string;
  name: string;
  image: { id: string };
  fabric: string;
  detail: string;
  status: string;
}

export function StyleForm({
  categoryId,
  categorySlug,
  style,
  media,
}: {
  categoryId: string;
  categorySlug: string;
  style: StyleValues | null;
  media: MediaOption[];
}) {
  const [state, action] = useActionState(saveStyle.bind(null, categoryId, categorySlug, style?.id ?? null), idleForm);
  return (
    <form action={action} noValidate className="space-y-5">
      <Input name="name" label="Style name" state={state} defaultValue={style?.name} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Input name="fabric" label="Fabric" state={state} defaultValue={style?.fabric} placeholder="180 GSM combed cotton" />
        <Input name="detail" label="Construction detail" state={state} defaultValue={style?.detail} placeholder="Side-seamed, taped shoulders" />
      </div>
      <MediaPicker name="imageId" label="Image" state={state} media={media} defaultValue={style?.image.id ?? null} />
      <StatusSelect state={state} defaultValue={style?.status ?? "PUBLISHED"} />
      <FormAlert state={state} />
      <SubmitButton pendingText="Saving…">{style ? "Save style" : "Add style"}</SubmitButton>
    </form>
  );
}

