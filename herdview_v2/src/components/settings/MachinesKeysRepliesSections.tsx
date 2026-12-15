"use client";

/*
 * Settings > Machines, Keyboard and Quick replies (ticket 09). Layout borrowed from the base `settings-general` screen
 * (T3, read, not imported). Built from T2: base select, button, badge, kbd, text-field; kit ConfirmGate.
 * Machines: every host of the fleet with its state, the default machine, auto-reconnect, the machine cache.
 * Keyboard: the touch key row (reorder, remove, add) and every shortcut grouped by where it works.
 * Quick replies: the templates offered when an agent asks (add, move, remove, reset), capped by `QUICK_REPLY_LIMIT`.
 */
import { Badge } from "@tavrix/components/badge";
import { Button } from "@tavrix/components/button";
import { Kbd } from "@tavrix/components/kbd";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import { useEffect, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { ConfirmGate, toast } from "@/components/kit";
import { hostLabelOf, useHosts, useHostState } from "@/lib/client/hosts";
import type { HostSession } from "@/lib/client/hosts";
import {
  chordFromEvent,
  chordText,
  clearBinding,
  DEFAULT_BINDINGS,
  loadBindings,
  parseChord,
  reservedReason,
  saveBindings,
  setBinding,
  type BindAction,
  type Binding,
} from "@/lib/client/key-bindings";
import { DEFAULT_KEY_BAR, KEY_BAR_PREF, KEY_SPECS, keyAriaName, moveKeyBar, readKeyBar, toggleKeyBar } from "@/lib/client/keys";
import { clearPref, getPref, setPref } from "@/lib/client/prefs";
import { cleanQuickReplies, DEFAULT_QUICK_REPLIES, QUICK_REPLY_LIMIT, QUICK_REPLY_MAX, readQuickReplies, writeQuickReplies } from "@/lib/client/s7-prefs";
import { CACHE_PREF_KEYS, SETTINGS_KEYS, moveItem } from "@/lib/client/settings-data";
import { SHORTCUT_GROUPS, SHORTCUTS } from "@/lib/client/shortcuts";
import { useT } from "@/lib/i18n";
import { countCached, usePrefsVersion, useSaved } from "@/ui/settings/shared";
import { Group, PrefSwitch, SettingBlockRow } from "./settings-ui.tsx";

function HostRow({ host }: { host: HostSession }) {
  const { t } = useT();
  const state = useHostState(host);
  return (
    <li data-testid={TESTID.settings.machines} data-key={host.id} data-kind={host.kind} data-health={state.status} className="flex items-center gap-2 px-4 py-2.5 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium text-(--aui-ink)">{hostLabelOf(host)}</span>
      <Badge>{state.status === "online" ? t("set4.machines.connected") : t(`set4.about.${state.status === "connecting" || state.status === "reconnecting" ? state.status : "offline"}` as "set4.about.offline")}</Badge>
    </li>
  );
}

export function MachinesSection() {
  const { t } = useT();
  const saved = useSaved();
  const fleet = useHosts();
  const version = usePrefsVersion();
  const [clearing, setClearing] = useState(false);
  const cached = (void version, countCached());
  const current = getPref<string>(SETTINGS_KEYS.defaultMachine, "");
  return (
    <div className="flex flex-col gap-5">
      <Group title={t("set4.machines.list")} hint={t("set4.machines.listHint")}>
        <ul className="divide-y divide-(--aui-border)">{fleet.hosts.map((host) => <HostRow key={host.id} host={host} />)}</ul>
      </Group>
      <Group title={t("set4.machines.connection")}>
        <SettingBlockRow settingId="machines.default">
          <Select
            label={t("set4.machines.default")}
            hint={t("set4.machines.defaultHint")}
            value={current}
            options={[{ value: "", label: t("set4.machines.lastUsed") }, ...fleet.hosts.map((host) => ({ value: host.id, label: hostLabelOf(host) }))]}
            onChange={(value) => { setPref(SETTINGS_KEYS.defaultMachine, value); saved("set4.machines.default"); }}
          />
        </SettingBlockRow>
        <PrefSwitch prefKey={SETTINGS_KEYS.autoReconnect} fallback label={t("set4.machines.reconnect")} hint={t("set4.machines.reconnectHint")} what="set4.machines.reconnect" settingId="machines.autoReconnect" />
      </Group>
      <Group title={t("set4.machines.cache")} hint={t("set4.machines.cacheHint", { n: cached })}>
        <SettingBlockRow>
          <div><Button size="sm" variant="secondary" disabled={cached === 0} onClick={() => setClearing(true)}>{t("set4.machines.cacheClear")}</Button></div>
        </SettingBlockRow>
      </Group>
      <ConfirmGate
        open={clearing}
        onOpenChange={setClearing}
        title={t("set4.machines.cacheClear")}
        description={t("set4.machines.cacheConfirm")}
        confirmLabel={t("set4.machines.cacheClear")}
        onConfirm={() => { CACHE_PREF_KEYS.forEach(clearPref); toast({ tone: "ok", message: t("set4.machines.cacheCleared") }); }}
      />
    </div>
  );
}

/** Hàng phím cảm ứng: đổi thứ tự, bỏ, thêm, đặt lại. */
function KeyRowGroup() {
  const { t } = useT();
  const saved = useSaved();
  const row = readKeyBar(getPref<string[]>(KEY_BAR_PREF, [...DEFAULT_KEY_BAR]));
  const write = (next: string[]): void => { setPref(KEY_BAR_PREF, next); saved("set4.keys.row"); };
  const free = Object.keys(KEY_SPECS).filter((label) => !row.includes(label));
  return (
    <Group title={t("set4.keys.row")} hint={t("set4.keys.rowHint")} settingId="shortcuts.keyBar">
      <SettingBlockRow>
        <ul className="flex flex-wrap gap-2">
          {row.map((label, index) => (
            <li key={label} className="flex items-center gap-1 rounded-md border border-(--aui-border) px-1.5 py-1">
              <Kbd>{label}</Kbd>
              <Button size="sm" variant="ghost" aria-label={t("set4.keys.up", { key: keyAriaName(label) })} disabled={index === 0} onClick={() => write(moveKeyBar(row, label, -1))}>{"<"}</Button>
              <Button size="sm" variant="ghost" aria-label={t("set4.keys.down", { key: keyAriaName(label) })} disabled={index === row.length - 1} onClick={() => write(moveKeyBar(row, label, 1))}>{">"}</Button>
              <Button size="sm" variant="ghost" aria-label={t("set4.keys.remove", { key: keyAriaName(label) })} disabled={row.length <= 1} onClick={() => write(toggleKeyBar(row, label))}>x</Button>
            </li>
          ))}
        </ul>
        {row.length <= 1 ? <p className="text-xs text-(--aui-text)">{t("set4.keys.keepOne")}</p> : null}
        {free.length > 0 ? (
          <Select
            label={t("set4.keys.add")}
            value=""
            placeholder={t("set4.keys.add")}
            options={free.map((label) => ({ value: label, label: keyAriaName(label) }))}
            onChange={(value) => { if (value) write(toggleKeyBar(row, value)); }}
          />
        ) : null}
        <div><Button size="sm" variant="ghost" onClick={() => { clearPref(KEY_BAR_PREF); toast({ tone: "ok", message: t("set4.keys.resetDone") }); }}>{t("kb.reset")}</Button></div>
      </SettingBlockRow>
    </Group>
  );
}

/** Phím của một phím tắt: ưu tiên chord người dùng đã gán; chưa gán thì "unset". */
function shortcutKeys(shortcut: (typeof SHORTCUTS)[number], bindings: ReturnType<typeof loadBindings>): readonly string[] {
  const bound = shortcut.bound ? bindings.find((binding) => binding.action === shortcut.bound) : undefined;
  if (!bound) return shortcut.keys;
  const chord = parseChord(bound.chord);
  return chord ? chordText(chord).split(" ") : [];
}

function BindingRecorder({
  action,
  bindings,
  onBindings,
  onNote,
}: {
  action: BindAction;
  bindings: readonly Binding[];
  onBindings: (next: Binding[]) => void;
  onNote: (note: string | null) => void;
}) {
  const { t } = useT();
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === "Escape") { setRecording(false); onNote(null); return; }
      const chord = chordFromEvent(event);
      if (!chord) return;
      const refusal = reservedReason(chord);
      if (refusal) { onNote(refusal); return; }
      onBindings(setBinding(bindings, action, chord));
      setRecording(false);
      onNote(null);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [recording, bindings, action, onBindings, onNote]);

  const reset = (): void => {
    const preset = DEFAULT_BINDINGS.find((item) => item.action === action);
    onBindings(preset ? setBinding(bindings, action, preset.chord) : clearBinding(bindings, action));
    setRecording(false);
    onNote(null);
  };

  return (
    <span className="flex shrink-0 items-center gap-1">
      <Button
        type="button"
        size="sm"
        variant={recording ? "primary" : "secondary"}
        aria-pressed={recording || undefined}
        data-testid={TESTID.settings.kbChange}
        data-action={action}
        onClick={() => { setRecording((was) => !was); onNote(null); }}
      >
        {recording ? t("kb.recording") : t("kb.change")}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        data-testid={TESTID.settings.kbReset}
        data-action={action}
        onClick={reset}
      >
        {t("kb.reset")}
      </Button>
    </span>
  );
}

