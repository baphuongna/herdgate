"use client";

/*
 * A render error in one view (ticket 11, matrix `feedback`): the view is replaced by this notice and the chrome
 * around it (view switch, Explorer, palette, status bar) keeps working, so the user can go somewhere else or retry.
 * Next's own `app/error.tsx` is the route-level net; this boundary is INSIDE the shell so the shell survives. A
 * report is offered, not sent: "Copy report" puts a short text on the clipboard that names the view, the build and
 * the error, and carries no host name, address or token (the diagnostics rule, diagnostics-report.ts).
 * Class component because React has no hook form of an error boundary.
 */
import { Button } from "@tavrix/components/button";
import { Component, type ReactNode } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { useT } from "@/lib/i18n";

/** The text of the report. Pure: the same inputs give the same text, so a test can pin it. */
export function errorReport(error: Error, view: string, userAgent: string): string {
  const stack = (error.stack ?? "").split("\n").slice(0, 8).join("\n");
  return ["Herdview render error", `view: ${view}`, `error: ${error.name}: ${error.message}`, stack, `agent: ${userAgent}`].filter(Boolean).join("\n");
}

interface Props { view: string; children: ReactNode; onReset?: () => void }
interface State { error: Error | null }

export class ViewErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidUpdate(previous: Props): void {
    // Đổi view thì thử vẽ lại: lỗi của view này không được dính sang view khác.
    if (previous.view !== this.props.view && this.state.error) { this.props.onReset?.(); this.setState({ error: null }); }
  }

  override render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return <ErrorNotice error={this.state.error} view={this.props.view} onRetry={() => { this.props.onReset?.(); this.setState({ error: null }); }} />;
  }
}

function ErrorNotice({ error, view, onRetry }: { error: Error; view: string; onRetry: () => void }) {
  const { t } = useT();
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(errorReport(error, view, navigator.userAgent));
      toast({ tone: "ok", message: t("shell.reportCopied") });
    } catch {
      toast({ tone: "warning", message: t("diagnostics.copyFailed") });
    }
  };
  return (
    <section data-testid={TESTID.shell.errorBox} role="alert" className="flex flex-col gap-3 p-6">
      <h1 className="text-lg font-semibold">{t("shell.renderError")}</h1>
      <p className="text-sm text-(--aui-muted)">{t("shell.renderErrorBody")}</p>
      <details className="text-sm">
        <summary>{t("error.detail")}</summary>
        <pre className="mt-1 whitespace-pre-wrap">{error.message}</pre>
      </details>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" size="sm" className="pointer-coarse:min-h-11" data-testid={TESTID.shell.errorRetry} onClick={onRetry}>{t("error.retry")}</Button>
        <Button variant="secondary" size="sm" className="pointer-coarse:min-h-11" data-testid={TESTID.shell.errorReport} onClick={() => void copy()}>{t("shell.reportCopy")}</Button>
      </div>
    </section>
  );
}
