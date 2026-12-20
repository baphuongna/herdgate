/* Local preview rebuilt from the upstream Clean preview's rendered DOM and motion. */
"use client";

import { useEffect, useState } from "react";
import { MemoryGraph, type Memory, type MemoryTool } from "./index";
import "./demo.css";

const github = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-mgc-strong, #181717)" }}><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" /></svg>;
const linear = <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true"><path d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z" /></svg>;
const notion = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-mgc-strong, #000)" }}><path d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z" /></svg>;
const figma = <svg viewBox="0 0 38 57" aria-hidden="true"><path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" /><path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" /><path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" /><path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" /><path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" /></svg>;
const figmaArtifact = <svg viewBox="0 0 38 57"><path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" /><path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" /><path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" /><path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" /><path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" /></svg>;
const vercel = <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ color: "var(--ui-mgc-strong, #000)" }}><path d="M24 22.525H0l12-21.05 12 21.05z" /></svg>;
const slack = <svg viewBox="0 0 49.883 49.877" aria-hidden="true"><path d="M18.355 10.478a5.24 5.24 0 1 1 5.239-5.239v5.24zm.003 2.642a5.24 5.24 0 0 1 0 10.478H5.24a5.24 5.24 0 0 1 0-10.478z" fill="#36C5F0" /><path d="M39.404 18.359a5.24 5.24 0 1 1 5.24 5.24h-5.24zm-2.646.003a5.24 5.24 0 0 1-10.478 0V5.239a5.24 5.24 0 0 1 10.478 0z" fill="#2EB67D" /><path d="M10.478 31.519a5.24 5.24 0 1 1-5.239-5.239h5.24zm2.638.003a5.24 5.24 0 0 1 10.478 0v13.118a5.24 5.24 0 0 1-10.478 0z" fill="#E01E5A" /><path d="M31.519 39.396a5.24 5.24 0 1 1-5.239 5.24v-5.24zm0-2.638a5.24 5.24 0 0 1 0-10.478h13.118a5.24 5.24 0 0 1 0 10.478z" fill="#ECB22E" /></svg>;
const gmail = <svg viewBox="52 42 88 66" aria-hidden="true"><path fill="#4285F4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" /><path fill="#34A853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" /><path fill="#FBBC04" d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2" /><path fill="#EA4335" d="M72 74V48l24 18 24-18v26L96 92" /><path fill="#C5221F" d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2" /></svg>;
const drive = <svg viewBox="0 0 87.3 78" aria-hidden="true"><path fill="#0066DA" d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" /><path fill="#00AC47" d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z" /><path fill="#EA4335" d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" /><path fill="#00832D" d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" /><path fill="#2684FC" d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" /><path fill="#FFBA00" d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" /></svg>;

