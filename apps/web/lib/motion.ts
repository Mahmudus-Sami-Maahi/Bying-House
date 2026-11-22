/*
 * "Image motion" setting of page sections (Admin → Pages → section → Image motion):
 * scales the parallax drift of the section's photo. Visitors who prefer reduced motion
 * always get a still image (MotionProvider honours the OS setting).
 */
export type MotionLevel = "normal" | "subtle" | "strong" | "off";

export function motionStrength(base: number, level: unknown): number {
  switch (level) {
    case "off":
      return 0;
    case "subtle":
      return Math.round(base * 0.5);
    case "strong":
      return Math.round(base * 1.7);
    default:
      return base;
  }
}
