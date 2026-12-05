import { useLocale } from "@/i18n";
import Hint from "@/components/hint";
import { Button } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { Reorder, useDragControls } from "motion/react";
import {
  Activity,
  GripVertical,
  LayoutDashboard,
  Pin,
} from "@/components/icons";
import ProjectSearch from "@/components/project-search";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import ContextMenu, { type MenuItem } from "./ContextMenu";
import ProjectIcon from "./ProjectIcon";
import type { ProjectInfo, ProjectStatus } from "./App";

interface Props {
  projects: ProjectInfo[];
  statuses: Record<string, ProjectStatus>;
  selectedId: string | null;
  collapsed: boolean;
  topView: "dashboard" | "monitor";
  onSelectDashboard: () => void;
  onSelectMonitor: () => void;
  onSelectProject: (id: string) => void;
  onReorder: (ids: string[]) => void;
  projectMenuItems: (project: ProjectInfo) => MenuItem[];
  backgroundMenuItems: MenuItem[];
}

function RowInner({ project, running }: { project: ProjectInfo; running: boolean }) {
  const { t } = useLocale();
  return (
    <>
      <span className={`st ${running ? "st-on" : ""}`} />
      <ProjectIcon project={project} size={14} />
      <span className="row-name">{project.name}</span>
      {project.warnings.length > 0 && (
        <span className="row-warn" title={t("{count} warnings", { count: project.warnings.length })}>
          {project.warnings.length}
        </span>
      )}
      <span className="row-fw">{project.framework ?? project.kind}</span>
    </>
  );
}

function ProjectRow({
  project,
  running,
  selected,
  dragging,
  onSelect,
  onDragStart,
  onDragEnd,
  menuItems,
  onMove,
}: {
  project: ProjectInfo;
  running: boolean;
  selected: boolean;
  dragging: boolean;
  onSelect: (id: string) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  menuItems: MenuItem[];
  onMove: (delta: number) => void;
}) {
  const { t } = useLocale();
  const controls = useDragControls();
  return (
    <ContextMenu items={menuItems}>
    <Reorder.Item
      value={project.id}
      as="div"
      dragListener={false}
      dragControls={controls}
      className={`row ${selected ? "row-selected" : ""} ${dragging ? "row-dragging" : ""}`}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}

    >
      <Hint text={t("Drag or use the arrow keys to reorder")}><Button
        size="sm"
        isIconOnly
        variant="ghost"
        className="grip"
        aria-label={t("Reorder {name}", { name: project.name })}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (e.button === 0) controls.start(e);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          onMove(event.key === "ArrowUp" ? -1 : 1);
        }}
      >
        <GripVertical size={14} />
      </Button></Hint>
      <Button size="sm" variant="ghost" className="row-open" aria-label={project.name} onPress={() => onSelect(project.id)} aria-current={selected ? "page" : undefined}>
        <RowInner project={project} running={running} />
      </Button>
    </Reorder.Item>
    </ContextMenu>
  );
}

