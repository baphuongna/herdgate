// Probe of spec 2026-12-05-herdview-ux-completion-sdd.md — screenshots of the live public Herdview (operator window)
// for the UI/UX research brief (05/12/2026). Kept exactly as run; paths under /tmp are the ones it used.
// Read-only: login, switch views, open the New… dialog then cancel it. Nothing is typed into any pane.
//   node /tmp/hv-res/ux-shots.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { firefox, SETTINGS_DOOR, openSettings } from "/home/bom/source/herdgate/herdview/test/ui/firefox.mjs";

const ORIGIN = "https://herdview.phuongnb.io.vn";
const OUT = "/tmp/hv-res/ux-shots";
mkdirSync(OUT, { recursive: true });
const password = readFileSync(join(homedir(), ".config/herdview-operator/password"), "utf8").trim();
const t0 = performance.now();
const log = (...a) => console.log(((performance.now() - t0) / 1000).toFixed(1).padStart(5) + "s", ...a);
let browser = null;

// Terminal pane bodies are recorded so the copies given to a research worker can be masked: the live
// panes are the owner's work, and scrollback can hold anything.
const SEL = '.hv-term-body, .xterm, .xterm-screen, pre, [data-testid="pane-preview"]';
async function shot(p, file) {
  const boxes = await p.eval((sel) => [...document.querySelectorAll(sel)].map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cls: el.className.toString().slice(0, 40) }; }).filter((b) => b.w > 40 && b.h > 40), SEL);
  writeFileSync(join(OUT, file + ".boxes.json"), JSON.stringify(boxes));
  writeFileSync(join(OUT, file + ".png"), await p.screenshot());
  return boxes.length;
}
try {
  browser = await firefox();
  for (const [name, size, dpr, views] of [
    ["desktop", { width: 1440, height: 900 }, 1, process.env.SKIP_DESKTOP ? [] : ["Workbench", "Machines", "Agents", "Insights", "Catalog"]],
    ["phone", { width: 390, height: 844 }, 2, ["Workbench", "Machines", "Agents", "Insights"]],
  ]) {
    const p = await browser.page(ORIGIN + "/", size, { dpr });
    const login = 'form[action="/__operator/login"]';
    await p.until((sel) => !!document.querySelector(sel) || !!document.querySelector('button[aria-label="Herdview menu"]'), "login gate or app", 20000, login);
    if (await p.eval((sel) => !!document.querySelector(sel), login)) {
      await p.eval((sel, pw) => { document.querySelector('input[name=password]').value = pw; }, login, password);
      await p.click(login + ' button[type=submit]');
    }
    await p.until(() => !!document.querySelector('button[aria-label="Herdview menu"]'), "app after login", 30000);
    await p.until(() => !document.querySelector('[role="status"][aria-busy="true"]'), "settled", 8000).catch(() => {});
    await new Promise((r) => setTimeout(r, 1500));
    for (const view of views) {
      try {
        if (name === "phone") {
          // Phone: views switch through the … menu; the current view is not listed, so Workbench (the
          // landing view) is captured as is.
          if (view !== "Workbench") {
            await p.key("\uE00C").catch(() => {});
            await p.click('button[aria-label="Herdview menu"]');
            await p.until((text) => [...document.querySelectorAll('[role="menuitem"]')].some((el) => el.getClientRects().length && el.innerText.trim() === text), "menu item", 4000, view);
            await p.textClick(view, '[role="menuitem"]');
          }
        } else await p.textClick(view, '[role="radio"]');
        await new Promise((r) => setTimeout(r, 1800));
        const n = await shot(p, `${name}-${view.toLowerCase()}`);
        log(name, view, "ok", `term boxes: ${n}`);
      } catch (e) { log(name, view, "FAILED", String(e.message).slice(0, 120)); }
    }
    if (name === "desktop" && !process.env.SKIP_DESKTOP) {
      try {
        await p.textClick("Workbench", '[role="radio"]');
        await new Promise((r) => setTimeout(r, 1200));
        await openSettings(p, { compact: false });
        await new Promise((r) => setTimeout(r, 1500));
        await shot(p, `${name}-settings`);
        log(name, "settings ok");
        await p.key("\uE00C");
        await new Promise((r) => setTimeout(r, 800));
      } catch (e) { log(name, "settings FAILED", String(e.message).slice(0, 120)); }
      try {
        await p.click('button[aria-label="Herdview menu"]');
        await p.until(() => [...document.querySelectorAll('[role="menuitem"]')].some((item) => item.innerText.trim() === "New terminal or workspace…" && item.getClientRects().length > 0), "menu item", 4000);
        await p.textClick("New terminal or workspace…", '[role="menuitem"]');
        const btn = true;
        if (btn) {
          await new Promise((r) => setTimeout(r, 1500));
          await shot(p, `${name}-new-dialog`);
          await p.key("\uE00C"); await p.key("\uE00C");
          log(name, "new dialog ok");
        } else log(name, "new dialog: button not found");
      } catch (e) { log(name, "new dialog FAILED", String(e.message).slice(0, 120)); }
    }
    // Plain-language summary of what the page shows, for the brief.
    const summary = await p.eval(() => ({
      title: document.title,
      radios: [...document.querySelectorAll('[role="radio"]')].map((r) => r.innerText.replace(/\s+/g, " ").trim()).filter(Boolean),
      mainChars: (document.querySelector("main")?.innerText ?? "").length,
    }));
    log(name, "summary", JSON.stringify(summary));
  }
} finally {
  try { await browser?.close(); } catch {}
}
