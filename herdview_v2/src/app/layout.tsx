import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { ShellFrame } from "../components/shell/ShellFrame.tsx";
import { UpdateProvider } from "./providers/UpdateProvider.tsx";
import { AppShell } from "../ui/fleet/AppShell.tsx";
import { LangStart } from "../ui/route/LangStart.tsx";
import { LegacyHashRedirect } from "../ui/route/LegacyHashRedirect.tsx";
import "./globals.css";

// Self-hosted, as in v1 (the CSP forbids a font CDN); next/font/local preloads the files and emits no inline script.
const inter = localFont({
  src: "./fonts/inter-latin-vietnamese.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});
const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin-vietnamese.woff2",
  weight: "100 800",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

// The same values v1's herdview/index.html:4-19 had (v1 left on 2026-12-20).
export const metadata: Metadata = {
  title: "Herdview",
  description: "Herdview: herdr-core terminals and agents, through herdgate.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "Herdview", statusBarStyle: "black-translucent" },
};

// Mirror of `--aui-page` in tokens.css (dark :23, light :85); the address-bar colour must equal the page colour.
// test/theme-color.test.ts fails when either side drifts.
const THEME_COLOR_DARK = "#111113";
const THEME_COLOR_LIGHT = "#f7f7f8";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark light",
  themeColor: [
    { color: THEME_COLOR_DARK },
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR_LIGHT },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // `data-theme="dark"` is the stylesheet's default; /lang-boot.js (a 'self' script, D19) sets the stored theme before first paint.
    <html lang="en" data-theme="dark" className={`${inter.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        {/* O6: a plain blocking <script src>, not next/script; it emits nothing inline. */}
        <script src="/lang-boot.js" />
      </head>
      <body>
        <LangStart />
        <LegacyHashRedirect />
        <UpdateProvider />
        <AppShell />
        <ShellFrame>{children}</ShellFrame>
      </body>
    </html>
  );
}
