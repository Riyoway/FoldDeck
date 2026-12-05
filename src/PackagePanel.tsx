import { useLocale } from "@/i18n";
import { Button, Spinner, Tooltip } from "@heroui/react";
import { Table, TableBody, TableRow, TableCell } from "@/components/ui/table";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download, Pin, Play, RefreshCcw, ShieldAlert } from "@/components/icons";
import type { ProjectInfo } from "./App";
import type { ConfirmAction } from "@/components/confirm-action";
import { confirmCommandAudit } from "./audit";

interface Props {
  project: ProjectInfo;
  onChanged: () => void;
  onRan: () => void;
  onError: (msg: string) => void;
  confirmAction: ConfirmAction;
}

interface AuditResult {
  supported: boolean;
  summary: Record<string, number>;
  advisories: { severity: string; package: string; title: string }[];
}

const SEVERITY_ORDER = ["critical", "high", "moderate", "low", "info"];

function runCommand(pm: string, script: string): string {
  if (pm === "npm") return `npm run ${script}`;
  if (pm === "bun") return `bun run ${script}`;
  return `${pm} ${script}`;
}

export default function PackagePanel({ project, onChanged, onRan, onError, confirmAction }: Props) {
  const { t } = useLocale();
  const pm = project.packageManager ?? "npm";
  const scripts = Object.entries(project.scripts);
  const isNode = ["npm", "pnpm", "yarn", "bun"].includes(pm);
  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [auditing, setAuditing] = useState(false);

  const call = async (cmd: string, args: Record<string, unknown>, thenLogs = true) => {
    try {
      await invoke(cmd, args);
      if (thenLogs) onRan();
    } catch (e) {
      onError(String(e));
    }
  };

  const reinstall = async () => {
    if (!await confirmAction({
      title: t("Reinstall dependencies?"),
      description: t("Remove node_modules and run {command}. Your lockfiles are kept.", { command: `${pm} install` }),
      action: t("Reinstall"),
    })) return;
    call("reinstall_dependencies", { id: project.id });
  };

  const runScript = async (script: string) => {
    const command = runCommand(pm, script);
    // The script body is what actually runs, audit it, not just the runner.
    const body = project.scripts[script] ?? "";
    if (!(await confirmCommandAudit(`${command}\n(${body})`, confirmAction))) return;
    call("run_project_command", { id: project.id, command });
  };

  const rawAuditCommand =
    pm === "yarn" ? "yarn audit" : pm === "pip" ? "pip-audit" : pm === "uv" ? "uv pip audit" : `${pm} audit`;

  const runAudit = async () => {
    setAuditing(true);
    setAudit(null);
    try {
      const result = await invoke<AuditResult>("run_dependency_audit", { id: project.id });
      if (result.supported) {
        setAudit(result);
      } else {
        // No structured output for this manager, stream the raw command to Logs.
        await call("run_project_command", { id: project.id, command: rawAuditCommand });
      }
    } catch (e) {
      onError(String(e));
    } finally {
      setAuditing(false);
    }
  };

  const totalVulns = audit
    ? SEVERITY_ORDER.reduce((n, s) => n + (audit.summary[s] ?? 0), 0)
    : 0;

  return (
    <div className="pkg">
      <div className="pkg-summary">
        <span className="info-key">{t("Package manager")}</span>
        <span className="info-val">{pm}</span>
        <span className="info-key">{t("Lockfiles")}</span>
        <span className="info-val">{project.lockfiles.join(", ") || "–"}</span>
        {project.depsInstalled != null && (
          <>
            <span className="info-key">{t("Dependencies")}</span>
            <span className={`info-val ${project.depsInstalled ? "" : "warn-text"}`}>
              {t(project.depsInstalled ? "Installed" : "Missing")}
            </span>
          </>
        )}
      </div>

      <div className="pkg-actions">
        <Button
          size="md"
          variant="secondary"
          onPress={() => call("install_dependencies", { id: project.id })}
        >
          <Download size={14} />
          {t("Install")}
        </Button>
        {isNode && (
          <Button size="md" variant="secondary" onPress={reinstall}>
            <RefreshCcw size={14} />
            {t("Reinstall")}
          </Button>
        )}
        <Tooltip>
          <Button
            size="md"
            variant="secondary"
            isPending={auditing}
            onPress={runAudit}
          >
            {auditing && <Spinner size="sm" />}{!auditing && <ShieldAlert size={14} />}
            {auditing ? t("Auditing…") : t("Audit")}
          </Button>
          <Tooltip.Content>{t("Run {command}", { command: rawAuditCommand })}</Tooltip.Content>
        </Tooltip>
      </div>

      {audit && (
        <div className="audit-result">
          <div className="audit-summary">
            {totalVulns === 0 ? (
              <span className="ok-text">{t("No known vulnerabilities.")}</span>
            ) : (
              SEVERITY_ORDER.filter((s) => (audit.summary[s] ?? 0) > 0).map((s) => (
                <span key={s} className={`sev sev-${s}`}>
                  {t(s[0].toUpperCase() + s.slice(1))} · {audit.summary[s]}
                </span>
              ))
            )}
          </div>
          {audit.advisories.length > 0 && (
            <Table className="pkg-scripts">
              <TableBody>
                {audit.advisories.map((a, i) => (
                  <TableRow key={i}>
                    <TableCell className={`sev sev-${a.severity}`}>{t(a.severity[0]?.toUpperCase() + a.severity.slice(1))}</TableCell>
                    <TableCell className="pkg-script-name">{a.package}</TableCell>
                    <TableCell className="pkg-script-cmd">{a.title}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      )}

      {scripts.length > 0 && (
        <Table className="pkg-scripts">
          <TableBody>
            {scripts.map(([name, cmd]) => (
              <TableRow key={name}>
                <TableCell className="pkg-script-name">{name}</TableCell>
                <TableCell className="pkg-script-cmd">{cmd}</TableCell>
                <TableCell className="pkg-script-btns">
                  <Tooltip>
                    <Button isIconOnly size="md" variant="ghost" aria-label={t("Run script")} onPress={() => runScript(name)}>
                      <Play size={14} />
                    </Button>
                    <Tooltip.Content>{`Run ${runCommand(pm, name)}`}</Tooltip.Content>
                  </Tooltip>
                  <Tooltip>
                    <Button
                      isIconOnly
                      size="md"
                      variant="ghost"
                      aria-label={t("Set as start command")}
                      onPress={async () => {
                        await call("set_start_command", { id: project.id, command: runCommand(pm, name) }, false);
                        onChanged();
                      }}
                    >
                      <Pin size={14} />
                    </Button>
                    <Tooltip.Content>{t("Set as start command")}</Tooltip.Content>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {scripts.length === 0 && <p className="dim">{t("No scripts in package.json.")}</p>}
    </div>
  );
}