function ShortcutGroup({
  group,
  bindings,
  onBindings,
  onNote,
}: {
  group: (typeof SHORTCUT_GROUPS)[number];
  bindings: ReturnType<typeof loadBindings>;
  onBindings: (next: Binding[]) => void;
  onNote: (note: string | null) => void;
}) {
  const { t } = useT();
  return (
    <Group title={t(group.labelKey)} settingId={`shortcuts.${group.id}`}>
      <ul className="divide-y divide-(--aui-border)">
        {SHORTCUTS.filter((shortcut) => group.where.includes(shortcut.where)).map((shortcut) => {
          const keys = shortcutKeys(shortcut, bindings);
          return (
            <li key={shortcut.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1 text-(--aui-ink)">{t(shortcut.labelKey)}</span>
              <span className="flex items-center gap-2">
                {keys.length > 0 ? <Kbd keys={[...keys]} /> : <span className="text-xs text-(--aui-text)">{t("kb.unset")}</span>}
                {shortcut.bound ? (
                  <BindingRecorder action={shortcut.bound} bindings={bindings} onBindings={onBindings} onNote={onNote} />
                ) : null}
              </span>
            </li>
          );
        })}
      </ul>
    </Group>
  );
}

export function ShortcutsSection() {
  const { t } = useT();
  const saved = useSaved();
  usePrefsVersion();
  const bindings = loadBindings();
  const [note, setNote] = useState<string | null>(null);
  const updateBindings = (next: Binding[]): void => {
    saveBindings(next);
    saved("set4.keys.row");
  };
  return (
    <div className="flex flex-col gap-5" data-testid={TESTID.settings.shortcuts}>
      <KeyRowGroup />
      {note ? <p role="status" className="text-xs text-(--aui-warning)">{note}</p> : null}
      {SHORTCUT_GROUPS.map((group) => (
        <ShortcutGroup key={group.id} group={group} bindings={bindings} onBindings={updateBindings} onNote={setNote} />
      ))}
      <p className="text-xs text-(--aui-text)">{t("kb.hint")}</p>
    </div>
  );
}

export function RepliesSection() {
  const { t } = useT();
  const saved = useSaved();
  usePrefsVersion();
  const replies = readQuickReplies();
  const [draft, setDraft] = useState("");
  const commit = (next: readonly string[]): void => {
    const clean = cleanQuickReplies(next);
    if (clean.length !== next.length) toast({ tone: "ok", message: t("set4.replies.trimmed") });
    writeQuickReplies(clean);
    saved("set4.section.replies");
  };
  const full = replies.length >= QUICK_REPLY_LIMIT;
  return (
    <div className="flex flex-col gap-5">
      <Group title={t("set4.replies.label")} hint={t("set4.replies.hint", { n: QUICK_REPLY_LIMIT })} settingId="replies.list">
        <ul className="divide-y divide-(--aui-border)">
          {replies.map((reply, index) => (
            <li key={reply} className="flex items-center gap-2 px-4 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate text-(--aui-ink)">{reply}</span>
              <Button size="sm" variant="ghost" aria-label={t("set4.keys.up", { key: reply })} disabled={index === 0} onClick={() => commit(moveItem(replies, index, -1))}>{"^"}</Button>
              <Button size="sm" variant="ghost" aria-label={t("set4.keys.down", { key: reply })} disabled={index === replies.length - 1} onClick={() => commit(moveItem(replies, index, 1))}>{"v"}</Button>
              <Button size="sm" variant="ghost" aria-label={t("set4.keys.remove", { key: reply })} onClick={() => commit(replies.filter((_, at) => at !== index))}>x</Button>
            </li>
          ))}
        </ul>
        <SettingBlockRow>
          <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (draft.trim() && !full) { commit([...replies, draft.trim()]); setDraft(""); } }}>
            <div className="min-w-0 flex-1">
              <TextField label={t("set4.replies.label")} placeholder={t("set4.replies.placeholder")} maxLength={QUICK_REPLY_MAX} value={draft} disabled={full} data-testid={TESTID.settings.replyInput} onChange={(event) => setDraft(event.currentTarget.value)} />
            </div>
            <Button type="submit" size="sm" disabled={!draft.trim() || full} data-testid={TESTID.settings.replyAdd}>{t("set9.add")}</Button>
          </form>
          <p className="text-xs text-(--aui-text)">{t("set4.replies.count", { n: replies.length, max: QUICK_REPLY_LIMIT })}</p>
          <div><Button size="sm" variant="ghost" onClick={() => { writeQuickReplies([...DEFAULT_QUICK_REPLIES]); toast({ tone: "ok", message: t("set4.replies.resetDone") }); }}>{t("kb.reset")}</Button></div>
        </SettingBlockRow>
      </Group>
    </div>
  );
}
