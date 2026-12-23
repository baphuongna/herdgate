// The two fingerprints `herdgate status` prints (gate-identity 02): this machine's E2E host key — what a
// device's PWA shows and asks the owner to confirm on the first handshake — and the gate's SSH host key as
// the gate told this machine — what every ssh client is asked to pin on its first connection.
//
// The publisher writes the card at every hello the gate answers it (plugin/server/index.mjs,
// `identity.json` in its state dir); this file only reads and formats it. Both lines are hashes of public
// keys, so nothing here is secret — and nothing reaches the terminal in a shape other than that one: a
// card that is torn, forged or from an older gate yields a blank, never a wrong line.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** `ssh-keygen -l`'s shape: SHA-256 of the public key, base64 without padding. */
const FINGERPRINT = /^SHA256:[A-Za-z0-9+/]{43}$/;
const NOT_YET = '(not yet — the publisher has not been answered by a gate)';
const UNKNOWN = '(unknown — nothing of the expected shape is on record)';
const UNSAID = '(this gate did not say)';

/** The card as the publisher wrote it, or null when there is none worth printing. */
export function readIdentityCard(stateDir) {
  let raw;
  try { raw = JSON.parse(readFileSync(join(stateDir, 'identity.json'), 'utf8')); } catch { return null; }
  if (!raw || typeof raw !== 'object') return null;
  const text = (v) => (typeof v === 'string' ? v : '');
  return {
    url: text(raw.url),
    roomId: text(raw.roomId).slice(0, 64),
    e2eFp: FINGERPRINT.test(raw.e2eFp) ? raw.e2eFp : null,
    sshHostKeyFp: FINGERPRINT.test(raw.sshHostKeyFp) ? raw.sshHostKeyFp : null,
    at: Number.isFinite(Date.parse(text(raw.at))) ? raw.at : '',
  };
}

/** The lines, in the order an owner reads them: this machine first, then the gate it talks to. */
export function formatIdentityCard(card) {
  if (!card) return [`E2E host key:      ${NOT_YET}`, `Gate SSH host key: ${NOT_YET}`];
  const toldBy = card.url
    ? `  (said by ${card.url}${card.roomId ? `, room ${card.roomId}` : ''}${card.at ? `, at ${card.at}` : ''})`
    : '';
  return [
    `E2E host key:      ${card.e2eFp ?? UNKNOWN}  — what a device's PWA shows and asks you to confirm for this machine`,
    `Gate SSH host key: ${card.sshHostKeyFp ?? UNSAID}  — what ssh is asked to pin${toldBy}`,
  ];
}
