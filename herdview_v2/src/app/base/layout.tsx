import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeToggle } from "./_ui/ThemeToggle";

export const metadata = { title: "Base · herdview_v2" };

export default function BaseLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-page text-ink">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line bg-page px-6 py-3">
        <Link href="/base" className="text-base font-semibold">
          TavrixUI base
        </Link>
        <nav aria-label="Base" className="flex gap-4 text-sm text-muted">
          <Link href="/base" className="hover:text-ink">Items</Link>
          <Link href="/base/tokens" className="hover:text-ink">Tokens</Link>
          <Link href="/design-system" className="hover:text-ink">Design system</Link>
        </nav>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
    </div>
  );
}
