export function listFiles(root: string, ignored?: readonly string[]): string[];
export function fileManifest(root: string, ignored?: readonly string[]): string;
export function checkImport(staged: string, existing: string): void;
export function gitignoreRenames(root: string): { from: string; to: string; hash: string }[];
