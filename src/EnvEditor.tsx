import { Alert, Button, Chip, Input } from "@heroui/react";
import { useCallback, useEffect, useState } from "react";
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
  const [files, setFiles] = useState(sortFiles(envFiles));
  const [activeFile, setActiveFile] = useState(sortFiles(envFiles)[0]);
  const [entries, setEntries] = useState<EnvEntry[]>([]);
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const [missingKeys, setMissingKeys] = useState<string[]>([]);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const hasExample = files.some((f) => EXAMPLE_FILES.includes(f));
  const hasEnv = files.includes(".env");

  const load = useCallback(
    async (file: string) => {
      setError(null);
      setVisible(new Set());
      setDirty(false);
      setSaved(false);
      try {
        const loaded = await invoke<EnvEntry[]>("read_env_file", { id: projectId, fileName: file });
        setEntries(loaded);
        if (file === ".env" && hasExample) {
          const exampleFile = files.find((f) => EXAMPLE_FILES.includes(f))!;
          const example = await invoke<EnvEntry[]>("read_env_file", {
            id: projectId,
            fileName: exampleFile,
          });
          setMissingKeys(example.map((e) => e.key).filter((k) => !loaded.some((e) => e.key === k)));
        } else {
          setMissingKeys([]);
        }
      } catch (e) {
        setError(String(e));
        setEntries([]);
      }
    },
    [projectId, files, hasExample],
  );

  useEffect(() => {
    if (activeFile) load(activeFile);
  }, [activeFile, load]);

  const update = (i: number, patch: Partial<EnvEntry>) => {
    setEntries((prev) => prev.map((e, j) => (j === i ? { ...e, ...patch } : e)));
    setDirty(true);
    setSaved(false);
  };

  const save = async () => {
    setError(null);
    try {
      await invoke("save_env_file", { id: projectId, fileName: activeFile, entries });
      setDirty(false);
      setSaved(true);
      onChanged();
    } catch (e) {
      setError(String(e));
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
            onPress={() => setActiveFile(f)}
          >
            {f}
          </Button>
        ))}
        {!hasEnv && hasExample && (
          <Button size="md" variant="secondary" onPress={createFromExample}>
            <FilePlus2 size={14} />
            Create .env from example
          </Button>
        )}
      </div>

      {error && <Alert status="danger" className="error-bar"><Alert.Content><Alert.Description>{error}</Alert.Description></Alert.Content></Alert>}

      {(() => {
        const keys = entries.map((e) => e.key.trim());
        const dupes = [...new Set(keys.filter((k, i) => k && keys.indexOf(k) !== i))];
        const issues = [
          dupes.length ? `duplicate keys: ${dupes.join(", ")}` : null,
          keys.some((k, i) => !k && entries[i].value) ? "entry with empty key" : null,
          entries.some((e) => e.value.includes("\n")) ? "value contains a newline" : null,
        ].filter(Boolean);
        return issues.length > 0 ? <div className="env-missing"><AlertTriangle size={14} /> {issues.join(" · ")}</div> : null;
      })()}

      {missingKeys.length > 0 && (
        <div className="env-missing">
          <AlertTriangle size={14} /> Missing keys from example: {missingKeys.join(", ")}
          <Button size="md" variant="secondary" onPress={addMissingKeys}>
            <Plus size={14} />
            Add them
          </Button>
        </div>
      )}

      <div className="env-rows">
        {entries.map((e, i) => (
          <div className="env-row" key={i}>
            <Input
              className="env-key"
              aria-label={"Variable name " + (i + 1)}
              value={e.key}
              onChange={(ev) => update(i, { key: ev.target.value })}
              placeholder="KEY"
              spellCheck={false}
            />
            <Input
              className="env-value"
              aria-label={e.key ? e.key + " value" : "Variable value " + (i + 1)}
              type={e.isSecret && !visible.has(i) ? "password" : "text"}
              value={e.value}
              onChange={(ev) => update(i, { value: ev.target.value })}
              placeholder="value"
              spellCheck={false}
            />
            {e.isSecret && (
              <>
                <Chip size="md" variant="secondary" className="chip-warn"><Chip.Label>
                  secret
                </Chip.Label></Chip>
                <Button
                  isIconOnly
                  size="md"
                  variant="ghost"
                  aria-label={visible.has(i) ? "Hide value" : "Show value"}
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
              aria-label="Remove variable"
              onPress={() => {
                setEntries((prev) => prev.filter((_, j) => j !== i));
                setDirty(true);
              }}
            >
              <Trash2 size={14} />
            </Button>
          </div>
        ))}
        {entries.length === 0 && <p className="dim">No entries.</p>}
      </div>

      <div className="env-foot">
        <Button
          size="md"
          variant="secondary"
          onPress={() => {
            setEntries((prev) => [...prev, { key: "", value: "", isSecret: false }]);
            setDirty(true);
          }}
        >
          <Plus size={14} />
          Add variable
        </Button>
        <span className="dim" style={{ marginLeft: "auto" }}>
          {saved ? "saved" : dirty ? "unsaved changes" : ""}
        </span>
        <Button size="md" variant="secondary" onPress={() => load(activeFile)}>
          <RotateCcw size={14} />
          Reload
        </Button>
        <Button size="md" variant="primary" isDisabled={!dirty} onPress={save}>
          <Save size={14} />
          Save
        </Button>
      </div>
    </div>
  );
}
