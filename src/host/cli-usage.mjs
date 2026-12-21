// `herdgate usage …`
export async function run(args, env, console, opts) {
  process.exitCode = await (await import("../../bin/quota.mjs")).run(args, env, console, opts);
}
