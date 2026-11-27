import type { ComponentProps } from "react";
import { APP_MARK } from "../lib/fork.ts";

export function OvisMark({ className, ...rest }: ComponentProps<"img">) {
  return <img src={APP_MARK} alt="" {...rest} className={`ovis-mark${className ? ` ${className}` : ""}`} />;
}
