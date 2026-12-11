import type { ReactNode } from "react";
import "./dsx.css";

export default function DesignSystemLayout({ children }: { children: ReactNode }) {
  return <div className="design-system-doc">{children}</div>;
}
