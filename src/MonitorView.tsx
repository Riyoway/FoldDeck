import { useLocale } from "@/i18n";
import { Button, Card, Dropdown, Label } from "@heroui/react";
import { TableHead, Table, TableHeader, TableRow, TableBody, TableCell } from "@/components/ui/table";
import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ChevronDown, ExternalLink, LayoutDashboard, RotateCw, Rows3, Square } from "@/components/icons";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import ProjectSearch from "@/components/project-search";
import ProjectIcon from "./ProjectIcon";
import { formatUptime, type ProjectInfo, type ProjectStatus } from "./App";

interface ProcStat {
  id: string;
  pid: number;
  cpu: number | null;
  memMb: number | null;
}

type SortKey = "name" | "cpu" | "mem" | "uptime";
type Sort = { key: SortKey; dir: 1 | -1 };
type ProcessRow = { project: ProjectInfo; status: ProjectStatus; stat?: ProcStat; port: number | null };

const SAMPLE_WINDOW = 30;
const STALE_AFTER_MS = 6500;

function appendSample(series: number[], value: number | null) {
  if (value === null) return;
  series.push(value);
  if (series.length > SAMPLE_WINDOW) series.shift();
}

function sumMetric(stats: ProcStat[], key: "cpu" | "memMb") {
  return stats.reduce<number | null>((total, row) => {
    return row[key] === null ? total : (total ?? 0) + row[key];
  }, null);
}

function formatCpu(cpu: number | null | undefined) {
  if (cpu == null) return "–";
  return cpu.toFixed(cpu > 0 && cpu < 10 ? 1 : 0) + "%";
}

function formatMemory(memory: number | null | undefined) {
  if (memory == null) return "–";
  return memory >= 1024 ? (memory / 1024).toFixed(2) + " GB" : memory.toFixed(0) + " MB";
}

