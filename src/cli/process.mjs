import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

// Forward termination to long-running local commands.
export async function runNodeAttached(file, args, env = process.env, nodeArgs = []) {
  const child = spawn(process.execPath, [...nodeArgs, file, ...args], { env, stdio: "inherit", shell: false, windowsHide: true });
  const forward = (signal) => () => {
    if (child.exitCode === null && child.signalCode === null) child.kill(signal);
  };
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"].map(signal => [signal, forward(signal)]);
  for (const [signal, listener] of signals) process.once(signal, listener);
  try {
    return await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", code => resolve(code ?? 1));
    });
  } finally {
    for (const [signal, listener] of signals) process.off(signal, listener);
  }
}
