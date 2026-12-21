// §14.O.3 — the pairings a machine remembers: the file behind the loopback bridge and the operator window.
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { DEVICE_STORE_MAX, deviceStoreFile, fileDeviceStore, validEntry, viewStateDir } from "../server/device-store.ts";

const PREFIX = "herdview.cloud.device.v1:";
const GATE = "wss://gate.example.test/v1/device/ws";
/** The entry `CloudDevice.remember` writes for a device of `GATE`, and the key it is stored under. */
const entry = (id: string, extra: Record<string, unknown> = {}): [string, string] => {
  const value = { gate: GATE, id, roomId: "r_room0001", name: "Herdview browser", roomName: "Laptop", scope: "act", secret: `s3cret-${id}`, ...extra };
  return [`${PREFIX}${encodeURIComponent(GATE)}:${encodeURIComponent(id)}`, JSON.stringify(value)];
};

const posix = process.platform !== "win32";
function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "hv-devices-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const withEnv = (t: TestContext, values: Record<string, string | undefined>): void => {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
};

test("the store lives where v1's `herdgate view` kept its state: the same rules, on every platform", async (t) => {
  // The rules were v1's `statePaths` (src/host/view.mjs) until 2026-12-20; this module holds them alone now, so
  // the pairings a machine already remembered stay where every bridge finds them. Read from the real environment,
  // then with the parameters, on every rule an environment variable decides.
  withEnv(t, { HERDGATE_VIEW_STATE: undefined, XDG_STATE_HOME: undefined });
  delete process.env.HERDGATE_VIEW_STATE;
  delete process.env.XDG_STATE_HOME;
  const platformDefault = process.platform === "linux" ? join(homedir(), ".local", "state")
    : process.platform === "darwin" ? join(homedir(), "Library", "Application Support")
    : join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"));
  assert.equal(viewStateDir(), join(platformDefault, "herdgate", "view"));
  process.env.XDG_STATE_HOME = "/xdg/state";
  assert.equal(viewStateDir(), join("/xdg/state", "herdgate", "view"));
  process.env.HERDGATE_VIEW_STATE = "/elsewhere/view";
  assert.equal(viewStateDir(), "/elsewhere/view");
  const home = "/home/someone";
  assert.equal(viewStateDir({ XDG_STATE_HOME: "/xdg/state" }, "linux", home), "/xdg/state/herdgate/view");
  assert.equal(viewStateDir({}, "linux", home), join(home, ".local", "state", "herdgate", "view"));
  assert.equal(viewStateDir({}, "darwin", home), join(home, "Library", "Application Support", "herdgate", "view"));
  // Windows rules, resolved with this host's path semantics (the real ones differ only in separators).
  assert.equal(viewStateDir({ LOCALAPPDATA: "/Users/x/AppData/Local" }, "win32", home), join("/Users/x/AppData/Local", "herdgate", "view"));
  assert.equal(viewStateDir({}, "win32", home), join(home, "AppData", "Local", "herdgate", "view"));
  assert.equal(deviceStoreFile("/state/view"), join("/state/view", "devices.json"));
});

test("an entry is taken only as the browser writes it: the record's shape, and the key its own identity", () => {
  const [key, value] = entry("d_abc123");
  assert.equal(validEntry(key, value), true, "as CloudDevice.remember writes it");
  assert.equal(validEntry(key, value.replace('"act"', '"read"')), true, "either scope");
  assert.equal(validEntry(key, value.replace(",\"roomName\":\"Laptop\"", "")), true, "roomName is optional (an older entry)");
  assert.equal(validEntry(`${PREFIX}${encodeURIComponent(GATE)}:d_other`, value), false, "stored under another device's key");
  assert.equal(validEntry(`${PREFIX}${encodeURIComponent("wss://other.example.test/v1/device/ws")}:d_abc123`, value), false, "or another Gate's");
  assert.equal(validEntry(key, "{not json"), false, "not JSON");
  assert.equal(validEntry(key, JSON.stringify({ ...JSON.parse(value), secret: "" })), false, "no secret");
  assert.equal(validEntry(key, JSON.stringify({ ...JSON.parse(value), scope: "owner" })), false, "an unknown scope");
  assert.equal(validEntry(key, JSON.stringify({ ...JSON.parse(value), gate: "https://gate.example.test/v1/device/ws" })), false, "the Gate is a socket");
  assert.equal(validEntry(key, JSON.stringify({ ...JSON.parse(value), name: "bad\nname" })), false, "control characters");
  assert.equal(validEntry(key, JSON.stringify({ ...JSON.parse(value), roomId: undefined })), false, "a missing field");
  assert.equal(validEntry("herdview.prefs.v1:lang", value), false, "another kind of key");
  assert.equal(validEntry(key, "x".repeat(4097)), false, "too long");
  assert.equal(validEntry("k".repeat(601), value), false, "a key too long");
});

