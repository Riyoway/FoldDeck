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
      title: "Reinstall dependencies?",
      description: "Remove node_modules and run " + pm + " install. Your lockfiles are kept.",
      action: "Reinstall",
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
        <span className="info-key">manager</span>
        <span className="info-val">{pm}</span>
        <span className="info-key">lockfiles</span>
        <span className="info-val">{project.lockfiles.join(", ") || "none"}</span>
        {project.depsInstalled != null && (
          <>
            <span className="info-key">deps</span>
            <span className={`info-val ${project.depsInstalled ? "" : "warn-text"}`}>
              {project.depsInstalled ? "installed" : "missing"}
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
          Install
        </Button>
        {isNode && (
          <Button size="md" variant="secondary" onPress={reinstall}>
            <RefreshCcw size={14} />
            Reinstall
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
            {auditing ? "Auditing…" : "Audit"}
          </Button>
          <Tooltip.Content>{`Run ${rawAuditCommand}`}</Tooltip.Content>
        </Tooltip>
      </div>

      {audit && (
        <div className="audit-result">
          <div className="audit-summary">
            {totalVulns === 0 ? (
              <span className="ok-text">No known vulnerabilities.</span>
            ) : (
              SEVERITY_ORDER.filter((s) => (audit.summary[s] ?? 0) > 0).map((s) => (
                <span key={s} className={`sev sev-${s}`}>
                  {s}: {audit.summary[s]}
                </span>
              ))
            )}
          </div>
          {audit.advisories.length > 0 && (
            <Table className="pkg-scripts">
              <TableBody>
                {audit.advisories.map((a, i) => (
                  <TableRow key={i}>
                    <TableCell className={`sev sev-${a.severity}`}>{a.severity}</TableCell>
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
                    <Button isIconOnly size="md" variant="ghost" aria-label="Run script" onPress={() => runScript(name)}>
                      <Play size={14} />
                    </Button>
                    <Tooltip.Content>{`Run ${runCommand(pm, name)}`}</Tooltip.Content>
                  </Tooltip>
                  <Tooltip>
                    <Button
                      isIconOnly
                      size="md"
                      variant="ghost"
                      aria-label="Set as start command"
                      onPress={async () => {
                        await call("set_start_command", { id: project.id, command: runCommand(pm, name) }, false);
                        onChanged();
                      }}
                    >
                      <Pin size={14} />
                    </Button>
                    <Tooltip.Content>Set as start command</Tooltip.Content>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {scripts.length === 0 && <p className="dim">No scripts in package.json.</p>}
    </div>
  );
}
