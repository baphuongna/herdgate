// The per-user Windows CLI installer: stages releases beside a junction, installs or updates the TUI publisher.
/** Read-only manifest of one release: [release-relative destination, absolute source]; `root` is the package or bundle to read (default: the one this file is in). */
export declare function inputs(root?: string): Promise<Array<[string, string]>>;
