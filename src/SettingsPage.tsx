import { Message, useLocale } from "@/i18n";
import { Button, Card, Description, Input, InputGroup, Label, Spinner, Switch } from "@heroui/react";
import { ChoiceSelect, Segments } from "@/components/selection";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { AppWindow, ExternalLink, FolderOpen, Play, RotateCcw, Settings, Terminal } from "@/components/icons";
import { transitionPane } from "@/lib/pane-transition";
import { projectLaunch } from "@/lib/project-launch";
import { terminalFontStack } from "@/lib/terminal-font";
import type { ProjectInfo } from "./App";
import { applyUiZoom, getSetting, LANGUAGES, setSetting } from "./settings";

const SECTIONS = [
  ["general", "General", Settings],
  ["startup", "Startup", Play],
  ["terminal", "Terminal", Terminal],
  ["projects", "Projects", FolderOpen],
  ["about", "Data & About", AppWindow],
] as const;

type Section = (typeof SECTIONS)[number][0];

const SHELL_PRESETS: [string, string][] = [
  ["powershell.exe", "PowerShell"],
  ["pwsh.exe", "PowerShell 7"],
  ["cmd.exe", "Command Prompt"],
  ["bash.exe", "Git Bash"],
];

const TERM_FONT_SIZES = [12, 13, 14, 16];

const FONT_PRESETS: [string, string][] = [
  ['"Cascadia Code", "Cascadia Mono", Consolas, monospace', "Cascadia Code"],
  ['"Cascadia Mono", Consolas, monospace', "Cascadia Mono"],
  ['"JetBrains Mono", Consolas, monospace', "JetBrains Mono"],
  ['"Fira Code", Consolas, monospace', "Fira Code"],
  ["Consolas, monospace", "Consolas"],
  ['"Courier New", monospace', "Courier New"],
];

const FILE_SERVER_OPTIONS: ["ask" | "builtin" | "python", string][] = [
  ["ask", "Ask each time"],
  ["builtin", "Built-in"],
  ["python", "Python"],
];

const ZOOM_LEVELS: [string, string][] = [
  ["0.9", "90%"],
  ["1", "100%"],
  ["1.1", "110%"],
  ["1.25", "125%"],
];

function SettingsGroup({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <Card className="settings-card">
      {title && <Card.Header><h2 className="settings-card-title">{title}</h2></Card.Header>}
      <Card.Content>{children}</Card.Content>
    </Card>
  );
}

function SettingRow({ label, description, children }: { label: string; description?: ReactNode; children: ReactNode }) {
  return (
    <div className="settings-row">
      <div className="settings-row-text">
        <div className="settings-label">{label}</div>
        {description && <div className="settings-desc">{description}</div>}
      </div>
      <div className="settings-control">{children}</div>
    </div>
  );
}

function SettingsSwitch({ label, description, selected, disabled, onChange }: {
  label: string;
  description: ReactNode;
  selected: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Switch className="settings-toggle" isSelected={selected} isDisabled={disabled} onChange={onChange}>
      <Switch.Content>
        <Label className="settings-label">{label}</Label>
        <Switch.Control><Switch.Thumb /></Switch.Control>
      </Switch.Content>
      <Description className="settings-desc">{description}</Description>
    </Switch>
  );
}

function SettingToggle({ label, description, settingKey }: {
  label: string;
  description: string;
  settingKey: "commandAuditConfirm" | "logAutoScroll";
}) {
  const [on, setOn] = useState(() => getSetting(settingKey));
  return (
    <SettingsSwitch label={label} description={description} selected={on} onChange={(value) => {
      setSetting(settingKey, value);
      setOn(value);
    }} />
  );
}

const CLOSE_BEHAVIORS = [["tray", "Minimize to system tray"], ["quit", "Quit FoldDeck"]] as const;
type CloseBehavior = (typeof CLOSE_BEHAVIORS)[number][0];

