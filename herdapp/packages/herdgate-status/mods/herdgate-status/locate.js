// Discover via the App's PATH, not a shell profile. Keep an absolute path:
// terminals opened later for a report may have a different PATH entirely.
export async function locate(home, shell, exec) {
  const options = { timeout: 6000 };
  const located = await shell(['-c', 'command -v herdgate || command -v herdgate.cmd'], options).catch(() => null);
  const path = located?.code === 0 ? located.stdout.trim() : '';
  const candidates = new Set();
  // Ignore functions, relative entries (including a project-local ./herdgate) and multiple lines.
  if (/^(?:\/|[A-Za-z]:[\\/])[^\r\n\0]+$/.test(path)) candidates.add(path);
  for (const dir of [`${home}/.local/bin`, `${home}/.npm-global/bin`, `${home}/.bun/bin`, '/usr/local/bin', '/usr/bin']) {
    for (const name of ['herdgate', 'herdgate.cmd']) candidates.add(`${dir}/${name}`);
  }
  for (const exe of candidates) {
    const r = await exec(exe, ['--version'], options).catch(() => null);
    if (r?.code === 0) return { via: 'path', exe };
  }
  for (const root of [`${home}/.local/share/herdgate`, `${home}/.npm-global/lib/node_modules/@bom0792/herdgate`,
    '/usr/local/lib/node_modules/@bom0792/herdgate']) {
    const entry = `${root}/bin/herdgate.mjs`;
    const r = await exec('node', [entry, '--version'], options).catch(() => null);
    if (r?.code === 0) return { via: 'node', entry };
  }
  return null;
}
