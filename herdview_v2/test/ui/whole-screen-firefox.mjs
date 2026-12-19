// Matrix row `whole-screen` (spec 2026-12-18-herdview-v2-observed-pane 01): the two laws of xterm 6.0.0 that a Herdr pane's
// terminal is guarded against (src/lib/client/whole-screen.ts), proven on xterm itself — the shipped build, the app's
// own guards, no Herdr and no pane text:
//   npm run verify -- --only whole-screen      (or: node test/ui/whole-screen-firefox.mjs)
// Checks: (1) a Herdr-shaped frame — forty rows, each as wide as the grid — then a narrower grid: plain xterm shows
// thirty-nine rows for good; a lease's shrink then a grow leaves its buffer a line short, so the next full frame throws
// and nothing draws again. The grid change taken with room for the reflow (`resizeWithRoom`) keeps every row on screen,
// the lines at the grid's own width, and the frame draws. (2) A frame xterm cannot parse: without the guard every later
// write sits unparsed and no callback runs; with it the loss is reported once, the callbacks run and the frame after it
// draws. Pinned to xterm 6.0.0: an upgrade that changes either law fails here first.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { firefox } from "./firefox.mjs";
import { guardQueue, guardTerminal, resizeWithRoom } from "../../src/lib/client/whole-screen.ts";

