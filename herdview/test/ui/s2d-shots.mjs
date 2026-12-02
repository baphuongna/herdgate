// Throwaway capture: before/after shots of the Machines view (desktop 1440 and phone 390, coarse).
// Mirrors s6-machines-firefox.mjs's fixture setup; not part of the checked suites.
import { once } from "node:events";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import { HerdviewCore } from "../../adapter/core.ts";
import { createBridge } from "../../server/bridge.ts";
import { createCloudPairing } from "../../src/lib/client/cloudPairing.ts";
import { firefox } from "./firefox.mjs";
import { localCloud } from "../fixtures/cloud-local.ts";
import { until } from "../helpers.ts";

const dir = process.argv[3] ?? "before";
const cloud = await localCloud();
const bridge = createBridge({ core: new HerdviewCore({ backends: [] }), dist: resolve(process.argv[2]),
  vendor: fileURLToPath(new URL("../../vendor", import.meta.url)), scope: "read", token: null, loopback: true });
let browser;
try {
  await cloud.startHost(false);
  await once(bridge.server.listen(0, "127.0.0.1"), "listening");
  browser = await firefox();
  const url = `http://127.0.0.1:${bridge.server.address().port}/?offline`;
  const out = `/tmp/S2d-machines/shots`;
  mkdirSync(out, { recursive: true });
  const machines = 'section[aria-label="Machines"]';
  // Pair one saved host through the real fixture Gate, then keep a second unconnected host.
  const seed = async (page) => {
    let state;
    const flow = createCloudPairing(cloud.endpoint, (next) => { state = next; });
    try {
      cloud.loadOwner(flow);
      await until(() => state?.stage === "choose" || state?.stage === "error");
      flow.pair(cloud.roomId, "Herdview browser", "read");
      await until(() => state?.stage === "paired" || state?.stage === "error");
      const device = flow.takeDevice();
      const grant = [];
      try {
        device.remember({ setItem: (key, value) => grant.push([key, value]) });
        await page.eval((entries) => {
          for (const [key, value] of entries) localStorage.setItem(key, value);
        }, grant);
      } finally {
        device.discard();
        grant.length = 0;
      }
    } finally {
      flow.close();
    }
    await page.eval((gate) => {
      const device = { gate, id: "d_second", roomId: "r_second", name: "Spare PC", scope: "read", secret: "second-not-used" };
      localStorage.setItem(`herdview.cloud.device.v1:${encodeURIComponent(gate)}:d_second`, JSON.stringify(device));
    }, cloud.endpoint);
  };
  const openMachines = async (p) => {
    const desktop = await p.eval(() => !!document.querySelector('button[aria-label="Open command palette"]'));
    if (desktop) {
      await p.click('button[aria-label="Open command palette"]');
    } else {
      await p.click('button[aria-label="Herdview menu"]');
      await p.textClick("Command palette…", '[role="menuitem"]');
    }
    await p.until(() => !!document.querySelector('dialog[open] input[role="combobox"]'), "palette open", 8000);
    await p.eval(() => [...document.querySelectorAll('dialog[open] [role="option"]')]
      .find((row) => /Machines/.test(row.innerText))?.click());
    await p.until((sel) => !!document.querySelector(sel), "machines view", 6000, machines);
    await p.until(() => !document.querySelector("dialog[open]"), "palette closed", 4000);
  };
  const p = await browser.page(url);
  await p.until(() => !!document.querySelector("main"), "workbench loaded");
  writeFileSync(`${out}/${dir}-desktop-workbench.png`, await p.screenshot());
  // Seed the same saved hosts the s6 suite ends with, so the roster has rows to draw.
  await seed(p);
  await openMachines(p);
  writeFileSync(`${out}/${dir}-desktop-machines.png`, await p.screenshot());
  // The pairing stepper at step 2 (rooms loaded, approval pending), on the 560 dialog.
  if (dir === "after") {
    await p.textClick("Pair a device", `${machines} button`);
    await p.until(() => !!document.querySelector('dialog[open]'), "pairing dialog open", 6000);
    const set = (name, value) => p.eval((name, value) => {
      const label = [...document.querySelectorAll("dialog[open] label")].find((el) => el.textContent.includes(name));
      const input = label?.querySelector("input") ?? document.getElementById(label?.htmlFor ?? "");
      if (!input) throw new Error(`Input not found: ${name}`);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, name, value);
    await set("Cloud Gate", cloud.endpoint);
    let filled;
    cloud.loadOwner({ start(token) { filled = set("Gate account token", token); } });
    await filled;
    await p.textClick("Load hosts to pair", "dialog[open] button");
    await p.until(() => [...document.querySelectorAll("dialog[open] option")].some((e) => e.textContent.includes("Synthetic TUI")), "rooms", 8000);
    writeFileSync(`${out}/${dir}-stepper-step2.png`, await p.screenshot());
    await p.textClick("Close", "dialog[open] button");
    await p.until(() => !document.querySelector("dialog[open]"), "dialog closed", 4000);
  }
  const phone = await browser.page(url, { width: 390, height: 740 });
  await phone.until(() => !!document.querySelector("main"), "phone loaded");
  await phone.eval(() => { document.documentElement.dataset.touch = "1"; });
  await seed(phone);
  await openMachines(phone);
  writeFileSync(`${out}/${dir}-phone-machines.png`, await phone.screenshot());
  console.log(`shots written to ${out}/${dir}-*`);
} finally {
  await browser?.close();
  bridge.close();
  await cloud.close();
}