const chat = <svg viewBox="0 0 24 24"><path d="M9 3.5h9A3 3 0 0 1 21 6.5v6a3 3 0 0 1-3 3h-.5V18l-3-2.5H9a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z" fill="#00A1FF" /><path d="M3 9.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v5.5a3 3 0 0 1-3 3H9.2L5.5 21v-3H6a3 3 0 0 1-3-3z" fill="#3CC7FF" /></svg>;
const pdf = <svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="5" fill="#B30B00" /><path d="M17.6 14.05c-.62-.63-2.3-.37-2.7-.32-.6-.57-1-1.27-1.15-1.52.21-.62.36-1.24.37-1.9 0-.57-.23-1.19-.87-1.19-.23 0-.45.14-.57.33-.28.48-.17 1.45.27 2.45a15.7 15.7 0 0 1-1.03 2.58c-.95.37-2.95 1.29-3.14 2.3-.06.3.04.6.27.79.23.18.5.25.78.25 1.13 0 2.26-1.55 3.03-2.89.65-.21 1.67-.52 2.69-.7 1.2 1.06 2.25 1.23 2.79 1.23.73 0 1-.32 1.08-.53.15-.37.03-.78-.1-.88Zm-.75.52c-.04.22-.26.37-.6.37-.08 0-.17-.01-.26-.04-.61-.15-1.18-.45-1.67-.85.41-.06 1.34-.15 2.01 0 .26.07.53.23.52.52Zm-4.22-5.13c.04-.07.12-.11.2-.11.21 0 .25.25.25.46-.02.48-.11.95-.27 1.41-.35-.92-.28-1.56-.18-1.76Zm-.04 4.39c.25-.48.6-1.37.73-1.74.28.47.75 1.02 1 1.27 0 .02-.98.21-1.73.47Zm-1.84 1.24c-.72 1.18-1.46 1.93-1.86 1.93a.38.38 0 0 1-.21-.06.32.32 0 0 1-.12-.28c.05-.43.88-1.05 2.19-1.59Z" fill="#fff" /></svg>;
const doc = <svg viewBox="0 0 32 32"><path d="M28.806 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 12.75 30 9.5V4.191A1.192 1.192 0 0 0 28.806 3Z" fill="#41A5EE" /><path d="M30 9.5H8.512V16l11.069 1.95L30 16Z" fill="#2B7CD3" /><path d="M8.512 16v6.5l10.418 1.3L30 22.5V16Z" fill="#185ABD" /><path d="M9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5H8.512v5.309A1.192 1.192 0 0 0 9.705 29Z" fill="#103F91" /><rect x="2" y="8" width="16" height="16" rx="1.19" fill="#185ABD" /><path d="M7.05 19.1c.04.27.06.5.07.7h.03c.02-.19.05-.42.1-.69l.11-.6 1.24-5.33h1.6l1.29 5.25c.07.31.13.62.16.94h.03c.03-.31.07-.61.12-.91l1.03-5.28h1.46l-1.8 7.64h-1.71l-1.23-5.07a7.6 7.6 0 0 1-.12-.62 5.6 5.6 0 0 1-.06-.4h-.02l-.08.44c-.03.17-.07.36-.11.56l-1.15 5.09H6.39l-1.84-7.64h1.5l1.13 5.35c.03.11.05.25.07.42Z" fill="#fff" /></svg>;
const xls = <svg viewBox="0 0 32 32"><path d="M19.581 15.35 8.512 13.4v14.409A1.192 1.192 0 0 0 9.705 29h19.1A1.192 1.192 0 0 0 30 27.809V22.5Z" fill="#185C37" /><path d="M19.581 3H9.705A1.192 1.192 0 0 0 8.512 4.191V9.5L19.581 16l5.861 1.95L30 16V9.5Z" fill="#21A366" /><path d="M8.512 9.5h11.069V16H8.512Z" fill="#107C41" /><path d="M28.806 3h-9.225v6.5H30V4.191A1.192 1.192 0 0 0 28.806 3Z" fill="#33C481" /><path d="M19.581 16H30v6.5H19.581Z" fill="#107C41" /><rect x="2" y="8" width="16" height="16" rx="1.19" fill="#107C41" /><path d="m5.9 20.4 3.27-5.07-3-5.04h2.4l1.64 3.2c.15.3.25.53.3.68h.02c.1-.24.22-.46.34-.7l1.75-3.18h2.21l-3.07 5.01 3.15 5.1h-2.36l-1.89-3.54a2.86 2.86 0 0 1-.22-.47h-.03a2.2 2.2 0 0 1-.22.46l-1.95 3.55Z" fill="#fff" /></svg>;
const md = <svg viewBox="0 0 24 24" style={{ color: "var(--ui-mgc-strong)" }}><rect x="2.6" y="6.1" width="18.8" height="11.8" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="M5.6 15V9h1.7l1.6 2.1L10.5 9h1.7v6h-1.7v-3.5l-1.6 2.1-1.6-2.1V15zm10.6 0-2.7-3.1h1.7V9h2v2.9h1.7z" fill="currentColor" /></svg>;

