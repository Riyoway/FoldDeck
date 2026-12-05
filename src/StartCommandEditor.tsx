import { Button, InputGroup } from "@heroui/react";
import { open } from "@tauri-apps/plugin-dialog";
import { useId, useState } from "react";
import Hint from "@/components/hint";
import { FolderOpen } from "@/components/icons";
import { translateDiagnostic, useLocale } from "@/i18n";
import type { ProjectInfo } from "./App";

interface Props {
  project: ProjectInfo;
  onSave: (id: string, command: string | null) => Promise<void>;
}

export default function StartCommandEditor({ project, onSave }: Props) {
  const { t } = useLocale();
  const inputId = useId();
  const descriptionId = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const current = project.startCommand ?? "";
  const value = draft ?? current;
  const command = value.trim();
  const canSave = !!command && command !== current;
  const chooseLabel = t("Choose batch file…");

  const chooseFile = async () => {
    setBusy(true);
    setError("");
    try {
      const path = await open({
        title: chooseLabel,
        defaultPath: project.path,
        multiple: false,
        filters: [{ name: t("Windows batch files"), extensions: ["bat", "cmd"] }],
      });
      if (typeof path !== "string") return;
      if (!/\.(bat|cmd)$/i.test(path)) {
        setError("Choose a .bat or .cmd file.");
        return;
      }
      setDraft("& '" + path.replace(/'/g, "''") + "'");
      setSaved(false);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async (next: string | null) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await onSave(project.id, next);
      setDraft(null);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="info-row start-command-row">
      <label className="info-key" htmlFor={inputId}>{t("Start command")}</label>
      <div className="start-command-editor" aria-busy={busy}>
        <InputGroup>
          <InputGroup.Input
            id={inputId}
            aria-describedby={descriptionId}
            value={value}
            placeholder={".\\start.bat"}
            spellCheck={false}
            readOnly={busy}
            onChange={(event) => {
              setDraft(event.target.value);
              setSaved(false);
              setError("");
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && canSave) {
                event.preventDefault();
                void save(command);
              }
            }}
          />
          <InputGroup.Suffix>
            <Hint text={chooseLabel}>
              <Button variant="ghost" size="sm" isIconOnly aria-label={chooseLabel} isDisabled={busy}
                onPress={chooseFile}>
                <FolderOpen size={14} />
              </Button>
            </Hint>
          </InputGroup.Suffix>
        </InputGroup>
        <p id={descriptionId} className="dim">{t("Runs in the project folder.")}</p>
        <div className="start-command-actions">
          <Button variant="secondary" size="sm" isDisabled={busy || !canSave} onPress={() => save(command)}>
            {t("Save")}
          </Button>
          {project.startCommandOverridden && (
            <Button variant="ghost" size="sm" isDisabled={busy} onPress={() => save(null)}>
              {t("Use detected command")}
            </Button>
          )}
          <span className="dim" role="status">{saved && t("Saved")}</span>
        </div>
        {error && <p className="err-text" role="alert">{translateDiagnostic(t, error)}</p>}
      </div>
    </div>
  );
}
