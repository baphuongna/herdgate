export function listFiles(root: string, ignored?: readonly string[]): string[];
export function fileManifest(root: string, ignored?: readonly string[]): string;
export function gitignoreRenames(root: string): { from: string; to: string; hash: string }[];
