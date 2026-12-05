import Hint from "@/components/hint";
import { Alert, Button, Chip, Dropdown, Input, Label, Link, Modal, Tooltip } from "@heroui/react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ProjectPanes, WorkspacePanels } from "@/components/panes";
import { useActionConfirmation } from "@/components/confirm-action";
import { setPaneTransitionInput, transitionPane } from "@/lib/pane-transition";
import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { currentMonitor, getCurrentWindow, PhysicalPosition } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  FolderOpen,
  GitBranch,
  LayoutDashboard,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCw,
  ScrollText,
  Settings,
  Square,
  Trash2,
  X,
} from "@/components/icons";
import BotPanel from "./BotPanel";
import ContextMenu, { type MenuItem } from "./ContextMenu";
import Dashboard from "./Dashboard";
import GitImportModal from "./GitImportModal";
import LogView from "./LogView";
import MarkdownView from "./MarkdownView";
import MinecraftPanel from "./MinecraftPanel";
import MonitorView from "./MonitorView";
import TerminalView from "./TerminalView";
import EnvEditor from "./EnvEditor";
import PackagePanel from "./PackagePanel";
import DoctorPanel from "./DoctorPanel";
import ProjectIcon from "./ProjectIcon";
import RequestChart from "./RequestChart";
import SettingsPage from "./SettingsPage";
import Sidebar from "./Sidebar";
import { confirmCommandAudit } from "./audit";
import { applyUiZoom, getSetting, setSetting } from "./settings";
import "./App.css";

const appWindow = getCurrentWindow();

export interface ProjectInfo {
  id: string;
  path: string;
  name: string;
  kind: string;
  subtype?: string | null;
  framework?: string | null;
  runtime?: string | null;
  packageManager?: string | null;
  startCommand?: string | null;
  defaultPort?: number | null;
  scripts: Record<string, string>;
  envFiles: string[];
  lockfiles: string[];
  depsInstalled?: boolean | null;
  iconDataUri?: string | null;
  fileServer?: string | null;
  pinned?: boolean;
  created?: number | null;
  docs?: string[];
  warnings: string[];
}

export interface ProjectStatus {
  id: string;
  running: boolean;
  startedAt?: number | null;
  url?: string | null;
  networkUrl?: string | null;
  crashCount: number;
  lastExitCode?: number | null;
  lastStoppedAt?: number | null;
}

type Tab =
  | "logs"
  | "terminal"
  | "readme"
  | "bot"
  | "minecraft"
  | "doctor"
  | "env"
  | "packages"
  | "info";

const MAX_LOG_LINES = 2000;

