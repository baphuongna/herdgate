// Device presets for the browser suites: the pointer a Firefox profile starts with and the
// viewport + pixel ratio a page opens at. A suite passes one by name (the manifest lists them
// under `devices`) and may still override `pointer` or pass a size to `page()` for one frame.
// One table, so a report that says "phone" means the same frame everywhere.

export type Pointer = "coarse" | "fine";

export interface DevicePreset {
  readonly pointer: Pointer;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly dpr: number;
}

export const PRESETS = {
  desktop: { pointer: "fine", viewport: { width: 1440, height: 900 }, dpr: 1 },
  phone: { pointer: "coarse", viewport: { width: 390, height: 740 }, dpr: 3 },
  landscape: { pointer: "coarse", viewport: { width: 844, height: 390 }, dpr: 3 },
  tablet: { pointer: "coarse", viewport: { width: 1024, height: 768 }, dpr: 2 },
} as const satisfies Record<string, DevicePreset>;

export type PresetName = keyof typeof PRESETS;
