import { frontendStateDir, loadFrontendConfig, preflightFrontend } from "./config.ts";
import { callControl, serveControl } from "./control.ts";
import { launchFrontend } from "./supervisor.ts";

async function foreground() {
  const config = loadFrontendConfig();
  preflightFrontend(config);
  let service: ReturnType<typeof launchFrontend> | undefined;
  let control: Awaited<ReturnType<typeof serveControl>> | undefined;
  let exitCode: number | undefined;
  let done!: () => void;
  const stopped = new Promise<void>((resolve) => { done = resolve; });
  const stop = (code: number) => {
    if (exitCode !== undefined) return;
    exitCode = code;
    done();
  };
  const onSignal = () => stop(0);
  process.on("SIGTERM", onSignal);
  process.on("SIGINT", onSignal);
  try {
    control = await serveControl(config.stateDir, {
      login: () => {
        if (!service || exitCode !== undefined) throw new Error("Frontend is unavailable");
        return service.issueLoginCode();
      },
      status: () => service?.status() ?? { status: "starting", role: config.role, restarts: 0, sessions: 0 },
      lost: () => { console.error("herdgate frontend: lost its private control socket; stopping"); stop(1); },
    });
    if (exitCode === undefined) {
      service = launchFrontend(config);
      await Promise.race([service.ready, stopped]);
      if (exitCode === undefined) {
        const status = service.status();
        console.log(`Herdgate frontend: ${status.address} (${status.status})`);
        await stopped;
      }
    }
    return exitCode ?? 1;
  } finally {
    try { await Promise.all([control?.close(), service?.close()]); }
    finally { process.off("SIGTERM", onSignal); process.off("SIGINT", onSignal); }
  }
}

export async function runFrontend(args: string[]) {
  if (args.length === 0) return foreground();
  if (args[0] === "status" && (args.length === 1 || (args.length === 2 && args[1] === "--json"))) {
    console.log(JSON.stringify(await callControl(frontendStateDir(), "status")));
  } else if (args.length === 1 && args[0] === "login") {
    const code = await callControl(frontendStateDir(), "login");
    process.stdout.write(`One-time login code (expires in 120s): ${code}\n`);
  } else throw new Error("usage: herdgate frontend [login | status [--json]]");
  return 0;
}
