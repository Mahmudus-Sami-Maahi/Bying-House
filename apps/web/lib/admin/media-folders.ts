/*
 * The admin sections an image can belong to (same list as the API, apps/api …/media/media-folders.ts).
 * Each image field offers only the images of its own section.
 */
export const MEDIA_FOLDERS = ["general", "pages", "team", "catalog", "certifications", "sustainability", "site"] as const;
export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

export const MEDIA_FOLDER_LABELS: Record<MediaFolder, string> = {
  general: "General",
  pages: "Pages",
  team: "Team",
  catalog: "Catalog",
  certifications: "Certifications",
  sustainability: "Sustainability",
  site: "Site",
};

/** What each section holds, for the Media library. */
export const MEDIA_FOLDER_DESCRIPTIONS: Record<MediaFolder, string> = {
  general: "Uploaded in the Media library, not yet used anywhere",
  pages: "Photos of page sections and page sharing images",
  team: "Team member portraits, including the Managing Director",
  catalog: "Category banners, galleries and style photos",
  certifications: "Certification logos",
  sustainability: "Sustainability pillar photos",
  site: "Logo, header, footer, intro screen and default sharing image",
};

export function isMediaFolder(value: unknown): value is MediaFolder {
  return typeof value === "string" && (MEDIA_FOLDERS as readonly string[]).includes(value);
}
