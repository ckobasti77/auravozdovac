/**
 * screen-safe.ts — keeps 3D-anchored HTML (the show-flat badge, street labels)
 * out from under the viewer's fixed UI: the filter sidebar + floor rail on the
 * left, the unit drawer on the right, the sun/view bar at the bottom, the
 * WhatsApp float, and on phones the top toggle + floor strip.
 */
export interface ViewInsets {
  left: number;
  right: number;
}

/** True when a canvas-space point (px) falls under fixed viewer UI. */
export function isUnderViewerUi(x: number, y: number, w: number, h: number, insets: ViewInsets): boolean {
  if (x < 0 || y < 0 || x > w || y > h) return true;
  if (w < 768) {
    // Phone: toggle + floor strip on top, two-row sun bar at the bottom, WhatsApp on the right.
    if (y < 112 || y > h - 124) return true;
    return x > w - 64 && y > h * 0.7;
  }
  // Desktop: sidebar + floor rail, drawer, bottom bar, WhatsApp float.
  if (x < insets.left + 64 || x > w - insets.right - 12) return true;
  if (y > h - 62) return true;
  return x > w - insets.right - 84 && Math.abs(y - h * 0.85) < 48;
}
