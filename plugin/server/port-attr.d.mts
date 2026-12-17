// Which shell owns which listening port: a socket's inode walked back through /proc to a shell process.
export interface AttributedPort { port: number; proto: string; pid: number; cmd: string; ownerKey: string }
export interface UnattributedPort { port: number; proto: string; pid?: number; cmd?: string }
/** The listening sockets whose owner was found, and those whose owner could not be observed (no fd access, or no shell above it). */
/** `shellPids` are the session shells' pids, or `{ pid, key }` entries whose key comes back as `ownerKey`. */
export declare function attributePorts(shellPids: readonly (number | { pid: number; key: string })[], procDir?: string): { attributed: AttributedPort[]; unattributed: UnattributedPort[] };
