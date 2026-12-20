/* Adapted source; see /catalog/AFFECTUI-LICENSE.txt (MIT). */
"use client";

import { useEffect, useState } from "react";
import { VoiceSession, type VoiceTurn } from "./index";
import "./demo.css";

const turns: VoiceTurn[] = [
  { id: "1", speaker: "person", text: "Hi, I was charged twice for the same order.", spoken: true },
  { id: "2", speaker: "agent", text: "I'm sorry about that. Let me check the payment log.", spoken: true, responseMs: 612, latency: { endpoint: 180, transcribe: 75, model: 210, voice: 110, network: 37 } },
  { id: "3", speaker: "person", text: "Thanks. I think April was the month.", spoken: true },
  { id: "4", speaker: "agent", text: "The renewal ran before the switch was applied. I'll refund the second charge.", spoken: true, responseMs: 625, latency: { endpoint: 175, transcribe: 70, model: 220, voice: 115, network: 45 } },
  { id: "5", speaker: "person", text: "Perfect, thank you!", spoken: true },
  { id: "6", speaker: "agent", text: "You're welcome. The refund lands in three to five days.", spoken: true, responseMs: 620, latency: { endpoint: 175, transcribe: 70, model: 210, voice: 120, network: 45 } },
  { id: "7", speaker: "person", text: "Sorry, could you send that email to my work address?", spoken: true },
  { id: "8", speaker: "agent", text: "Of course. I've switched the confirmation emails to your work address.", spoken: true, responseMs: 610, latency: { endpoint: 170, transcribe: 60, model: 230, voice: 110, network: 40 } },
  { id: "9", speaker: "person", text: "Great.", spoken: true },
  { id: "10", speaker: "agent", text: "Anything else I can help with today?", spoken: true, responseMs: 550, latency: { endpoint: 160, transcribe: 55, model: 190, voice: 105, network: 40 } },
];

export function VoiceSessionDemo() {
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => setTick((value) => value + 1), 250);
    return () => window.clearInterval(timer);
  }, [paused]);
  const count = Math.min(turns.length, 3 + Math.floor(tick / 12));
  const agentSpeaking = count % 2 === 0;
  const level = paused ? 0 : 0.3 + (tick % 4) * 0.14;
  // the newest turn arrives word by word; earlier turns are fully said
  const shown = turns.slice(0, count).map((turn, i) => (i === count - 1 && tick % 12 < 11 ? { ...turn, spoken: undefined } : turn));
  return <div className="vsn-demo">
    <VoiceSession
      turns={shown}
      personName="Maya"
      personAvatar="/avatars/mara.jpg"
      status={paused ? "listening" : agentSpeaking ? "speaking" : "listening"}
      levels={{ person: agentSpeaking ? 0.1 : level, agent: agentSpeaking ? level : 0.1 }}
      startedAt={97000 + tick * 250}
      paused={paused}
      onPauseChange={setPaused}
      onBargeIn={() => setTick((v) => v + 12)}
    />
  </div>;
}
