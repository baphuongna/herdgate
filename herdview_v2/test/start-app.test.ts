// D28: `startApp({ fixture })` — Next in production mode behind createBridge (D9) — serves `/` and accepts `/ws`.
// Needs ticket 02's `server/bridge.ts` (+ `adapter/`) and a `next build`; until both exist the test says so instead of failing.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { startApp } from "./helpers.ts";

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const missing = !existsSync(here("../server/bridge.ts")) ? "server/bridge.ts (ticket 02) is not here yet"
  : !existsSync(here("../.next/BUILD_ID")) ? "no production build: run `npm run build`" : false;

test("startApp serves / and accepts a WebSocket on /ws", { skip: missing }, async () => {
  const app = await startApp({ fixture: "fake" });
  try {
    const response = await fetch(`${app.url}/`);
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<html/);
    const { default: WebSocket } = await import("ws");
    const socket = new WebSocket(`ws://127.0.0.1:${app.port}/ws`);
    await new Promise<void>((resolve, reject) => {
      socket.once("open", () => resolve());
      socket.once("error", reject);
    });
    socket.close();
  } finally {
    await app.close();
  }
});
