// Local command only; never changes the publisher junction.
/** Read-only manifest of one release: [release-relative destination, absolute source]; `root` is the package or bundle to read (default: the one this file is in). */
export declare function inputs(root?: string): Array<[string, string]>;
