// Called only by the opt-in Linux publisher E2E test. Both Herdr servers,
// the room, the SSH key and the saved machine are owned by that test run.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Chrome } from "./f3-browser.mjs";
import { fixtureFrontend, fixtureHerdr, scope, until } from "./fixture-runtime.mjs";

export async function checkNativeTuiBrowser({ clientEnv, grant, id, readPane, paneGeometry, ovis }) {
  const run = scope(60_000);
  const profile = join(run.root, "chrome");
  mkdirSync(profile, { mode: 0o700 });
  const endpoint = `/api/herdgate/machine-catalog/${id}/tui`;
  let phase = "boot";
  try {
    const local = await fixtureHerdr(run, { name: "browserlocal" });
    // Route catalog discovery and SSH through the test-owned saved profile and
    // SSH wrapper. Ovis's local socket stays the separate browserlocal fixture.
    const service = await fixtureFrontend(run, { ...local, env: {
      ...local.env, PATH: clientEnv.PATH, HOME: clientEnv.HOME,
      XDG_CONFIG_HOME: clientEnv.XDG_CONFIG_HOME, XDG_STATE_HOME: clientEnv.XDG_STATE_HOME,
    } }, "drive", { ovis, localLogin: true, remoteRead: grant, remoteDrive: grant });
    const chrome = new Chrome(run, profile);
    const tab = await chrome.target();
    const status = text => chrome.eval(tab, (text) => document.querySelector(".saved-tui-status")?.textContent === text, text);
    const painted = text => chrome.eval(tab, (text) => document.querySelector(".saved-tui .xterm-rows")?.textContent.includes(text) === true, text);
    const requests = () => chrome.facts(tab).sockets.filter(({ url }) => new URL(url).pathname === endpoint).length;
    const closed = () => chrome.events.filter(event => event.sessionId === tab && event.method === "Network.webSocketClosed" &&
      chrome.events.some(open => open.sessionId === tab && open.method === "Network.webSocketCreated" &&
        open.params.requestId === event.params.requestId && new URL(open.params.url).pathname === endpoint)).length;
    const click = async selector => {
      await until(run, () => chrome.eval(tab, (selector) => {
        const button = document.querySelector(selector);
        if (!button) return false;
        button.scrollIntoView({ block: "nearest" });
        const { x, y, width, height } = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(x + width / 2, y + Math.min(height / 2, 36)));
      }, selector));
      assert.ok(await chrome.click(tab, selector));
    };
    const typeLine = async (line) => {
      await chrome.send("Input.insertText", { text: line }, tab);
      for (const type of ["keyDown", "keyUp"]) await chrome.send("Input.dispatchKeyEvent", { type, code: "Enter", key: "Enter",
        windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) }, tab);
    };
    await chrome.send("Page.navigate", { url: service.origin }, tab);
    phase = "login";
    await until(run, () => chrome.eval(tab, () => !!document.querySelector("form input[name=code]")));
    await chrome.eval(tab, (code) => {
      const field = document.querySelector("form input[name=code]");
      field.value = code;
      field.form.requestSubmit();
    }, await service.issueLoginCode());
    for (const [index, width] of [390, 1440].entries()) {
      const narrow = width === 390;
      const marker = narrow ? "narrow" : "desktop";
      phase = `${marker}:open`;
      await chrome.send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false }, tab);
      if (narrow) {
        await until(run, () => chrome.eval(tab, () => !!document.querySelector("#drawer-toggle")));
        if (!await chrome.eval(tab, () => document.querySelector("#drawer-toggle").getAttribute("aria-expanded") === "true")) await click("#drawer-toggle");
      }
      const expanded = () => chrome.eval(tab, () => document.querySelector(".saved-tree-toggle")?.getAttribute("aria-expanded"));
      await until(run, expanded);
      if (await expanded() === "false") await click(".saved-tree-toggle");
      assert.equal(requests(), index, "the tree must not attach a TUI");
      await click(".saved-tui-open");
      phase = `${marker}:ready`;
      await until(run, () => status("Controlling the existing Herdr session"), 17_000);
      await until(run, () => painted(index ? "web-narrow" : "host-pane-preexisting"));
      assert.equal(requests(), index + 1);
      assert.ok(await chrome.eval(tab, () => {
        const dialog = document.querySelector(".saved-tui");
        const box = dialog.getBoundingClientRect();
        return dialog.matches(":modal") && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight &&
          dialog.contains(document.activeElement) && document.activeElement.matches(".xterm-helper-textarea");
      }));
      phase = `${marker}:input:remote`;
      await typeLine(`printf 'web-%s\\n' ${marker}`);
      await until(run, async () => (await readPane()).includes(`web-${marker}`));
      phase = `${marker}:input:paint`;
      await until(run, () => painted(`web-${marker}`));
      if (!narrow) {
        phase = "desktop:resize";
        const before = await paneGeometry();
        assert.ok(before.viewport_rows > 20);
        await chrome.send("Emulation.setDeviceMetricsOverride", { width, height: 620, deviceScaleFactor: 1, mobile: false }, tab);
        await until(run, async () => {
          const { viewport_rows } = await paneGeometry();
          return viewport_rows > 10 && viewport_rows <= before.viewport_rows - 5;
        });
        phase = "desktop:wheel";
        await typeLine("seq 1 150");
        await until(run, async () => (await paneGeometry()).max_offset_from_bottom > 80);
        const point = await chrome.eval(tab, () => {
          const { x, y, width, height } = document.querySelector(".saved-tui .xterm-screen").getBoundingClientRect();
          return { x: x + width / 2, y: y + height / 2 };
        });
        await chrome.send("Input.dispatchMouseEvent", { ...point, type: "mouseWheel", deltaX: 0, deltaY: -480 }, tab);
        await until(run, async () => (await paneGeometry()).offset_from_bottom > 0);
        await chrome.send("Input.dispatchMouseEvent", { ...point, type: "mouseWheel", deltaX: 0, deltaY: 480 }, tab);
        await until(run, async () => (await paneGeometry()).offset_from_bottom === 0);
      }
      phase = `${marker}:close`;
      await click(".saved-tui header button");
      await until(run, () => closed() === index + 1);
      assert.ok(await chrome.eval(tab, () => !document.querySelector(".saved-tui")));
      await delay(2_100); // Allow the documented server start cooldown before an explicit reopen.
      assert.equal(requests(), index + 1, "closing must not reconnect");
    }
  } catch (error) {
    // Never propagate DevTools payloads or login data into the test report.
    throw new Error(`Native TUI browser check failed at ${phase} (${error?.name ?? "Error"})`);
  } finally {
    assert.ok(await run.close(), "browser fixture cleanup");
  }
}