export function formatUptime(startedAt?: number | null): string {
  if (!startedAt) return "";
  const s = Math.max(0, Math.floor(Date.now() / 1000) - startedAt);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m${s % 60}s`;
  return `${Math.floor(s / 3600)}h${Math.floor((s % 3600) / 60)}m`;
}

function App() {
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [statuses, setStatuses] = useState<Record<string, ProjectStatus>>({});
  const [logs, setLogs] = useState<Record<string, string[]>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [topView, setTopView] = useState<"dashboard" | "monitor">("dashboard");
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>("logs");
  const [view, setView] = useState<"main" | "settings">("main");
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(getSetting("sidebarCollapsed"));
  const [fileServerAsk, setFileServerAsk] = useState<ProjectInfo | null>(null);
  const { confirmAction, dialog: confirmationDialog } = useActionConfirmation();
  const [gitImportOpen, setGitImportOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [, setTick] = useState(0);
  const terminalRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);

  const refreshProjects = useCallback(async () => {
    setProjects(await invoke<ProjectInfo[]>("list_projects"));
  }, []);

  const refreshStatuses = useCallback(async () => {
    const arr = await invoke<ProjectStatus[]>("get_statuses");
    setStatuses(Object.fromEntries(arr.map((s) => [s.id, s])));
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshProjects(), refreshStatuses()]);
  }, [refreshProjects, refreshStatuses]);

  const addPaths = useCallback(
    async (paths: string[]) => {
      setError(null);
      let lastAdded: string | null = null;
      for (const p of paths) {
        try {
          const info = await invoke<ProjectInfo>("add_project", { path: p });
          lastAdded = info.id;
        } catch (e) {
          setError(String(e));
        }
      }
      await refreshAll();
      if (lastAdded) setSelectedId(lastAdded);
    },
    [refreshAll],
  );

  useEffect(() => {
    applyUiZoom();
    refreshAll().finally(() => setLoaded(true));
    const unlisteners = [
      listen<{ id: string; line: string }>("project-log", (e) => {
        setLogs((prev) => {
          const lines = [...(prev[e.payload.id] ?? []), e.payload.line];
          if (lines.length > MAX_LOG_LINES) lines.splice(0, lines.length - MAX_LOG_LINES);
          return { ...prev, [e.payload.id]: lines };
        });
      }),
      listen("project-started", refreshStatuses),
      listen("project-exit", refreshAll),
      listen("project-url", refreshStatuses),
      getCurrentWebview().onDragDropEvent((e) => {
        if (e.payload.type === "drop") {
          setDragging(false);
          addPaths(e.payload.paths);
        } else if (e.payload.type === "leave") {
          setDragging(false);
        } else {
          setDragging(true);
        }
      }),
    ];
    const timer = setInterval(() => setTick((t) => t + 1), 5000);
    return () => {
      unlisteners.forEach((u) => u.then((f) => f()));
      clearInterval(timer);
    };
  }, [addPaths, refreshAll, refreshStatuses]);

  useEffect(() => {
    // Scroll the terminal container itself, never scrollIntoView, which also
    // scrolls ancestor scroll containers and would lift the whole app (and the
    // titlebar) off the top of the window.
    if (tab === "logs" && getSetting("logAutoScroll") && terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs, selectedId, tab]);

  // Frameless-window guards: keep the custom titlebar reachable if the window is
  // dragged above the screen top, and compensate for Windows' borderless-maximize
  // overflow so the titlebar isn't clipped off the top edge.
  useEffect(() => {
    const syncMaximized = async () => {
      const isMax = await appWindow.isMaximized();
      document.documentElement.classList.toggle("maximized", isMax);
      let inset = 0;
      if (isMax) {
        const [pos, mon] = await Promise.all([appWindow.outerPosition(), currentMonitor()]);
        if (mon) inset = Math.max(0, (mon.position.y - pos.y) / mon.scaleFactor);
      }
      document.documentElement.style.setProperty("--max-inset-top", `${inset}px`);
    };
    const unlisten = [
      appWindow.onMoved(async ({ payload }) => {
        // Windows parks minimized windows at ~(-32000, -32000). Repositioning
        // then corrupts the window and it restores transparent, never clamp.
        if (payload.y <= -30000) return;
        if ((await appWindow.isMinimized()) || (await appWindow.isMaximized())) return;
        const mon = await currentMonitor();
        const top = mon ? mon.position.y : 0;
        if (payload.y < top) await appWindow.setPosition(new PhysicalPosition(payload.x, top));
      }),
      appWindow.onResized(syncMaximized),
    ];
    syncMaximized();
    return () => unlisten.forEach((u) => u.then((f) => f()));
  }, []);

  const selected = projects.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    setRenaming(false);
  }, [selectedId]);

  const showWorkspaceView = (next: "dashboard" | "monitor") => {
    transitionPane("view", () => {
      setSelectedId(null);
      setTopView(next);
    }, { changed: selectedId !== null || topView !== next });
  };

  const openGitImport = () => setGitImportOpen(true);

  const addFolder = async () => {
    const picked = await open({ directory: true, multiple: true });
    if (picked) await addPaths(Array.isArray(picked) ? picked : [picked]);
  };

  const call = async (cmd: string, args: Record<string, unknown>) => {
    setError(null);
    try {
      await invoke(cmd, args);
    } catch (e) {
      setError(String(e));
    }
  };

  const startFileServer = async (id: string, mode: string) => {
    setLogs((prev) => ({ ...prev, [id]: [] }));
    await call("start_file_server", { id, mode });
    await refreshProjects();
    setTab("logs");
  };

  const start = async (p: ProjectInfo) => {
    // Unrecognized folders are served as a file server; ask once if not configured.
    if (p.kind === "unknown" && !p.startCommand) {
      const globalDefault = getSetting("fileServerDefault");
      const mode = p.fileServer ?? (globalDefault !== "ask" ? globalDefault : null);
      if (!mode) {
        setFileServerAsk(p);
        return;
      }
      await startFileServer(p.id, mode);
      return;
    }
    if (p.startCommand && !(await confirmCommandAudit(p.startCommand, confirmAction))) return;
    setLogs((prev) => ({ ...prev, [p.id]: [] }));
    await call("start_project", { id: p.id });
    setTab("logs");
  };

  const remove = async (id: string) => {
    await invoke("remove_project", { id });
    if (selectedId === id) setSelectedId(null);
    await refreshAll();
  };

  const seedLogs = async (id: string) => {
    const existing = await invoke<string[]>("get_logs", { id });
    setLogs((prev) => (prev[id]?.length ? prev : { ...prev, [id]: existing }));
  };

  const selectProject = (id: string, nextTab?: Tab) => {
    transitionPane(id === selectedId ? "tab" : "view", () => {
      setSelectedId(id);
      if (nextTab) setTab(nextTab);
    }, { changed: id !== selectedId || (nextTab !== undefined && nextTab !== activeTab) });
    seedLogs(id);
  };

  // Custom right-click menus; suppress the native one everywhere.
  useEffect(() => {
    const onCtx = (e: MouseEvent) => e.preventDefault();
    document.addEventListener("contextmenu", onCtx);
    return () => document.removeEventListener("contextmenu", onCtx);
  }, []);

  const projectMenuItems = (p: ProjectInfo): MenuItem[] => {
    const st = statuses[p.id];
    const isRunning = !!st?.running;
    const url =
      st?.url ??
      (isRunning && p.defaultPort && p.kind === "web-app"
        ? `http://localhost:${p.defaultPort}`
        : null);
    const canStart = !!p.startCommand || p.kind === "static-site" || p.kind === "unknown";
    return [
      {
        key: "pin",
        label: p.pinned ? "Unpin" : "Pin",
        icon: p.pinned ? <PinOff size={14} /> : <Pin size={14} />,
        onClick: async () => {
          await invoke("set_pinned", { id: p.id, pinned: !p.pinned });
          await refreshProjects();
        },
      },
      { key: "d0", divider: true },
      isRunning
        ? { key: "stop", label: "Stop", icon: <Square size={14} />, onClick: () => call("stop_project", { id: p.id }) }
        : { key: "start", label: "Start", icon: <Play size={14} />, disabled: !canStart, onClick: () => start(p) },
      ...(isRunning
        ? [{ key: "restart", label: "Restart", icon: <RotateCw size={14} />, onClick: () => call("restart_project", { id: p.id }) }]
        : []),
      { key: "open", label: "Open & view logs", icon: <ScrollText size={14} />, onClick: () => selectProject(p.id, "logs") },
      ...(url
        ? [{ key: "browser", label: "Open in browser", icon: <ExternalLink size={14} />, onClick: () => openUrl(url) }]
        : []),
      { key: "folder", label: "Open folder", icon: <FolderOpen size={14} />, onClick: () => invoke("open_folder", { path: p.path }) },
      { key: "copy", label: "Copy path", icon: <Copy size={14} />, onClick: () => navigator.clipboard.writeText(p.path) },
      { key: "d1", divider: true },
      { key: "remove", label: "Remove from FoldDeck", icon: <Trash2 size={14} />, danger: true, onClick: () => remove(p.id) },
    ];
  };

  const backgroundMenuItems: MenuItem[] = [
    { key: "add", label: "Add folder", icon: <Plus size={14} />, onClick: addFolder },
    { key: "git", label: "Import from Git", icon: <GitBranch size={14} />, onClick: openGitImport },
  ];

  const handleGitImported = async (path: string) => {
    setGitImportOpen(false);
    try {
      const info = await invoke<ProjectInfo>("add_project", { path });
      await refreshAll();
      setSelectedId(info.id);
    } catch (e) {
      setError(String(e));
    }
  };
  const logsMenuItems = (id: string): MenuItem[] => [
    { key: "copy", label: "Copy all logs", icon: <Copy size={14} />, onClick: () => navigator.clipboard.writeText((logs[id] ?? []).join("\n")) },
  ];

  useEffect(() => {
    setSetting("sidebarCollapsed", sidebarCollapsed);
  }, [sidebarCollapsed]);

  const toggleSidebar = () => {
    transitionPane("workspace", () => setSidebarCollapsed((current) => !current));
  };

  const reorderProjects = (ids: string[]) => {
    // Optimistic reorder so there's no flash, then persist to the backend.
    setProjects((prev) => ids.map((id) => prev.find((p) => p.id === id)).filter(Boolean) as ProjectInfo[]);
    invoke("reorder_projects", { ids }).catch((e) => setError(String(e)));
  };

  const st = selected ? statuses[selected.id] : undefined;
  const isRunning = !!st?.running;
  const url =
    st?.url ??
    (isRunning && selected?.defaultPort && selected.kind === "web-app"
      ? `http://localhost:${selected.defaultPort}`
      : null);

  const tabs: [Tab, string, boolean][] = selected
    ? [
        ["logs", "Logs", true],
        ["terminal", "Terminal", true],
        ["readme", "Readme", (selected.docs?.length ?? 0) > 0],
        ["bot", "Bot", selected.kind === "bot"],
        ["minecraft", "Minecraft", selected.subtype === "minecraft"],
        ["doctor", "Doctor", true],
        ["env", "Env", selected.envFiles.length > 0],
        ["packages", "Packages", !!selected.packageManager],
        ["info", "Info", true],
      ]
    : [];
  const activeTab = tabs.find(([t, , show]) => t === tab && show) ? tab : "logs";

  return (
    <div
      className="app"
      onKeyDownCapture={() => setPaneTransitionInput("keyboard")}
      onPointerDownCapture={() => setPaneTransitionInput("pointer")}
    >
      <header className="titlebar" data-tauri-drag-region>
        <div className="titlebar-leading" role="group" aria-label="Workspace controls" data-tauri-drag-region>
          {view === "settings" ? (
            <Button
              variant="ghost"
              size="sm"
              className="titlebar-action titlebar-menu"
              aria-label="Back to workspace"
              onPress={() => {
                transitionPane("workspace", () => setView("main"));
                settingsButtonRef.current?.focus();
              }}
            >
              <ChevronRight size={14} className="rotate-180" />
              Workspace
            </Button>
          ) : (
            <>
              <Hint text={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}>
                <Button
                  variant="ghost"
                  size="sm"
                  isIconOnly
                  className="titlebar-action"
                  aria-label={sidebarCollapsed ? "Show sidebar" : "Hide sidebar"}
                  aria-controls="project-sidebar"
                  aria-expanded={!sidebarCollapsed}
                  onPress={toggleSidebar}
                >
                  {sidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                </Button>
              </Hint>
              <Dropdown>
                <Button variant="ghost" size="sm" className="titlebar-action titlebar-menu">Projects</Button>
                <Dropdown.Popover placement="bottom start" className="titlebar-menu-popover">
                  <Dropdown.Menu aria-label="Projects">
                    <Dropdown.Item id="add-folder" textValue="Add folder" onAction={addFolder}>
                      <Plus size={15} />
                      <Label>Add folder…</Label>
                    </Dropdown.Item>
                    <Dropdown.Item id="import-git" textValue="Import from Git" onAction={openGitImport}>
                      <GitBranch size={15} />
                      <Label>Import from Git…</Label>
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
              <Dropdown>
                <Button variant="ghost" size="sm" className="titlebar-action titlebar-menu">View</Button>
                <Dropdown.Popover placement="bottom start" className="titlebar-menu-popover">
                  <Dropdown.Menu
                    aria-label="View"
                    selectionMode="single"
                    selectedKeys={selectedId === null ? [topView] : []}
                    onSelectionChange={(keys) => {
                      if (keys === "all") return;
                      const [key] = keys;
                      if (key === "dashboard" || key === "monitor") showWorkspaceView(key);
                    }}
                  >
                    <Dropdown.Item id="dashboard" textValue="Dashboard">
                      <LayoutDashboard size={15} />
                      <Label>Dashboard</Label>
                      <Dropdown.ItemIndicator><Check size={14} /></Dropdown.ItemIndicator>
                    </Dropdown.Item>
                    <Dropdown.Item id="monitor" textValue="Monitor">
                      <Activity size={15} />
                      <Label>Monitor</Label>
                      <Dropdown.ItemIndicator><Check size={14} /></Dropdown.ItemIndicator>
                    </Dropdown.Item>
                  </Dropdown.Menu>
                </Dropdown.Popover>
              </Dropdown>
            </>
          )}
        </div>
        <div className="titlebar-controls" data-tauri-drag-region>
          <Hint text="Settings">
            <Button
              variant="ghost"
              size="sm"
              isIconOnly
              className="tb-btn tb-settings"
              ref={settingsButtonRef}
              aria-label="Settings"
              aria-pressed={view === "settings"}
              onPress={() => transitionPane("workspace", () => setView((current) => current === "settings" ? "main" : "settings"))}
            >
              <Settings size={15} />
            </Button>
          </Hint>
          <div className="titlebar-window-actions" role="group" aria-label="Window controls">
            <Hint text="Minimize">
              <Button variant="ghost" size="sm" isIconOnly className="tb-btn" aria-label="Minimize" onPress={() => appWindow.minimize()}>
                <Minus size={15} />
              </Button>
            </Hint>
            <Hint text="Maximize">
              <Button variant="ghost" size="sm" isIconOnly className="tb-btn" aria-label="Maximize" onPress={() => appWindow.toggleMaximize()}>
                <Square size={14} />
              </Button>
            </Hint>
            <Hint text="Close">
              <Button variant="ghost" size="sm" isIconOnly className="tb-btn tb-close" aria-label="Close" onPress={() => appWindow.close()}>
                <X size={15} />
              </Button>
            </Hint>
          </div>
        </div>
      </header>

      {view === "settings" ? (
        <SettingsPage />
      ) : (
        <>
      {error && (
        <Alert status="danger" className="error-bar">
          <Alert.Content><Alert.Description>{error}</Alert.Description></Alert.Content>
          <Button isIconOnly size="md" variant="ghost" className="ml-auto" aria-label="Dismiss error" onPress={() => setError(null)}>
            <X size={14} />
          </Button>
        </Alert>
      )}

      <WorkspacePanels collapsed={sidebarCollapsed} sidebar={
        <Sidebar
          projects={projects}
          statuses={statuses}
          selectedId={selectedId}
          collapsed={sidebarCollapsed}
          topView={topView}
          onSelectDashboard={() => showWorkspaceView("dashboard")}
          onSelectMonitor={() => showWorkspaceView("monitor")}
          onSelectProject={selectProject}
          onReorder={reorderProjects}
          projectMenuItems={projectMenuItems}
          backgroundMenuItems={backgroundMenuItems}
        />
      }>

        <main className="detail">
          {!selected ? (
            topView === "monitor" ? (
              <MonitorView
                projects={projects}
                statuses={statuses}
                onSelect={selectProject}
                onStop={(id) => call("stop_project", { id })}
                onRestart={(id) => call("restart_project", { id })}
                onStopAll={() => call("stop_all_projects", {})}
              />
            ) : (
              <Dashboard
                projects={projects}
                statuses={statuses}
                loaded={loaded}
                onSelect={selectProject}
                onStart={start}
                onAddFolder={addFolder}
                onStop={(id) => call("stop_project", { id })}
                onChanged={refreshProjects}
                projectMenuItems={projectMenuItems}
                backgroundMenuItems={backgroundMenuItems}
              />
            )
          ) : (
            <Tabs
              value={activeTab}
              onValueChange={(key) => transitionPane("tab", () => setTab(key as Tab), { changed: key !== activeTab, target: key })}
              className="project-tabs"
            >
              <ProjectPanes header={
              <div className="detail-head">
                <div className="detail-title">
                  {renaming ? (
                    <>
                      <Input
                        aria-label="Project display name"
                        className="rename-input"
                        value={nameDraft}
                        autoFocus
                        placeholder="Display name (empty = folder name)"
                        onChange={(event) => setNameDraft(event.currentTarget.value)}
                        onKeyDown={async (e) => {
                          if (e.key === "Enter") {
                            await invoke("set_project_name", {
                              id: selected.id,
                              name: nameDraft.trim() || null,
                            });
                            setRenaming(false);
                            await refreshProjects();
                          }
                          if (e.key === "Escape") setRenaming(false);
                        }}
                      />
                      <Button
                        isIconOnly
                        size="md"
                        variant="ghost"
                        aria-label="Save name"
                        onPress={async () => {
                          await invoke("set_project_name", {
                            id: selected.id,
                            name: nameDraft.trim() || null,
                          });
                          setRenaming(false);
                          await refreshProjects();
                        }}
                      >
                        <Check size={15} />
                      </Button>
                    </>
                  ) : (
                    <>
                      <ProjectIcon project={selected} size={18} />
                      <span className="detail-name">{selected.name}</span>
                      <Tooltip>
                        <Button
                          isIconOnly
                          size="md"
                          variant="ghost"
                          aria-label="Rename"
                          onPress={() => {
                            setNameDraft(selected.name);
                            setRenaming(true);
                          }}
                        >
                          <Pencil size={14} />
                        </Button>
                        <Tooltip.Content>Rename</Tooltip.Content>
                      </Tooltip>
                    </>
                  )}
                  <Chip size="md" variant="secondary"><Chip.Label>
                    {selected.framework ?? selected.kind}
                  </Chip.Label></Chip>
                  {selected.subtype === "discord" && (
                    <Chip size="md" variant="secondary"><Chip.Label>
                      discord bot
                    </Chip.Label></Chip>
                  )}
                  {selected.runtime && (
                    <Chip size="md" variant="secondary" className="chip-dim"><Chip.Label>
                      {selected.runtime}
                    </Chip.Label></Chip>
                  )}
                  {selected.packageManager && (
                    <Chip size="md" variant="secondary" className="chip-dim"><Chip.Label>
                      {selected.packageManager}
                    </Chip.Label></Chip>
                  )}
                </div>
                <Hint text="Open folder"><Button variant="ghost" size="sm"
                  className="detail-path"
                  onPress={() => invoke("open_folder", { path: selected.path })}
                >
                  {selected.path}
                </Button></Hint>
                <div className="detail-status">
                  {isRunning ? (
                    <>
                      <span className="st st-on" />
                      <span className="ok-text">running</span>
                      <span className="dim">{formatUptime(st?.startedAt)}</span>
                      {url && (
                        <span className="url-item">
                          <span className="dim url-label">Local</span>
                          <Link
                            href={url}
                            onClick={(e) => {
                              e.preventDefault();
                              openUrl(url);
                            }}
                          >
                            {url.replace(/^https?:\/\//, "")}
                          </Link>
                        </span>
                      )}
                      {st?.networkUrl && (
                        <span className="url-item">
                          <span className="dim url-label">Network</span>
                          <Link
                            href={st.networkUrl}
                            onClick={(e) => {
                              e.preventDefault();
                              openUrl(st.networkUrl!);
                            }}
                          >
                            {st.networkUrl.replace(/^https?:\/\//, "")}
                          </Link>
                        </span>
                      )}
                    </>
                  ) : (
                    <>
                      <span className="st" />
                      <span className="dim">stopped</span>
                      {st?.lastExitCode != null && st.lastExitCode !== 0 && (
                        <span className="warn-text">
                          exit {st.lastExitCode}
                          {st.crashCount > 0 && ` · crashes ${st.crashCount}`}
                        </span>
                      )}
                    </>
                  )}
                  {selected.startCommand && <code className="dim">{selected.startCommand}</code>}
                </div>
                {(["web-app", "backend-server", "static-site", "docker-compose"].includes(selected.kind) ||
                  (selected.kind === "unknown" && (isRunning || selected.fileServer))) && (
                  <RequestChart key={selected.id} projectId={selected.id} running={isRunning} />
                )}
                {selected.warnings.length > 0 && (
                  <div className="detail-warnings">
                    {selected.warnings.map((w, i) => (
                      <div key={i}><AlertTriangle size={14} /> {w}</div>
                    ))}
                  </div>
                )}
                <div className="detail-actions">
                  {isRunning ? (
                    <>
                      <Button
                        size="md"
                        variant="danger-soft"
                        onPress={() => call("stop_project", { id: selected.id })}
                      >
                        <Square size={14} />
                        Stop
                      </Button>
                      <Button
                        size="md"
                        variant="secondary"
                        onPress={() => call("restart_project", { id: selected.id })}
                      >
                        <RotateCw size={14} />
                        Restart
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="md"
                      variant="primary"
                      onPress={() => start(selected)}
                      isDisabled={
                        !selected.startCommand &&
                        selected.kind !== "static-site" &&
                        selected.kind !== "unknown"
                      }
                    >
                      <Play size={14} />
                      Start
                    </Button>
                  )}
                  {url && (
                    <Button
                      size="md"
                      variant="secondary"
                      onPress={() => openUrl(url)}
                    >
                      <ExternalLink size={14} />
                      Open
                    </Button>
                  )}
                  <Button
                    size="md"
                    variant="secondary"
                    onPress={() => invoke("open_folder", { path: selected.path })}
                  >
                    <FolderOpen size={14} />
                    Folder
                  </Button>
                  <Tooltip>
                    <Button
                      size="md"
                      variant="ghost"
                      className="ml-auto"
                      onPress={() => remove(selected.id)}
                    >
                      <Trash2 size={14} />
                      Remove
                    </Button>
                    <Tooltip.Content>Remove from FoldDeck (files are kept)</Tooltip.Content>
                  </Tooltip>
                </div>
              </div>

              } tabs={
                <div className="tabbar">
                  <TabsList aria-label="Project details" variant="line">
                    {tabs.filter(([, , show]) => show).map(([id, label]) => (
                      <TabsTrigger key={id} value={id}>{label}</TabsTrigger>
                    ))}
                  </TabsList>
                </div>
              }>
              <TabsContent value={activeTab} key={activeTab} className="tab-content">
                {activeTab === "logs" && (
                  <ContextMenu items={logsMenuItems(selected.id)}>
                  <div
                    className="terminal"
                    ref={terminalRef}
                    tabIndex={0}
                    aria-label="Project logs"
                  >
                    <LogView lines={logs[selected.id] ?? []} />
                  </div>
                  </ContextMenu>
                )}
                {activeTab === "terminal" && (
                  <TerminalView key={selected.id} projectId={selected.id} cwd={selected.path} />
                )}
                {activeTab === "readme" && <MarkdownView key={selected.id} project={selected} />}
                {activeTab === "bot" && (
                  <BotPanel key={selected.id} project={selected} status={st} logs={logs[selected.id] ?? []} />
                )}
                {activeTab === "minecraft" && (
                  <MinecraftPanel
                    key={selected.id}
                    project={selected}
                    onStart={() => start(selected)}
                    onChanged={refreshProjects}
                  />
                )}
                {activeTab === "doctor" && <DoctorPanel key={selected.id} projectId={selected.id} />}
                {activeTab === "env" && (
                  <EnvEditor
                    key={selected.id}
                    projectId={selected.id}
                    envFiles={selected.envFiles}
                    onChanged={refreshProjects}
                  />
                )}
                {activeTab === "packages" && (
                  <PackagePanel
                    key={selected.id}
                    project={selected}
                    onChanged={refreshProjects}
                    onRan={() => setTab("logs")}
                    onError={setError}
                    confirmAction={confirmAction}
                  />
                )}
                {activeTab === "info" && (
                  <div className="info-table">
                    {(
                      [
                        ["id", selected.id],
                        ["path", selected.path],
                        ["type", selected.kind + (selected.subtype ? ` / ${selected.subtype}` : "")],
                        ["framework", selected.framework ?? "-"],
                        ["runtime", selected.runtime ?? "-"],
                        ["package manager", selected.packageManager ?? "-"],
                        ["start command", selected.startCommand ?? "-"],
                        ["default port", selected.defaultPort?.toString() ?? "-"],
                        ["env files", selected.envFiles.join(", ") || "-"],
                        ["lockfiles", selected.lockfiles.join(", ") || "-"],
                        [
                          "dependencies",
                          selected.depsInstalled == null
                            ? "-"
                            : selected.depsInstalled
                              ? "installed"
                              : "missing",
                        ],
                      ] as [string, string][]
                    ).map(([k, v]) => (
                      <div className="info-row" key={k}>
                        <span className="info-key">{k}</span>
                        <span className="info-val">{v}</span>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
              </ProjectPanes>
            </Tabs>
          )}
        </main>
      </WorkspacePanels>
        </>
      )}

        <Modal.Backdrop isOpen={fileServerAsk !== null} onOpenChange={(open) => { if (!open) setFileServerAsk(null); }}>
          <Modal.Container size="md" placement="center">
            <Modal.Dialog>
              <Button slot="close" size="sm" isIconOnly variant="ghost" className="dialog-close" aria-label="Close"><X size={16} /></Button>
              <Modal.Header>
                <Modal.Heading className="modal-head-hero"><FolderOpen size={16} /> Serve this folder?</Modal.Heading>
              </Modal.Header>
              <Modal.Body>
                <p><code className="inline-code">{fileServerAsk?.name}</code> can be served over HTTP and opened in a browser.</p>
                <p className="dim">FoldDeck remembers your choice for this project. You can change the default in Settings → Projects → File servers.</p>
              </Modal.Body>
              <Modal.Footer>
                {(["python", "builtin"] as const).map((mode) => (
                  <Button key={mode} variant={mode === "builtin" ? "primary" : "secondary"} onPress={() => {
                    if (!fileServerAsk) return;
                    setFileServerAsk(null);
                    void startFileServer(fileServerAsk.id, mode);
                  }}>
                    {mode === "builtin" ? "Built-in file server" : "Python (http.server)"}
                  </Button>
                ))}
              </Modal.Footer>
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>

      <GitImportModal
        open={gitImportOpen}
        onClose={() => setGitImportOpen(false)}
        onImported={handleGitImported}
      />

      {confirmationDialog}

      {dragging && <div className="drop-overlay">Drop folder to add</div>}
    </div>
  );
}

export default App;