function Spark({ series, floor, fill = false }: { series: number[]; floor: number; fill?: boolean }) {
  if (series.length < 2) return null;
  const width = 100;
  const height = 20;
  const maximum = Math.max(floor, ...series);
  const step = width / (series.length - 1);
  const line = series.map((value, index) => {
    const x = (index * step).toFixed(1);
    const y = (height - 2 - (value / maximum) * (height - 4)).toFixed(1);
    return (index ? "L" : "M") + x + "," + y;
  }).join(" ");

  return (
    <svg viewBox="0 0 100 20" preserveAspectRatio="none" className="mon-spark" aria-hidden="true">
      {fill && <path d={line + " L100,20 L0,20 Z"} fill="currentColor" opacity="0.12" />}
      <path d={line} fill="none" stroke="currentColor" strokeWidth="1.25" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Metric({ label, value, series, floor = 1 }: {
  label: string;
  value: string;
  series?: number[];
  floor?: number;
}) {
  return (
    <Card className="mon-metric">
      <Card.Content>
        <span className="mon-metric-label">{label}</span>
        <strong className="mon-metric-val">{value}</strong>
        {series && <Spark series={series} floor={floor} fill />}
      </Card.Content>
    </Card>
  );
}

function portOf(status: ProjectStatus, project: ProjectInfo) {
  if (status.url) {
    try {
      const url = new URL(status.url);
      if (url.port) return Number(url.port);
      if (url.protocol === "http:") return 80;
      if (url.protocol === "https:") return 443;
    } catch {
      // Fall back to the configured port for an incomplete URL from a log.
    }
  }
  return project.defaultPort ?? null;
}

function activityValue(row: ProcessRow, key: Exclude<SortKey, "name">) {
  if (key === "cpu") return row.stat?.cpu ?? null;
  if (key === "mem") return row.stat?.memMb ?? null;
  return row.status.startedAt ? -row.status.startedAt : null;
}

function compareRows(a: ProcessRow, b: ProcessRow, sort: Sort) {
  const byName = a.project.name.localeCompare(b.project.name);
  const tie = byName || a.project.id.localeCompare(b.project.id);
  if (sort.key === "name") return tie * sort.dir;

  const left = activityValue(a, sort.key);
  const right = activityValue(b, sort.key);
  if (left === null || right === null) {
    return left === right ? tie : left === null ? 1 : -1;
  }
  return (left - right) * sort.dir || tie;
}

function ProcessActions({ row, onStop, onRestart }: {
  row: ProcessRow;
  onStop: (id: string) => void;
  onRestart: (id: string) => void;
}) {
  const { t } = useLocale();
  const { id, name } = row.project;
  const url = row.status.url;
  const label = t("Actions for {name}", { name });
  return (
    <Dropdown>
      <Button size="sm" isIconOnly variant="ghost" className="mon-row-action" aria-label={label}>
        <Rows3 size={15} />
      </Button>
      <Dropdown.Popover placement="bottom end" className="mon-action-menu">
        <Dropdown.Menu aria-label={label} disabledKeys={url ? [] : ["open"]}>
          <Dropdown.Item id="open" textValue={t("Open in browser")} onAction={() => url && openUrl(url)}>
            <ExternalLink size={14} /><Label>{t("Open in browser")}</Label>
          </Dropdown.Item>
          <Dropdown.Item id="restart" textValue={t("Restart")} onAction={() => onRestart(id)}>
            <RotateCw size={14} /><Label>{t("Restart")}</Label>
          </Dropdown.Item>
          <Dropdown.Item id="stop" textValue={t("Stop")} variant="danger" onAction={() => onStop(id)}>
            <Square size={14} /><Label>{t("Stop")}</Label>
          </Dropdown.Item>
        </Dropdown.Menu>
      </Dropdown.Popover>
    </Dropdown>
  );
}

export default function MonitorView({
  projects,
  statuses,
  onSelect,
  onStop,
  onRestart,
  onStopAll,
  onShowDashboard,
}: {
  projects: ProjectInfo[];
  statuses: Record<string, ProjectStatus>;
  onSelect: (id: string) => void;
  onStop: (id: string) => void;
  onRestart: (id: string) => void;
  onStopAll: () => void;
  onShowDashboard: () => void;
}) {
  const { t } = useLocale();
  const [sample, setSample] = useState<{ stats: ProcStat[]; at: number } | null>(null);
  const [now, setNow] = useState(Date.now);
  const [sort, setSort] = useState<Sort>({ key: "cpu", dir: -1 });
  const [query, setQuery] = useState("");
  const history = useRef<{ rows: Record<string, number[]>; cpu: number[]; mem: number[] }>({
    rows: {}, cpu: [], mem: [],
  });

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    let receivedLiveSample = false;
    const ingest = (stats: ProcStat[]) => {
      if (!active) return;
      const data = history.current;
      const ids = new Set(stats.map((stat) => stat.id));
      for (const id of Object.keys(data.rows)) {
        if (!ids.has(id)) delete data.rows[id];
      }
      for (const stat of stats) {
        appendSample(data.rows[stat.id] ??= [], stat.cpu);
      }
      appendSample(data.cpu, sumMetric(stats, "cpu"));
      appendSample(data.mem, sumMetric(stats, "memMb"));
      setSample({ stats, at: Date.now() });
    };

    const unlisten = listen<ProcStat[]>("process-stats", (event) => {
      receivedLiveSample = true;
      ingest(event.payload);
    });
    void invoke<ProcStat[]>("get_process_stats")
      .then((stats) => { if (!receivedLiveSample) ingest(stats); })
      .catch(() => {});
    return () => {
      active = false;
      void unlisten.then((dispose) => dispose(), () => {});
    };
  }, []);

  const statMap = new Map(sample?.stats.map((stat) => [stat.id, stat]));
  const running = projects.flatMap<ProcessRow>((project) => {
    const status = statuses[project.id];
    return status?.running ? [{ project, status, stat: statMap.get(project.id), port: portOf(status, project) }] : [];
  });
  const currentStats = running.flatMap((row) => row.stat ? [row.stat] : []);
  const freshness = sample && now - sample.at > STALE_AFTER_MS
    ? "Waiting for updates"
    : currentStats.length ? "Live" : "Waiting for data";
  const terms = query.trim().toLowerCase().split(/\s+/);
  const rows = running.filter(({ project, stat, port }) => {
    const searchable = [project.name, project.path, stat?.pid, port].join(" ").toLowerCase();
    return terms.every((term) => searchable.includes(term));
  }).sort((a, b) => compareRows(a, b, sort));

  const sortHead = (key: SortKey, label: string, className?: string) => (
    <TableHead scope="col" className={className} aria-sort={sort.key === key ? (sort.dir === -1 ? "descending" : "ascending") : undefined}>
      <Button size="sm" variant="ghost" className="mon-sortable"
        onPress={() => setSort((current) => ({
          key,
          dir: current.key === key ? (current.dir === -1 ? 1 : -1) : key === "name" ? 1 : -1,
        }))}>
        {t(label)}
        <span className="mon-sort-indicator" data-active={sort.key === key || undefined} aria-hidden="true">
          <ChevronDown size={11} className={sort.dir === 1 ? "rotate-180" : undefined} />
        </span>
      </Button>
    </TableHead>
  );

  return (
    <section className="monitor" aria-labelledby="monitor-heading">
      <header className="mon-head">
        <div className="mon-heading">
          <h1 id="monitor-heading">{t("Monitor")}</h1>
          {running.length > 0 && (
            <span className="mon-live" data-live={freshness === "Live" || undefined} title={freshness === "Live" ? t("Refreshes about every 2 seconds") : undefined}>
              <span aria-hidden="true" />{t(freshness)}
            </span>
          )}
        </div>
        {running.length > 0 && (
          <Button size="sm" variant="danger-soft" onPress={onStopAll}>
            <Square size={13} /> {t("Stop all")}
          </Button>
        )}
      </header>

      <div className="mon-metrics">
        <Metric label={t("Running")} value={String(running.length)} />
        <Metric label="CPU" value={formatCpu(sumMetric(currentStats, "cpu"))} series={history.current.cpu} floor={25} />
        <Metric label={t("Memory")} value={formatMemory(sumMetric(currentStats, "memMb"))} series={history.current.mem} floor={256} />
      </div>

      {running.length === 0 ? (
        <Empty className="mon-empty">
          <EmptyHeader>
            <EmptyTitle>{t("No projects running")}</EmptyTitle>
            <EmptyDescription>{t("Start a project to monitor its CPU and memory usage.")}</EmptyDescription>
          </EmptyHeader>
          <Button size="sm" variant="secondary" onPress={onShowDashboard}>
            <LayoutDashboard size={14} /> {t("Go to Dashboard")}
          </Button>
        </Empty>
      ) : (
        <section className="mon-processes" aria-labelledby="monitor-processes">
          <div className="mon-toolbar">
            <h2 id="monitor-processes">{t("Processes")} <span className="counter">{query.trim() ? rows.length + "/" + running.length : running.length}</span></h2>
            <div className="mon-search">
              <ProjectSearch value={query} onChange={setQuery} label={t("Search running projects")} placeholder={t("Search processes")} />
            </div>
          </div>
          {rows.length === 0 ? (
            <Empty className="mon-empty">
              <EmptyHeader>
                <EmptyTitle>{t("No matching processes")}</EmptyTitle>
              </EmptyHeader>
              <Button size="sm" variant="secondary" onPress={() => setQuery("")}>{t("Clear search")}</Button>
            </Empty>
          ) : (
            <div className="mon-table-wrap">
              <Table className="mon-table" aria-labelledby="monitor-processes">
                <TableHeader>
                  <TableRow>
                    {sortHead("name", "Project")}
                    {sortHead("cpu", "CPU", "mon-num mon-cpu")}
                    {sortHead("mem", "Memory", "mon-num mon-mem")}
                    {sortHead("uptime", "Uptime", "mon-num mon-uptime")}
                    <TableHead className="mon-col-act" scope="col"><span className="sr-only">{t("Actions")}</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => {
                    const { project, status, stat, port } = row;
                    const warn = status.crashCount > 0 || (status.lastExitCode != null && status.lastExitCode !== 0);
                    const path = project.path.split(/[\\/]/).filter(Boolean).slice(-2).join("/");
                    return (
                      <TableRow key={project.id} onClick={() => onSelect(project.id)}>
                        <TableCell className="mon-col-project" title={project.name + "\n" + project.path} onClick={(event) => event.stopPropagation()}>
                          <Button variant="ghost" size="sm" className="mon-project" onPress={() => onSelect(project.id)}
                            aria-label={t("Open {name}", { name: project.name })} aria-description={warn ? t("Warning.") + " " + project.path : project.path}>
                            <ProjectIcon project={project} size={16} />
                            <span className="mon-project-text">
                              <span className="mon-name">
                                <span className={warn ? "mon-state mon-state-warn" : "mon-state"} aria-hidden="true"
                                  title={warn ? t("Crashes {count}", { count: status.crashCount }) + " · " + t("Last exit {code}", { code: status.lastExitCode ?? t("Unknown") }) : t("Running")} />
                                <span className="mon-project-name">{project.name}</span>
                              </span>
                              <span className="mon-project-meta">
                                <span className="mon-path">{path}</span>
                                {stat?.pid ? <span>PID {stat.pid}</span> : null}
                                {port != null && <span>{t("Port")} {port}</span>}
                              </span>
                            </span>
                          </Button>
                        </TableCell>
                        <TableCell className="mon-num mon-cpu">
                          <span className="mon-cpu-cell">
                            <Spark series={history.current.rows[project.id] ?? []} floor={10} />
                            <span>{formatCpu(stat?.cpu)}</span>
                          </span>
                        </TableCell>
                        <TableCell className="mon-num mon-mem">{formatMemory(stat?.memMb)}</TableCell>
                        <TableCell className="mon-num mon-uptime dim">{formatUptime(t, status.startedAt) || "–"}</TableCell>
                        <TableCell className="mon-col-act" onClick={(event) => event.stopPropagation()}>
                          <ProcessActions row={row} onStop={onStop} onRestart={onRestart} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      )}
    </section>
  );
}
