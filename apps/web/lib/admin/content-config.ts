/*
 * How the admin panel edits each shared collection. One entry per API
 * collection (apps/api/src/modules/collections/collections.definitions.ts):
 * the generic list and form screens are driven entirely by this file.
 * Field names must match the API's field names.
 */

import type { MediaFolder } from "./media-folders";

export type FieldKind = "text" | "textarea" | "slug" | "icon" | "lines" | "number" | "select" | "boolean" | "image" | "email";

export interface FieldDef {
  name: string;
  label: string;
  kind: FieldKind;
  /** Optional fields may be left empty (sent as null). */
  optional?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
  /** Default for new items. */
  defaultValue?: string;
}

export interface CollectionAdmin {
  key: string;
  /** Plural, for headings: "Services". */
  title: string;
  /** Singular, lower case: "service". */
  singular: string;
  description: string;
  /** Where the website shows it, so editors know what they are changing. */
  usedOn: string;
  /** Field shown as the item's name in lists. */
  titleField: string;
  subtitleField?: string;
  fields: FieldDef[];
  /** Lists ordered within groups (stats): the field and its groups. */
  scope?: { field: string; options: { value: string; label: string }[] };
  /** Cache tag the website uses for this collection. */
  tag: string;
  /** Lists with an image field: the admin section its images belong to (only those are offered). */
  imageFolder?: MediaFolder;
}

const iconField: FieldDef = {
  name: "iconKey",
  label: "Icon",
  kind: "icon",
  hint: "Shown next to the text on the website.",
};

const statGroups = [
  { value: "HEADLINE", label: "Headline figures (Home, About, Partnerships)" },
  { value: "CAPACITY", label: "Production capacity (Manufacturing)" },
];

