/** One automatic earlier-page request is allowed for a short first transcript. */
export function shouldFill(height: number, client: number, truncated: boolean, asked: boolean): boolean {
  if (asked || !truncated || client <= 0) return false;
  return height < client * 1.2;
}
