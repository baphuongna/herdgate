/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useId, useState } from "react";
import { ToolCallsNetwork, MS, type NetworkAgent, type NetworkCall } from "./index";

const ClaudeIcon = () => (
  <svg viewBox="0 0 1200 1200" aria-hidden="true">
    <path
      fill="#D97757"
      d="M 233.959793 800.214905 L 468.644287 668.536987 L 472.590637 657.100647 L 468.644287 650.738403 L 457.208069 650.738403 L 417.986633 648.322144 L 283.892639 644.69812 L 167.597321 639.865845 L 54.926208 633.825623 L 26.577238 627.785339 L 3.3e-05 592.751709 L 2.73832 575.27533 L 26.577238 559.248352 L 60.724873 562.228149 L 136.187973 567.382629 L 249.422867 575.194763 L 331.570496 580.026978 L 453.261841 592.671082 L 472.590637 592.671082 L 475.328857 584.859009 L 468.724915 580.026978 L 463.570557 575.194763 L 346.389313 495.785217 L 219.543671 411.865906 L 153.100723 363.543762 L 117.181267 339.060425 L 99.060455 316.107361 L 91.248367 266.01355 L 123.865784 230.093994 L 167.677887 233.073853 L 178.872513 236.053772 L 223.248367 270.201477 L 318.040283 343.570496 L 441.825592 434.738342 L 459.946411 449.798706 L 467.194672 444.64447 L 468.080597 441.020203 L 459.946411 427.409485 L 392.617493 305.718323 L 320.778564 181.932983 L 288.80542 130.630859 L 280.348999 99.865845 C 277.369171 87.221436 275.194641 76.590698 275.194641 63.624268 L 312.322174 13.20813 L 332.8591 6.604126 L 382.389313 13.20813 L 403.248352 31.328979 L 434.013519 101.71814 L 483.865753 212.537048 L 561.181274 363.221497 L 583.812134 407.919434 L 595.892639 449.315491 L 600.40271 461.959839 L 608.214783 461.959839 L 608.214783 454.711609 L 614.577271 369.825623 L 626.335632 265.61084 L 637.771851 131.516846 L 641.718201 93.745117 L 660.402832 48.483276 L 697.530334 24.000122 L 726.52356 37.852417 L 750.362549 72 L 747.060486 94.067139 L 732.886047 186.201416 L 705.100708 330.52356 L 686.979919 427.167847 L 697.530334 427.167847 L 709.61084 415.087341 L 758.496704 350.174561 L 840.644348 247.490051 L 876.885925 206.738342 L 919.167847 161.71814 L 946.308838 140.29541 L 997.61084 140.29541 L 1035.38269 196.429626 L 1018.469849 254.416199 L 965.637634 321.422852 L 921.825562 378.201538 L 859.006714 462.765259 L 819.785278 530.41626 L 823.409424 535.812073 L 832.75177 534.92627 L 974.657776 504.724915 L 1051.328979 490.872559 L 1142.818848 475.167786 L 1184.214844 494.496582 L 1188.724854 514.147644 L 1172.456421 554.335693 L 1074.604126 578.496765 L 959.838989 601.449829 L 788.939636 641.879272 L 786.845764 643.409485 L 789.261841 646.389343 L 866.255127 653.637634 L 899.194702 655.409424 L 979.812134 655.409424 L 1129.932861 666.604187 L 1169.154419 692.537109 L 1192.671265 724.268677 L 1188.724854 748.429688 L 1128.322144 779.194641 L 1046.818848 759.865845 L 856.590759 714.604126 L 791.355774 698.335754 L 782.335693 698.335754 L 782.335693 703.731567 L 836.69812 756.885986 L 936.322205 846.845581 L 1061.073975 962.81897 L 1067.436279 991.490112 L 1051.409424 1014.120911 L 1034.496704 1011.704712 L 924.885986 929.234924 L 882.604126 892.107544 L 786.845764 811.48999 L 780.483276 811.48999 L 780.483276 819.946289 L 802.550415 852.241699 L 919.087341 1027.409424 L 925.127625 1081.127686 L 916.671204 1098.604126 L 886.469849 1109.154419 L 853.288696 1103.114136 L 785.073914 1007.355835 L 714.684631 899.516785 L 657.906067 802.872498 L 650.979858 806.81897 L 617.476624 1167.704834 L 601.771851 1186.147705 L 565.530212 1200 L 535.328857 1177.046997 L 519.302124 1139.919556 L 535.328857 1066.550537 L 554.657776 970.792053 L 570.362488 894.68457 L 584.536926 800.134277 L 592.993347 768.724976 L 592.429626 766.630859 L 585.503479 767.516968 L 514.22821 865.369263 L 405.825531 1011.865906 L 320.053711 1103.677979 L 299.516815 1111.812256 L 263.919525 1093.369263 L 267.221497 1060.429688 L 287.114136 1031.114136 L 405.825531 880.107361 L 477.422913 786.52356 L 523.651062 732.483276 L 523.328918 724.671265 L 520.590698 724.671265 L 205.288605 929.395935 L 149.154434 936.644409 L 124.993355 914.01355 L 127.973183 876.885986 L 139.409409 864.80542 L 234.201385 799.570435 L 233.879227 799.8927 Z"
    />
  </svg>
);

const OpenAIIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-tcnc-ink, #000)" }}>
    <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
  </svg>
);

const GeminiIcon = () => {
  const id = `gm${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="24" x2="24" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1C7DFF" />
          <stop offset="0.52" stopColor="#1C69FF" />
          <stop offset="1" stopColor="#B04DFF" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
      />
    </svg>
  );
};

const GitHubIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-tcnc-ink, #181717)" }}>
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const NotionIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-tcnc-ink, #000)" }}>
    <path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" />
  </svg>
);

const SlackIcon = () => (
  <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
    <path d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z" fill="#36C5F0" />
    <path d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z" fill="#36C5F0" />
    <g transform="translate(26.28 0)">
      <path d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z" fill="#2EB67D" />
      <path d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z" fill="#2EB67D" />
    </g>
    <g transform="translate(0 26.28)">
      <path d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z" fill="#E01E5A" />
      <path d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z" fill="#E01E5A" />
    </g>
    <g transform="translate(26.28 26.28)">
      <path d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z" fill="#ECB22E" />
      <path d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z" fill="#ECB22E" />
    </g>
  </svg>
);

const LinearIcon = () => (
  <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
    <path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" />
  </svg>
);

const BrowserIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="#0a84ff" strokeWidth="1.8" />
    <path d="M3.5 12h17M12 3c-2.4 2.6-3.5 5.6-3.5 9s1.1 6.4 3.5 9c2.4-2.6 3.5-5.6 3.5-9S14.4 5.6 12 3Z" stroke="#0a84ff" strokeWidth="1.8" strokeLinejoin="round" />
  </svg>
);

const TerminalIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2.5" y="4" width="19" height="16" rx="3.5" fill="#3a3a3c" />
    <path d="M7 9.5l3 2.5-3 2.5M12.5 15h4.5" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const AGENTS: NetworkAgent[] = [
  { id: "planner", name: "Planner" },
  { id: "researcher", name: "Researcher" },
  { id: "coder", name: "Coder" },
  { id: "tests", name: "Test Runner" },
  { id: "writer", name: "Writer" },
];

const PROMPTS: Record<string, string> = {
  planner: "You are the Planner. Break the release into tasks, hand them out and decide when it ships.",
  researcher: "You are the Researcher. Find the cause, cite the code and the docs, keep it short.",
  coder: "You are the Coder. Make the smallest change that fixes it, with tests.",
  tests: "You are the Test Runner. Run the suite, read the failures, report what broke and why.",
  writer: "You are the Writer. Plain words, one idea per sentence, no marketing.",
};

const MODELS: Record<string, { model: string; icon: React.ReactNode }> = {
  planner: { model: "claude-opus-5.5", icon: <ClaudeIcon /> },
  researcher: { model: "gemini-3-pro", icon: <GeminiIcon /> },
  coder: { model: "gpt-5.5-codex", icon: <OpenAIIcon /> },
  tests: { model: "gpt-5.5-mini", icon: <OpenAIIcon /> },
  writer: { model: "claude-sonnet-5.5", icon: <ClaudeIcon /> },
};

const TOOL_ICONS: Record<string, React.ReactNode> = {
  github: <GitHubIcon />,
  notion: <NotionIcon />,
  slack: <SlackIcon />,
  linear: <LinearIcon />,
  shell: <TerminalIcon />,
  browser: <BrowserIcon />,
};

const llm = (
  id: string,
  agent: string,
  detail: string,
  start: number,
  dur: number,
  tokensIn: number,
  tokensOut: number,
  extra: { ttft?: number; q?: number; response?: string } & Partial<NetworkCall> = {},
): NetworkCall => {
  const model = MODELS[agent];
  const { ttft, q, response, ...rest } = extra;
  return {
    id,
    agent,
    kind: "llm",
    name: model.model,
    detail,
    icon: model.icon,
    status: "done",
    start: start * MS,
    end: (start + dur) * MS,
    phases: { queued: (q ?? 0.08) * MS, waiting: (ttft ?? 0.9) * MS },
    tokensIn,
    tokensOut,
    code: 200,
    request: {
      model: model.model,
      max_tokens: 4096,
      temperature: 0.2,
      messages: [
        { role: "system", content: PROMPTS[agent] },
        {
          role: "user",
          content: `${detail[0].toUpperCase()}${detail.slice(1)} – Ship v2.4: invoice totals are off by 1¢ when a line has three decimals.`,
        },
      ],
      tools: ["github.search_code", "notion.fetch_page", "shell.run"],
    },
    response: {
      id: `msg_${id}7f3a`,
      stop_reason: "end_turn",
      content: response ?? `Done – ${detail}.`,
      usage: { input_tokens: tokensIn, output_tokens: tokensOut },
    },
    ...rest,
  };
};

const tool = (
  id: string,
  agent: string,
  name: string,
  detail: string,
  start: number,
  dur: number,
  bytes: number,
  request: unknown,
  response: unknown,
  extra: { q?: number } & Partial<NetworkCall> = {},
): NetworkCall => {
  const { q, ...rest } = extra;
  return {
    id,
    agent,
    kind: "tool",
    name,
    detail,
    icon: TOOL_ICONS[name.split(".")[0]],
    status: "done",
    start: start * MS,
    end: (start + dur) * MS,
    phases: { queued: (q ?? 0.05) * MS },
    bytes,
    code: 200,
    request,
    response,
    ...rest,
  };
};

const ghSearch = (q: string, total: number, hits: string[]) => ({
  request: { q, repo: "acme/billing", per_page: 30 },
  response: {
    total_count: total,
    items: hits.map((hit) => ({
      path: hit.split(":")[0],
      line: Number(hit.split(":")[1]),
    })),
  },
});

const shell = (
  cmd: string,
  stdout: string,
  exit = 0,
): [{ cmd: string; cwd: string; timeout_ms: number }, { exit_code: number; stdout: string }] => [
  { cmd, cwd: "~/acme/billing", timeout_ms: 120000 },
  { exit_code: exit, stdout },
];

const searchRound = ghSearch("round( path:billing/", 14, [
  "billing/totals.ts:42",
  "billing/totals.ts:88",
  "billing/tax.ts:17",
]);
const searchToFixed = ghSearch("toFixed( path:billing/", 6, [
  "billing/format.ts:12",
  "billing/totals.ts:91",
]);
const searchTaxRate = ghSearch("taxRate path:billing/", 22, [
  "billing/tax.ts:8",
  "billing/tax.ts:31",
  "billing/invoice.ts:140",
]);
const searchLineTotal = ghSearch("lineTotal(", 9, [
  "billing/invoice.ts:64",
  "billing/credit-note.ts:22",
]);
const searchMerged = ghSearch("is:merged merged:>2026-11-18", 7, ["#471", "#474", "#478"]);
const searchTests = ghSearch("tax path:billing/**/*.test.ts", 4, [
  "billing/tax.test.ts:1",
  "billing/invoice.test.ts:12",
]);

const DEMO_CALLS: NetworkCall[] = [
  llm("p1", "planner", "plan the release", 0, 7.4, 4210, 1850, {
    ttft: 1.4,
    q: 0.12,
    response: "Five tasks: find the cause, fix it, test it, write the changelog and the help article, ship behind a review.",
  }),
  tool(
    "n1", "planner", "notion.fetch_page", "Release checklist", 7.6, 1.1, 24800,
    { page_id: "c41f…9e2", format: "markdown" },
    { title: "Release checklist", last_edited: "2026-11-21", blocks: 38 },
  ),
  llm("p2", "planner", "split into tasks", 8.9, 5.2, 6120, 1240),
  llm("r1", "researcher", "find the rounding bug", 14.3, 4.6, 3820, 620, { q: 0.4, ttft: 1.1 }),
  tool(
    "r2", "researcher", "github.search_code", "round( in billing/", 19.1, 1.3, 18400,
    searchRound.request, searchRound.response,
  ),
  tool(
    "r3", "researcher", "github.search_code", "toFixed( in billing/", 19.2, 1.1, 9600,
    searchToFixed.request, searchToFixed.response,
  ),
  tool(
    "r4", "researcher", "github.search_code", "taxRate in billing/", 19.3, 1.6, 31200,
    searchTaxRate.request, searchTaxRate.response,
  ),
  tool(
    "r5", "researcher", "notion.fetch_page", "Billing rules", 21, 1.8, 142000,
    { page_id: "a9d2…41c", format: "markdown" },
    {
      title: "Billing rules",
      content: "Taxes are added per line, then rounded. Discounts are applied before tax.",
    },
  ),
  tool(
    "r6", "researcher", "browser.open", "stripe.com/docs/currencies", 21.2, 3.4, 486000,
    { url: "https://stripe.com/docs/currencies", wait_until: "networkidle" },
    { status: 200, title: "Supported currencies", text: "Amounts are integers in the smallest currency unit…" },
  ),
  llm("r7", "researcher", "summarize the findings", 25, 6.1, 12400, 1480, {
    ttft: 1.3,
    response: "Totals round per line in billing/totals.ts:42, then again per invoice – a line with three decimals loses a cent.",
  }),
  llm("c1", "coder", "read billing/totals.ts", 31.6, 5.4, 9080, 940, { q: 0.3, ttft: 0.8 }),
  tool(
    "c2", "coder", "shell.run", "git checkout -b fix/rounding", 37.2, 0.6, 312,
    ...shell("git checkout -b fix/invoice-rounding", "Switched to a new branch 'fix/invoice-rounding'"),
  ),
  tool(
    "c3", "coder", "github.search_code", "callers of lineTotal", 37.9, 1.2, 12100,
    searchLineTotal.request, searchLineTotal.response,
  ),
  llm("c4", "coder", "write the fix", 39.4, 11.8, 12200, 4120, {
    ttft: 1,
    response: "Round once per invoice, after tax, half to even. Lines keep full precision. 5 files, +128 −41.",
  }),
  tool(
    "c5", "coder", "shell.run", "apply patch – 5 files", 51.4, 0.9, 1840,
    ...shell("git apply fix.patch", "5 files changed, 128 insertions(+), 41 deletions(-)"),
  ),
  tool(
    "t1", "tests", "shell.run", "npm test -- billing", 52.6, 9.8, 64200,
    ...shell(
      "npm test -- billing",
      "FAIL billing/tax.test.ts\n  ✕ rounds half to even (12 ms)\n  ✕ keeps the line precision (4 ms)\n\nTests: 2 failed, 310 passed, 312 total",
      1,
    ),
    {
      status: "failed",
      code: "exit 1",
      error: "2 of 312 tests failed – billing/tax.test.ts: rounds half to even, keeps the line precision.",
    },
  ),
  llm("t2", "tests", "read the failures", 62.6, 3.1, 7800, 410, {
    ttft: 0.5,
    response: "tax.test.ts expects 48.00 – the fix rounds half up, the spec says half to even.",
  }),
  llm("c6", "coder", "fix half-to-even", 66, 6.4, 9100, 1650, { ttft: 0.9 }),
  tool(
    "c7", "coder", "shell.run", "apply patch – 1 file", 72.6, 0.5, 420,
    ...shell("git apply fix-2.patch", "1 file changed, 6 insertions(+), 3 deletions(-)"),
  ),
  tool(
    "t3", "tests", "shell.run", "npm test -- billing", 73.4, 8.9, 61800,
    ...shell(
      "npm test -- billing",
      "PASS billing/totals.test.ts (88)\nPASS billing/tax.test.ts (64)\nPASS billing/invoice.test.ts (160)\n\nTests: 312 passed, 312 total",
    ),
  ),
  tool(
    "t4", "tests", "browser.open", "staging.acme.dev/invoices", 82.6, 1.4, 1180,
    {
      url: "https://staging.acme.dev/invoices/INV-2041",
      wait_until: "networkidle",
      screenshot: true,
    },
    {
      status: 401,
      error: "unauthorized",
      message: "The session expired at 10:41. Sign in again.",
    },
    {
      status: "failed",
      code: 401,
      error: "401 Unauthorized – the staging session expired, so the invoice screenshot wasn't taken.",
    },
  ),
  llm("t5", "tests", "skip the visual check", 84.2, 2.2, 3200, 180, { ttft: 0.4 }),
  tool(
    "c8", "coder", "github.create_pull_request", "#482 Round once per invoice", 86.6, 2.6, 24100,
    { head: "fix/invoice-rounding", base: "main", title: "Round once per invoice", draft: false },
    { number: 482, url: "https://github.com/acme/billing/pull/482", files_changed: 6, additions: 134, deletions: 44 },
    { code: 201 },
  ),
  llm("w1", "writer", "draft the changelog", 89.4, 7.6, 7400, 1320, {
    ttft: 1.2,
    retries: [
      { start: 87 * MS, duration: 320, code: 429, error: "Too Many Requests – retry after 2s" },
    ],
    response: "Invoice totals now round once, after tax – no more cent-off totals on lines with three decimals.",
  }),
  tool(
    "w2", "writer", "notion.fetch_page", "Changelog template", 89.5, 0.9, 8200,
    { page_id: "77be…0aa", format: "markdown" },
    { title: "Changelog template", blocks: 9 },
  ),
  tool(
    "w3", "writer", "github.search_code", "merged since v2.3", 89.6, 1.4, 14600,
    searchMerged.request, searchMerged.response,
  ),
  llm("p3", "planner", "review PR #482", 89.8, 9.6, 16800, 1960, {
    ttft: 2.1,
    response: "Approve with one nit: name the rounding mode in the function, not in a comment.",
  }),
  llm("r8", "researcher", "check the edge cases", 92, 5.8, 8800, 960),
  llm("w4", "writer", "write the help article", 97.4, 10.2, 9200, 2840, { ttft: 0.9 }),
  tool(
    "r9", "researcher", "browser.open", "en.wikipedia.org/wiki/Rounding", 98, 2.1, 312000,
    { url: "https://en.wikipedia.org/wiki/Rounding#Rounding_half_to_even" },
    { status: 200, title: "Rounding – Wikipedia" },
  ),
  tool(
    "p4", "planner", "github.search_code", "tests touching tax", 99.6, 1, 7900,
    searchTests.request, searchTests.response,
  ),
  tool(
    "p5", "planner", "linear.create_issue", "BIL-519 Backfill rounded totals", 101, 0.9, 2100,
    { team: "BIL", title: "Backfill rounded totals", priority: 2 },
    { id: "BIL-519", url: "https://linear.app/acme/issue/BIL-519" },
    { code: 201 },
  ),
  tool(
    "p6", "planner", "linear.create_issue", "BIL-520 Staging login for bots", 101.2, 0.8, 2040,
    { team: "BIL", title: "Staging login for bots", priority: 3 },
    { id: "BIL-520", url: "https://linear.app/acme/issue/BIL-520" },
    { code: 201 },
  ),
  llm("c9", "coder", "address the review", 101.6, 7.2, 10200, 1180),
  tool(
    "w5", "writer", "notion.fetch_page", "Help center – Invoices", 107.8, 1.3, 56000,
    { page_id: "e012…7c4", format: "markdown" },
    { title: "Help center – Invoices", blocks: 64 },
  ),
  tool(
    "c10", "coder", "shell.run", "git push", 109, 1.6, 640,
    ...shell(
      "git push origin fix/invoice-rounding",
      "To github.com:acme/billing.git\n   3f2a1c0..9b41e7d  fix/invoice-rounding",
    ),
  ),
  llm("w6", "writer", "tighten the copy", 109.4, 4.8, 5600, 820),
  tool(
    "t6", "tests", "shell.run", "npm test -- billing", 110.8, 8.4, 62400,
    ...shell("npm test -- billing", "Tests: 312 passed, 312 total"),
  ),
  tool(
    "w7", "writer", "slack.post_message", "#releases – draft", 114.4, 0.7, 1200,
    { channel: "#releases", text: "Draft changelog for v2.4 – have a look before 3pm." },
    { ok: true, ts: "1764062210.4" },
  ),
  llm("p7", "planner", "go / no-go", 119.4, 6.2, 11600, 940, {
    ttft: 1.6,
    response: "Go. Tests pass, the review is addressed, the changelog is ready.",
  }),
  tool(
    "c11", "coder", "shell.run", "npm run build", 119.6, 7.8, 9400,
    ...shell("npm run build", "✓ built in 7.6s"),
  ),
  llm("r10", "researcher", "final check", 120, 4.4, 6400, 380),
  tool(
    "p8", "planner", "slack.post_message", "#releases – Ship v2.4", 125.8, 0.8, 1400,
    { channel: "#releases", text: "v2.4 is out – invoice totals round once, after tax." },
    { ok: true, ts: "1764062290.1" },
  ),
  tool(
    "p9", "planner", "linear.create_issue", "BIL-521 Watch rounding", 126, 0.7, 2080,
    { team: "BIL", title: "Watch rounding complaints for a week", priority: 3 },
    { id: "BIL-521" },
    { code: 201 },
  ),
  llm("w9", "writer", "summary for the team", 126, 5.6, 4800, 760),
  tool(
    "w8", "writer", "slack.post_message", "#support – heads-up", 126.4, 0.9, 1300,
    { channel: "#support", text: "Heads-up: totals on old invoices may change by 1¢ after the backfill." },
    { ok: true, ts: "1764062301.8" },
  ),
  tool(
    "t7", "tests", "shell.run", "smoke test", 127.2, 4.1, 12600,
    ...shell("npm run smoke", "✓ 18 checks"),
  ),
  llm("p10", "planner", "wrap up", 128.4, 5.6, 9400, 620, { ttft: 0.8 }),
];

const DEMO_END = Math.max(...DEMO_CALLS.map((c) => c.end ?? 0));
const REPLAY_START = 58 * MS;
const REPLAY_SPEED = 1.5;

/** Rebuild the calls as they looked at time `at` (live replay). */
const replay = (at: number): NetworkCall[] =>
  DEMO_CALLS.filter(
    (c) => (c.start ?? 0) <= at || (c.retries?.[0] && c.retries[0].start !== undefined && c.retries[0].start <= at),
  ).map((c) => {
    if (at >= (c.end ?? 0)) return c;
    const queued = c.phases?.queued ?? 0;
    const retry = c.retries?.[0];
    if (retry && retry.start !== undefined && at < retry.start + (retry.duration ?? 0))
      return {
        ...c,
        status: "running",
        start: retry.start,
        end: undefined,
        retries: undefined,
        phases: { queued: 0 },
        response: undefined,
        tokensOut: undefined,
        code: undefined,
      };
    if (at < (c.start ?? 0))
      return { ...c, status: "queued", end: undefined, response: undefined, tokensOut: undefined, code: undefined };
    if (at < (c.start ?? 0) + queued)
      return {
        ...c,
        status: "queued",
        end: undefined,
        response: undefined,
        tokensIn: undefined,
        tokensOut: undefined,
        bytes: undefined,
      };
    const waiting = c.phases?.waiting ?? 0;
    if (c.kind === "llm") {
      const streaming = at >= (c.start ?? 0) + queued + waiting;
      const progress = streaming
        ? Math.min(
            1,
            (at - (c.start ?? 0) - queued - waiting) /
              Math.max(1, (c.end ?? at) - (c.start ?? 0) - queued - waiting),
          )
        : 0;
      return {
        ...c,
        status: "running",
        end: undefined,
        phases: streaming ? { queued, waiting } : { queued },
        tokensOut: streaming ? Math.round((c.tokensOut ?? 0) * progress) : undefined,
        response: undefined,
        code: undefined,
      };
    }
    return { ...c, status: "running", end: undefined, response: undefined, bytes: undefined, code: undefined };
  });

const replayCache = new Map<string, NetworkCall>();
const stableReplay = (calls: NetworkCall[]) =>
  calls.map((c) => (c.end === undefined || replayCache.get(c.id) === c || replayCache.set(c.id, c), c));

export function ToolCallsNetworkDemo() {
  const [now, setNow] = useState(REPLAY_START);
  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(() => {
      const next = Math.min(DEMO_END, REPLAY_START + (performance.now() - started) * REPLAY_SPEED);
      setNow(next);
      if (next >= DEMO_END) window.clearInterval(timer);
    }, 100);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div style={{ width: "100%", maxWidth: 900 }}>
      <ToolCallsNetwork
        title="Ship v2.4 – tool calls"
        calls={stableReplay(replay(now))}
        agents={AGENTS}
        now={now}
        live={now < DEMO_END}
      />
    </div>
  );
}
