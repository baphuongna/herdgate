/*
 * One set of breakpoints for the shell (blueprint §13.3). The terminal frame keeps its own
 * `PHONE_QUERY` in use-phone.ts (frozen); PHONE here mirrors it so new code reads one name.
 */

/** Phone: the frame's compact input chrome. Mirrors use-phone.ts, which stays the source. */
export const PHONE_MAX = 560;
/** Compact shell: Explorer becomes a dialog, the view switcher moves into ⋯. */
export const COMPACT_BELOW = 768;
/** Wide: side panels (Settings list, Agents detail) sit beside the content. */
export const WIDE_FROM = 1024;

export const PHONE_QUERY_SHELL = `(max-width: ${PHONE_MAX}px)`;
export const COMPACT_QUERY = `(width < ${COMPACT_BELOW}px)`;
export const WIDE_QUERY = `(min-width: ${WIDE_FROM}px)`;
