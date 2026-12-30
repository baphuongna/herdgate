// Keep the entry and diagnostics loadable even on the system Node a desktop
// terminal can find before the user's Node version manager has run.
export function supportsNode(version = process.versions.node) {
  const [major, minor] = version.split('.').map(Number);
  return major > 22 || (major === 22 && minor >= 20);
}

export function runtimeHint() {
  return `Herdgate needs Node 22.20+; found ${process.version} at ${process.execPath}. ` +
    'Put a supported node first on PATH in this terminal (nvm users: nvm use 22), then run herdgate doctor.';
}
