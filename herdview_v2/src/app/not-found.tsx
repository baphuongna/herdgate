"use client";

import Link from "next/link";
import { useT } from "../lib/i18n.ts";
import { ViewMount } from "../ui/route/ViewMount.tsx";

/** O8: no copy on the server; the words come after mount, in the stored language. Back goes to Workspaces. */
export default function NotFound() {
  return (
    <ViewMount view="not-found">
      <NotFoundBody />
    </ViewMount>
  );
}

function NotFoundBody() {
  const { t } = useT();
  return (
    <main data-view="not-found" className="p-8">
      <h1 className="text-2xl font-semibold">{t("notFound.title")}</h1>
      <p className="mt-2 text-sm opacity-70">{t("notFound.desc")}</p>
      <Link href="/w" className="mt-4 inline-block underline">{t("notFound.back")}</Link>
    </main>
  );
}
