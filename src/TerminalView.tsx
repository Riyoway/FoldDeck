import { useLocale } from "@/i18n";
import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { terminalFontStack } from "@/lib/terminal-font";
import "@xterm/xterm/css/xterm.css";
import { getSetting } from "./settings";

const THEME = {
  foreground: "#e6e6e6",
  cursor: "#e6e6e6",
  selectionBackground: "rgba(255,255,255,0.18)",
  black: "#484f58",
  red: "#ff7b72",
  green: "#3fb950",
  yellow: "#d29922",
  blue: "#58a6ff",
  magenta: "#bc8cff",
  cyan: "#39c5cf",
  white: "#b1bac4",
  brightBlack: "#6e7681",
  brightRed: "#ffa198",
  brightGreen: "#56d364",
  brightYellow: "#e3b341",
  brightBlue: "#79c0ff",
  brightMagenta: "#d2a8ff",
  brightCyan: "#56d4dd",
  brightWhite: "#f0f6fc",
};

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export default function TerminalView({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const hostRef = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const shellExited = useRef("");

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let disposed = false;

    const background = getComputedStyle(el).backgroundColor;
    const term = new Terminal({
      fontFamily: terminalFontStack(getSetting("terminalFontFamily")),
      fontSize: getSetting("terminalFontSize"),
      theme: { ...THEME, background, cursorAccent: background },
      cursorBlink: true,
      scrollback: 5000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(el);
    terminal.current = term;
    fit.fit();
    // Re-fit once layout has settled so the grid fills the pane exactly (a
    // slightly-off initial fit is what leaves a gap/scrollbar).
    const raf = requestAnimationFrame(() => fit.fit());

    const encoder = new TextEncoder();
    term.onData((data) => {
      invoke("terminal_input", { id: projectId, data: Array.from(encoder.encode(data)) });
    });

    const unlistenOutput = listen<{ id: string; data: string }>("terminal-output", (e) => {
      if (e.payload.id === projectId) term.write(b64ToBytes(e.payload.data));
    });
    const unlistenExit = listen<{ id: string }>("terminal-exit", (e) => {
      if (e.payload.id === projectId) term.write(`\r\n\x1b[90m[${shellExited.current}]\x1b[0m\r\n`);
    });

    void Promise.all([unlistenOutput, unlistenExit]).then(async () => {
      if (disposed) return;
      await invoke("terminal_open", {
        id: projectId,
        shell: getSetting("terminalShell"),
        cols: term.cols,
        rows: term.rows,
      });
    }).catch((err) => {
      if (!disposed) term.write(`\r\n\x1b[31m${String(err)}\x1b[0m\r\n`);
    });

    const doFit = () => {
      fit.fit();
      invoke("terminal_resize", { id: projectId, cols: term.cols, rows: term.rows });
    };
    const ro = new ResizeObserver(doFit);
    ro.observe(el);
    term.focus();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      void unlistenOutput.then((unlisten) => unlisten(), () => {});
      void unlistenExit.then((unlisten) => unlisten(), () => {});
      terminal.current = null;
      term.dispose();
      // The PTY is kept alive so the session survives tab switches.
    };
  }, [projectId]);

  useEffect(() => {
    terminal.current?.textarea?.setAttribute("aria-label", t("Terminal input"));
    shellExited.current = t("Shell exited");
  }, [t, projectId]);

  return <div className="term-host" ref={hostRef} />;
}
