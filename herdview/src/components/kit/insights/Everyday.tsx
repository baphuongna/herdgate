/*
 * Kit recipes 30–47 (Insights, blueprint §13.6) — the Free everyday controls and motion items,
 * each given one real job on the Insights page. Thin by design: the recipe fixes the labels and
 * the herdview-shaped props; the state lives in the screen (or in a device pref) and the vendor
 * draws it. Nothing here talks to a backend.
 */
import type { ReactNode } from "react";
import { Avatar, AvatarGroup } from "@tavrix/components/avatar/index";
import "@tavrix/components/avatar/index.css";
import { ChangeSummary } from "@tavrix/components/change-summary/index";
import "@tavrix/components/change-summary/index.css";
import { ColorPicker } from "@tavrix/components/color-picker/index";
import "@tavrix/components/color-picker/index.css";
import { CommentThread } from "@tavrix/components/comment-thread/index";
import "@tavrix/components/comment-thread/index.css";
import { DatePicker } from "@tavrix/components/date-picker/index";
import "@tavrix/components/date-picker/index.css";
import { EmailDraft } from "@tavrix/components/email-draft/index";
import "@tavrix/components/email-draft/index.css";
import { MessageActions } from "@tavrix/components/message-actions/index";
import "@tavrix/components/message-actions/index.css";
import { OtpInput, type OtpStatus } from "@tavrix/components/otp-input/index";
import "@tavrix/components/otp-input/index.css";
import { Pagination } from "@tavrix/components/pagination/index";
import "@tavrix/components/pagination/index.css";
import { ProgressTracker } from "@tavrix/components/progress-tracker/index";
import "@tavrix/components/progress-tracker/index.css";
import { Rating } from "@tavrix/components/rating/index";
import "@tavrix/components/rating/index.css";
import { ReactionBar, type ReactionKey, type ReactionState } from "@tavrix/components/reaction-bar/index";
import "@tavrix/components/reaction-bar/index.css";
import { SmartRecommendation } from "@tavrix/components/smart-recommendation/index";
import "@tavrix/components/smart-recommendation/index.css";
import { StepperForm } from "@tavrix/components/stepper-form/index";
import { TimePicker } from "@tavrix/components/time-picker/index";
import "@tavrix/components/time-picker/index.css";
import { TipsPanel } from "@tavrix/components/tips-panel/index";
import "@tavrix/components/tips-panel/index.css";
import { NumberTicker } from "@tavrix/motion/number-ticker/index";
import "@tavrix/motion/number-ticker/index.css";
import { TextReveal } from "@tavrix/motion/text-reveal/index";
import "@tavrix/motion/text-reveal/index.css";
import type { MetricChange, Recommendation, SetupStep } from "@/lib/client/insights-map";

/** A count that rolls to its new value (motion `number-ticker`). */
/** D05: `value: null` is a count the source has not confirmed — a dash and the word, never a 0. */
export function Counter({ value, label, unconfirmed }: { value: number | null; label: string; unconfirmed?: string }) {
  return (
    <div className="hv-ins-counter" data-unconfirmed={value === null || undefined}>
      {value === null
        ? <span className="hv-ins-counter__value">—</span>
        : <NumberTicker value={value} className="hv-ins-counter__value" />}
      <span className="hv-ins-counter__label">{label}{value === null && unconfirmed ? ` · ${unconfirmed}` : ""}</span>
    </div>
  );
}

/** The page title, revealed word by word once (motion `text-reveal`). */
export function RevealHeading({ text }: { text: string }) {
  return <TextReveal text={text} as="h2" className="hv-ins-title" />;
}

/** The machines as a stack of avatars; a machine that reports `online` shows the dot. */
export function MachineAvatars({ machines }: { machines: readonly { id: string; name: string; state?: string }[] }) {
  if (machines.length === 0) return null;
  return (
    <AvatarGroup max={6} size={32} total={machines.length}>
      {machines.map((machine) => (
        <Avatar key={machine.id} name={machine.name} seed={machine.id} kind="agent" size={32}
          status={machine.state === "online" || machine.state === "connected" ? "online" : "away"} />
      ))}
    </AvatarGroup>
  );
}

/** What changed since a baseline (`change-summary`); renders nothing when nothing did. */
export function MetricChanges({ changes, period }: { changes: readonly MetricChange[]; period: string }) {
  if (changes.length === 0) return null;
  return <ChangeSummary title="What's changed" period={period} changes={changes.map((change) => ({ ...change }))} />;
}

/** The setup checklist (`progress-tracker`), read-only: each step is ticked by the session, not by a click. */
export function SetupChecklist({ steps }: { steps: readonly SetupStep[] }) {
  // A new key when a step flips: the vendor copies `steps` into its own state on mount.
  const key = steps.map((step) => (step.done ? "1" : "0")).join("");
  return <ProgressTracker key={key} title="Getting set up" steps={steps.map((step) => ({ ...step }))} />;
}

