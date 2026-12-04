"use client";

import { useEffect, useRef, useState } from "react";
import { RunControls, type QueuedMessage, type RunStatus, type RunSteer } from ".";

const FIRST_PROMPT = "Plan four days in Lisbon in March – good food, one day trip, nothing too touristy.";
const FIRST_ANSWER = "Day 1 – Alfama and Graça. Start at the Miradouro da Senhora do Monte before the crowds, then walk down through Graça to a late lunch at a tasca near the Feira da Ladra.\n\nThree days it is – the market moves to Day 1's afternoon.\n\nDay 2 – Day trip to Setúbal. Grilled cuttlefish by the harbour, a boat out to the dolphins in the Sado estuary, and the slow train back to Lisbon.\n\nDay 3 – Browse the shops in Príncipe Real, then finish with dinner in Estrela.";
const PACKING_PROMPT = "Add a packing list for March weather";
const PACKING_ANSWER = "March in Lisbon is mild but changeable – around 17 °C by day, cooler and windy by the river at night.\n\n· A light rain jacket and a warm layer for the evenings\n· Shoes with grip – the calçada gets slippery when it's wet\n· A small day bag for the Setúbal trip, sunglasses and sunscreen";

export function RunControlsDemo() {
  const [prompt, setPrompt] = useState(FIRST_PROMPT);
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState<RunStatus>("running");
  const [queue, setQueue] = useState<QueuedMessage[]>([{ id: "packing", text: PACKING_PROMPT }]);
  const [steers, setSteers] = useState<RunSteer[]>([]);
  const nextId = useRef(0);
  const fullAnswer = prompt === FIRST_PROMPT ? FIRST_ANSWER : PACKING_ANSWER;

  useEffect(() => {
    if (status !== "running") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setInterval(() => {
      setAnswer((current) => current.length >= fullAnswer.length ? current : fullAnswer.slice(0, current.length + (reduced ? fullAnswer.length : 4)));
    }, reduced ? 20 : 40);
    return () => window.clearInterval(timer);
  }, [fullAnswer, status]);
  useEffect(() => {
    if (status !== "running" || answer.length < fullAnswer.length) return;
    const timer = window.setTimeout(() => setStatus("done"), 0);
    return () => window.clearTimeout(timer);
  }, [answer, fullAnswer, status]);
  useEffect(() => {
    if (status !== "done" || queue.length === 0) return;
    const timer = window.setTimeout(() => {
      setPrompt(queue[0].text);
      setQueue((current) => current.slice(1));
      setAnswer("");
      setSteers([]);
      setStatus("running");
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [queue, status]);
  const start = (text: string) => { setPrompt(text); setAnswer(""); setSteers([]); setStatus("running"); };
  const exampleSteer = prompt === FIRST_PROMPT && answer.length >= 170 ? [{ at: 170, text: "Keep it to three days" }] : [];

  return <div style={{ width: "100%", maxWidth: 520, margin: "auto" }}><RunControls prompt={prompt} answer={answer} status={status} steers={[...exampleSteer, ...steers]} queue={queue} context={prompt === FIRST_PROMPT ? 0.48 : 0.46} took={4} onStop={() => setStatus("stopped")} onResume={() => setStatus("running")} onRetry={() => start(prompt)} onDismiss={() => setStatus("idle")} onSend={start} onSteer={(text) => setSteers((current) => [...current, { at: answer.length, text }])} onQueue={(text) => setQueue((current) => [...current, { id: String(nextId.current++), text }])} onUnqueue={(id) => setQueue((current) => current.filter((item) => item.id !== id))} /></div>;
}
