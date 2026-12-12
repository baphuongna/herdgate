"use client";

/*
 * Sketch-A First Run screen (kit-first ticket 07, sketches/a-first.jpg):
 *   Shown inside the AppShell frame when the fleet has booted and there is no machine yet
 *   (no live/connecting host, no saved device, no cached inventory).
 *
 *   Three steps in one card following herdview's real connection & pairing flows:
 *     1. Where is it? — This machine's local bridge (`herdgate view`, `ws://.../ws`) OR Cloud Gate
 *        (`gate.example.com` + account owner token via `createCloudPairing`).
 *     2. Pair this browser — chooses host room, scope (`read` / `act`, offline act denial),
 *        device name, and Remember grant (exact same honesty rules as `ConnectionDialog`).
 *     3. Open a pane — once connected or paired, lands directly on the new machine's Workbench (`/w`).
 *   Language switch sits right beneath the card (English default, Vietnamese opt-in).
 */
import { Button } from "@tavrix/components/button";
import { Checkbox } from "@tavrix/components/checkbox";
import { SegmentedControl } from "@tavrix/components/segmented-control";
import { Select } from "@tavrix/components/select";
import { TextField } from "@tavrix/components/text-field";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { TESTID } from "../../../scripts/testids.ts";
import { toast } from "@/components/kit";
import { connectLocalBridge, initialBridgeUrl } from "@/components/machines/ConnectionDialog";
import { useConnectionPairing, type ConnectionPairing } from "@/components/machines/useConnectionPairing";
import { AgentMark } from "@/components/shell/AgentMark";
import { PhoneDrawerButton, PhoneMoreMenu } from "@/components/shell/PhoneNavChrome";
import { useShellChrome } from "@/components/shell/shell-chrome";
import { defaultUrl } from "@/lib/client/bridge-url";
import { GATEWAY_BUILD } from "@/lib/client/fleet-boot";
import { useLang, useT } from "@/lib/i18n";
import type { Scope } from "@/lib/protocol/envelope";
import { switchLang } from "@/ui/settings/lang-switch";

type ConnectMode = "bridge" | "gate";
type StepState = "active" | "done" | "upcoming";
const LOCAL_BRIDGE_CMD = "herdgate view";

function StepBadge({ step, state }: { readonly step: number; readonly state: StepState }) {
  const cls = state === "active"
    ? "bg-(--aui-primary) text-(--aui-on-primary)"
    : state === "done"
      ? "bg-(--aui-success-soft) text-(--aui-signal-on)"
      : "border border-(--aui-border-strong) text-(--aui-text)";
  return (
    <span
      aria-hidden="true"
      className={`grid size-6 shrink-0 place-items-center rounded-full text-(length:--aui-text-12) font-semibold tabular-nums ${cls}`}
    >
      {state === "done" ? "✓" : step}
    </span>
  );
}

function StepHeader({
  step,
  state,
  title,
  desc,
  right,
}: {
  readonly step: number;
  readonly state: StepState;
  readonly title: string;
  readonly desc: string;
  readonly right?: React.ReactNode;
}) {
  return (
    <div
      data-testid={TESTID.firstRun.step}
      data-step={step}
      data-state={state}
      className="flex items-start gap-3 py-3"
    >
      <StepBadge step={step} state={state} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className={`text-(length:--aui-text-13) ${state === "upcoming" ? "font-medium text-(--aui-text)" : "font-semibold text-(--aui-ink)"}`}>
          {title}
        </span>
        <span className="text-(length:--aui-text-12) text-(--aui-text)">{desc}</span>
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </div>
  );
}