const base: Memory[] = [
  { id: "m1", text: "Prefers short answers", source: "You asked for it twice", tag: "Preference", artifact: { name: "Chat · Feedback", kind: "chat", logo: chat }, learned: Date.UTC(2026, 8, 5), uses: 63 },
  { id: "m2", text: "Product designer at Lumen", source: "From your profile", tag: "About you", artifact: { name: "maya-cv.pdf", kind: "pdf", logo: pdf }, learned: Date.UTC(2026, 8, 2), uses: 41 },
  { id: "m3", text: "Redesign ships Dec 4", source: "From the kickoff notes", tag: "Project", artifact: { name: "kickoff-notes.docx", kind: "docx", logo: doc }, via: "notion", related: ["m4"], learned: Date.UTC(2026, 9, 6), uses: 17 },
  { id: "m4", text: "Q4 design budget €48k", source: "From the budget sheet", tag: "Project", artifact: { name: "budget-q4.xlsx", kind: "xlsx", logo: xls }, related: ["m3"], learned: Date.UTC(2026, 9, 28), uses: 5 },
];
const learnedDark: Memory = { id: "m5", text: "Likes dark mockups", source: "Picked in the last three drafts", tag: "Preference", artifact: { name: "redesign-drafts.fig", kind: "fig", logo: figmaArtifact }, via: "figma", gfId: "ui-mgc-gf11-fill", learned: Date.UTC(2026, 10, 14), uses: 2 };
const learnedDec11: Memory = { id: "m6", text: "Redesign ships Dec 11", source: "Lea moved it in today's standup", tag: "Project", artifact: { name: "standup-nov-14.md", kind: "md", logo: md }, via: "notion", replaces: "m3", learned: Date.UTC(2026, 10, 14), uses: 1 };

const tools: MemoryTool[] = [
  { id: "github", name: "GitHub", logo: github, access: "Read & write", scope: "lumen/web", note: "Opened PR #482", used: 42 * 60000, calls: 318 },
  { id: "linear", name: "Linear", logo: linear, access: "Read", scope: "Redesign", note: "Listed the redesign issues", used: 3 * 3600000, calls: 96, gfId: "ui-mgc-gf1-fill" },
  { id: "notion", name: "Notion", logo: notion, access: "Read", scope: "Design wiki", note: "Read the standup notes", used: 86400000, calls: 71 },
  { id: "figma", name: "Figma", logo: figma, access: "Read", scope: "Lumen files", note: "Looked at the latest drafts", used: 5 * 3600000, calls: 44, gfId: "ui-mgc-gf8-fill" },
  { id: "vercel", name: "Vercel", logo: vercel, access: "Deploy", scope: "Previews", note: "Deployed a preview", used: 2 * 86400000, calls: 23 },
];
const catalog: MemoryTool[] = [
  { id: "slack", name: "Slack", logo: slack, access: "Read", scope: "#redesign" },
  { id: "gmail", name: "Gmail", logo: gmail, access: "Read", scope: "Inbox" },
  { id: "drive", name: "Google Drive", logo: drive, access: "Read", scope: "Lumen" },
];

const SCENES = [
  { using: [], recalling: [], learned: 0 },
  { using: ["github"], recalling: [], learned: 0 },
  { using: ["notion"], recalling: ["m4"], learned: 0 },
  { using: ["notion"], recalling: [], learned: 1 },
  { using: ["notion"], recalling: ["m6"], learned: 2 },
  { using: ["github"], recalling: ["m3", "m6"], learned: 2 },
  { using: ["figma"], recalling: [], learned: 1 },
  { using: ["linear"], recalling: [], learned: 0 },
] as const;

export function MemoryGraphDemo() {
  const [scene, setScene] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setScene((s) => (s + 1) % SCENES.length), 2500);
    return () => window.clearInterval(timer);
  }, []);

  const current = SCENES[scene];
  const memories = [
    ...base.map((m) => (m.id === "m3" && current.learned === 2 ? { ...m, outdated: true } : m)),
    ...(current.learned >= 1 ? [learnedDark] : []),
    ...(current.learned >= 2 ? [learnedDec11] : []),
  ];

  return (
    <div className="mg-demo">
      <MemoryGraph
        memories={memories}
        tools={tools}
        catalog={catalog}
        using={[...current.using]}
        recalling={[...current.recalling]}
        highlight={scene === 3 ? ["linear", "figma"] : undefined}
        onToggle={() => {}}
        onForget={() => {}}
        onAddTool={() => {}}
        onAddFiles={() => {}}
        onSelect={() => {}}
      />
    </div>
  );
}

export default MemoryGraphDemo;
