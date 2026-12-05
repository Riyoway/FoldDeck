import type { ProjectInfo } from "../App";
import { getSetting } from "../settings";

export type ProjectLaunch = { kind: "project" } | { kind: "file-server"; mode: string };

export function projectLaunch(project: ProjectInfo): ProjectLaunch | "choose-file-server" | null {
  if (project.startCommand || project.kind === "static-site") return { kind: "project" };
  if (project.kind !== "unknown") return null;

  const defaultMode = getSetting("fileServerDefault");
  const mode = project.fileServer ?? defaultMode;
  return mode === "builtin" || mode === "python" ? { kind: "file-server", mode } : "choose-file-server";
}
