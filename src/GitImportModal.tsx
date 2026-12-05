import { Alert, Button, Input, Label, Modal, Spinner, TextField } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { GitBranch, X } from "@/components/icons";
import { getSetting } from "./settings";

interface Props {
  open: boolean;
  onClose: () => void;
  onImported: (path: string) => void;
}

export default function GitImportModal({ open, onClose, onImported }: Props) {
  const [url, setUrl] = useState("");
  const [destDir, setDestDir] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLPreElement>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!open) return;
    setUrl("");
    setLog([]);
    setError(null);
    const configured = getSetting("gitImportDir");
    if (configured) {
      setDestDir(configured);
    } else {
      invoke<string>("get_default_clone_dir").then(setDestDir).catch(() => setDestDir(""));
    }
    const unlisten = listen<{ line: string }>("git-import-log", (e) => {
      setLog((prev) => [...prev.slice(-200), e.payload.line]);
    });
    return () => {
      unlisten.then((f) => f());
    };
  }, [open]);

  useEffect(() => {
    logRef.current?.scrollTo(0, logRef.current.scrollHeight);
  }, [log]);

  const doImport = async () => {
    if (inFlight.current || !url.trim()) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setLog([]);
    try {
      const path = await invoke<string>("git_import", {
        url,
        destDir: getSetting("gitImportDir") || null,
      });
      onImported(path);
    } catch (e) {
      setError(String(e));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
      <Modal.Backdrop
        isOpen={open}
        onOpenChange={(next) => { if (!next && !inFlight.current) onClose(); }}
        isDismissable={!busy}
        isKeyboardDismissDisabled={busy}
      >
        <Modal.Container size="lg" placement="center">
          <Modal.Dialog>
            {!busy && <Button slot="close" size="sm" isIconOnly variant="ghost" className="dialog-close" aria-label="Close"><X size={16} /></Button>}
            <Modal.Header>
              <Modal.Heading className="modal-head-hero"><GitBranch size={16} /> Import from Git</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <TextField value={url} onChange={setUrl} isDisabled={busy}>
                <Label>Repository URL</Label>
                <Input
                  placeholder="https://github.com/user/repo.git"
                  autoFocus
                  onKeyDown={(event) => { if (event.key === "Enter") void doImport(); }}
                />
              </TextField>
              <p className="dim git-dest">
            Clones into <code className="inline-code">{destDir || "…"}</code>, change it in
            Settings → Projects → Git imports.
          </p>
          {error && <Alert status="danger"><Alert.Content><Alert.Description>{error}</Alert.Description></Alert.Content></Alert>}
          {(busy || log.length > 0) && (
            <pre className="git-log" ref={logRef}>
              {log.join("\n") || "Starting clone…"}
            </pre>
          )}
        </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onPress={onClose} isDisabled={busy}>Cancel</Button>
              <Button variant="primary" onPress={doImport} isDisabled={!url.trim()} isPending={busy}>
                {busy && <Spinner size="sm" />}
                {busy ? "Cloning…" : "Clone & add"}
              </Button>
            </Modal.Footer>
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
  );
}
