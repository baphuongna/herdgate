/** Apply a readability floor to a size already measured from xterm's real cell geometry.
 * A zero-sized or unknown grid is not yet measurable and must not trigger zoom. */
export function floorFontSize({ boxW, boxH, cols, rows, focused, base }: {
  boxW: number; boxH: number; cols: number; rows: number; focused: boolean; base: number;
}): number {
  if (!(boxW > 0 && boxH > 0 && cols > 0 && rows > 0) || !Number.isFinite(base)) return base;
  return Math.max(focused ? 11 : 9, base);
}
