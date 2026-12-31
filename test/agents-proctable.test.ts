// The process table on the platform herdgate is running on (plugin/agents/server/proctable.mjs).
// Windows and macOS have no /proc: the same walk of parents has to work there too, which is why
// the readers are separate pure functions over `ps` and Win32 output.
import assert from 'node:assert/strict';
import test from 'node:test';
import { descendsFrom, normalizeComm, parseCim, parsePs, procStart, procStat } from '../plugin/agents/server/proctable.mjs';

test('a command name is normalized the way the agent list spells it', () => {
  assert.equal(normalizeComm('/usr/local/bin/pi'), 'pi');
  assert.equal(normalizeComm('C:\\Users\\bom\\AppData\\Local\\Programs\\pi\\pi.exe'), 'pi');
  assert.equal(normalizeComm('herdgate-mcp'), 'herdgate-mcp');
  assert.equal(normalizeComm(undefined), '');
});

test('ps output (macOS and other Unixes) becomes a pid table', () => {
  const table = parsePs([
    '    1     0 Thu Jan  1 00:00:00 2026 /sbin/launchd',
    '  220     1 Sat Dec 20 09:11:02 2025 /Applications/Herdr.app/Contents/MacOS/herdr',
    '  221   220 Sun Dec 21 10:22:33 2025 -bash',
    '     not a process line',
    '',
  ].join('\n'));
  assert.deepEqual(table.get(220), { pid: 220, ppid: 1, start: 'Sat Dec 20 09:11:02 2025', comm: '/Applications/Herdr.app/Contents/MacOS/herdr' });
  assert.equal(table.get(221)?.ppid, 220);
  assert.equal(table.size, 3);
});

test('Win32 process JSON becomes a pid table, CreationDate included', () => {
  const table = parseCim(JSON.stringify([
    { ProcessId: 4, ParentProcessId: 0, CreationDate: '2026-01-01T00:00:00.0000000Z', Name: 'System' },
    { ProcessId: 880, ParentProcessId: 4, CreationDate: '2026-01-01T00:00:01.0000000Z', Name: 'pi.exe' },
  ]));
  assert.deepEqual(table.get(880), { pid: 880, ppid: 4, start: '2026-01-01T00:00:01.0000000Z', comm: 'pi.exe' });
  assert.equal(parseCim('not json').size, 0, 'unreadable output is an empty table, never a throw');
  assert.deepEqual([...parseCim(JSON.stringify({ ProcessId: 9, ParentProcessId: 1, CreationDate: 'x', Name: 'a.exe' })).keys()], [9],
    'a single process comes back as an object, not an array');
});

test('the live process table describes this process and its parent', () => {
  const self = procStat(process.pid);
  assert.equal(self?.pid, process.pid);
  assert.ok(self && self.start, 'a start token is recorded, whatever the platform');
  assert.equal(typeof procStart(process.pid), 'string');
  if (process.platform !== 'win32') {
    assert.equal(self?.ppid, process.ppid, 'the parent read from the real table is this process\'s parent');
  }
  assert.equal(procStat(0), null);
  assert.equal(procStat(-1), null);
  assert.equal(procStat(Number.NaN), null);
  assert.equal(procStat(4_000_000_000), null, 'a pid that does not exist is null, not a throw');
  // A process descends from itself; a different start token is a different process.
  assert.equal(descendsFrom(process.pid, process.pid), true, 'a process descends from itself');
  assert.equal(descendsFrom(process.pid, process.pid, 'not-this-process'), false, 'a different start token is a different process');
  assert.equal(descendsFrom(process.pid, 0), false);
});