test("the file is private, atomic and bounded: what is stored is what comes back, in order, and nothing else is left behind", (t) => {
  const dir = join(tempDir(t), "state", "view");
  const file = deviceStoreFile(dir);
  const lines: string[] = [];
  const store = fileDeviceStore(file, (line) => lines.push(line));
  assert.equal(store.file, file);
  assert.deepEqual(store.entries(), [], "nothing yet, and no file either");
  assert.equal(statSync(file, { throwIfNoEntry: false }), undefined, "reading never creates the file");

  assert.equal(store.put(...entry("d_first001")), "stored");
  assert.equal(store.put(...entry("d_second02", { scope: "read" })), "stored");
  const back = store.entries();
  assert.equal(back.length, 2);
  assert.equal(back[0][1], entry("d_first001")[1], "first remembered first");
  assert.equal(JSON.parse(readFileSync(file, "utf8")).version, 1);
  if (posix) {
    assert.equal(statSync(file).mode & 0o777, 0o600, "the file is owner-only");
    assert.equal(statSync(dir).mode & 0o777, 0o700, "so is the directory it made");
  }
  assert.deepEqual(readdirSync(dir), ["devices.json"], "no temporary file is left behind");

  assert.equal(store.put(...entry("d_first001", { name: "Renamed" })), "stored", "a change replaces the entry in place");
  assert.equal(store.entries().length, 2);
  assert.equal(JSON.parse(store.entries()[0][1]).name, "Renamed");
  assert.equal(store.put("herdview.prefs.v1:lang", "en"), "invalid");
  assert.equal(store.put(...entry("d_bad")), "stored");
  assert.equal(store.remove("herdview.cloud.device.v1:none"), true, "a key that was never stored is gone");
  assert.equal(store.remove(store.entries()[1][0]), true);
  assert.equal(store.entries().length, 2, "the first and the renamed one remain");
});

test("the bounds hold: at most 64 devices, a full store refuses a new one and still takes a change", (t) => {
  const store = fileDeviceStore(deviceStoreFile(tempDir(t)));
  for (let i = 0; i < DEVICE_STORE_MAX; i++) assert.equal(store.put(...entry(`d_${String(i).padStart(6, "0")}`)), "stored");
  assert.equal(store.put(...entry("d_overflw")), "full");
  assert.equal(store.put(...entry("d_000000", { name: "Again" })), "stored", "a change to a stored device is not a new one");
  assert.equal(store.entries().length, DEVICE_STORE_MAX);
  assert.equal(store.remove(store.entries()[0][0]), true);
  assert.equal(store.put(...entry("d_overflw")), "stored", "a place freed is a place gained");
});

test("two servers of one machine share one file: each sees the other's change, and a malformed entry is skipped, not served", (t) => {
  const file = deviceStoreFile(tempDir(t));
  const view = fileDeviceStore(file);
  const operator = fileDeviceStore(file);
  assert.equal(view.put(...entry("d_fromview")), "stored");
  assert.equal(operator.entries().length, 1, "the operator reads what the view wrote");
  assert.equal(operator.remove(entry("d_fromview")[0]), true);
  assert.equal(view.entries().length, 0, "and the other way round");
  writeFileSync(file, JSON.stringify({ version: 1, devices: { [entry("d_ok000001")[0]]: entry("d_ok000001")[1], [entry("d_wrongkey")[0]]: entry("d_other002")[1], junk: 12 } }, null, 2));
  const lines: string[] = [];
  const reader = fileDeviceStore(file, (line) => lines.push(line));
  assert.deepEqual(reader.entries().map(([key]) => key), [entry("d_ok000001")[0]], "only the well-formed entry");
  assert.equal(lines.length, 2, "each skipped entry is one line in the log, never its content");
  assert.equal(lines.some((line) => line.includes("s3cret")), false, "no secret in a log line");
});

test("a damaged or too-open file is replaced by the next change, never by a read", (t) => {
  const dir = tempDir(t);
  const file = deviceStoreFile(dir);
  writeFileSync(file, "{not json at all", { mode: 0o600 }); // owner-only from the start: the umask must not speak first
  const lines: string[] = [];
  const store = fileDeviceStore(file, (line) => lines.push(line));
  assert.deepEqual(store.entries(), []);
  assert.match(lines[0], /not JSON/);
  assert.equal(readFileSync(file, "utf8"), "{not json at all", "a read leaves the file alone");
  assert.equal(store.put(...entry("d_new00001")), "stored");
  assert.equal(store.entries().length, 1, "the change replaced it");
  if (posix) {
    chmodSync(file, 0o644);
    const warned: string[] = [];
    const reopened = fileDeviceStore(file, (line) => warned.push(line));
    assert.equal(warned.some((line) => /readable by others/.test(line)), true, "the too-open file is named at start");
    assert.equal(reopened.put(...entry("d_new00002")), "stored");
    assert.equal(statSync(file).mode & 0o777, 0o600, "and rewritten owner-only");
  }
});

test("a store that cannot be written says so: a read-only directory fails the change and keeps what was there", (t) => {
  const base = mkdtempSync(join(tmpdir(), "hv-devices-"));
  const dir = join(base, "ro");
  mkdirSync(dir);
  t.after(() => chmodSync(dir, 0o700)); // before the removal below, which needs the directory writable again
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const file = deviceStoreFile(dir);
  writeFileSync(file, JSON.stringify({ version: 1, devices: { [entry("d_kept0001")[0]]: entry("d_kept0001")[1] } }), { mode: 0o600 });
  if (!posix) return; // the mode bits are the whole test
  chmodSync(dir, 0o500);
  const lines: string[] = [];
  const store = fileDeviceStore(file, (line) => lines.push(line));
  assert.equal(store.put(...entry("d_refused")), "failed");
  assert.equal(store.remove(entry("d_kept0001")[0]), false, "the entry is still there");
  assert.equal(store.entries().length, 1, "and still read");
  assert.match(lines[0], /cannot write/);
  assert.equal(lines[0].includes("s3cret"), false, "the log names the file, not the secret");
});
