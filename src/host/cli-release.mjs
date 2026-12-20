// `herdgate release …`. bin/release-proof.mjs takes a runner as its fourth parameter (the tests
// replace it), so it is called as it was before the table: args and the environment.
export async function run(args, env) {
  process.exitCode = await (await import("../../bin/release-proof.mjs")).run(args, env);
}
