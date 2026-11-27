import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import { useT } from "../lib/i18n.ts";
import type { SavedHerdrMachine } from "../lib/herdrMachineCatalog.ts";

export function SavedMachineTui({ machine, onClose }: { machine: SavedHerdrMachine; onClose(): void }) {
  const t = useT();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<"connecting" | "ready" | "closed">("connecting");
  useEffect(() => {
    const modal = dialog.current!;
    const host = surface.current!;
    modal.showModal();
    const term = new Terminal({ cols: 100, rows: 32, scrollback: 0, disableStdin: true, fontSize: 13 });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    const url = new URL(`/api/herdgate/machine-catalog/${machine.id}/tui`, location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(url);
    ws.binaryType = "arraybuffer";
    let ready = false;
    let writing = 0;
    const end = () => { ready = false; ws.close(); };
    const send = (frame: object) => {
      if (!ready || ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > 512 * 1024) { end(); return; }
      ws.send(JSON.stringify(frame));
    };
    const resize = () => {
      if (!ready) return;
      const size = fit.proposeDimensions();
      if (!size) return;
      const c = Math.min(350, Math.max(2, size.cols));
      const r = Math.min(120, Math.max(2, size.rows));
      term.resize(c, r);
      send({ t: "r", c, r });
    };
    const input = term.onData(d => send({ t: "i", d }));
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    ws.onmessage = ({ data }) => {
      if (data === '{"type":"ready"}' && !ready) {
        ready = true;
        term.options.disableStdin = false;
        setPhase("ready");
        resize();
        term.focus();
      } else if (ready && data instanceof ArrayBuffer && writing + data.byteLength <= 512 * 1024) {
        writing += data.byteLength;
        term.write(new Uint8Array(data), () => { writing -= data.byteLength; });
      } else end();
    };
    ws.onclose = () => { ready = false; term.options.disableStdin = true; setPhase("closed"); };
    window.addEventListener("pagehide", end);
    return () => {
      window.removeEventListener("pagehide", end);
      ws.onmessage = null;
      ws.onclose = null;
      end();
      observer.disconnect();
      input.dispose();
      term.dispose();
      modal.close();
    };
  }, [machine.id]);

  return createPortal(<dialog ref={dialog} className="modal saved-tui" aria-labelledby={title} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="modal-header">
      <h2 className="modal-title" id={title}>{machine.label} · {t("Herdr TUI")}</h2>
      <button type="button" className="btn" onClick={onClose}>{t("Close")}</button>
    </header>
    <p role="status" className="saved-tui-status">{t(phase === "ready" ? "Controlling the existing Herdr session" : phase === "closed" ? "Remote TUI disconnected" : "Connecting…")}</p>
    <div ref={surface} className="saved-tui-terminal" />
  </dialog>, document.body);
}
