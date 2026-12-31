// Keep the entry and diagnostics loadable even on the system Node a desktop
// terminal can find before the user's Node version manager has run.
// The floor is the first Node whose `node:sqlite` needs no flag (22.13); `node:fs` globSync needs 22.0.
// Newer 22.x lines (22.14, 22.20, …) all pass: the 22.20 floor the 0.25.0 refactor copied from the
// skills dependency refused working Nodes.
export function supportsNode(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  return major > 22 || (major === 22 && minor >= 13);
}

export function runtimeHint() {
  return `Herdgate needs Node 22.13+; found ${process.version} at ${process.execPath}. ` +
    'Put a supported node first on PATH in this terminal (nvm users: nvm use 22), then run herdgate doctor.';
}