/** The strongest next step (`smart-recommendation`). Accepting runs the caller's action for that id. */
export function NextSteps({ options, onAccept }: { options: readonly Recommendation[]; onAccept: (id: string) => void }) {
  if (options.length === 0) return null;
  return <SmartRecommendation title="Suggested next step" options={options.map((option) => ({ ...option }))} onAccept={(option) => onAccept(option.id)} defaultOpen />;
}

export function Pager({ page, total, pageSize, onPageChange, onPageSizeChange }: {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  return <Pagination page={page} total={total} pageSize={pageSize} pageSizes={[10, 25, 50]} onPageChange={onPageChange} onPageSizeChange={onPageSizeChange} compact />;
}

export function DayField({ label, value, onChange, max }: { label: string; value: Date | null; onChange: (date: Date) => void; max?: Date }) {
  return <DatePicker label={label} value={value} onChange={onChange} max={max} size="sm" placeholder="Any day" />;
}

export function TimeField({ label, hint, value, onChange }: { label: string; hint?: ReactNode; value: string | null; onChange: (value: string | null) => void }) {
  return <TimePicker label={label} hint={hint} value={value} onChange={onChange} hourCycle={24} step={15} size="sm" />;
}

export function ColorField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return <ColorPicker aria-label={label} value={value} onValueChange={onChange} presets={["#2563eb", "#16a34a", "#d97706", "#dc2626", "#7c3aed", "#0891b2"]} />;
}

/** Thumbs up/down on something that finished, kept on this device. */
export function ThumbsField({ value, onChange }: { value: "up" | "down" | null; onChange: (value: "up" | "down" | null) => void }) {
  return <Rating variant="thumbs" value={value} onValueChange={onChange} size="sm" allowClear labels={{ up: "Went well", down: "Went badly" }} />;
}

/** Copy a block of text (`message-actions`, copy only — herdview has nothing to regenerate or speak). */
export function CopyAction({ text, label }: { text: string; label: string }) {
  return <MessageActions text={text} actions={["copy"]} label={label} quiet />;
}

/** Like / comment counts on a notice, kept on this device. */
export function NoticeReactions({ reactions, onReact }: {
  reactions: Partial<Record<ReactionKey, ReactionState>>;
  onReact: (key: ReactionKey, state: Required<ReactionState>) => void;
}) {
  return <ReactionBar reactions={reactions} actions={["like", "comment"]} onReact={onReact} />;
}

export interface NoteMessage {
  id: string;
  text: string;
  at: number;
}

/** Notes on a pane (`comment-thread`), written by you, kept on this device. */
export function NoteThread({ title, notes, onAdd }: { title: string; notes: readonly NoteMessage[]; onAdd: (text: string) => void }) {
  const you = { name: "You" };
  return (
    <CommentThread
      key={title}
      title={title}
      currentUser={you}
      messages={notes.map((note) => ({ id: note.id, author: you, createdAt: note.at, text: note.text }))}
      // comment-thread shows what you typed itself; whatever onReply returns is a *reply*, so return nothing.
      onReply={(text) => {
        onAdd(text);
      }}
    />
  );
}

/**
 * A status update (`email-draft`) built from the fleet. "Send" copies the text: herdview has no
 * mail account and must not pretend to send one.
 */
export function StatusDraft({ report, counts, onCopy }: { report: string; counts: string; onCopy: (text: string) => void }) {
  return (
    <EmailDraft
      reference="Status update"
      account="Your team"
      amount={counts}
      status="Copies to the clipboard"
      agent="herdview"
      contacts={[{ name: "Clipboard", email: "copy to clipboard" }]}
      tones={[{ id: "plain", label: "Plain", body: () => report }]}
      // The vendor defaults are a sample PDF and a "Review quote" link; herdview attaches nothing and links to itself.
      attachment={null}
      link={{ label: "Open herdview", href: `${location.origin}${location.pathname}#/insights` }}
      onSend={({ body }) => onCopy(body)}
    />
  );
}

/** A six-digit pairing code. The caller checks it; this only collects it. */
export function PairingCode({ status, onComplete, onReset, error }: { status: OtpStatus; onComplete: (code: string) => void; onReset: () => void; error?: string }) {
  return (
    <OtpInput length={6} numeric separator={3} status={status} errorMessage={error} clearOnError label="Pairing code"
      successLabel="Code accepted" onComplete={onComplete} onResend={onReset} resendIn={0} align="start" />
  );
}

export interface ShortcutTip {
  id: string;
  title: string;
  description: ReactNode;
  action: string;
  onAction: () => void;
}

export function ShortcutTips({ tips, onClose }: { tips: readonly ShortcutTip[]; onClose?: () => void }) {
  return <TipsPanel title="Try these" tips={tips.map((tip) => ({ ...tip, doneLabel: "Done" }))} onClose={onClose} closeLabel="Hide tips" />;
}

/** The vendor's stepper form as is: steps, fields and values are its defaults (TavrixUI 76878b70 made it a four-step flow
 *  reported through `onComplete`; the earlier image took `onSubmit` with string-only values). */
export function OnboardingForm({ onComplete }: { onComplete?: (values: Record<string, unknown>) => void | Promise<void> }) {
  return <div data-hv-demo=""><StepperForm onComplete={onComplete} /></div>;
}
