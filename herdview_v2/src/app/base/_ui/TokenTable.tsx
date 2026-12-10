"use client";

// One row per token: the name, and for each of two scopes (data-theme dark / light on a wrapper, so both show at
// once whatever <html> is set to) a swatch and the value the browser computes. Client-only: the values do not
// exist until the browser resolves the cascade, and a swatch is an inline style (none in the prerendered HTML).
import { useEffect, useRef, useState, type CSSProperties } from "react";

export interface TokenName {
  name: string;
  kind: "colour" | "radius" | "shadow" | "font" | "ease";
}

const SCOPES = ["dark", "light"] as const;
type Scope = (typeof SCOPES)[number];

function swatchStyle(token: TokenName): CSSProperties {
  const value = `var(${token.name})`;
  switch (token.kind) {
    case "colour":
      return { background: value, border: "1px solid var(--aui-border-strong)" };
    case "radius":
      return { borderTopLeftRadius: value, border: "1px solid var(--aui-border-strong)" };
    case "shadow":
      return { boxShadow: value, background: "var(--aui-surface)" };
    case "font":
      return { fontFamily: value };
    case "ease":
      return {};
  }
}

function Swatch({ token }: { token: TokenName }) {
  if (token.kind === "font") return <span className="text-lg" style={swatchStyle(token)}>Aa 0123</span>;
  if (token.kind === "ease") return <span className="text-xs text-muted">timing function</span>;
  return <span aria-hidden className="inline-block size-8 rounded-sm" style={swatchStyle(token)} />;
}

function ScopeCell({ token, scope }: { token: TokenName; scope: Scope }) {
  const probe = useRef<HTMLSpanElement>(null);
  const [computed, setComputed] = useState("");

  useEffect(() => {
    if (probe.current) setComputed(getComputedStyle(probe.current).getPropertyValue(token.name).trim());
  }, [token.name, scope]);

  return (
    <div data-theme={scope} className="flex items-center gap-3 bg-page px-3 py-2 text-ink">
      <span ref={probe}>
        <Swatch token={token} />
      </span>
      <code className="font-mono text-xs break-all text-body" data-token-value={`${scope}:${token.name}`}>{computed}</code>
    </div>
  );
}

export function TokenTable({ tokens }: { tokens: readonly TokenName[] }) {
  return (
    <div className="mt-6 overflow-x-auto" data-token-count={tokens.length}>
      <div className="grid min-w-[44rem] grid-cols-[14rem_1fr_1fr] gap-px rounded-md border border-line bg-line text-sm">
        <div className="bg-surface px-3 py-2 font-medium">Token</div>
        {SCOPES.map((scope) => (
          <div key={scope} className="bg-surface px-3 py-2 font-medium capitalize">{scope}</div>
        ))}
        {tokens.map((token) => (
          <div key={token.name} className="contents">
            <div className="bg-surface px-3 py-2 font-mono text-xs">{token.name}</div>
            {SCOPES.map((scope) => (
              <ScopeCell key={scope} token={token} scope={scope} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
