import { readFileSync } from "node:fs";
import { join } from "node:path";
import { TokenTable, type TokenName } from "../_ui/TokenTable";

// Every token is read from tokens.css at build time, so a token added there appears here with no edit.
function tokenNames(): TokenName[] {
  const css = readFileSync(join(process.cwd(), "src/app/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const darkBlock = css.split('[data-theme="light"]')[0] ?? "";
  return [...darkBlock.matchAll(/(--aui-[a-z0-9-]+)\s*:/g)].map(([, name]) => {
    const token = name as string;
    const kind = /radius/.test(token) ? "radius" : /shadow/.test(token) ? "shadow" : /font|mono/.test(token) ? "font" : /ease/.test(token) ? "ease" : "colour";
    return { name: token, kind };
  });
}

export const metadata = { title: "Tokens · Base · herdview_v2" };

export default function BaseTokensPage() {
  const names = tokenNames();
  return (
    <>
      <h1 className="text-2xl font-semibold">Tokens</h1>
      <p className="mt-2 max-w-3xl text-body">
        {names.length} <code className="font-mono text-sm">--aui-*</code> tokens, defined once in <code className="font-mono text-sm">src/app/tokens.css</code>.
        Each row shows the computed value under the dark and the light scope, side by side.
      </p>
      <TokenTable tokens={names} />
    </>
  );
}