function CloseBehaviorSetting() {
  const { t } = useLocale();
  const [behavior, setBehavior] = useState<CloseBehavior | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    invoke<CloseBehavior | null>("get_close_behavior").then(setBehavior).catch(() => {
      setError("Could not read the close behavior.");
    });
  }, []);

  const change = async (next: CloseBehavior) => {
    setSaving(true);
    setError("");
    try {
      await invoke("set_close_behavior", { behavior: next });
      setBehavior(next);
    } catch {
      setError("Could not save the close behavior.");
    } finally {
      setSaving(false);
    }
  };

  if (behavior == null && !error) return null;
  return (
    <SettingRow label={t("Close button behavior")} description={t("Projects keep running in the tray. Quitting FoldDeck stops them.")}>
      {behavior != null && (
        <ChoiceSelect label={t("Close button behavior")} className="settings-input" options={CLOSE_BEHAVIORS}
          value={behavior} onChange={change} isDisabled={saving} />
      )}
      {error && <span className="settings-status" role="alert">{t(error)}</span>}
    </SettingRow>
  );
}

function WindowsStartup() {
  const { t } = useLocale();
  const [enabled, setEnabled] = useState<boolean | null>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [errorDetails, setErrorDetails] = useState("");

  const read = useCallback(async () => {
    setError("");
    try {
      setEnabled(await invoke<boolean | null>("get_launch_on_login"));
    } catch {
      setError("Could not read the Windows startup setting.");
    }
  }, []);

  useEffect(() => { void read(); }, [read]);

  const change = async (next: boolean) => {
    setSaving(true);
    setError("");
    try {
      setEnabled(await invoke<boolean>("set_launch_on_login", { enabled: next }));
    } catch (error) {
      setError("Could not update Windows startup.");
      setErrorDetails(String(error));
    } finally {
      setSaving(false);
    }
  };

  if (enabled === null) return null;
  return (
    <SettingsGroup title="Windows">
      <SettingsSwitch label={t("Open FoldDeck at sign-in")} description={t("Add FoldDeck to your Windows startup apps.")}
        selected={enabled ?? false} disabled={saving || enabled === undefined} onChange={change} />
      {error && <div className="settings-btns">
        <span className="settings-status" role="alert">{t(error)} {errorDetails}</span>
        {enabled === undefined && <Button size="sm" variant="ghost" onPress={read}>{t("Retry")}</Button>}
      </div>}
    </SettingsGroup>
  );
}

type ProjectAutoStartChange = (id: string, enabled: boolean) => Promise<void>;

