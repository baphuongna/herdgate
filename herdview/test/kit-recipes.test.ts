/*
 * Kit recipe render checks (S2d): the new StatCard and Stepper recipes render the shape the
 * blueprint pins — one number + one 11 px label + exactly one action button; three steps with
 * `aria-current="step"` on the active one and a progressbar that fills to it. Rendering happens
 * through Vite's SSR loader because the kit files import vendor components and `@/` aliases that
 * plain Node cannot resolve (the same reason no other unit test renders a component).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer, type ViteDevServer } from "vite";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
let server: ViteDevServer | null = null;
const load = async (path: string) => {
  // A minimal inline config (not the app's vite.config.ts): only the aliases the kit files need,
  // so react and react-dom stay externalized for Node instead of being inlined by the runner.
  server ??= await createServer({
    configFile: false,
    root,
    logLevel: "error",
    server: { middlewareMode: true },
    resolve: {
      alias: [
        { find: /^@confluence\//, replacement: `${root}vendor/confluence/code/` },
        { find: /^@\//, replacement: `${root}src/` },
      ],
    },
  });
  return server.ssrLoadModule(path);
};

test("StatCard renders one number, one label and exactly one action button", async () => {
  const { StatCard } = await load("/src/components/kit/StatCard.tsx");
  const html = renderToStaticMarkup(createElement(StatCard, {
    value: 3,
    label: "Saved",
    action: { label: "Pair a device", onSelect: () => {} },
    testId: "stat",
  }));
  assert.match(html, /data-testid="stat"/, "the test id lands on the card");
  assert.match(html, />3</, "the value is plain text, not a button");
  assert.match(html, /Saved/, "the label is drawn");
  assert.equal((html.match(/<button/g) ?? []).length, 1, "the card carries exactly one action");
  assert.match(html, /Pair a device/, "the action is named");
  assert.doesNotMatch(html, /data-interactive/, "the card itself is never a click target");
  const bare = renderToStaticMarkup(createElement(StatCard, { value: 0, label: "Saved" }));
  assert.equal((bare.match(/<button/g) ?? []).length, 0, "an actionless card has no button");
});

test("Stepper marks one active step and fills the progress bar to it", async () => {
  const { Stepper } = await load("/src/components/kit/Stepper.tsx");
  const html = renderToStaticMarkup(createElement(Stepper, {
    steps: [
      { label: "Paste code", state: "done" },
      { label: "Approve on the device", state: "active" },
      { label: "Done", state: "todo" },
    ],
    label: "Pair a device",
    testId: "steps",
  }));
  assert.equal((html.match(/aria-current="step"/g) ?? []).length, 1, "exactly one step is current");
  assert.match(html, /data-state="done"[^>]*>.*?\u2713/s, "a done step shows its check glyph");
  assert.match(html, /role="progressbar"/, "the flow tracks progress");
  assert.match(html, /aria-valuenow="50"/, "half way to the second of three steps");
  assert.match(html, /aria-valuemax="100"/, "on a 0–100 scale");
  assert.match(html, /inline-size:50%/, "the bar itself is half full");
  const htmlDone = renderToStaticMarkup(createElement(Stepper, {
    steps: [
      { label: "Paste code", state: "done" },
      { label: "Approve on the device", state: "done" },
      { label: "Done", state: "active" },
    ],
  }));
  assert.match(htmlDone, /aria-valuenow="100"/, "the last step fills the bar");
  assert.equal((htmlDone.match(/aria-current="step"/g) ?? []).length, 1, "still exactly one current step");
});

test.after(() => server?.close());
