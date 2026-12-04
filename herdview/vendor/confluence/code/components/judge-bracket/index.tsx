"use client";
/* Judge Bracket – rebuilt from the upstream Clean preview DOM/CSS. */

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";

export type Contender = {
  id: string;
  name: string;
  icon?: ReactNode;
  meta?: string;
  output?: string;
};

export type Verdict = {
  winner: string;
  reason?: string;
  scores?: [number, number];
};

export type JudgeBracketProps = {
  contenders?: Contender[];
  verdicts?: Record<string, Verdict>;
  judging?: string;
  selected?: string;
  judge?: string;
  task?: string;
  onPick?: (winner: Contender) => void;
  title?: string;
  narrow?: boolean;
  className?: string;
};

const CLAUDE_PATH = "M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z";

const OPENAI_PATH = "M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z";

const GEMINI_PATH = "M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81";

const NO_RETRIES_PATHS = [
  "M12.8734 20.5407L23.9549 12.3506C24.4982 11.9491 25.2747 12.1057 25.5336 12.7294C26.896 16.0185 26.2873 19.9712 23.5766 22.6851C20.866 25.3989 17.0944 25.9941 13.6471 24.6386L9.88123 26.3843C15.2826 30.0806 21.8416 29.1665 25.9403 25.0601C29.1914 21.8051 30.1983 17.3683 29.2568 13.3673L29.2653 13.3758C27.9 7.49809 29.601 5.14871 33.0853 0.344576C33.1677 0.230667 33.2502 0.116757 33.3327 0L28.7476 4.59055V4.57631L12.8706 20.5436",
  "M10.5867 22.5312C6.70979 18.8234 7.37821 13.0852 10.6862 9.77618C13.1323 7.3271 17.14 6.32755 20.6385 7.79698L24.3959 6.05986C23.719 5.57005 22.8514 5.04322 21.8559 4.67301C17.3562 2.81914 11.969 3.7418 8.31115 7.40114C4.79271 10.9238 3.68626 16.3402 5.58628 20.9621C7.0056 24.4164 4.67893 26.8597 2.3352 29.3259C1.50465 30.2001 0.67126 31.0744 0 31.9999L10.5838 22.534",
];

function ClaudeIcon() {
  return <svg viewBox="0 0 1200 1200" aria-hidden="true"><path fill="#D97757" d={CLAUDE_PATH} /></svg>;
}

function OpenAIIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-jbc-strong, #000)" }}>
      <path d={OPENAI_PATH} />
    </svg>
  );
}

function GeminiIcon({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1C7DFF" />
          <stop offset="0.52" stopColor="#1C69FF" />
          <stop offset="1" stopColor="#B04DFF" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d={GEMINI_PATH} />
    </svg>
  );
}