function ProjectStartup({ project, onChange }: { project: ProjectInfo; onChange: ProjectAutoStartChange }) {
  const { t } = useLocale();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const plan = projectLaunch(project);
  const available = !!plan && plan !== "choose-file-server";

  const change = async (enabled: boolean) => {
    setSaving(true);
    setError("");
    try {
      await onChange(project.id, enabled);
    } catch (error) {
      setError(String(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <SettingsSwitch label={project.name} selected={!!project.autoStart}
        disabled={saving || (!available && !project.autoStart)} onChange={change}
        description={
          <>
            {!available && (plan === "choose-file-server" ? t("Choose a file server mode first.") : t("Set a start command first."))}
            <span className="settings-path">{project.path}</span>
          </>
        } />
      {error && <p className="settings-status" role="alert">{t(error)}</p>}
    </div>
  );
}

export default function SettingsPage({ projects, onProjectAutoStartChange }: {
  projects: ProjectInfo[];
  onProjectAutoStartChange: ProjectAutoStartChange;
}) {
  const { t, language, setLanguage } = useLocale();
  const [section, setSection] = useState<Section>("general");
  const content = useRef<HTMLElement>(null);
  const [paths, setPaths] = useState<{ appData: string; recipes: string } | null>(null);
  const [version, setVersion] = useState("");
  const [recipeResult, setRecipeResult] = useState<number | "error" | null>(null);
  const recipeMsg = recipeResult === "error"
    ? t("Could not reload recipes.")
    : recipeResult === null ? "" : t(recipeResult === 1 ? "1 recipe loaded." : "{count} recipes loaded.", { count: recipeResult });
  const [reloadingRecipes, setReloadingRecipes] = useState(false);
  const [zoom, setZoom] = useState(() => getSetting("uiZoom"));
  const [fileServer, setFileServer] = useState(() => getSetting("fileServerDefault"));
  const [termShell, setTermShell] = useState(() => getSetting("terminalShell"));
  const [termSize, setTermSize] = useState(() => getSetting("terminalFontSize"));
  const [sizeDraft, setSizeDraft] = useState(() => String(getSetting("terminalFontSize")));
  const [termFont, setTermFont] = useState(() => getSetting("terminalFontFamily"));
  const [gitDir, setGitDir] = useState(() => getSetting("gitImportDir"));
  const [defaultGitDir, setDefaultGitDir] = useState("");
  const [shellCustom, setShellCustom] = useState(() => !SHELL_PRESETS.some(([value]) => value === getSetting("terminalShell")));
  const [sizeCustom, setSizeCustom] = useState(() => !TERM_FONT_SIZES.includes(getSetting("terminalFontSize")));
  const [fontCustom, setFontCustom] = useState(() => !FONT_PRESETS.some(([value]) => value === getSetting("terminalFontFamily")));

  useEffect(() => {
    invoke<{ appData: string; recipes: string }>("get_app_paths").then(setPaths).catch(() => {});
    invoke<string>("get_default_clone_dir").then(setDefaultGitDir).catch(() => {});
    getVersion().then(setVersion).catch(() => {});
  }, []);

  const changeTermShell = (value: string) => {
    setSetting("terminalShell", value);
    setTermShell(value);
  };

  const changeTermSize = (size: number) => {
    const next = Math.min(32, Math.max(8, Math.round(size)));
    setSetting("terminalFontSize", next);
    setTermSize(next);
    setSizeDraft(String(next));
  };

  const commitSize = () => {
    const next = Number(sizeDraft);
    if (sizeDraft.trim() && Number.isFinite(next)) changeTermSize(next);
    else setSizeDraft(String(termSize));
  };

  const changeTermFont = (value: string) => {
    setSetting("terminalFontFamily", value);
    setTermFont(value);
  };

  const changeGitDir = (value: string) => {
    setSetting("gitImportDir", value.trim());
    setGitDir(value);
  };

  const changeZoom = (value: string) => {
    const next = Number(value);
    setSetting("uiZoom", next);
    setZoom(next);
    applyUiZoom();
  };

  const reloadRecipes = async () => {
    setReloadingRecipes(true);
    setRecipeResult(null);
    try {
      const count = await invoke<number>("reload_recipes");
      setRecipeResult(count);
    } catch {
      setRecipeResult("error");
    } finally {
      setReloadingRecipes(false);
    }
  };

  return (
    <div className="settings">
      <aside className="settings-sidebar">
        <nav className="settings-nav" aria-label={t("Settings")}>
          <div className="settings-nav-title">{t("Settings")}</div>
          {SECTIONS.map(([key, label, Icon]) => (
            <Button
              variant="ghost"
              size="sm"
              key={key}
              className="settings-nav-item"
              aria-current={section === key ? "page" : undefined}
              onPress={() => transitionPane("settings", () => {
                setSection(key);
                content.current?.scrollTo({ top: 0 });
              }, { changed: section !== key })}
            >
              <Icon size={15} />
              <span className="settings-nav-label">{t(label)}</span>
            </Button>
          ))}
        </nav>
      </aside>

      <main className="settings-content" aria-labelledby="settings-section" ref={content}>
        <div className="settings-panel">
          <h1 id="settings-section" className="settings-page-title">
            {t(SECTIONS.find(([key]) => key === section)?.[1] ?? "Settings")}
          </h1>

          {section === "general" && (
            <SettingsGroup>
              <SettingRow label={t("Language")}>
                <ChoiceSelect label={t("Language")} className="settings-input" options={LANGUAGES} value={language} onChange={setLanguage} />
              </SettingRow>
              <SettingRow label={t("Text size")} description={t("Scales the FoldDeck interface.")}>
                <Segments label={t("Text size")} value={String(zoom)} options={ZOOM_LEVELS} onChange={changeZoom} />
              </SettingRow>
              <CloseBehaviorSetting />
              <SettingToggle
                settingKey="logAutoScroll"
                label={t("Auto-scroll logs")}
                description={t("Keep the latest line visible while a project runs.")}
              />
              <SettingToggle
                settingKey="commandAuditConfirm"
                label={t("Confirm flagged commands")}
                description={t("Ask before running a command flagged by the audit.")}
              />
            </SettingsGroup>
          )}

          {section === "startup" && (
            <>
              <WindowsStartup />
              <SettingsGroup title={t("Projects")}>
                <p className="settings-desc">{t("Start selected projects whenever FoldDeck opens.")}</p>
                {projects.length ? projects.map((project) => (
                  <ProjectStartup key={project.id} project={project} onChange={onProjectAutoStartChange} />
                )) : <p className="settings-desc">{t("Add a project to choose it here.")}</p>}
              </SettingsGroup>
            </>
          )}

          {section === "terminal" && (
            <SettingsGroup>
              <SettingRow label={t("Shell")} description={t("Applies the next time a terminal opens.")}>
                <ChoiceSelect
                  label={t("Terminal shell")}
                  className="settings-input"
                  value={shellCustom ? "__custom__" : termShell}
                  options={[...SHELL_PRESETS, ["__custom__", "Custom…"]]}
                  onChange={(value) => {
                    setShellCustom(value === "__custom__");
                    if (value !== "__custom__") changeTermShell(value);
                  }}
                />
                {shellCustom && (
                  <Input
                    className="settings-input"
                    aria-label={t("Custom terminal shell")}
                    value={termShell}
                    onChange={(event) => changeTermShell(event.currentTarget.value)}
                    placeholder="powershell.exe"
                  />
                )}
              </SettingRow>

              <SettingRow label={t("Font size")}>
                <Segments
                  label={t("Terminal font size")}
                  value={sizeCustom ? "custom" : String(termSize)}
                  options={[...TERM_FONT_SIZES.map((value) => [String(value), value + "px"] as const), ["custom", "Custom"]]}
                  onChange={(value) => {
                    setSizeCustom(value === "custom");
                    if (value !== "custom") changeTermSize(Number(value));
                  }}
                />
                {sizeCustom && (
                  <InputGroup className="settings-size-field">
                    <InputGroup.Input type="number"
                      value={sizeDraft}
                      min={8}
                      max={32}
                      aria-label={t("Custom font size")}
                      onChange={(event) => setSizeDraft(event.currentTarget.value)}
                      onBlur={commitSize}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.currentTarget.blur();
                      }}
                    />
                    <InputGroup.Suffix aria-hidden="true">px</InputGroup.Suffix>
                  </InputGroup>
                )}
              </SettingRow>

              <SettingRow label={t("Font family")}>
                <ChoiceSelect
                  label={t("Terminal font")}
                  className="settings-input"
                  value={fontCustom ? "__custom__" : termFont}
                  options={[
                    ...FONT_PRESETS.map(([value, label]) => [value, label, <span style={{ fontFamily: terminalFontStack(value) }}>{label}</span>] as const),
                    ["__custom__", "Custom…"],
                  ]}
                  onChange={(value) => {
                    setFontCustom(value === "__custom__");
                    if (value !== "__custom__") changeTermFont(value);
                  }}
                />
                {fontCustom && (
                  <Input
                    className="settings-input"
                    value={termFont}
                    onChange={(event) => changeTermFont(event.currentTarget.value)}
                    placeholder='"JetBrains Mono", Consolas, monospace'
                    aria-label={t("Custom font family")}
                  />
                )}
              </SettingRow>
            </SettingsGroup>
          )}

          {section === "projects" && (
            <>
              <SettingsGroup title={t("Git imports")}>
                <SettingRow label={t("Clone directory")} description={t("Leave blank to use the default clone directory.")}>
                  <Input
                    className="settings-input"
                    value={gitDir}
                    placeholder={defaultGitDir || "Documents/GitHub"}
                    onChange={(event) => changeGitDir(event.currentTarget.value)}
                    aria-label={t("Clone directory")}
                  />
                  <div className="settings-btns">
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={async () => {
                        const picked = await open({ directory: true, multiple: false });
                        if (typeof picked === "string") changeGitDir(picked);
                      }}
                    >
                      <FolderOpen size={14} /> {t("Browse")}
                    </Button>
                    <Button size="sm" variant="ghost" isDisabled={!gitDir} onPress={() => changeGitDir("")}>
                      {t("Reset")}
                    </Button>
                  </div>
                </SettingRow>
              </SettingsGroup>

              <SettingsGroup title={t("File servers")}>
                <SettingRow
                  label={t("Default for unrecognized folders")}
                  description={<Message source="Built-in opens a file browser. Python runs {command}." values={{ command: <code>python -m http.server</code> }} />}
                >
                  <Segments
                    label={t("File server default")}
                    value={fileServer}
                    options={FILE_SERVER_OPTIONS}
                    onChange={(value) => {
                      setSetting("fileServerDefault", value);
                      setFileServer(value);
                    }}
                  />
                </SettingRow>
              </SettingsGroup>

              <SettingsGroup title={t("Detection recipes")}>
                <SettingRow
                  label={t("Recipes folder")}
                  description={
                    <>
                      <Message source="Add {files} files to recognize more project types." values={{ files: <code>*.yaml</code> }} />
                      {paths && <code className="settings-path">{paths.recipes}</code>}
                    </>
                  }
                >
                  <div className="settings-btns">
                    <Button size="sm" variant="secondary" isDisabled={!paths} onPress={() => paths && invoke("open_folder", { path: paths.recipes })}>
                      <FolderOpen size={14} /> {t("Open folder")}
                    </Button>
                    <Button size="sm" variant="ghost" isPending={reloadingRecipes} onPress={reloadRecipes}>
                      {reloadingRecipes ? <Spinner size="sm" /> : <RotateCcw size={14} />}
                      {t("Reload")}
                    </Button>
                  </div>
                  <span className={recipeMsg ? "settings-status" : "sr-only"} role="status">{recipeMsg}</span>
                </SettingRow>
              </SettingsGroup>
            </>
          )}

          {section === "about" && (
            <>
              <SettingsGroup title={t("App data")}>
                <SettingRow
                  label={t("Storage folder")}
                  description={
                    <>
                      {t("Contains the project list and local app state.")}
                      {paths && <code className="settings-path">{paths.appData}</code>}
                    </>
                  }
                >
                  <Button size="sm" variant="secondary" isDisabled={!paths} onPress={() => paths && invoke("open_folder", { path: paths.appData })}>
                    <FolderOpen size={14} /> {t("Open folder")}
                  </Button>
                </SettingRow>
              </SettingsGroup>
              <SettingsGroup title={t("About")}>
                <SettingRow
                  label={version ? "FoldDeck v" + version : "FoldDeck"}
                  description={t("Run and monitor your projects from one workspace.")}
                >
                  <Button size="sm" variant="secondary" onPress={() => openUrl("https://github.com/Riyoway/FoldDeck")}>
                    <ExternalLink size={14} /> GitHub
                  </Button>
                </SettingRow>
              </SettingsGroup>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
