/** Viewport-based positioning shared by the collapsed rail and expanded drawer. */
export type MoreMenuPosition = { left: number; width: number; maxHeight: number; bottom?: number; top?: number };
type Anchor = { left: number; right: number; top: number; bottom: number };
const MARGIN = 12;
const GAP = 10;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(n, hi));

export function getMoreMenuPosition(anchor: Anchor, railRight: number, viewportWidth: number, viewportHeight: number, compact: boolean): MoreMenuPosition {
  const width = Math.max(0, Math.min(248, viewportWidth - 2 * MARGIN));
  const maxHeight = Math.max(0, Math.min(460, viewportHeight - 2 * MARGIN));
  const rightOfRail = railRight + GAP;
  if (compact && rightOfRail + width <= viewportWidth - MARGIN) {
    // Dock beside the rail; keep the entire scrollable panel within the viewport.
    const bottom = clamp(viewportHeight - anchor.bottom, MARGIN, viewportHeight - MARGIN - maxHeight);
    return { left: rightOfRail, width, maxHeight, bottom };
  }
  // Expanded desktop or mobile: open above the button, or below when space is limited.
  const left = clamp(anchor.left, MARGIN, viewportWidth - MARGIN - width);
  const above = Math.max(0, anchor.top - GAP - MARGIN);
  const below = Math.max(0, viewportHeight - anchor.bottom - GAP - MARGIN);
  if (above >= Math.min(maxHeight, 200) || above >= below) {
    return { left, width, maxHeight: Math.min(maxHeight, above), bottom: viewportHeight - anchor.top + GAP };
  }
  return { left, width, maxHeight: Math.min(maxHeight, below), top: anchor.bottom + GAP };
}
