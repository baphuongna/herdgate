declare module "virtual:herdview-catalog-index" {
  export const usedKeys: readonly string[];
  export const previews: Readonly<Record<string, {
    load?: () => Promise<Record<string, unknown>>;
    css?: () => Promise<unknown>;
    exportName?: string;
    demo?: boolean;
    reason?: string;
  }>>;
}
