/* Display names for inquiry types and statuses (Phase 1 Q3 workflow). */

export const INQUIRY_STATUS = {
  NEW: { label: "New", tone: "gold" },
  IN_PROGRESS: { label: "In progress", tone: "neutral" },
  QUOTED: { label: "Quoted", tone: "neutral" },
  CLOSED_WON: { label: "Won", tone: "success" },
  CLOSED_LOST: { label: "Lost", tone: "neutral" },
  SPAM: { label: "Spam", tone: "danger" },
} as const;

export type InquiryStatusKey = keyof typeof INQUIRY_STATUS;
export const INQUIRY_STATUS_KEYS = Object.keys(INQUIRY_STATUS) as InquiryStatusKey[];

export const INQUIRY_TYPE: Record<string, string> = {
  QUOTATION: "Quotation",
  SAMPLE: "Sample",
  PARTNERSHIP: "Partnership",
  GENERAL: "General",
};
