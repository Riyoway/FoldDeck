import { useLocale } from "@/i18n";
import { Alert, Button, Chip, Input, Spinner } from "@heroui/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AlertTriangle, Eye, EyeOff, FilePlus2, Plus, RotateCcw, Save, Trash2 } from "@/components/icons";

interface EnvEntry {
  key: string;
  value: string;
  isSecret: boolean;
}

interface Props {
  projectId: string;
  envFiles: string[];
  onChanged: () => void;
}

const FILE_PRIORITY = [
  ".env",
  ".env.local",
  ".env.development",
  ".env.production",
  ".env.example",
  ".env.template",
  ".env.sample",
];
const EXAMPLE_FILES = [".env.example", ".env.template", ".env.sample"];
const SECRET_RE =
  /TOKEN|SECRET|PASSWORD|PASS|API_KEY|PRIVATE_KEY|ACCESS_KEY|AUTH|SESSION|COOKIE|WEBHOOK|DATABASE_URL/i;

const sortFiles = (files: string[]) =>
  [...files].sort((a, b) => FILE_PRIORITY.indexOf(a) - FILE_PRIORITY.indexOf(b));

export default function EnvEditor({ projectId, envFiles, onChanged }: Props) {
  const { t } = useLocale();
  const [files, setFiles] = useState(sortFiles(envFiles));
  const [activeFile, setActiveFile] = useState(sortFiles(envFiles)[0]);
  const [loadedFile, setLoadedFile] = useState<string | null>(null);
  const [entries, setEntries] = useState<EnvEntry[]>([]);
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const [missingKeys, setMissingKeys] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const readVersion = useRef(0);
  const ready = loadedFile === activeFile;

  const hasExample = files.some((f) => EXAMPLE_FILES.includes(f));
  const hasEnv = files.includes(".env");

  const load = useCallback(
    async (file: string) => {
      const version = ++readVersion.current;
      setLoadedFile(null);
      setError(null);
      setVisible(new Set());
      setDirty(false);
      setSaved(false);
      try {
        const loaded = await invoke<EnvEntry[]>("read_env_file", { id: projectId, fileName: file });
        const exampleFile = file === ".env" && files.find((f) => EXAMPLE_FILES.includes(f));
        let missing: string[] = [];
        if (exampleFile) {
          const example = await invoke<EnvEntry[]>("read_env_file", {
            id: projectId,
            fileName: exampleFile,
          });
          missing = example.map((e) => e.key).filter((k) => !loaded.some((e) => e.key === k));
        }
        if (version !== readVersion.current) return;
        setEntries(loaded);
        setMissingKeys(missing);
        setLoadedFile(file);
      } catch (e) {
        if (version === readVersion.current) setError(String(e));
      }
    },
    [projectId, files],
  );

  useEffect(() => {
    if (activeFile) void load(activeFile);
    return () => { readVersion.current++; };
  }, [activeFile, load]);

  const update = (i: number, patch: Partial<EnvEntry>) => {
    setEntries((prev) => prev.map((e, j) => (j === i ? { ...e, ...patch } : e)));
    setDirty(true);
    setSaved(false);
  };

  const save = async () => {
    if (!ready || saving || !dirty) return;
    setSaving(true);
    setError(null);
    try {
      await invoke("save_env_file", { id: projectId, fileName: activeFile, entries });
      setDirty(false);
      setSaved(true);
      onChanged();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const createFromExample = async () => {
    setError(null);
    try {
      await invoke("create_env_from_example", { id: projectId });
      const updated = sortFiles([...files, ".env"]);
      setFiles(updated);
      setActiveFile(".env");
      onChanged();
    } catch (e) {
      setError(String(e));
    }
  };

  const addMissingKeys = () => {
    setEntries((prev) => [
      ...prev,
      ...missingKeys.map((k) => ({ key: k, value: "", isSecret: SECRET_RE.test(k) })),
    ]);
    setMissingKeys([]);
    setDirty(true);
  };

  return (
    <div className="env-editor">
      <div className="env-tabs">
        {files.map((f) => (
          <Button variant="ghost" size="sm"
            key={f}
            className={`env-tab ${f === activeFile ? "env-tab-active" : ""}`}
            aria-pressed={f === activeFile}
            isDisabled={saving}
            onPress={() => {
              if (f === activeFile) return;
              readVersion.current++;
              setActiveFile(f);
            }}
          >
            {f}
          </Button>
        ))}
        {!hasEnv && hasExample && (
          <Button size="md" variant="secondary" isDisabled={saving} onPress={createFromExample}>
            <FilePlus2 size={14} />
            {t("Create .env from example")}
          </Button>
        )}
      </div>

      {error && <Alert status="danger" className="error-bar"><Alert.Content><Alert.Description>{t(error)}</Alert.Description></Alert.Content></Alert>}

      {!ready && !error && <div className="loading-state" role="status"><Spinner size="sm" /> {t("Loading…")}</div>}
      {ready && <>
        {(() => {
          const keys = entries.map((e) => e.key.trim());
          const dupes = [...new Set(keys.filter((k, i) => k && keys.indexOf(k) !== i))];
          const issues = [
            dupes.length ? t("Duplicate keys: {keys}", { keys: dupes.join(", ") }) : null,
            keys.some((k, i) => !k && entries[i].value) ? t("Entry with empty key") : null,
            entries.some((e) => e.value.includes("\n")) ? t("Value contains a newline") : null,
          ].filter(Boolean);
          return issues.length > 0 ? <div className="env-missing"><AlertTriangle size={14} /> {issues.join(" · ")}</div> : null;
        })()}

        {missingKeys.length > 0 && (
          <div className="env-missing">
            <AlertTriangle size={14} /> {t("Missing keys from example:")} {missingKeys.join(", ")}
            <Button size="md" variant="secondary" isDisabled={saving} onPress={addMissingKeys}>
              <Plus size={14} />
              {t("Add them")}
            </Button>
          </div>
        )}

        <div className="env-rows">
          {entries.map((e, i) => (
            <div className="env-row" key={i}>
              <Input
                className="env-key"
                aria-label={t("Variable name {index}", { index: i + 1 })}
                value={e.key}
                onChange={(ev) => update(i, { key: ev.target.value })}
                placeholder="KEY"
                spellCheck={false}
                readOnly={saving}
              />
              <Input
                className="env-value"
                aria-label={e.key ? t("Value of {key}", { key: e.key }) : t("Variable value {index}", { index: i + 1 })}
                type={e.isSecret && !visible.has(i) ? "password" : "text"}
                value={e.value}
                onChange={(ev) => update(i, { value: ev.target.value })}
                placeholder={t("Value")}
                spellCheck={false}
                readOnly={saving}
              />
              {e.isSecret && (
                <>
                  <Chip size="md" variant="secondary" className="chip-warn"><Chip.Label>
                    {t("Secret")}
                  </Chip.Label></Chip>
                  <Button
                    isIconOnly
                    size="md"
                    variant="ghost"
                    aria-label={visible.has(i) ? t("Hide value") : t("Show value")}
                    onPress={() =>
                      setVisible((prev) => {
                        const next = new Set(prev);
                        next.has(i) ? next.delete(i) : next.add(i);
                        return next;
                      })
                    }
                  >
                    {visible.has(i) ? <EyeOff size={14} /> : <Eye size={14} />}
                  </Button>
                </>
              )}
              <Button
                isIconOnly
                size="md"
                variant="ghost"
                aria-label={t("Remove variable")}
                isDisabled={saving}
                onPress={() => {
                  setEntries((prev) => prev.filter((_, j) => j !== i));
                  setVisible(new Set());
                  setDirty(true);
                }}
              >
                <Trash2 size={14} />
              </Button>
            </div>
          ))}
          {entries.length === 0 && <p className="dim">{t("No entries.")}</p>}
        </div>
      </>}

      <div className="env-foot">
        <Button
          size="md"
          variant="secondary"
          isDisabled={!ready || saving}
          onPress={() => {
            setEntries((prev) => [...prev, { key: "", value: "", isSecret: false }]);
            setDirty(true);
          }}
        >
          <Plus size={14} />
          {t("Add variable")}
        </Button>
        <span className="dim" style={{ marginLeft: "auto" }}>
          {ready ? saved ? t("Saved") : dirty ? t("Unsaved changes") : "" : ""}
        </span>
        <Button size="md" variant="secondary" isDisabled={saving || !activeFile} onPress={() => load(activeFile)}>
          <RotateCcw size={14} />
          {t("Reload")}
        </Button>
        <Button size="md" variant="primary" isDisabled={!ready || !dirty} isPending={saving} onPress={save}>
          <Save size={14} />
          {t("Save")}
        </Button>
      </div>
    </div>
  );
}
