type Env = Record<string, string | undefined>;
export declare function herdrChildEnv(env?: Env, extra?: Env): Env;
export declare function resolveHerdr(env?: Env): string | null;
export declare function pkgVersion(): string;
