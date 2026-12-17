/*
 * learn-04 02: the waiting mark's ring geometry. Pure arithmetic (no DOM, no React), tested by
 * `test/waiting-ring.test.ts`. A ring of `dashes` equal dashes and gaps closes the circle exactly:
 * the pair length is the circumference over `dashes`, so the stroke's dash array sums to the circle.
 */

/** The stroke-dasharray for `dashes` equal dashes and gaps on a circle of `radius` (SVG user units). */
export function dashArray(radius: number, dashes: number): string {
  const unit = (2 * Math.PI * radius) / (dashes * 2);
  return `${unit.toFixed(3)} ${unit.toFixed(3)}`;
}
