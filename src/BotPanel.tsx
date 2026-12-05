import { useLocale } from "@/i18n";
import { Button } from "@heroui/react";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Check, Copy, ExternalLink } from "@/components/icons";
import type { ProjectInfo, ProjectStatus } from "./App";

interface EnvEntry {
  key: string;
  value: string;
  isSecret: boolean;
}

interface Props {
  project: ProjectInfo;
  status?: ProjectStatus;
  logs: string[];
}

const READY_RE = /\b(ready|logged in|connected|online)\b|on_ready/i;
const CLIENT_ID_KEYS = ["CLIENT_ID", "DISCORD_CLIENT_ID", "APPLICATION_ID", "APP_ID"];

function fmtTime(language: string, secs?: number | null): string {
  if (!secs) return "-";
  return new Date(secs * 1000).toLocaleString(language);
}

export default function BotPanel({ project, status, logs }: Props) {
  const { t, language } = useLocale();
  const [clientId, setClientId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!project.envFiles.includes(".env")) return;
    invoke<EnvEntry[]>("read_env_file", { id: project.id, fileName: ".env" })
      .then((entries) => {
        const hit = entries.find((e) => CLIENT_ID_KEYS.includes(e.key.toUpperCase()) && /^\d{15,21}$/.test(e.value));
        setClientId(hit?.value ?? null);
      })
      .catch(() => setClientId(null));
  }, [project.id, project.envFiles]);

  const running = !!status?.running;
  const startedAt = status?.startedAt ?? 0;
  // Once a "ready" line is seen this run, stay online, the ready line scrolls
  // out of the log buffer, so re-checking the current buffer would wrongly
  // flip an online bot back to "connecting…".
  const [readySeen, setReadySeen] = useState(false);
  useEffect(() => {
    setReadySeen(false); // new run (start/restart) → re-detect
  }, [startedAt]);
  useEffect(() => {
    if (running && !readySeen && logs.some((l) => READY_RE.test(l))) setReadySeen(true);
  }, [running, logs, readySeen]);

  // Fallback: a bot that has been up a while (e.g. the ready line was already
  // gone when the panel opened) is almost certainly connected.
  const uptime = startedAt ? Math.floor(Date.now() / 1000) - startedAt : 0;
  const connection = !running ? "offline" : readySeen || uptime > 15 ? "online" : "connecting…";

  const inviteUrl = clientId
    ? `https://discord.com/api/oauth2/authorize?client_id=${clientId}&permissions=0&scope=bot%20applications.commands`
    : null;

  const copyInvite = async () => {
    if (!inviteUrl) return;
    await navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="info-table">
      <div className="info-row">
        <span className="info-key">{t("Connection")}</span>
        <span className={`info-val ${connection === "online" ? "ok-text" : "dim"}`}>{t(connection === "online" ? "Online" : connection === "offline" ? "Offline" : "Connecting…")}</span>
      </div>
      <div className="info-row">
        <span className="info-key">{t("Runtime")}</span>
        <span className="info-val">{project.runtime ?? "-"}</span>
      </div>
      <div className="info-row">
        <span className="info-key">{t("Framework")}</span>
        <span className="info-val">{project.framework ?? "-"}</span>
      </div>
      <div className="info-row">
        <span className="info-key">{t("Last started")}</span>
        <span className="info-val">{fmtTime(language, status?.startedAt)}</span>
      </div>
      <div className="info-row">
        <span className="info-key">{t("Last stopped")}</span>
        <span className="info-val">{fmtTime(language, status?.lastStoppedAt)}</span>
      </div>
      <div className="info-row">
        <span className="info-key">{t("Crashes")}</span>
        <span className="info-val">{status?.crashCount ?? 0}</span>
      </div>
      <div className="info-row">
        <span className="info-key">{t("Client ID")}</span>
        <span className="info-val">{clientId ?? t("Not found in .env")}</span>
      </div>
      <div className="bot-actions">
        <Button
          size="md"
          variant="secondary"
          onPress={() => openUrl("https://discord.com/developers/applications")}
        >
          <ExternalLink size={14} />
          {t("Developer Portal")}
        </Button>
        <Button
          size="md"
          variant="secondary"
          isDisabled={!inviteUrl}
          onPress={copyInvite}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? t("Copied") : t("Copy Invite URL")}
        </Button>
      </div>
    </div>
  );
}
