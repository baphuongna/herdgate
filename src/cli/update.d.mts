export const USAGE: string;
export interface UpdateOptions {
  check: boolean;
  json: boolean;
  agents: boolean;
  mods: boolean;
  self: boolean;
  help: boolean;
}
export declare function parseArgs(args: string[]): UpdateOptions;
export declare function compareVersions(a: string, b: string): number | null;
export declare function standaloneRoot(root: string): string | null;
export declare function parseNpmVersion(output: unknown): string | null;
export declare function createNpm(
  spawn: (...args: any[]) => any,
  env: NodeJS.ProcessEnv,
  execPath?: string,
  platform?: string,
): {
  latest(): string;
  globalRoot(): string | null;
  stage(version: string, work: string): string;
  installGlobal(version: string): void;
};
export declare function run(
  args: string[],
  env: NodeJS.ProcessEnv,
  io: { log(message: string): void },
  deps?: Record<string, unknown>,
): Promise<number>;
