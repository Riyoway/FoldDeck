import { createContext, Fragment, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { I18nProvider } from "react-aria-components";
import { messages } from "./locales";
import { getSetting, LANGUAGES, setSetting, type Language } from "./settings";

const columns = { ja: 0, "zh-CN": 1, ko: 2, ru: 3 } as const;
const catalog: Readonly<Record<string, readonly [string, string, string, string]>> = messages;
const placeholder = /\{([a-zA-Z][\w]*)\}/g;

export type Translate = (source: string, values?: Record<string, string | number>) => string;

function translate(language: Language, source: string, values?: Record<string, string | number>) {
  const text = language !== "en" && Object.prototype.hasOwnProperty.call(catalog, source) ? catalog[source][columns[language]] : source;
  return values ? text.replace(placeholder, (match, key: string) => values[key]?.toString() ?? match) : text;
}

// These messages come from the native project detector and Doctor.
export function translateDiagnostic(t: Translate, source: string): string {
  const folder = source.match(/^Not a folder: (.+)$/);
  if (folder) return t("Not a folder: {path}", { path: folder[1] });
  const audited = source.match(/^Command audit: (.+)$/);
  if (audited) return t("Command audit: {finding}", { finding: t(audited[1]) });
  const tool = source.match(/^([\w.-]+) is not installed or not on PATH\.$/);
  if (tool) return t("{tool} is not installed or not on PATH.", { tool: tool[1] });
  const port = source.match(/^Port (\d+) is already in use\.$/);
  if (port) return t("Port {port} is already in use.", { port: port[1] });
  const token = source.match(/^Possible hardcoded token in (.+)$/);
  if (token) return t("Possible hardcoded token in {path}", { path: token[1] });
  const locks = source.match(/^Multiple lockfiles detected \((.+)\)\. Recommended package manager: (.+)$/);
  if (locks) return t("Multiple lockfiles detected ({files}). Recommended package manager: {manager}", { files: locks[1], manager: locks[2] });
  return t(source);
}

const LocaleContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
  t: Translate;
} | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = getSetting("language");
    return LANGUAGES.some(([id]) => id === saved) ? saved : "en";
  });
  const value = useMemo(() => ({
    language,
    setLanguage: (next: Language) => {
      setSetting("language", next);
      setLanguage(next);
    },
    t: (source: string, values?: Record<string, string | number>) => translate(language, source, values),
  }), [language]);

  useLayoutEffect(() => { document.documentElement.lang = language; }, [language]);

  return (
    <LocaleContext.Provider value={value}>
      <I18nProvider locale={language}>{children}</I18nProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const locale = useContext(LocaleContext);
  if (!locale) throw new Error("LocaleProvider is missing");
  return locale;
}

export function Message({ source, values }: { source: string; values: Record<string, ReactNode> }) {
  const { t } = useLocale();
  return t(source).split(placeholder).map((part, index) => (
    index % 2 === 0 ? part : <Fragment key={index}>{values[part]}</Fragment>
  ));
}
