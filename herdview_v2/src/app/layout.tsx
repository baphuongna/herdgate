import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "herdview_v2" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* O6: a plain blocking <script src>, not next/script; it emits nothing inline. */}
        <script src="/lang-boot.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
