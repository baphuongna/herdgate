/* Adapted from Affect UI, MIT. See /catalog/AFFECTUI-LICENSE.txt. */
"use client";

import { useEffect, useState } from "react";
import { VoiceSession, type VoiceTurn } from "./index";
import "./demo.css";

const turns: VoiceTurn[] = [
  { id: "1", speaker: "person", text: "Hi, I was charged twice for the same order.", spoken: true },
  { id: "2", speaker: "agent", text: "I'm sorry about that. Let me check the payment log.", spoken: true, responseMs: 612, latency: { endpoint: 180, transcribe: 75, model: 210, voice: 110, network: 37 } },
  { id: "3", speaker: "person", text: "Thanks. I think April was the month.", spoken: true },
  { id: "4", speaker: "agent", text: "The renewal ran before the switch was applied. I'll fix that.", spoken: true, responseMs: 625, latency: { endpoint: 175, transcribe: 70, model: 220, voice: 115, network: 45 } },
  { id: "5", speaker: "person", text: "I was charged twice too.", spoken: true },
  { id: "6", speaker: "agent", text: "I can see both April charges. The second one is a duplicate, so I'll refund it right away.", spoken: true, responseMs: 620, latency: { endpoint: 175, transcribe: 70, model: 210, voice: 120, network: 45 } },
  { id: "7", speaker: "person", text: "Sorry, could you send that email to my work address?", spoken: true },
  { id: "8", speaker: "agent", text: "Of course. I'll send the confirmation to your work email.", spoken: true, responseMs: 610, latency: { endpoint: 170, transcribe: 60, model: 230, voice: 110, network: 40 } },
  { id: "9", speaker: "person", text: "Perfect, thank you!", spoken: true },
  { id: "10", speaker: "agent", text: "You're welcome. Have a great day!", spoken: true, responseMs: 550, latency: { endpoint: 160, transcribe: 55, model: 190, voice: 105, network: 40 } },
];

export function VoiceSessionDemo() {
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [noise, setNoise] = useState(true);
  const [record, setRecord] = useState(false);
  const [budget, setBudget] = useState(800);
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setTick((value) => (value + 1) % 120), 250);
    return () => window.clearInterval(timer);
  }, [paused]);
  const count = Math.min(10, 5 + Math.floor(tick / 20));
  const agentSpeaking = count % 2 === 0;
  const level = paused ? 0 : 0.28 + (tick % 4) * 0.14;
  return <div className="vsn-demo"><VoiceSession turns={turns.slice(0, count)} personAvatar="/avatars/mara.jpg" status={agentSpeaking ? "speaking" : "listening"} levels={{ person: agentSpeaking ? 0.12 : level, agent: agentSpeaking ? level : 0.12 }} startedAt={97000 + tick * 250} budgetMs={budget} paused={paused} onPauseChange={setPaused} onBargeIn={() => setTick(40)} settings={[
    { title: "Call", items: [{ id: "noise", label: "Noise reduction", checked: noise, onSelect: () => setNoise(!noise) }, { id: "record", label: "Record call", checked: record, onSelect: () => setRecord(!record) }] },
    { title: "Latency budget", items: [600, 800, 1000].map((value) => ({ id: String(value), label: `${value.toLocaleString()} ms`, checked: budget === value, onSelect: () => setBudget(value) })) },
    { title: "Export", items: [{ id: "copy", label: "Copy transcript", onSelect: () => { void navigator.clipboard?.writeText(turns.slice(0, count).map((turn) => `${turn.speaker === "agent" ? "Atlas" : "Maya"}: ${turn.text}`).join("\n")); } }] },
  ]} /></div>;
}
