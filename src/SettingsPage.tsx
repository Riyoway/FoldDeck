import { Button, Card, Description, Input, InputGroup, Label, Spinner, Switch } from "@heroui/react";
import { ChoiceSelect, Segments } from "@/components/selection";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { AppWindow, ExternalLink, FolderOpen, RotateCcw, Settings, Terminal } from "@/components/icons";
import { transitionPane } from "@/lib/pane-transition";
import { terminalFontStack } from "@/lib/terminal-font";
import { applyUiZoom, getSetting, setSetting } from "./settings";

const SECTIONS = [
  ["general", "General", Settings],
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

function SettingToggle({ label, description, settingKey }: {
  label: string;
  description: string;
  settingKey: "commandAuditConfirm" | "logAutoScroll";
}) {
  const [on, setOn] = useState(() => getSetting(settingKey));
  return (
    <Switch
      className="settings-toggle"
      isSelected={on}
      onChange={(value) => {
        setSetting(settingKey, value);
        setOn(value);
      }}
    >
      <Switch.Content>
        <Label className="settings-label">{label}</Label>
        <Switch.Control><Switch.Thumb /></Switch.Control>
      </Switch.Content>
      <Description className="settings-desc">{description}</Description>
    </Switch>
  );
}

export default function SettingsPage() {
  const [section, setSection] = useState<Section>("general");
  const content = useRef<HTMLElement>(null);
  const [paths, setPaths] = useState<{ appData: string; recipes: string } | null>(null);
  const [version, setVersion] = useState("");
  const [recipeMsg, setRecipeMsg] = useState("");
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
    setRecipeMsg("");
    try {
      const count = await invoke<number>("reload_recipes");
      setRecipeMsg(count === 1 ? "1 recipe loaded." : count + " recipes loaded.");
    } catch {
      setRecipeMsg("Could not reload recipes.");
    } finally {
      setReloadingRecipes(false);
    }
  };

  return (
    <div className="settings">
      <aside className="settings-sidebar">
        <nav className="settings-nav" aria-label="Settings">
          <div className="settings-nav-title">Settings</div>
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
              {label}
            </Button>
          ))}
        </nav>
      </aside>

      <main className="settings-content" aria-labelledby="settings-section" ref={content}>
        <div className="settings-panel">
          <h1 id="settings-section" className="settings-page-title">
            {SECTIONS.find(([key]) => key === section)?.[1]}
          </h1>

          {section === "general" && (
            <SettingsGroup>
              <SettingRow label="Text size" description="Scales the FoldDeck interface.">
                <Segments label="Text size" value={String(zoom)} options={ZOOM_LEVELS} onChange={changeZoom} />
              </SettingRow>
              <SettingToggle
                settingKey="logAutoScroll"
                label="Auto-scroll logs"
                description="Keep the latest line visible while a project runs."
              />
              <SettingToggle
                settingKey="commandAuditConfirm"
                label="Confirm flagged commands"
                description="Ask before running a command flagged by the audit."
              />
            </SettingsGroup>
          )}

          {section === "terminal" && (
            <SettingsGroup>
              <SettingRow label="Shell" description="Applies the next time a terminal opens.">
                <ChoiceSelect
                  label="Terminal shell"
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
                    aria-label="Custom terminal shell"
                    value={termShell}
                    onChange={(event) => changeTermShell(event.currentTarget.value)}
                    placeholder="powershell.exe"
                  />
                )}
              </SettingRow>

              <SettingRow label="Font size">
                <Segments
                  label="Terminal font size"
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
                      aria-label="Custom font size"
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

              <SettingRow label="Font family">
                <ChoiceSelect
                  label="Terminal font"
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
                    aria-label="Custom font family"
                  />
                )}
              </SettingRow>
            </SettingsGroup>
          )}

          {section === "projects" && (
            <>
              <SettingsGroup title="Git imports">
                <SettingRow label="Clone directory" description="Leave blank to use the default clone directory.">
                  <Input
                    className="settings-input"
                    value={gitDir}
                    placeholder={defaultGitDir || "Documents/GitHub"}
                    onChange={(event) => changeGitDir(event.currentTarget.value)}
                    aria-label="Clone directory"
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
                      <FolderOpen size={14} /> Browse
                    </Button>
                    <Button size="sm" variant="ghost" isDisabled={!gitDir} onPress={() => changeGitDir("")}>
                      Reset
                    </Button>
                  </div>
                </SettingRow>
              </SettingsGroup>

              <SettingsGroup title="File servers">
                <SettingRow
                  label="Default for unrecognized folders"
                  description={<>Built-in shows a file browser. Python runs <code>python -m http.server</code>. Existing projects keep their saved choice.</>}
                >
                  <Segments
                    label="File server default"
                    value={fileServer}
                    options={FILE_SERVER_OPTIONS}
                    onChange={(value) => {
                      setSetting("fileServerDefault", value);
                      setFileServer(value);
                    }}
                  />
                </SettingRow>
              </SettingsGroup>

              <SettingsGroup title="Detection recipes">
                <SettingRow
                  label="Recipes folder"
                  description={
                    <>
                      Add <code>*.yaml</code> files to recognize more project types.
                      {paths && <code className="settings-path">{paths.recipes}</code>}
                    </>
                  }
                >
                  <div className="settings-btns">
                    <Button size="sm" variant="secondary" isDisabled={!paths} onPress={() => paths && invoke("open_folder", { path: paths.recipes })}>
                      <FolderOpen size={14} /> Open folder
                    </Button>
                    <Button size="sm" variant="ghost" isPending={reloadingRecipes} onPress={reloadRecipes}>
                      {reloadingRecipes ? <Spinner size="sm" /> : <RotateCcw size={14} />}
                      Reload
                    </Button>
                  </div>
                  <span className={recipeMsg ? "settings-status" : "sr-only"} role="status">{recipeMsg}</span>
                </SettingRow>
              </SettingsGroup>
            </>
          )}

          {section === "about" && (
            <>
              <SettingsGroup title="App data">
                <SettingRow
                  label="Storage folder"
                  description={
                    <>
                      Contains the project list and local app state.
                      {paths && <code className="settings-path">{paths.appData}</code>}
                    </>
                  }
                >
                  <Button size="sm" variant="secondary" isDisabled={!paths} onPress={() => paths && invoke("open_folder", { path: paths.appData })}>
                    <FolderOpen size={14} /> Open folder
                  </Button>
                </SettingRow>
              </SettingsGroup>
              <SettingsGroup title="About">
                <SettingRow
                  label={version ? "FoldDeck v" + version : "FoldDeck"}
                  description="Run and monitor your projects from one workspace."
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
