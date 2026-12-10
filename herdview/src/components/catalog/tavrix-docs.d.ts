/* Emitted by `tavrixDocsPlugin` (scripts/catalog-vite.ts): vendor/tavrix/docs.json, one file per catalog item. */
declare module "virtual:tavrix-docs-index" {
  /**
   * Per `section/id`: the item's file, relative to the index (a build) or its loader (the dev server, Vite's SSR
   * runner). Absent when the item has no docs.
   */
  export const docs: Readonly<Record<string, string | (() => Promise<{ default: unknown }>)>>;
}
declare module "virtual:tavrix-docs-url" {
  /** Where `virtual:tavrix-docs-index` is: its URL (a build, the dev server's browser) or its loader (Vite's SSR runner). */
  const docsIndex: string | (() => Promise<typeof import("virtual:tavrix-docs-index")>);
  export default docsIndex;
}
