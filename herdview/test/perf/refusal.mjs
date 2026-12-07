// A lane that cannot run its measurement must say so instead of printing a number it cannot stand
// behind (C40: the tool blocks itself). A `Refusal` is not a failed assertion about a number that was
// measured — it is the lane declining to measure at all, with the reason carried as a code so the
// report and the tests can name it. Both `heap.mjs --package` and `render.mjs --attach` use it.

/** Exit status for a refused run: distinct from a gate failure (3 is reused for "no measurement"). */
export const REFUSED_EXIT = 3;

export class Refusal extends Error {
  /**
   * @param {string} code short machine-readable reason, e.g. "tgz-sha-mismatch"
   * @param {string} message one line a reader can act on
   */
  constructor(code, message) {
    super(message);
    this.name = "Refusal";
    this.code = code;
  }
}
