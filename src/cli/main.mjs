import { pkgVersion } from '../../plugin/server/local.mjs';
import { supportsNode, runtimeHint } from './runtime.mjs';
import { runHelp } from './help.mjs';

// Only load the selected command. In particular, --version never needs Herdr or SQLite.
export async function main([command, ...args], entry, env = process.env, io = console) {
  const options = { entry, command, get version() { return pkgVersion(); } };
  if (command === 'doctor') return (await import('./doctor.mjs')).run(args, env, io);
  if (command && !['version', '-v', '--version', 'help', '--help'].includes(command) && !supportsNode()) {
    throw new Error(runtimeHint());
  }
  switch (command) {
    case 'version': case '-v': case '--version':
      if (args.length) throw new Error('usage: herdgate --version');
      io.log(options.version);
      return 0;
    case 'agents': return (await import('./agents.mjs')).run(args, env, io, options);
    case 'install': return (await import('./install.mjs')).run(args, env);
    case 'update': return (await import('./update.mjs')).run(args, env, io);
    case 'usage': return (await import('./usage.mjs')).run(args, env, io, options);
    case 'mods': return (await import('../mods/index.mjs')).run(args, env, io, options);
    case 'release': return (await import('../release/proof.mjs')).run(args, env, io);
    case 'skills': return (await import('../skills/commands.mjs')).runSkills(args);
    case 'pi-skills':
      if (!args.length) return (await import('../skills/commands.mjs')).runPiSkills();
      break;
  }
  return runHelp(command, io);
}
