import { useLocale } from "@/i18n";
import Hint from "@/components/hint";
import { Button, Card, Input, Link, Spinner } from "@heroui/react";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ChoiceSelect, Segments } from "@/components/selection";
import ProjectSearch from "@/components/project-search";
import ContextMenu, { type MenuItem } from "./ContextMenu";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LayoutGrid,
  Pencil,
  Pin,
  Play,
  Plus,
  Rows3,
  Square,
  X,
} from "@/components/icons";
import ProjectIcon from "./ProjectIcon";
import { formatUptime, type ProjectInfo, type ProjectStatus } from "./App";
import { getSetting, setSetting } from "./settings";

interface PortInfo {
  port: number;
  projectId: string;
  projectName: string;
  running: boolean;
  busy: boolean;
  overridden: boolean;
}

interface Props {
  projects: ProjectInfo[];
  statuses: Record<string, ProjectStatus>;
  loaded: boolean;
  onSelect: (id: string) => void;
  onStart: (project: ProjectInfo) => void;
  onAddFolder: () => void;
  onStop: (id: string) => void;
  onChanged: () => void;
  projectMenuItems: (project: ProjectInfo) => MenuItem[];
  backgroundMenuItems: MenuItem[];
}

export default function Dashboard({
  projects,
  statuses,
  loaded,
  onSelect,
  onStart,
  onAddFolder,
  onStop,
  onChanged,
  projectMenuItems,
  backgroundMenuItems,
}: Props) {
  const { t } = useLocale();
  const [ports, setPorts] = useState<PortInfo[]>([]);
  const [editingPort, setEditingPort] = useState<string | null>(null);
  const [portDraft, setPortDraft] = useState("");
  const [portSaveState, setPortSaveState] = useState<"idle" | "saving" | "error">("idle");
  const returnPortFocus = useRef<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "pinned" | "running" | "stopped" | "warnings">(
    "all",
  );
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [sort, setSort] = useState<"manual" | "name" | "created" | "category" | "status">("manual");
  const [density, setDensity] = useState(() => getSetting("dashDensity"));

  const refreshPorts = useCallback(() => {
    invoke<PortInfo[]>("get_ports_overview").then(setPorts);
  }, []);

  useEffect(refreshPorts, [refreshPorts, statuses, projects]);

  const running = projects.filter((p) => statuses[p.id]?.running);
  const warnings = projects.reduce((n, p) => n + p.warnings.length, 0);

  const port = portDraft.trim() === "" ? null : Number(portDraft);
  const invalidPort = port !== null && (!Number.isInteger(port) || port < 1 || port > 65535);
  const savingPort = portSaveState === "saving";
  const portEditMessage = invalidPort ? "Enter 1–65535." : portSaveState === "error" ? "Could not save." : "";

  const finishPortEdit = (projectId: string) => {
    returnPortFocus.current = projectId;
    setEditingPort(null);
  };

  const savePort = async (projectId: string) => {
    if (invalidPort || savingPort) return;
    setPortSaveState("saving");
    try {
      await invoke("set_project_port", { id: projectId, port });
    } catch {
      setPortSaveState("error");
      return;
    }
    setPortSaveState("idle");
    finishPortEdit(projectId);
    onChanged();
    refreshPorts();
  };

  const stats: [string, number, string][] = [
    ["Projects", projects.length, ""],
    ["Running", running.length, running.length ? "ok-text" : ""],
    ["Warnings", warnings, warnings ? "warn-text" : ""],
    ["Ports in use", ports.filter((p) => p.busy).length, ""],
  ];

  const q = query.trim().toLowerCase();
  const shown = projects.filter((p) => {
    if (filter === "pinned" && !p.pinned) return false;
    if (filter === "running" && !statuses[p.id]?.running) return false;
    if (filter === "stopped" && statuses[p.id]?.running) return false;
    if (filter === "warnings" && p.warnings.length === 0) return false;
    if (q && !(p.name.toLowerCase().includes(q) || (p.framework ?? p.kind).toLowerCase().includes(q)))
      return false;
    return true;
  });
  if (sort === "name") shown.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "created") shown.sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  else if (sort === "category")
    shown.sort((a, b) => (a.framework ?? a.kind).localeCompare(b.framework ?? b.kind));
  else if (sort === "status")
    shown.sort(
      (a, b) => Number(!!statuses[b.id]?.running) - Number(!!statuses[a.id]?.running),
    );
  // Pinned always float to the top (stable, keeps the chosen order within groups).
  shown.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
  const SORTS: [typeof sort, string][] = [
    ["manual", "Manual"],
    ["name", "Name"],
    ["created", "Newest"],
    ["category", "Category"],
    ["status", "Status"],
  ];
  const pinnedCount = projects.filter((p) => p.pinned).length;
  const FILTERS: [typeof filter, string][] = [
    ["all", "All"],
    ...(pinnedCount > 0 ? ([["pinned", "Pinned"]] as [typeof filter, string][]) : []),
    ["running", "Running"],
    ["stopped", "Stopped"],
    ["warnings", "Warnings"],
  ];

  if (!loaded) {
    return (
      <ContextMenu items={backgroundMenuItems}>
      <div className="dashboard dashboard-loading" tabIndex={0}>
        <div className="loading-center">
          <Spinner />
          <span className="loading-text">{t("Loading projects…")}</span>
        </div>
      </div>
      </ContextMenu>
    );
  }

  return (
    <ContextMenu items={backgroundMenuItems}>
    <div className="dashboard" tabIndex={0}>
      <div className="dash-inner">
        <div className="stats">
          {stats.map(([label, value, cls]) => (
            <Card key={label} variant="secondary" className="stat">
              <Card.Content className="stat-body">
                <div className={`stat-num ${cls}`}>{value}</div>
                <div className="stat-label">{t(label)}</div>
              </Card.Content>
            </Card>
          ))}
        </div>

        <div className="dash-projects-head">
          <Hint text={projectsOpen ? t("Collapse projects") : t("Expand projects")}><Button variant="ghost" size="sm" aria-label={projectsOpen ? t("Collapse projects") : t("Expand projects")}
            className="dash-h dash-h-inline dash-collapse"
            onPress={() => setProjectsOpen((v) => !v)}
            aria-expanded={projectsOpen}
          >
            {projectsOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            {t("Projects")} <span className="counter">{shown.length}</span>
          </Button></Hint>
          {projects.length > 6 && (
            <div className="dash-toolbar">
              <div className="dash-search-field"><ProjectSearch value={query} onChange={setQuery} /></div>
              <Segments label={t("Filter projects")} value={filter} options={FILTERS} onChange={setFilter} />
              <ChoiceSelect label={t("Sort projects")} className="dash-sort" value={sort} options={SORTS} onChange={setSort} leading={<ArrowUpDown size={14} />} />
              <Segments
                label={t("Project density")}
                value={density}
                options={[
                  ["comfortable", "Cards view", <LayoutGrid size={14} />],
                  ["compact", "List view", <Rows3 size={14} />],
                ]}
                onChange={(value) => { setDensity(value); setSetting("dashDensity", value); }}
              />
            </div>
          )}
        </div>
        {!projectsOpen ? null : projects.length === 0 ? (
          <Empty className="dash-empty">
            <EmptyHeader>
              <EmptyTitle>{t("No projects yet")}</EmptyTitle>
              <EmptyDescription>{t("Drop a folder anywhere to add your first project.")}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="primary" size="sm" onPress={onAddFolder}>
                <Plus size={14} />
                {t("Add folder")}
              </Button>
            </EmptyContent>
          </Empty>
        ) : shown.length === 0 ? (
          <Empty className="dash-empty dash-empty-filtered">
            <EmptyHeader><EmptyDescription>{t("No projects match.")}</EmptyDescription></EmptyHeader>
            <EmptyContent>
            <Button
              size="sm"
              variant="ghost"
              onPress={() => {
                setQuery("");
                setFilter("all");
              }}
            >
              {t("Reset filters")}
            </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <div className={`proj-grid ${density === "compact" ? "proj-grid-compact" : ""}`}>
            {shown.map((p) => {
              const st = statuses[p.id];
              const isRunning = !!st?.running;
              const url =
                st?.url ??
                (isRunning && p.defaultPort && p.kind === "web-app"
                  ? `http://localhost:${p.defaultPort}`
                  : null);
              const canStart =
                !!p.startCommand || p.kind === "static-site" || p.kind === "unknown";
              const cardState = isRunning
                ? "running"
                : st?.crashCount
                  ? "crashed"
                  : (st?.lastExitCode != null && st.lastExitCode !== 0) || p.depsInstalled === false
                    ? "warn"
                    : "stopped";
              return (
                <ContextMenu items={projectMenuItems(p)} key={p.id}>
                <Card
                  className={`proj-card proj-card--${cardState}`}
                  onClick={(event) => {
                    if (!(event.target instanceof Element) || !event.target.closest("button, a")) onSelect(p.id);
                  }}
                >
                  <div className="proj-card-head">
                    <ProjectIcon project={p} size={16} />
                    <Button variant="ghost" size="sm" className="proj-card-name" onPress={() => onSelect(p.id)} aria-label={t("Open {name}", { name: p.name })}>{p.name}</Button>
                    {p.pinned && <Pin size={12} className="proj-pin" aria-label={t("Pinned")} />}
                    {p.warnings.length > 0 && (
                      <span className="proj-warn" title={t("{count} warnings", { count: p.warnings.length })}>
                        <AlertTriangle size={12} /> {p.warnings.length}
                      </span>
                    )}
                  </div>
                  <div className="proj-card-meta">
                    <span className="proj-tag">{p.framework ?? t(p.kind)}</span>
                    {p.runtime ? `${p.runtime}` : ""}
                    <span className="proj-card-path" title={p.path}>
                      {p.runtime ? " · " : ""}
                      {p.path.split(/[\\/]/).filter(Boolean).slice(-2).join("/")}
                    </span>
                  </div>
                  <div className="proj-card-status">
                    <span className="st" />
                    {isRunning ? (
                      <>
                        {url ? (
                          <Link
                            href={url}
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              openUrl(url);
                            }}
                          >
                            {url.replace(/^https?:\/\//, "")}
                          </Link>
                        ) : (
                          <span className="ok-text">{t("Running")}</span>
                        )}
                        <span className="dim proj-card-uptime">{formatUptime(t, st?.startedAt)}</span>
                      </>
                    ) : st?.crashCount ? (
                      <span className="warn-text">
                        <AlertTriangle size={11} /> {t("Crashes {count}", { count: st.crashCount })}
                      </span>
                    ) : st?.lastExitCode != null && st.lastExitCode !== 0 ? (
                      <span className="warn-text">{t("Exited ({code})", { code: st.lastExitCode })}</span>
                    ) : p.depsInstalled === false ? (
                      <span className="warn-text">{t("Dependencies missing")}</span>
                    ) : (
                      <span className="dim">
                        {p.defaultPort ? t("Stopped") + " · " + p.defaultPort : t("Stopped")}
                      </span>
                    )}
                  </div>
                  {isRunning && st?.networkUrl && (
                    <div className="proj-card-net">
                      <span className="dim url-label">{t("Net")}</span>
                      <Link
                        href={st.networkUrl}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openUrl(st.networkUrl!);
                        }}
                      >
                        {st.networkUrl.replace(/^https?:\/\//, "")}
                      </Link>
                    </div>
                  )}
                  <div className="proj-card-actions" onClick={(e) => e.stopPropagation()}>
                    {isRunning ? (
                      <Button
                        size="sm"
                        variant="danger-soft"
                        onPress={() => onStop(p.id)}
                      >
                        <Square size={14} />
                        {t("Stop")}
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        isDisabled={!canStart}
                        onPress={() => onStart(p)}
                      >
                        <Play size={14} />
                        {t("Start")}
                      </Button>
                    )}
                    {url && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onPress={() => openUrl(url)}
                      >
                        <ExternalLink size={14} />
                        {t("Open")}
                      </Button>
                    )}
                  </div>
                </Card>
                </ContextMenu>
              );
            })}
          </div>
        )}

        {ports.length > 0 && (
          <section aria-labelledby="ports-heading">
            <h2 id="ports-heading" className="dash-h">{t("Ports")}</h2>
            <Table className="ports-table" aria-labelledby="ports-heading">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="col-port">{t("Port")}</TableHead>
                  <TableHead scope="col" className="col-project">{t("Project")}</TableHead>
                  <TableHead scope="col" className="col-status">{t("Status")}</TableHead>
                  <TableHead scope="col" className="col-actions"><span className="sr-only">{t("Actions")}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ports.map((p) => {
                  const editing = editingPort === p.projectId;
                  return (
                    <TableRow
                      key={p.projectId}
                      data-editing={editing || undefined}
                      onClick={(event) => {
                        if (!editing && event.target instanceof Element && !event.target.closest("button")) {
                          onSelect(p.projectId);
                        }
                      }}
                    >
                      <TableCell className="col-port">
                        {editing ? (
                          <>
                            <Input
                              aria-label={t("Port override")}
                              aria-invalid={invalidPort || undefined}
                              aria-describedby={portEditMessage ? "port-edit-message" : undefined}
                              inputMode="numeric"
                              className="port-input"
                              value={portDraft}
                              autoFocus
                              readOnly={savingPort}
                              placeholder={t("Auto")}
                              onChange={(event) => {
                                setPortDraft(event.currentTarget.value);
                                setPortSaveState("idle");
                              }}
                              onKeyDown={(event) => {
                                if (event.key === "Enter") void savePort(p.projectId);
                                if (event.key === "Escape" && !savingPort) finishPortEdit(p.projectId);
                              }}
                            />
                            {portEditMessage && (
                              <span id="port-edit-message" className="port-edit-message" role="status">
                                {t(portEditMessage)}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="port-number">{p.port}</span>
                            {(p.running || p.overridden) && (
                              <span className="port-note">{p.running ? t("Live") : t("Custom")}</span>
                            )}
                          </>
                        )}
                      </TableCell>
                      <TableCell className="col-project">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="port-project-name"
                          isDisabled={editing}
                          onPress={() => onSelect(p.projectId)}
                        >
                          {p.projectName}
                        </Button>
                      </TableCell>
                      <TableCell className="col-status">
                        {p.running ? (
                          <span className="ok-text">{t("Running")}</span>
                        ) : p.busy ? (
                          <span className="warn-text">{t("In use")}</span>
                        ) : (
                          <span className="dim">{t("Free")}</span>
                        )}
                      </TableCell>
                      <TableCell className="col-actions">
                        <div className="port-actions">
                          {editing ? (
                            <>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="secondary"
                                aria-label={t("Save port")}
                                isDisabled={invalidPort}
                                isPending={savingPort}
                                onPress={() => void savePort(p.projectId)}
                              >
                                {savingPort ? <Spinner size="sm" /> : <Check size={14} />}
                              </Button>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                aria-label={t("Cancel port edit")}
                                isDisabled={savingPort}
                                onPress={() => finishPortEdit(p.projectId)}
                              >
                                <X size={14} />
                              </Button>
                            </>
                          ) : (
                            <Hint text={t("Set a port or leave blank for automatic selection")}>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="ghost"
                                aria-label={t("Edit port for {name}", { name: p.projectName })}
                                ref={(button) => {
                                  if (button && returnPortFocus.current === p.projectId) {
                                    returnPortFocus.current = null;
                                    button.focus({ preventScroll: true });
                                  }
                                }}
                                isDisabled={savingPort}
                                onPress={() => {
                                  setEditingPort(p.projectId);
                                  setPortDraft(p.overridden ? String(p.port) : "");
                                  setPortSaveState("idle");
                                }}
                              >
                                <Pencil size={14} />
                              </Button>
                            </Hint>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </section>
        )}
      </div>
    </div>
    </ContextMenu>
  );
}