function LocalBridgeStep({
  bridge,
  onBridgeChange,
  tokenRef,
  error,
  onConnect,
}: {
  readonly bridge: string;
  readonly onBridgeChange: (value: string) => void;
  readonly tokenRef: React.RefObject<HTMLInputElement | null>;
  readonly error: string | null;
  readonly onConnect: () => void;
}) {
  const { t } = useT();
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-page) px-3 py-2.5 font-mono text-(length:--aui-text-12)">
        <div className="text-(--aui-text)">{t("firstRun.runOnMachine")}</div>
        <div className="mt-1 break-words">
          <span aria-hidden="true" className="text-(--aui-text)">❯ </span>
          <span className="font-medium text-(--aui-ink)">{LOCAL_BRIDGE_CMD}</span>
          <span className="text-(--aui-text)">{`  # ${t("firstRun.cmdComment")}`}</span>
        </div>
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => { event.preventDefault(); onConnect(); }}
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <TextField
              label={t("machines.dialog.bridgeUrl")}
              data-testid={TESTID.firstRun.bridgeUrl}
              value={bridge}
              onChange={(event) => onBridgeChange(event.target.value)}
              placeholder={GATEWAY_BUILD ? "ws://127.0.0.1:7474/ws" : defaultUrl()}
              spellCheck={false}
              size="sm"
            />
          </div>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            data-testid={TESTID.firstRun.bridgeConnect}
          >
            {t("firstRun.continue")}
          </Button>
        </div>

        <TextField
          ref={tokenRef}
          data-testid={TESTID.firstRun.bridgeToken}
          label={t("machines.dialog.bridgeToken")}
          type="password"
          autoComplete="off"
          size="sm"
          hint={t("machines.dialog.bridgeTokenHint")}
        />
      </form>

      {error ? (
        <p role="alert" data-testid={TESTID.firstRun.error} className="text-(length:--aui-text-12) font-medium text-(--aui-danger)">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CloudGateStepOne({
  gate,
  onGateChange,
  pairing,
  error,
}: {
  readonly gate: string;
  readonly onGateChange: (value: string) => void;
  readonly pairing: ConnectionPairing;
  readonly error: string | null;
}) {
  const { t } = useT();
  const { pair, busy } = pairing;
  return (
    <div className="flex flex-col gap-3">
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => { event.preventDefault(); pairing.startPair(); }}
      >
        <TextField
          label={t("machines.dialog.gateUrl")}
          data-testid={TESTID.firstRun.gateUrl}
          value={gate}
          disabled={busy}
          onChange={(event) => onGateChange(event.target.value)}
          autoComplete="off"
          spellCheck={false}
          placeholder="gate.example.com"
          hint={t("machines.dialog.gateHint")}
          size="sm"
        />
        <TextField
          ref={pairing.ownerInput}
          data-testid={TESTID.firstRun.ownerToken}
          label={t("machines.pairTokenLabel")}
          type="password"
          autoComplete="off"
          hint={t("machines.pairTokenHint")}
          size="sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={busy}
            data-testid={TESTID.firstRun.loadHosts}
          >
            {t("machines.loadHosts")}
          </Button>
          {pair?.stage === "connecting" ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => { pairing.stop(); pairing.setStage("code"); }}
            >
              {t("machines.cancelPair")}
            </Button>
          ) : null}
        </div>
      </form>

      {pair?.stage === "connecting" ? (
        <p role="status" className="text-(length:--aui-text-12) text-(--aui-text)">
          {t("machines.waitingHello")}
        </p>
      ) : null}

      {pair?.stage === "error" ? (
        <div
          role="alert"
          data-testid={TESTID.firstRun.pairError}
          className="flex flex-col gap-2 rounded-(--aui-radius-md) border border-(--aui-border) bg-(--aui-page) p-3 text-(length:--aui-text-12)"
        >
          <strong className="font-medium text-(--aui-ink)">{pair.message}</strong>
          <span className="text-(--aui-text)">{t("machines.pairErrorKeep")}</span>
          <div>
            <Button
              size="sm"
              variant="secondary"
              data-testid={TESTID.firstRun.pairRetry}
              onClick={pairing.startPair}
            >
              {t("machines.tryAgain")}
            </Button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p role="alert" data-testid={TESTID.firstRun.error} className="text-(length:--aui-text-12) font-medium text-(--aui-danger)">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function CloudGateStepTwo({ pairing }: { readonly pairing: ConnectionPairing }) {
  const { t } = useT();
  const { pair, rooms, roomId, scope, name, remember, memory, room, actDenied } = pairing;

  if (pair?.stage === "waiting") {
    return (
      <div className="flex flex-col gap-2 pb-3 pl-9">
        <p role="status" className="text-(length:--aui-text-13) text-(--aui-ink)">
          {t("machines.pair.step2")}
        </p>
        <div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => { pairing.stop(); pairing.setStage("code"); }}
          >
            {t("machines.cancelPair")}
          </Button>
        </div>
      </div>
    );
  }

  if (pair?.stage !== "choose") return null;

  return (
    <div className="flex flex-col gap-3 pb-3 pl-9">
      <p className="text-(length:--aui-text-12) text-(--aui-text)">
        {t("machines.pair.chooseHostHint", { n: rooms.length })}
      </p>
      <Select
        aria-label={t("machines.pair.chooseHost")}
        placeholder={t("machines.pair.chooseHost")}
        value={roomId}
        onChange={(value) => pairing.setRoomId(value)}
        options={rooms.map((entry) => ({
          value: entry.roomId,
          label: entry.online ? entry.name : t("machines.dialog.roomOffline", { name: entry.name }),
        }))}
      />
      <SegmentedControl<Scope>
        aria-label={t("machines.dialog.scope")}
        size="sm"
        options={[
          { value: "read", label: t("machines.dialog.scopeRead") },
          { value: "act", label: t("machines.dialog.scopeAct") },
        ]}
        value={scope}
        onChange={pairing.setScope}
      />
      {actDenied ? (
        <p role="status" className="text-(length:--aui-text-12) text-(--aui-text)">
          {t("machines.dialog.actNeedsOnline")}
        </p>
      ) : null}
      <TextField
        label={t("machines.dialog.deviceName")}
        size="sm"
        value={name}
        onChange={(event) => pairing.setName(event.target.value)}
      />
      <Checkbox
        label={t(memory === "machine" ? "machines.remember.machine" : memory === "browser" ? "machines.remember.browser" : "machines.remember.readonly")}
        description={memory === "machine" ? t("machines.remember.warning") : undefined}
        checked={remember}
        disabled={memory === "readonly"}
        onChange={(event) => pairing.setRemember(event.target.checked)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          data-testid={TESTID.firstRun.pairSubmit}
          disabled={!room || actDenied}
          onClick={pairing.begin}
        >
          {t("machines.pairDevice")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => { pairing.stop(); pairing.setStage("code"); }}
        >
          {t("machines.cancelPair")}
        </Button>
      </div>
    </div>
  );
}

function LanguageFooter() {
  const { t } = useT();
  const lang = useLang();
  const pick = (next: "en" | "vi"): void => {
    void switchLang(next, t, (message) => toast({ tone: "danger", message }));
  };
  return (
    <div
      data-testid={TESTID.firstRun.langSwitch}
      className="mt-3 flex flex-wrap items-center gap-1.5 text-(length:--aui-text-12) text-(--aui-text)"
    >
      <span>{t("firstRun.languageLabel")}</span>
      <button
        type="button"
        data-lang="en"
        aria-pressed={lang === "en"}
        onClick={() => pick("en")}
        className={lang === "en"
          ? "font-medium text-(--aui-ink)"
          : "text-(--aui-text) underline underline-offset-2 hover:text-(--aui-ink)"}
      >
        {t("shell.langEn")}
      </button>
      <span aria-hidden="true">·</span>
      <button
        type="button"
        data-lang="vi"
        aria-pressed={lang === "vi"}
        onClick={() => pick("vi")}
        className={lang === "vi"
          ? "font-medium text-(--aui-ink)"
          : "text-(--aui-text) underline underline-offset-2 hover:text-(--aui-ink)"}
      >
        {t("shell.langVi")}
      </button>
    </div>
  );
}

export function FirstRunScreen() {
  const { t } = useT();
  const router = useRouter();
  const chrome = useShellChrome();
  const [mode, setMode] = useState<ConnectMode>("bridge");
  const [bridge, setBridge] = useState(initialBridgeUrl);
  const [gate, setGate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const bridgeTokenRef = useRef<HTMLInputElement>(null);

  const landOnWorkbench = useCallback(() => {
    router.replace("/w");
  }, [router]);

  const pairing = useConnectionPairing({
    open: true,
    gate,
    setError,
    onPaired: landOnWorkbench,
  });

  const onConnectBridge = (): void => {
    setError(null);
    const problem = connectLocalBridge(bridge, bridgeTokenRef.current);
    if (problem) {
      setError(t(problem === "gate" ? "machines.dialog.bridgeIsGate" : "machines.dialog.bridgeBad"));
      return;
    }
    landOnWorkbench();
  };

  const step1Done = mode === "gate" && pairing.stage !== "code";
  const step1State: StepState = step1Done ? "done" : "active";
  const step2State: StepState = mode === "gate" && pairing.stage === "approve"
    ? "active"
    : mode === "gate" && pairing.stage === "done"
      ? "done"
      : "upcoming";
  const step3State: StepState = mode === "gate" && pairing.stage === "done" ? "active" : "upcoming";

  return (
    <div
      data-testid={TESTID.firstRun.screen}
      data-view="first-run"
      className="flex min-h-0 w-full flex-1 flex-col overflow-x-hidden overflow-y-auto bg-(--aui-page)"
    >
      {chrome.phone ? (
        <header className="flex h-11 shrink-0 items-center justify-between border-b border-(--aui-border) bg-(--aui-page) px-1.5">
          <PhoneDrawerButton />
          <PhoneMoreMenu current="other" />
        </header>
      ) : null}
      <main className="m-auto flex w-full max-w-[520px] flex-col px-4 py-6 sm:px-6">
        <div className="mb-1.5 flex items-center gap-2.5">
          <AgentMark tone="running" seed={null} />
          <h1 className="text-[20px] leading-snug font-semibold text-(--aui-ink)">
            {t("firstRun.title")}
          </h1>
        </div>
        <p className="mb-4 text-(length:--aui-text-13) text-(--aui-text)">
          {t("firstRun.lead")}
        </p>

        <section
          aria-label={t("firstRun.title")}
          className="rounded-(--aui-radius-lg) border border-(--aui-border) bg-(--aui-surface) px-4 py-1.5 sm:px-5"
        >
          {/* Step 1: Where is it? */}
          <StepHeader
            step={1}
            state={step1State}
            title={t("firstRun.step1.title")}
            desc={step1Done ? gate : t("firstRun.step1.desc")}
            right={step1Done ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => { pairing.stop(); pairing.setStage("code"); setError(null); }}
              >
                {t("firstRun.change")}
              </Button>
            ) : null}
          />
          {!step1Done ? (
            <div className="flex flex-col gap-3 pb-3.5 pl-0 sm:pl-9">
              <div data-testid={TESTID.firstRun.mode} className="self-start">
                <SegmentedControl<ConnectMode>
                  aria-label={t("machines.presetAria")}
                  size="sm"
                  options={[
                    { value: "bridge", label: t("firstRun.modeLocal") },
                    { value: "gate", label: t("firstRun.modeRemote") },
                  ]}
                  value={mode}
                  onChange={(next) => { pairing.stop(); pairing.setStage("code"); setError(null); setMode(next); }}
                />
              </div>
              {mode === "bridge" ? (
                <LocalBridgeStep
                  bridge={bridge}
                  onBridgeChange={(value) => { setBridge(value); setError(null); }}
                  tokenRef={bridgeTokenRef}
                  error={error}
                  onConnect={onConnectBridge}
                />
              ) : (
                <CloudGateStepOne
                  gate={gate}
                  onGateChange={(value) => { setGate(value); setError(null); pairing.stop(); }}
                  pairing={pairing}
                  error={error}
                />
              )}
            </div>
          ) : null}

          {/* Step 2: Pair this browser */}
          <div className="border-t border-(--aui-border)">
            <StepHeader
              step={2}
              state={step2State}
              title={t("firstRun.step2.title")}
              desc={mode === "bridge" ? t("firstRun.step2.localNote") : t("firstRun.step2.desc")}
            />
            {mode === "gate" && pairing.stage === "approve" ? (
              <CloudGateStepTwo pairing={pairing} />
            ) : null}
          </div>

          {/* Step 3: Open a pane */}
          <div className="border-t border-(--aui-border)">
            <StepHeader
              step={3}
              state={step3State}
              title={t("firstRun.step3.title")}
              desc={t("firstRun.step3.desc")}
            />
          </div>
        </section>

        <LanguageFooter />
      </main>
    </div>
  );
}