function NoRetriesIcon() {
  return (
    <svg viewBox="0 0 33.4 32" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-jbc-strong, #000)" }}>
      {NO_RETRIES_PATHS.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}

const DEFAULT_CONTENDERS: Contender[] = [
  { id: "a", name: "Idempotency key", icon: <ClaudeIcon />, meta: "Sonnet · +18 −4 · 3 files · 42/42 tests", output: "Sends one idempotency key per checkout, so Stripe returns the first charge on a retry instead of making a second.\nstripe.paymentIntents.create(params, { idempotencyKey: checkout.id })" },
  { id: "b", name: "Retry guard", icon: <OpenAIIcon />, meta: "GPT-5 · +9 −1 · 1 file · 41/42 tests", output: "Skips a retry while the first request is still pending, so a slow response cannot trigger a second charge." },
  { id: "c", name: "Row lock", icon: <GeminiIcon id="gm_r_a_" />, meta: "Gemini · +31 −6 · 4 files · 42/42 tests", output: "Takes a row lock on the order before charging, so two requests can't charge the same order.\nSELECT … FROM orders WHERE id = $1 FOR UPDATE" },
  { id: "d", name: "No retries", icon: <NoRetriesIcon />, meta: "GPT-5 · +3 −2 · 1 file · 39/42 tests", output: "Removes automatic retries entirely and shows the customer a clear error instead." },
  { id: "e", name: "Webhook dedupe", icon: <ClaudeIcon />, meta: "Sonnet · +24 −3 · 2 files · 42/42 tests", output: "Stores every Stripe event id it has handled and ignores repeats, so a replayed webhook can't fulfil an order twice.\nif (await seen(event.id)) return 200" },
  { id: "f", name: "State machine", icon: <OpenAIIcon />, meta: "GPT-5 · +112 −40 · 7 files · 42/42 tests", output: "Rewrites checkout as a state machine – pending, charged, fulfilled – and only charges from pending.\nThorough, but touches seven files and the order model." },
  { id: "g", name: "Button debounce", icon: <GeminiIcon id="gm_r_b_" />, meta: "Haiku · +2 −1 · 1 file · 38/42 tests", output: "Disables the pay button while the request is in flight." },
  { id: "h", name: "Refund later", icon: <NoRetriesIcon />, meta: "GPT-5 · +6 −2 · 2 files · 40/42 tests", output: "Detects the duplicate and schedules a refund instead of preventing the charge." },
];

const DEFAULT_VERDICTS: Record<string, Verdict> = {
  "0:0": { winner: "a", scores: [9.1, 6.2], reason: "Ignores retries at the source." },
  "0:1": { winner: "c", scores: [8.3, 4.1], reason: "The row lock holds under concurrent checkouts." },
  "0:2": { winner: "e", scores: [8.7, 7.2], reason: "Fewer files and no schema change." },
  "0:3": { winner: "h", scores: [3.8, 5.1], reason: "Prevents the duplicate charge." },
};

/* Geometry of the wide (non-narrow) bracket, measured from the upstream preview. */
const COL_X = [0, 236, 472];
const COL_W = 208;
const MATCH_H = [84, 140, 240];
const MATCH_GAP = [16, 60, 160];
const SLOT_GAP = [4, 60, 160];

const ROUND_NAMES = ["Quarterfinal", "Semifinal", "Final"];

export function JudgeBracket({
  contenders = DEFAULT_CONTENDERS,
  verdicts = DEFAULT_VERDICTS,
  judging = "1:0",
  selected = "1:0",
  judge = "Claude Opus",
  task = "Fix: customers charged twice when a payment is retried",
  onPick,
  title = "Judge",
  narrow = false,
  className,
}: JudgeBracketProps) {
  const byId = (id: string) => contenders.find((c) => c.id === id);
  const ids = contenders.map((c) => c.id);
  const rounds: string[][][] = [];
  let current = [...ids];
  while (current.length > 1) {
    const next: string[][] = [];
    for (let i = 0; i < current.length; i += 2) next.push([current[i], current[i + 1]].filter(Boolean));
    rounds.push(next);
    current = next.map((pair, i) => verdicts[`${rounds.length - 1}:${i}`]?.winner);
  }

  const judged = Object.keys(verdicts).length;
  const judgedRound = judging.split(":")[0];
  const selectedPair = selected.split(":").map(Number);
  const selectedIds = rounds[selectedPair[0]]?.[selectedPair[1]] ?? [];
  const line = (x1: number, y1: number, y2: number, x2: number) => {
    const dir = y2 >= y1 ? 1 : -1;
    return `M${x1} ${y1}H${x1 + 8}Q${x1 + 14} ${y1} ${x1 + 14} ${y1 + dir * 6}V${y2 - dir * 6}Q${x1 + 14} ${y2} ${x1 + 20} ${y2}H${x2}`;
  };
  const topFor = (r: number, i: number) => {
    const h = MATCH_H[r];
    const g = MATCH_GAP[r];
    const n = rounds[r]?.length ?? 1;
    return (384 - (n * h + (n - 1) * g)) / 2 + i * (h + g);
  };

  const onMatchKey = (event: KeyboardEvent<HTMLButtonElement>, r: number, i: number) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const matches = Array.from(event.currentTarget.closest(".ui-jbc__bracket")?.querySelectorAll<HTMLButtonElement>(".ui-jbc__match") ?? []);
    let target: HTMLButtonElement | undefined;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      target = matches[i + (event.key === "ArrowUp" ? -1 : 1)];
    } else if (event.key === "Home" || event.key === "End") {
      target = matches[event.key === "Home" ? 0 : matches.length - 1];
    } else {
      const r2 = event.key === "ArrowLeft" ? r - 1 : r + 1;
      const at = event.key === "ArrowLeft" ? i * 2 : Math.floor(i / 2);
      const all = rounds.flatMap((round, ri) => round.map((_, mi) => ({ r: ri, i: mi })));
      const found = all.find((m) => m.r === r2 && m.i === Math.min(at, (rounds[r2]?.length ?? 1) - 1));
      if (found) target = matches[all.findIndex((m) => m.r === found.r && m.i === found.i)];
    }
    target?.focus();
  };

  const slot = (id: string | undefined, side: "a" | "b", key: string, idx: number, wide: boolean) => {
    const c = id ? byId(id) : undefined;
    if (!c) return <span key={side} className="ui-jbc__slot" data-side={side} data-empty="" />;
    const result = verdicts[key];
    const won = result?.winner === id;
    const lost = !!result && !won;
    const arrive = idx > 0;
    return (
      <span key={id} className="ui-jbc__slot" data-side={side} data-won={won || undefined} data-lost={lost || undefined}>
        <span className="ui-jbc__slot-in" data-arrive={arrive || undefined}>
          <span className="ui-jbc__tile">{c.icon}</span>
          <span className="ui-jbc__name" dir="auto" title={c.name}>{c.name}</span>
          {wide && result?.scores?.[side === "a" ? 0 : 1] != null && (
            <span className="ui-jbc__score">{result.scores[side === "a" ? 0 : 1]!.toFixed(1)}</span>
          )}
        </span>
      </span>
    );
  };

  return (
    <section
      className={["ui-jbc", className].filter(Boolean).join(" ")}
      data-narrow={narrow || undefined}
      aria-label={`${title} bracket`}
    >
      <style href="ui-judge-bracket-clean" precedence="default">{CSS}</style>
      <header className="ui-jbc__head">
        <span className="ui-jbc__mark" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M2 3.5h3.5v9H2M5.5 8h3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.45" />
            <rect x="9.5" y="5.6" width="5" height="4.8" rx="1.4" fill="currentColor" />
          </svg>
        </span>
        <span className="ui-jbc__title">{title}</span>
        <span className="ui-jbc__task" dir="auto" title={task}>{task}</span>
        <span className="ui-jbc__live" data-on="">
          <svg className="ui-jbc__spin" width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <path d="M12 3.5A8.5 8.5 0 0 1 20.5 12" stroke="currentColor" strokeLinecap="round" strokeWidth="3" />
          </svg>
          Judging
        </span>
        <span className="ui-jbc__sum" aria-live="polite">{ROUND_NAMES[Number(judgedRound)]} · {judged}/{contenders.length - 1}</span>
      </header>

      {narrow ? (
        <div className="ui-jbc__bracket" role="group" aria-label={`${contenders.length} attempts, judged by ${judge}`}>
          {rounds.map((round, r) => (
            <div className="ui-jbc__list" key={r} data-on={String(r) === judgedRound || undefined}>
              <span className="ui-jbc__list-name">{ROUND_NAMES[r]}</span>
              {round.map((pair, i) => {
                const key = `${r}:${i}`;
                const live = judging === key;
                return (
                  <button
                    key={key}
                    type="button"
                    className="ui-jbc__match ui-jbc__match--row"
                    data-key={key}
                    aria-pressed={selected === key}
                    aria-label={`${ROUND_NAMES[r]} ${i + 1}: ${pair.map((id) => byId(id)?.name ?? "to be decided").join(" against ")}${verdicts[key] ? `, ${byId(verdicts[key].winner)?.name ?? ""} won` : live ? ", being judged" : ""}`}
                    data-live={live || undefined}
                    disabled={pair.some((id) => !id)}
                    onKeyDown={(e) => onMatchKey(e, r, i)}
                  >
                    {slot(pair[0], "a", key, r, false)}
                    {slot(pair[1], "b", key, r, false)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="ui-jbc__bracket" role="group" aria-label={`${contenders.length} attempts, judged by ${judge}`} style={{ height: 384 }}>
          <div className="ui-jbc__rounds" aria-hidden="true">
            {ROUND_NAMES.map((name, r) => (
              <span key={name} style={{ left: COL_X[r], width: COL_W }} data-on={String(r) === judgedRound || undefined}>{name}</span>
            ))}
          </div>
          <svg className="ui-jbc__lines" width="680" height="384" aria-hidden="true">
            {rounds.slice(0, -1).flatMap((round, r) => round.flatMap((pair, i) => pair.flatMap((id, s) => {
              const y1 = topFor(r, i) + (s === 0 ? 20 : 60 + SLOT_GAP[r]);
              const y2 = topFor(r + 1, Math.floor(i / 2)) + 20;
              const state = r === 0 ? (verdicts[`${r}:${i}`]?.winner === id ? "won" : "lost") : "open";
              return [<path key={`${r}:${i}:${s}`} className="ui-jbc__line" data-state={state} d={line(COL_X[r] + COL_W, y1, y2, COL_X[r + 1])} />];
            })))}
          </svg>
          {rounds.flatMap((round, r) => round.map((pair, i) => {
            const key = `${r}:${i}`;
            const h = MATCH_H[r];
            const top = topFor(r, i);
            const live = judging === key;
            return (
              <button
                key={key}
                type="button"
                className="ui-jbc__match"
                data-key={key}
                aria-pressed={selected === key}
                aria-label={`${ROUND_NAMES[r]} ${i + 1}: ${pair.map((id) => byId(id)?.name ?? "to be decided").join(" against ")}${verdicts[key] ? `, ${byId(verdicts[key].winner)?.name ?? ""} won` : live ? ", being judged" : ""}`}
                data-live={live || undefined}
                disabled={pair.some((id) => !id)}
                style={{ left: COL_X[r], top, width: COL_W, height: h, "--ui-jbc-gap": `${SLOT_GAP[r]}px` } as CSSProperties}
                onKeyDown={(e) => onMatchKey(e, r, i)}
              >
                {slot(pair[0], "a", key, r, true)}
                {slot(pair[1], "b", key, r, true)}
              </button>
            );
          }))}
        </div>
      )}

      <section className="ui-jbc__panel" aria-label="Match" aria-live="polite" style={{ height: narrow ? 328 : 187 }}>
        <div className="ui-jbc__panel-in">
          <div className="ui-jbc__panel-head">
            <span className="ui-jbc__panel-name">{ROUND_NAMES[selectedPair[0]]} {selectedPair[1] + 1}</span>
            <span className="ui-jbc__panel-meta">{judge} is comparing…</span>
          </div>
          <div className="ui-jbc__versus">
            {selectedIds.map((id) => {
              const c = byId(id);
              if (!c) return null;
              return (
                <div className="ui-jbc__answer" key={id}>
                  <div className="ui-jbc__answer-head">
                    <span className="ui-jbc__tile">{c.icon}</span>
                    <span className="ui-jbc__answer-name" dir="auto">{c.name}</span>
                  </div>
                  <span className="ui-jbc__answer-meta">{c.meta}</span>
                  <p className="ui-jbc__output" dir="auto" tabIndex={0} aria-label={`Answer of ${c.name}`}>{c.output}</p>
                </div>
              );
            })}
          </div>
          {onPick && selectedIds[0] && (
            <div className="ui-jbc__actions">
              <button type="button" className="ui-jbc__btn" onClick={() => byId(selectedIds[0]) && onPick(byId(selectedIds[0])!)}>
                Use this answer <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>
      </section>
    </section>
  );
}

/** Alias kept for the catalog, which imports this preview by its demo name. */
export const JudgeBracketDemo = JudgeBracket;
export default JudgeBracket;

const CSS = `
.ui-jbc { --ui-jbc-card: #ffffff; --ui-jbc-strong: var(--aui-ink, #000000); --ui-jbc-ink: var(--aui-ink, rgba(0, 0, 0, 0.88)); --ui-jbc-text: var(--aui-muted, rgba(0, 0, 0, 0.61)); --ui-jbc-muted: var(--aui-muted, rgba(0, 0, 0, 0.45)); --ui-jbc-faint: var(--aui-placeholder, rgba(0, 0, 0, 0.27)); --ui-jbc-line: var(--aui-border, rgba(0, 0, 0, 0.06)); --ui-jbc-fill: var(--aui-subtle, rgba(0, 0, 0, 0.05)); --ui-jbc-well: var(--aui-subtle, rgba(0, 0, 0, 0.025)); --ui-jbc-hint: rgba(0, 0, 0, 0.012); --ui-jbc-dash: rgba(0, 0, 0, 0.12); --ui-jbc-rail: #e2e2e5; --ui-jbc-won: #b4b4ba; --ui-jbc-path: #83c7fe; --ui-jbc-brand-bg: #008ff519; --ui-jbc-brand-fg: #006dcbf2; --ui-jbc-ok-bg: #00a43319; --ui-jbc-ok-fg: #007d2ee0; --ui-jbc-focus: var(--aui-focus, rgba(0, 96, 226, 0.7)); --ui-jbc-solid: var(--aui-primary, rgba(0, 0, 0, 0.88)); --ui-jbc-on-solid: var(--aui-on-primary, #fcfcfc); --ui-jbc-shine: rgba(0, 0, 0, 0.22); --ui-jbc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); --ui-jbc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -2px rgba(0, 0, 0, 0.12); --ui-jbc-shadow-off: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0), 0 1px 2px 0 rgba(0, 0, 0, 0); --ui-jbc-dim: 0.45; --ui-jbc-ease: cubic-bezier(0.32, 0.72, 0.24, 1); position: relative; box-sizing: border-box; width: 100%; font-family: var(--aui-font, "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); font-size: 13px; font-weight: 400; line-height: 20px; color: var(--ui-jbc-text); text-align: left; -webkit-font-smoothing: antialiased; }
.ui-jbc *, .ui-jbc ::before, .ui-jbc ::after { box-sizing: border-box; }
:where(.ui-jbc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.ui-jbc button:focus-visible { outline: 2px solid var(--ui-jbc-focus); outline-offset: 2px; }
.ui-jbc p { margin: 0; }
.ui-jbc svg { display: block; flex: 0 0 auto; }
.ui-jbc__head { display: flex; align-items: center; gap: 8px; min-width: 0; padding: 0 2px 12px; }
.ui-jbc__mark { display: grid; flex: 0 0 auto; place-items: center; width: 16px; color: var(--ui-jbc-muted); }
.ui-jbc__title { flex: 0 0 auto; font-weight: 500; color: var(--ui-jbc-strong); white-space: nowrap; }
.ui-jbc__task { flex: 0 1 auto; min-width: 0; overflow: hidden; color: var(--ui-jbc-muted); white-space: nowrap; text-overflow: ellipsis; }
.ui-jbc__live { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 4px; height: 18px; margin-left: auto; padding: 0 6px 0 4px; border-radius: calc(var(--aui-radius-sm, 5px) - 1px); background: var(--ui-jbc-brand-bg); font-size: 11px; font-weight: 500; line-height: 16px; color: var(--ui-jbc-brand-fg); white-space: nowrap; opacity: 0; transition: opacity 200ms; }
.ui-jbc__live[data-on] { opacity: 1; }
.ui-jbc__sum { flex: 0 0 auto; min-width: 120px; font-size: 12px; line-height: 16px; color: var(--ui-jbc-muted); text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.ui-jbc__bracket { position: relative; margin-top: 22px; }
.ui-jbc__rounds > span { position: absolute; top: -22px; overflow: hidden; font-size: 10px; font-weight: 500; line-height: 14px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ui-jbc-faint); white-space: nowrap; text-overflow: ellipsis; transition: color 300ms; }
.ui-jbc__rounds > span[data-on] { color: var(--ui-jbc-muted); }
.ui-jbc__lines { position: absolute; top: 0; left: 0; overflow: visible; pointer-events: none; }
.ui-jbc__line { fill: none; stroke: var(--ui-jbc-rail); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; transition: stroke 300ms; }
.ui-jbc__line[data-state="won"] { stroke: var(--ui-jbc-won); }
.ui-jbc__line[data-state="lost"] { stroke-dasharray: 2, 4; }
.ui-jbc__line--path { stroke: var(--ui-jbc-path); stroke-dasharray: 1; stroke-dashoffset: 0; animation: ui-jbc-draw 420ms calc(var(--ui-jbc-step) * 320ms) var(--ui-jbc-ease) both; }
.ui-jbc__match { position: absolute; z-index: 1; display: flex; flex-direction: column; justify-content: space-between; border-radius: calc(var(--aui-radius-lg, 10px) + 1px); transition: opacity 200ms; }
.ui-jbc__match:disabled { cursor: default; }
.ui-jbc__match[data-dim] { opacity: var(--ui-jbc-dim); }
.ui-jbc__match:focus-visible { opacity: 1; }
.ui-jbc__slot { position: relative; display: flex; align-items: center; height: 40px; border-radius: var(--aui-radius-lg, 10px); background: var(--aui-surface, var(--ui-jbc-card)); box-shadow: var(--aui-shadow-card, var(--ui-jbc-shadow)); transition: box-shadow 300ms, background-color 300ms; }
.ui-jbc__match:not(:disabled):hover .ui-jbc__slot:not([data-empty]) { box-shadow: var(--ui-jbc-shadow-hover); }
.ui-jbc__match[aria-pressed="true"] .ui-jbc__slot:not([data-empty]) { box-shadow: var(--ui-jbc-shadow-hover); }
.ui-jbc__bye { padding: 0 10px; font-size: 11.5px; line-height: 16px; color: var(--ui-jbc-faint); }
.ui-jbc__slot[data-empty] { border: 1px dashed var(--ui-jbc-dash); background: var(--ui-jbc-hint); box-shadow: none; }
.ui-jbc__slot[data-lost] { background: transparent; box-shadow: var(--ui-jbc-shadow-off); }
.ui-jbc__slot[data-lost] .ui-jbc__name { color: var(--ui-jbc-muted); }
.ui-jbc__slot[data-lost] .ui-jbc__tile { filter: grayscale(1); opacity: 0.6; }
.ui-jbc__slot-in { display: flex; align-items: center; gap: 7px; width: 100%; min-width: 0; padding: 0 9px 0 10px; }
.ui-jbc__slot-in[data-arrive] { animation: ui-jbc-arrive 420ms var(--ui-jbc-ease) both; }
.ui-jbc__tile { display: grid; flex: 0 0 auto; place-items: center; width: 18px; height: 18px; border-radius: 5px; background: var(--ui-jbc-card); box-shadow: var(--ui-jbc-shadow); transition: filter 300ms, opacity 300ms; }
.ui-jbc__tile > svg { width: 11px; height: 11px; }
.ui-jbc__name { flex: 1 1 0%; min-width: 0; overflow: hidden; font-size: 12.5px; font-weight: 500; line-height: 18px; color: var(--ui-jbc-ink); white-space: nowrap; text-overflow: ellipsis; transition: color 300ms; }
.ui-jbc__score { flex: 0 0 auto; font-size: 11.5px; line-height: 16px; color: var(--ui-jbc-muted); font-variant-numeric: tabular-nums; }
.ui-jbc__slot[data-won] .ui-jbc__score { font-weight: 500; color: var(--ui-jbc-ink); }
.ui-jbc__won { display: grid; flex: 0 0 auto; place-items: center; width: 14px; height: 14px; border-radius: 50%; background: var(--ui-jbc-fill); color: var(--ui-jbc-text); }
.ui-jbc__match[data-live] .ui-jbc__name { background: linear-gradient(90deg, var(--ui-jbc-ink) 40%, var(--ui-jbc-shine) 50%, var(--ui-jbc-ink) 60%) 0 0 / 300% 100% no-repeat; -webkit-background-clip: text; background-clip: text; color: transparent; animation: 900ms linear 0s infinite normal none running ui-jbc-shine; }
.ui-jbc__slot[data-champ] { box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--aui-blue, #0190fe) 30%, transparent), 0 2px 8px -3px color-mix(in srgb, var(--aui-blue, #0190fe) 25%, transparent); transition-delay: calc(var(--ui-jbc-rounds, 3) * 320ms - 320ms); }
.ui-jbc__cup { display: grid; flex: 0 0 auto; place-items: center; width: 18px; height: 18px; border-radius: 5px; background: var(--ui-jbc-brand-bg); color: var(--ui-jbc-brand-fg); animation: ui-jbc-pop 300ms calc(var(--ui-jbc-rounds, 3) * 320ms - 200ms) var(--ui-jbc-ease) both; }
.ui-jbc[data-narrow] .ui-jbc__bracket { display: grid; gap: 14px; margin-top: 0; }
.ui-jbc__list { display: grid; gap: 6px; }
.ui-jbc__list-name { font-size: 10px; font-weight: 500; line-height: 14px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--ui-jbc-faint); }
.ui-jbc__list[data-on] .ui-jbc__list-name { color: var(--ui-jbc-muted); }
.ui-jbc__match--row { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px; }
.ui-jbc__match--row .ui-jbc__slot { height: 36px; }
.ui-jbc[data-narrow] .ui-jbc__versus { grid-template-columns: minmax(0, 1fr); }
.ui-jbc__match--row .ui-jbc__slot-in { gap: 6px; padding: 0 8px; }
.ui-jbc__match--row .ui-jbc__name { font-size: 12px; }
.ui-jbc[data-narrow] .ui-jbc__slot[data-champ] .ui-jbc__tile { display: none; }
.ui-jbc[data-narrow] .ui-jbc__slot-in[data-arrive] { animation-name: ui-jbc-fade; }
.ui-jbc__panel { margin-top: 18px; overflow: hidden; border-radius: calc(var(--aui-radius-lg, 10px) + 2px); background: var(--aui-surface, var(--ui-jbc-card)); box-shadow: var(--aui-shadow-card, var(--ui-jbc-shadow)); transition: height 280ms var(--ui-jbc-ease); }
.ui-jbc__panel-in { display: grid; gap: 10px; padding: 12px 14px; animation: 220ms ease 0s 1 normal both running ui-jbc-fade; }
.ui-jbc__panel-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ui-jbc__panel-name { flex: 0 0 auto; font-weight: 500; color: var(--ui-jbc-strong); }
.ui-jbc__panel-meta { min-width: 0; margin-left: auto; overflow: hidden; font-size: 12px; line-height: 16px; color: var(--ui-jbc-muted); white-space: nowrap; text-overflow: ellipsis; }
.ui-jbc__versus { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }
.ui-jbc__answer { display: grid; align-content: start; gap: 4px; min-width: 0; padding: 9px 10px 10px; border-radius: calc(var(--aui-radius-lg, 10px) - 1px); background: var(--ui-jbc-well); box-shadow: inset 0 0 0 0.5px var(--ui-jbc-line); transition: opacity 300ms; }
.ui-jbc__answer[data-lost] { opacity: 0.6; }
.ui-jbc__answer-head { display: flex; align-items: center; gap: 7px; min-width: 0; }
.ui-jbc__answer-name { flex: 1 1 0%; min-width: 0; overflow: hidden; font-size: 12.5px; font-weight: 500; line-height: 18px; color: var(--ui-jbc-ink); white-space: nowrap; text-overflow: ellipsis; }
.ui-jbc__answer[data-won] .ui-jbc__score { font-weight: 500; color: var(--ui-jbc-ink); }
.ui-jbc__badge { display: inline-flex; flex: 0 0 auto; align-items: center; height: 16px; padding: 0 5px; border-radius: calc(var(--aui-radius-sm, 5px) - 1px); background: var(--ui-jbc-brand-bg); font-size: 10.5px; font-weight: 500; line-height: 16px; color: var(--ui-jbc-brand-fg); white-space: nowrap; animation: ui-jbc-pop 260ms var(--ui-jbc-ease) both; }
.ui-jbc__answer-meta { font-size: 11px; line-height: 16px; color: var(--ui-jbc-faint); font-variant-numeric: tabular-nums; }
.ui-jbc__output { max-height: 72px; overflow: auto; overscroll-behavior: contain; border-radius: 4px; font-size: 12px; line-height: 18px; color: var(--ui-jbc-text); white-space: pre-line; overflow-wrap: anywhere; scrollbar-width: thin; outline: none; }
.ui-jbc__output:focus-visible { outline: 2px solid var(--ui-jbc-focus); outline-offset: 2px; }
.ui-jbc__reason { font-size: 12.5px; line-height: 18px; color: var(--ui-jbc-text); overflow-wrap: anywhere; }
.ui-jbc__actions { display: flex; justify-content: flex-end; }
.ui-jbc__btn { display: inline-flex; align-items: center; height: 24px; padding: 0 9px; border-radius: calc(var(--aui-radius-sm, 5px) + 1px); background: var(--ui-jbc-solid); font-size: 12px; font-weight: 500; color: var(--ui-jbc-on-solid); white-space: nowrap; transition: opacity 160ms; }
.ui-jbc__btn:hover { opacity: 0.88; }
.ui-jbc__btn:active { transform: scale(0.97); }
.ui-jbc__spin { animation: 900ms linear 0s infinite normal none running ui-jbc-spin; }
@media (hover: hover) { .ui-jbc__match:not(:disabled):hover .ui-jbc__slot:not([data-empty]) { box-shadow: var(--ui-jbc-shadow-hover); } }
@media (pointer: coarse) { .ui-jbc__btn { height: 32px; padding: 0 12px; } }
@media (prefers-reduced-motion: reduce) {
  .ui-jbc *, .ui-jbc ::before, .ui-jbc ::after { animation: auto ease 0s 1 normal none running none !important; transition: none !important; }
  .ui-jbc__match[data-live] .ui-jbc__name { background: none; color: var(--ui-jbc-ink); }
}
:where(.dark, [data-theme="dark"]) .ui-jbc { --ui-jbc-card: #1c1c1f; --ui-jbc-strong: var(--aui-ink, #ffffff); --ui-jbc-ink: var(--aui-ink, rgba(255, 255, 255, 0.9)); --ui-jbc-text: var(--aui-muted, rgba(255, 255, 255, 0.62)); --ui-jbc-muted: var(--aui-muted, rgba(255, 255, 255, 0.45)); --ui-jbc-faint: var(--aui-placeholder, rgba(255, 255, 255, 0.28)); --ui-jbc-line: var(--aui-border, rgba(255, 255, 255, 0.08)); --ui-jbc-fill: var(--aui-subtle, rgba(255, 255, 255, 0.07)); --ui-jbc-well: var(--aui-subtle, rgba(255, 255, 255, 0.035)); --ui-jbc-hint: rgba(255, 255, 255, 0.015); --ui-jbc-dash: rgba(255, 255, 255, 0.14); --ui-jbc-rail: #333338; --ui-jbc-won: #5a5a61; --ui-jbc-path: var(--aui-blue, #4fb0fe); --ui-jbc-brand-bg: #0077ff3a; --ui-jbc-brand-fg: #70b8ff; --ui-jbc-ok-bg: #00f04a1f; --ui-jbc-ok-fg: var(--aui-green, #5fc88a); --ui-jbc-focus: var(--aui-focus, rgba(77, 141, 255, 0.8)); --ui-jbc-solid: var(--aui-primary, rgba(255, 255, 255, 0.92)); --ui-jbc-on-solid: var(--aui-on-primary, #141416); --ui-jbc-shine: rgba(255, 255, 255, 0.35); --ui-jbc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); --ui-jbc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px -2px rgba(0, 0, 0, 0.5); --ui-jbc-shadow-off: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 1px 2px 0 rgba(0, 0, 0, 0); }
:where(.dark, [data-theme="dark"]) .ui-jbc__slot[data-champ] { box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--aui-blue, #4fb0fe) 40%, transparent), 0 2px 8px -3px rgba(0, 0, 0, 0.5); }
@keyframes ui-jbc-draw { 0% { stroke-dashoffset: 1; } 100% { stroke-dashoffset: 0; } }
@keyframes ui-jbc-arrive { 0% { opacity: 0; transform: translateX(-28px); } }
@keyframes ui-jbc-pop { 0% { opacity: 0; scale: 0.9; } }
@keyframes ui-jbc-fade { 0% { opacity: 0; } }
@keyframes ui-jbc-spin { 100% { transform: rotate(360deg); } }
@keyframes ui-jbc-shine { 0% { background-position: 100% 0; } 100% { background-position: 0 0; } }
`;
