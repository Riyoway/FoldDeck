const KEY = "folddeck-settings";

export const LANGUAGES = [
  ["en", "English"],
  ["ja", "日本語"],
  ["zh-CN", "简体中文"],
  ["ko", "한국어"],
  ["ru", "Русский"],
] as const;

export type Language = (typeof LANGUAGES)[number][0];

type Settings = {
  language: Language;
  commandAuditConfirm: boolean;
  logAutoScroll: boolean;
  uiZoom: number;
  sidebarWidth: number;
  sidebarCollapsed: boolean;
  detailHeaderHeight: number;
  fileServerDefault: "ask" | "builtin" | "python";
  terminalShell: string;
  terminalFontSize: number;
  terminalFontFamily: string;
  /** Clone destination for Git imports; empty = Documents/GitHub. */
  gitImportDir: string;
  /** Projects grid density on the dashboard. */
  dashDensity: "comfortable" | "compact";
};

const DEFAULTS: Settings = {
  language: "en",
  commandAuditConfirm: true,
  logAutoScroll: true,
  uiZoom: 1,
  sidebarWidth: 272,
  sidebarCollapsed: false,
  detailHeaderHeight: 0,
  fileServerDefault: "ask",
  terminalShell: "powershell.exe",
  terminalFontSize: 13,
  terminalFontFamily: '"Cascadia Code", "Cascadia Mono", Consolas, monospace',
  gitImportDir: "",
  dashDensity: "comfortable",
};

export function applyUiZoom(): void {
  (document.body.style as CSSStyleDeclaration & { zoom: string }).zoom = String(getSetting("uiZoom"));
}

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

export function getSetting<K extends keyof Settings>(key: K): Settings[K] {
  return load()[key];
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  localStorage.setItem(KEY, JSON.stringify({ ...load(), [key]: value }));
}