const xterm = new URL("../../node_modules/@xterm/xterm/lib/xterm.js", import.meta.url);
const xtermCss = new URL("../../node_modules/@xterm/xterm/css/xterm.css", import.meta.url);
const version = JSON.parse(await readFile(new URL("../../node_modules/@xterm/xterm/package.json", import.meta.url), "utf8")).version;
// The app's own guards, imported here (types stripped by Node) and set on the page by their source.
const html = (css) => `<!doctype html><meta charset="utf-8"><style>${css}body{margin:0;background:#000}</style>
<script src="/xterm.js"></script><script>window.__errs=[];window.addEventListener("error",e=>window.__errs.push(String(e.message)));
const guardQueue=${guardQueue.toString()};const resizeWithRoom=${resizeWithRoom.toString()};
const guardTerminal=${guardTerminal.toString()};
window.__whole={guardQueue,guardTerminal,resizeWithRoom};</script>`;
const server = createServer(async (req, res) => {
  if (req.url === "/xterm.js") { res.setHeader("content-type", "text/javascript"); res.end(await readFile(xterm)); return; }
  if (req.url === "/") { res.setHeader("content-type", "text/html"); res.end(html(await readFile(xtermCss, "utf8"))); return; }
  res.statusCode = 404; res.end();
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

const browser = await firefox();
try {
  const page = await browser.page(`http://127.0.0.1:${server.address().port}/`);
  const laws = await page.eval(async () => {
    const { guardTerminal, resizeWithRoom } = window.__whole;
    const el = document.createElement("div"); el.style.width = "3000px"; el.style.height = "3000px"; document.body.appendChild(el);
    // the rows xterm keeps for assistive technology: a row's text is its line's, up to the line's own width
    const a11yLengths = () => [...el.querySelectorAll(".xterm-rows > div")].map((row) => row.textContent.length);
    // Herdr's shape (measured 2026-12-19 on the real bridge): every row written whole, spaces included, the cursor left on row 6.
    const frame = (rows, cols) => Array.from({ length: rows }, (_, i) => `\x1b[${i + 1};1H` + "x".repeat(cols)).join("") + "\x1b[6;26H";
    const mk = () => {
      const term = new Terminal({ fontFamily: "monospace", lineHeight: 1, allowProposedApi: true, scrollback: 0 });
      term.open(el);
      term.resize(104, 20); term.resize(194, 40); term.resize(193, 40);
      return term;
    };
    const rows = (term) => { const b = term.buffer.normal; return b.length - b.baseY; };
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    const out = { plain: {}, guarded: {} };
    const resize = (term, guarded, cols, count) => { if (guarded) resizeWithRoom(term, cols, count); else term.resize(cols, count); };
    for (const guarded of [false, true]) {
      const key = guarded ? "guarded" : "plain";
      { // a narrower grid, columns only — and the columns given back
        const term = mk();
        await new Promise((done) => term.write(frame(40, 193), done)); await wait(30);
        const afterFrame = rows(term);
        resize(term, guarded, 104, 40); const narrowed = rows(term); const narrowLength = Math.max(...a11yLengths());
        resize(term, guarded, 193, 40); const restored = rows(term);
        out[key].narrowing = { afterFrame, narrowed, restored };
        // Herdr's rows are whole: xterm keeps the screen's lines at the grid's own width (the row's text never runs past it)
        out[key].narrowing.narrowLength = narrowLength;

        term.dispose();
      }
      { // the crash measured on the real bridge: a lease's fit shrinks the grid both ways at once, the pane is then
        // released and grown, and Herdr's next full frame addresses the row the buffer no longer has
        const errorsBefore = window.__errs.length;
        const term = mk();
        await new Promise((done) => term.write(frame(40, 193), done)); await wait(30);
        resize(term, guarded, 104, 9); const leased = rows(term);
        resize(term, guarded, 194, 40); resize(term, guarded, 193, 40);
        const lines = term.buffer.normal.length, grown = rows(term);
        let drew = false; term.write(frame(40, 193), () => { drew = true; }); await wait(250);
        let after = false; term.write("\x1b[1;1H", () => { after = true; }); await wait(250);
        out[key].lease = { leased, lines, grown, drew, after, errors: window.__errs.length - errorsBefore };
        term.dispose();
      }
    }
    for (const guarded of [false, true]) {
      const errorsBefore = window.__errs.length;
      const term = mk();
      const thrown = [];
      // the product's own way in (guardTerminal → `_core._writeBuffer`): the path is proven on this build
      if (guarded) guardTerminal(term, (error) => thrown.push(String(error)));
      term.parser.registerCsiHandler({ final: "^" }, () => { throw new TypeError("a frame xterm cannot draw"); });
      const callbacks = [];
      term.write("\x1b[99^", () => callbacks.push("lost"));
      term.write(frame(6, 10), () => callbacks.push("after"));
      await wait(300);
      out[guarded ? "queueGuarded" : "queuePlain"] = { callbacks, thrown, cursorRow: term.buffer.normal.cursorY, errors: window.__errs.length - errorsBefore };
      term.dispose();
    }
    return out;
  });
  const line = (name, value) => console.log(`  ${name}: ${JSON.stringify(value)}`);
  console.log(`  xterm ${version}`);
  line("plain", laws.plain); line("guarded", laws.guarded); line("queue plain", laws.queuePlain); line("queue guarded", laws.queueGuarded);
  assert.equal(version, "6.0.0", "the laws were measured on xterm 6.0.0: an upgrade re-measures them here");
  assert.deepEqual(laws.plain.narrowing, { afterFrame: 40, narrowed: 39, restored: 39, narrowLength: 104 }, "plain xterm 6.0.0: a Herdr-shaped frame loses a row on a narrower grid, the columns given back do not bring it back, and its lines are kept at the grid's own width (a row's text never runs past the columns)");
  assert.deepEqual(laws.plain.lease, { leased: 8, lines: 39, grown: 39, drew: false, after: false, errors: 1 }, "plain xterm 6.0.0: a lease's shrink leaves eight rows in nine, the grown buffer is a line short, the next full frame throws and nothing draws after it");
  assert.deepEqual(laws.guarded.narrowing, { afterFrame: 40, narrowed: 40, restored: 40, narrowLength: 104 }, "the pane's guard: every row stays on screen through a narrower grid and a wider one, the lines at the grid's own width as before");
  assert.deepEqual(laws.guarded.lease, { leased: 9, lines: 40, grown: 40, drew: true, after: true, errors: 0 }, "the pane's guard: the lease's shrink and the release keep the screen whole, and the frame draws");
  assert.deepEqual(laws.queuePlain, { callbacks: [], thrown: [], cursorRow: 0, errors: 1 }, "plain xterm 6.0.0: one exception in the parse, an uncaught error, and the write loop never runs again");
  assert.deepEqual(laws.queueGuarded, { callbacks: ["lost", "after"], thrown: ["TypeError: a frame xterm cannot draw"], cursorRow: 5, errors: 0 }, "the guard: the loss is reported once, the callbacks run, the frame after it draws");
  console.log("ok - whole-screen: xterm 6.0.0's reflow loses a row of a Herdr frame on a narrower grid and its write loop ends on one exception; the pane's guards keep the screen whole and the pane drawing");
} finally {
  await browser.close();
  server.close();
}
