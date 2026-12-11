/*
 * Production wiring of the fleet (`hosts.ts`): where a paired host's transport comes from. This is
 * the one place a saved device's secret is loaded — at connect time, for one host — and it never
 * leaves `cloudOpener`. `hosts.ts` itself stays free of credentials and transports so node:test can
 * run the registry with fakes.
 */
import { hosts, type HostSession } from "./hosts.ts";
import { type CloudDevice } from "./cloudCredentials.ts";
import { credentialStorage } from "./credential-sync.ts";
import { savedDevice, savedHosts } from "./cloudHosts.ts";
import { cloudOpener } from "./cloudTransport.ts";
import type { CredentialStorage } from "./cloudCredentials.ts";
import { defaultUrl, readSavedBridgeUrl } from "./bridge-url.ts";

/** Open a paired host with its saved device; `false` when the device was forgotten in the meantime. */
export function openSavedHost(host: HostSession): boolean {
  const identity = host.identity;
  if (!identity) return false;
  const store = credentialStorage();
  const device = savedDevice(identity.gate, identity.deviceId, store);
  if (!device) return false;
  // Opened by the fleet on its own (boot, a sync, a retry): a device the Gate definitively rejects
  // is closed and left alone for this page — its record stays, so the roster still shows the host
  // and its owner decides between Forget and pairing again. Forgetting is for an explicit open.
  // (The opener keeps the device: every reconnect authenticates with it again.)
  host.connect(device.gate, null, cloudOpener(device, { onInvalidated: () => hosts.pause(host.id) }));
  return true;
}

/**
 * Forget a device everywhere at once: its saved record, and its host in the fleet (this tab's, and
 * every other tab's through the storage event). Also what a revoked device's line does.
 */
export function forgetDevice(device: CloudDevice, storage: CredentialStorage | null = credentialStorage()): boolean {
  const removed = device.forget(storage);
  syncFleet();
  return removed;
}

/** A device remembered while pairing joins the saved list the fleet is kept in step with. */
export function rememberDevice(device: CloudDevice, storage: CredentialStorage | null = credentialStorage()): boolean {
  const kept = device.remember(storage);
  if (kept) syncFleet();
  return kept;
}

/**
 * The Gateway build (the static export, `next.config.ts`): the Gateway serves no `/ws`, so the page's own origin has
 * no local bridge to dial. Inlined at build time; the v2 server build leaves it empty.
 */
export const GATEWAY_BUILD = process.env.NEXT_PUBLIC_HV_GATEWAY === "1";

/**
 * Local bridge address to dial at boot: a remembered hand-set address wins; otherwise the Gateway
 * build stays idle (`null`) and the server build dials its own origin (`fallback`).
 */
export function bootLocalUrl(options: { gateway?: boolean; saved?: string | null; fallback?: string } = {}): string | null {
  const saved = options.saved === undefined ? readSavedBridgeUrl() : options.saved;
  if (saved) return saved;
  return (options.gateway ?? GATEWAY_BUILD) ? null : (options.fallback ?? defaultUrl());
}

/**
 * Boot: the local bridge and every saved host, all connected at once (see `Hosts.start`). On the Gateway the local
 * host stays idle until the user gives a bridge address in the connection dialog's Local Bridge form; once given,
 * that address is remembered across reloads.
 */
export function bootFleet(options: { offline?: boolean } = {}): void {
  hosts.start({ localUrl: bootLocalUrl(), saved: savedHosts(credentialStorage()), openCloud: openSavedHost, ...(options.offline ? { offline: true } : {}) });
}

/** Keep the fleet in step with the saved devices (another tab, Forget, a new pairing). */
export function syncFleet(): void {
  hosts.syncSaved(savedHosts(credentialStorage()));
}
