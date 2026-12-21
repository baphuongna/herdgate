// `herdgate --version`. Which herdgate answered matters on a machine with more than one install
// (npm -g beside the per-user one).
export function run(args, env, console, { version }) {
  if (args.length) throw new Error("usage: herdgate --version");
  console.log(version);
}
