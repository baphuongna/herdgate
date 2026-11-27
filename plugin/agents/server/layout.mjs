// Dimensions here are Herdr pane.layout rectangles (including any borders).
export const MIN_WIDTH = 40;
export const MIN_HEIGHT = 10;

export const usable = rect => Number.isInteger(rect?.width) && rect.width >= MIN_WIDTH
  && Number.isInteger(rect?.height) && rect.height >= MIN_HEIGHT;

function split(rect, direction, ratio) {
  const axis = direction === "right" ? "width" : "height";
  const first = Math.round(rect[axis] * ratio); // same rounding as Herdr
  return [{ ...rect, [axis]: first }, { ...rect, [axis]: rect[axis] - first }];
}

export function fits(rect, direction, ratio, peer) {
  if (!usable(rect)) return false;
  const [first, second] = split(rect, direction, ratio);
  return usable(first) && (peer ? fits(second, peer.direction, peer.ratio) : usable(second));
}

function planSplits(candidates, count, ratios) {
  if (count !== 1 && count !== 2) return null;
  for (const { rect, target } of candidates) {
    for (const direction of ["right", "down"]) {
      for (const ratio of ratios) {
        if (!fits(rect, direction, ratio)) continue;
        const first = { direction, ratio, target };
        if (count === 1) return [first];
        const [, region] = split(rect, direction, ratio);
        const peer = ["down", "right"].find(axis => fits(region, axis, 0.5));
        if (peer) return [first, { direction: peer, ratio: 0.5, target: { created: 0 } }];
      }
    }
  }
  return null;
}

export function planWorkerLayout(workers, count) {
  const largestFirst = [...workers].sort((a, b) => b.rect.width * b.rect.height - a.rect.width * a.rect.height);
  return planSplits(largestFirst, count, count === 2 ? [0.5, 1 / 3] : [0.5]);
}

/** Reserve one region for the whole workflow. Subsequent workflows may
 * subdivide a verified worker's region but never cut the caller again. */
export function planLayout(parent, workers, count, { reserved = workers.length > 0 } = {}) {
  if (!usable(parent)) return null;
  return reserved ? planWorkerLayout(workers, count)
    : planSplits([{ rect: parent, target: { parent: true } }], count, [0.6, 0.5, 0.4, 1 / 3]);
}

export function planFreshTab(area, count) {
  if (!usable(area)) return null;
  const root = { target: { root: true } };
  if (count === 1) return [root];
  if (count !== 2) return null;
  const direction = ["right", "down"].find(axis => fits(area, axis, 0.5));
  return direction ? [root, { target: { created: 0 }, direction, ratio: 0.5 }] : null;
}