export default function Sidebar({
  projects,
  statuses,
  selectedId,
  collapsed,
  topView,
  onSelectDashboard,
  onSelectMonitor,
  onSelectProject,
  onReorder,
  projectMenuItems,
  backgroundMenuItems,
}: Props) {
  const { t } = useLocale();
  const [order, setOrder] = useState<string[]>(() => projects.map((p) => p.id));
  const runningCount = projects.filter((p) => statuses[p.id]?.running).length;
  const [query, setQuery] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);
  const draggingRef = useRef(false);
  const orderRef = useRef(order);
  orderRef.current = order;

  useEffect(() => {
    if (draggingRef.current) return;
    const ids = projects.map((p) => p.id);
    setOrder((prev) => (prev.join("|") === ids.join("|") ? prev : ids));
  }, [projects]);

  const byId = new Map(projects.map((p) => [p.id, p] as const));

  const q = query.trim().toLowerCase();
  const filtered = q
    ? order.filter((id) => {
        const p = byId.get(id);
        return (
          !!p &&
          (p.name.toLowerCase().includes(q) ||
            (p.framework ?? p.kind).toLowerCase().includes(q))
        );
      })
    : order;

  const pinnedIds = order.filter((id) => byId.get(id)?.pinned);
  const restIds = order.filter((id) => !byId.get(id)?.pinned);

  const plainRow = (id: string) => {
    const p = byId.get(id);
    if (!p) return null;
    return (
      <ContextMenu key={id} items={projectMenuItems(p)}>
        <Button size="sm" variant="ghost" className={`row ${id === selectedId ? "row-selected" : ""}`} aria-label={p.name} onPress={() => onSelectProject(id)} aria-current={id === selectedId ? "page" : undefined}>
        <span className="grip-spacer" />
        <RowInner project={p} running={!!statuses[id]?.running} />
        </Button>
      </ContextMenu>
    );
  };

  const handleDragStart = (id: string) => {
    draggingRef.current = true;
    setDragId(id);
    document.body.classList.add("dragging-row");
  };
  const handleDragEnd = () => {
    draggingRef.current = false;
    setDragId(null);
    document.body.classList.remove("dragging-row");
    onReorder(orderRef.current);
  };

  const moveProject = (id: string, delta: number) => {
    const index = restIds.indexOf(id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= restIds.length) return;
    const next = [...restIds];
    next.splice(index, 1);
    next.splice(target, 0, id);
    const ids = [...pinnedIds, ...next];
    setOrder(ids);
    onReorder(ids);
  };

  if (collapsed) {
    return (
      <ContextMenu items={backgroundMenuItems}>
      <aside id="project-sidebar" className="sidebar sidebar-rail">
        <Hint text={t("Dashboard")}><Button variant="ghost" size="sm" aria-label={t("Dashboard")} isIconOnly
          className={`rail-item ${selectedId === null && topView === "dashboard" ? "rail-selected" : ""}`}
          aria-current={selectedId === null && topView === "dashboard" ? "page" : undefined}
          onPress={onSelectDashboard}
        >
          <LayoutDashboard size={18} />
        </Button></Hint>
        <Hint text={t("Monitor")}><Button variant="ghost" size="sm" aria-label={t("Monitor")} isIconOnly
          className={`rail-item ${selectedId === null && topView === "monitor" ? "rail-selected" : ""}`}
          aria-current={selectedId === null && topView === "monitor" ? "page" : undefined}
          onPress={onSelectMonitor}
        >
          <Activity size={18} />
          {runningCount > 0 && <span className="rail-dot" />}
        </Button></Hint>
        <div className="rail-list">
          {order.map((id) => {
            const p = byId.get(id);
            if (!p) return null;
            return (
              <Hint key={id} text={p.name}>
              <ContextMenu items={projectMenuItems(p)}><Button variant="ghost" size="sm" isIconOnly aria-label={p.name}
                className={`rail-item ${id === selectedId ? "rail-selected" : ""}`}
                onPress={() => onSelectProject(id)}
              >
                <ProjectIcon project={p} size={18} />
                {statuses[id]?.running && <span className="rail-dot" />}
              </Button>
              </ContextMenu>
              </Hint>
            );
          })}
        </div>
      </aside>
      </ContextMenu>
    );
  }

  return (
    <ContextMenu items={backgroundMenuItems}>
    <aside id="project-sidebar" className="sidebar">
      <Button size="sm" variant="ghost"
        className={`row row-nav ${selectedId === null && topView === "dashboard" ? "row-selected" : ""}`}
        aria-current={selectedId === null && topView === "dashboard" ? "page" : undefined}
        onPress={onSelectDashboard}
      >
        <LayoutDashboard size={14} />
        <span className="row-name">{t("Dashboard")}</span>
      </Button>
      <Button size="sm" variant="ghost"
        className={`row row-nav ${selectedId === null && topView === "monitor" ? "row-selected" : ""}`}
        aria-label={t("Monitor")}
        aria-current={selectedId === null && topView === "monitor" ? "page" : undefined}
        onPress={onSelectMonitor}
      >
        <Activity size={14} />
        <span className="row-name">{t("Monitor")}</span>
        {runningCount > 0 && <span className="counter">{runningCount}</span>}
      </Button>

      {projects.length === 0 ? (
        <Empty className="sidebar-empty"><EmptyDescription>{t("Drop a folder anywhere, or choose Projects → Add folder.")}</EmptyDescription></Empty>
      ) : (
        <div className="sidebar-list">
          {projects.length > 6 && (
            <div className="sidebar-search-field"><ProjectSearch value={query} onChange={setQuery} /></div>
          )}
          {query ? (
            <>
              <div className="group-label">
                {t("Results")} <span className="counter">{filtered.length}</span>
              </div>
              {filtered.length === 0 ? (
                <Empty className="sidebar-empty"><EmptyDescription>{t("No matches.")}</EmptyDescription></Empty>
              ) : (
                filtered.map((id) => plainRow(id))
              )}
            </>
          ) : (
            <>
              {pinnedIds.length > 0 && (
                <>
                  <div className="group-label">
                    <Pin size={11} /> {t("Pinned")} <span className="counter">{pinnedIds.length}</span>
                  </div>
                  {pinnedIds.map((id) => plainRow(id))}
                </>
              )}
              <div className="group-label">
                {t("Projects")} <span className="counter">{restIds.length}</span>
              </div>
              <Reorder.Group
                axis="y"
                values={restIds}
                onReorder={(newRest) => setOrder([...pinnedIds, ...newRest])}
                as="div"
              >
                {restIds.map((id) => {
                  const p = byId.get(id);
                  if (!p) return null;
                  return (
                    <ProjectRow
                      key={id}
                      project={p}
                      running={!!statuses[id]?.running}
                      selected={id === selectedId}
                      dragging={dragId === id}
                      onSelect={onSelectProject}
                      onDragStart={() => handleDragStart(id)}
                      onDragEnd={handleDragEnd}
                      menuItems={projectMenuItems(p)}
                      onMove={(delta) => moveProject(id, delta)}
                    />
                  );
                })}
              </Reorder.Group>
            </>
          )}
        </div>
      )}

    </aside>
    </ContextMenu>
  );
}
