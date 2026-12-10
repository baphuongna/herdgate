"use client";

import Link from "next/link";
import { useT } from "../lib/i18n.ts";
import { ViewMount } from "../ui/route/ViewMount.tsx";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/** A render error under any route. The words are v1's own `error.*` keys (the meaning survives, D20). */
export default function ErrorPage({ error, reset }: ErrorPageProps) {
  return (
    <ViewMount view="error">
      <ErrorBody error={error} reset={reset} />
    </ViewMount>
  );
}

function ErrorBody({ error, reset }: ErrorPageProps) {
  const { t } = useT();
  return (
    <main data-view="error" role="alert" className="p-8">
      <h1 className="text-2xl font-semibold">{t("error.title")}</h1>
      <p className="mt-2 text-sm opacity-70">{t("error.desc")}</p>
      <details className="mt-3 text-sm">
        <summary>{t("error.detail")}</summary>
        <pre className="mt-1 whitespace-pre-wrap">{error.message}</pre>
      </details>
      <div className="mt-4 flex gap-4">
        <button type="button" onClick={reset} className="underline">{t("error.retry")}</button>
        <button type="button" onClick={() => window.location.reload()} className="underline">{t("error.reload")}</button>
        <Link href="/w" className="underline">{t("notFound.back")}</Link>
      </div>
      <p className="mt-2 text-xs opacity-60">{t("error.retryHint")}</p>
    </main>
  );
}
