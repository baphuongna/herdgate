// `herdgate mods …`
export async function run(args, env, console, opts) {
  process.exitCode = await (await import("../../bin/mods.mjs")).run(args, env, console, opts);
}
