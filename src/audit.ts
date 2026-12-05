import { invoke } from "@tauri-apps/api/core";
import { getSetting } from "./settings";
import type { ConfirmAction } from "@/components/confirm-action";

/** Runs the command audit; asks the user before running a flagged command. */
export async function confirmCommandAudit(command: string, confirmAction: ConfirmAction): Promise<boolean> {
  if (!getSetting("commandAuditConfirm")) return true;
  const findings = await invoke<string[]>("run_command_audit", { command });
  if (findings.length === 0) return true;
  return confirmAction({
    title: "Command audit warning",
    description: "Only run this if you trust the project.",
    details: [command, "", ...findings.map((finding) => "- " + finding)].join("\n"),
    action: "Run anyway",
  });
}