export const COLLECTIONS: CollectionAdmin[] = [
  {
    key: "services",
    title: "Services",
    singular: "service",
    description: "The services MetaMax offers, with an icon and up to ten bullet points each.",
    usedOn: "Services page",
    titleField: "title",
    subtitleField: "slug",
    tag: "services",
    fields: [
      { name: "title", label: "Title", kind: "text" },
      { name: "slug", label: "Anchor (slug)", kind: "slug", hint: "Used for links like /services#apparel-sourcing. Lowercase letters, numbers and hyphens." },
      iconField,
      { name: "body", label: "Description", kind: "textarea" },
      { name: "points", label: "Bullet points", kind: "lines", hint: "One per line (up to 10)." },
    ],
  },
  {
    key: "testimonials",
    title: "Testimonials",
    singular: "testimonial",
    description: "Quotes from buyers. The site shows the person's role and company, not their name.",
    usedOn: "Home and Partnerships pages",
    titleField: "company",
    subtitleField: "authorRole",
    tag: "testimonials",
    fields: [
      { name: "quote", label: "Quote", kind: "textarea" },
      { name: "authorRole", label: "Role", kind: "text", hint: "e.g. Head of Sourcing" },
      { name: "company", label: "Company description", kind: "text", hint: "e.g. Fashion retailer, United Kingdom" },
    ],
  },
  {
    key: "stats",
    title: "Key figures",
    singular: "figure",
    description: "Animated numbers such as “40+ partner factories”. Ordered within each group.",
    usedOn: "Headline: Home, About, Partnerships · Capacity: Manufacturing",
    titleField: "label",
    subtitleField: "group",
    tag: "stats",
    scope: { field: "group", options: statGroups },
    fields: [
      { name: "group", label: "Group", kind: "select", options: statGroups, defaultValue: "HEADLINE" },
      { name: "value", label: "Number", kind: "number", hint: "e.g. 40 or 2.5" },
      { name: "decimals", label: "Decimal places shown", kind: "select", options: ["0", "1", "2"].map((v) => ({ value: v, label: v })), defaultValue: "0" },
      { name: "prefix", label: "Before the number", kind: "text", optional: true, hint: "Rarely needed, e.g. $" },
      { name: "suffix", label: "After the number", kind: "text", optional: true, hint: "e.g. + or % or M+" },
      { name: "label", label: "Label", kind: "text" },
      { name: "detail", label: "Detail line", kind: "text", optional: true },
    ],
  },
  {
    key: "certifications",
    imageFolder: "certifications",
    title: "Certifications",
    singular: "certification",
    description: "Standards and audit programmes partner factories work to.",
    usedOn: "Home, Manufacturing and Partnerships pages",
    titleField: "name",
    subtitleField: "note",
    tag: "certifications",
    fields: [
      { name: "name", label: "Name", kind: "text" },
      { name: "note", label: "Short note", kind: "text" },
      { name: "logoId", label: "Logo", kind: "image", optional: true },
    ],
  },
  {
    key: "markets",
    title: "Export markets",
    singular: "market",
    description: "Countries and regions MetaMax ships to.",
    usedOn: "Home, Partnerships and Sustainability pages",
    titleField: "name",
    tag: "markets",
    fields: [{ name: "name", label: "Country or region", kind: "text" }],
  },
  {
    key: "process-steps",
    title: "Process steps",
    singular: "process step",
    description: "“How we work”, from inquiry to shipment. The number is the position.",
    usedOn: "Services and Manufacturing pages",
    titleField: "title",
    tag: "process-steps",
    fields: [
      { name: "title", label: "Title", kind: "text" },
      { name: "body", label: "Description", kind: "textarea" },
    ],
  },
  {
    key: "quality-steps",
    title: "Quality steps",
    singular: "quality step",
    description: "Quality-control checkpoints between fabric and freight.",
    usedOn: "Home and Manufacturing pages",
    titleField: "title",
    tag: "quality-steps",
    fields: [
      { name: "title", label: "Title", kind: "text" },
      { name: "body", label: "Description", kind: "textarea" },
    ],
  },
  {
    key: "capabilities",
    title: "Manufacturing capabilities",
    singular: "capability",
    description: "Product families the factory network specialises in.",
    usedOn: "Home and Manufacturing pages",
    titleField: "title",
    tag: "capabilities",
    fields: [{ name: "title", label: "Title", kind: "text" }, iconField, { name: "body", label: "Description", kind: "textarea" }],
  },
  {
    key: "sustainability-pillars",
    imageFolder: "sustainability",
    title: "Sustainability pillars",
    singular: "pillar",
    description: "The sustainability programme, each with a photo.",
    usedOn: "Home (first three) and Sustainability pages",
    titleField: "title",
    tag: "sustainability-pillars",
    fields: [
      { name: "title", label: "Title", kind: "text" },
      iconField,
      { name: "body", label: "Description", kind: "textarea" },
      { name: "imageId", label: "Photo", kind: "image", optional: true },
    ],
  },
  {
    key: "values",
    title: "Company values",
    singular: "value",
    description: "The principles behind every order.",
    usedOn: "Home and About pages",
    titleField: "title",
    tag: "values",
    fields: [{ name: "title", label: "Title", kind: "text" }, iconField, { name: "body", label: "Description", kind: "textarea" }],
  },
  {
    key: "team",
    imageFolder: "team",
    title: "Team",
    singular: "team member",
    description: "Leadership shown on the website. The first featured member appears as Managing Director.",
    usedOn: "Managing Director, About and Contact pages",
    titleField: "name",
    subtitleField: "jobTitle",
    tag: "team",
    fields: [
      { name: "name", label: "Full name", kind: "text" },
      { name: "nickname", label: "Known as", kind: "text", optional: true },
      { name: "jobTitle", label: "Job title", kind: "text" },
      { name: "email", label: "Email", kind: "email", optional: true },
      { name: "portraitId", label: "Portrait", kind: "image", optional: true },
      { name: "bio", label: "Short biography", kind: "textarea", optional: true },
      { name: "isFeatured", label: "Featured (shown as the Managing Director)", kind: "boolean" },
    ],
  },
];

export function collectionByKey(key: string): CollectionAdmin | undefined {
  return COLLECTIONS.find((c) => c.key === key);
}

export const STATUS_LABELS: Record<string, string> = { DRAFT: "Draft", PUBLISHED: "Published", ARCHIVED: "Archived" };
