import { translateDiagnostic, useLocale } from "@/i18n";
import { Button } from "@heroui/react";
import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { AlertTriangle, RotateCcw, X } from "@/components/icons";

interface DoctorReport {
  errors: string[];
  warnings: string[];
}

export default function DoctorPanel({ projectId }: { projectId: string }) {
  const { t } = useLocale();
  const [report, setReport] = useState<DoctorReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    setError(null);
    try {
      setReport(await invoke<DoctorReport>("run_doctor", { id: projectId }));
    } catch (e) {
      setError(String(e));
    }
  }, [projectId]);

  useEffect(() => {
    run();
  }, [run]);

  if (error) return <div className="doctor">{t(error)}</div>;
  if (!report) return <div className="doctor dim">{t("Running checks…")}</div>;

  const clean = report.errors.length === 0 && report.warnings.length === 0;

  return (
    <div className="doctor">
      <div className="doctor-head">
        <span>
          {clean ? (
            <span className="ok-text">{t("All checks passed.")}</span>
          ) : (
            <>
              <span className={report.errors.length ? "err-text" : "dim"}>
                {t(report.errors.length === 1 ? "{count} error" : "{count} errors", { count: report.errors.length })}
              </span>
              <span className="dim">, </span>
              <span className={report.warnings.length ? "warn-text" : "dim"}>
                {t(report.warnings.length === 1 ? "{count} warning" : "{count} warnings", { count: report.warnings.length })}
              </span>
            </>
          )}
        </span>
        <Button size="md" variant="secondary" onPress={run}>
          <RotateCcw size={14} />
          {t("Re-run")}
        </Button>
      </div>
      {report.errors.length > 0 && (
        <div className="doctor-section">
          <div className="group-label">{t("Errors")}</div>
          {report.errors.map((e, i) => (
            <div key={i} className="err-text doctor-line"><X size={14} /> {translateDiagnostic(t, e)}</div>
          ))}
        </div>
      )}
      {report.warnings.length > 0 && (
        <div className="doctor-section">
          <div className="group-label">{t("Warnings")}</div>
          {report.warnings.map((w, i) => (
            <div key={i} className="warn-text doctor-line"><AlertTriangle size={14} /> {translateDiagnostic(t, w)}</div>
          ))}
        </div>
      )}
    </div>
  );
}
