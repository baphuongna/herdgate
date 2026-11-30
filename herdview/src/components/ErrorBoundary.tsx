/*
 * Checklist D10: a render error anywhere under the shell shows a readable page instead of a blank
 * screen, with Retry (re-render the same tree without a reload) and Reload (fetch a fresh build).
 *
 * The boundary sits inside `main.tsx` around `<App />`, so a crash in a view does not take the
 * document with it, and it deliberately does not import the connection stack: if the session module
 * is what threw, the error page still renders. Retry resets the boundary state and re-mounts the
 * children with a new key, which is what clears a component whose state was already corrupt.
 */

import { Component, useState, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw, RotateCcw } from "lucide-react";
import { translate, type Lang, type MessageKey } from "@/lib/i18n";
import "@/styles/s8.css";

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Message language; the boundary must work even when i18n's pref read fails. */
  lang?: Lang;
  /** Test/DE seam: called after a Retry re-mounts the children. */
  onReset?: () => void;
}

interface ErrorState {
  error: Error | null;
  /** Bumped by Retry: a new key forces a fresh subtree instead of reusing a corrupt one. */
  attempt: number;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorState> {
  override state: ErrorState = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<ErrorState> {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Local log only: no network, no secret. The stack is the useful part for a bug report.
    console.error("Herdview render error", error, info.componentStack);
  }

  reset = (): void => {
    this.setState((prev) => ({ error: null, attempt: prev.attempt + 1 }));
    this.props.onReset?.();
  };

  override render(): ReactNode {
    if (this.state.error === null) return <div key={this.state.attempt} className="contents">{this.props.children}</div>;
    return <ErrorPage error={this.state.error} lang={this.props.lang ?? "en"} onRetry={this.reset} />;
  }
}

const t = (lang: Lang, key: MessageKey): string => translate(lang, key);

export function ErrorPage({ error, lang, onRetry }: { error: Error; lang: Lang; onRetry: () => void }) {
  const [detail, setDetail] = useState(false);
  return (
    <div className="hv-s8-error" role="alert" aria-live="assertive" data-testid="s8-error-page">
      <div className="hv-s8-error-card">
        <span className="hv-s8-error-badge" aria-hidden="true"><AlertTriangle size={22} /></span>
        <h1 className="hv-s8-error-title">{t(lang, "error.title")}</h1>
        <p className="hv-s8-error-desc">{t(lang, "error.desc")}</p>
        <div className="hv-s8-row">
          <button type="button" className="hv-s8-button hv-s8-button-primary" onClick={onRetry} data-testid="s8-error-retry">
            <RotateCcw size={15} aria-hidden="true" /> {t(lang, "error.retry")}
          </button>
          <button type="button" className="hv-s8-button" onClick={() => location.reload()} data-testid="s8-error-reload">
            <RefreshCw size={15} aria-hidden="true" /> {t(lang, "error.reload")}
          </button>
        </div>
        <p className="hv-s8-hint">{t(lang, "error.retryHint")}</p>
        <details className="hv-s8-details" open={detail} onToggle={(event) => setDetail(event.currentTarget.open)}>
          <summary>{t(lang, "error.detail")}</summary>
          <pre className="hv-s8-error-stack">{error.stack ?? `${error.name}: ${error.message}`}</pre>
        </details>
      </div>
    </div>
  );
}
