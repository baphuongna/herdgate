/* Draws a Hugeicons icon object as an inline SVG – the same output as @hugeicons/react's HugeiconsIcon (MIT, © Hugeicons). */
import { createElement, type SVGProps } from "react";

/** An icon from Hugeicons (e.g. `import { Copy01Icon } from "@hugeicons/core-free-icons"`) */
export type HugeIcon = readonly (readonly [string, { readonly [key: string]: string | number }])[];

export type HugeiconsIconProps = Omit<SVGProps<SVGSVGElement>, "color"> & {
  icon: HugeIcon;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export function HugeiconsIcon({ icon, size = 24, color = "currentColor", strokeWidth, className = "", ...rest }: HugeiconsIconProps) {
  const stroke = strokeWidth === undefined ? {} : { strokeWidth, stroke: "currentColor" };
  return createElement(
    "svg",
    { xmlns: "http://www.w3.org/2000/svg", width: size, height: size, viewBox: "0 0 24 24", fill: "none", color, className, ...stroke, ...rest },
    [...icon]
      .sort(([, a], [, b]) => (b.opacity === undefined ? (a.opacity !== undefined ? -1 : 0) : 1))
      .map(([tag, attrs]) => createElement(tag, { ...attrs, ...stroke, key: attrs.key })),
  );
}
