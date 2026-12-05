import { useLocale } from "@/i18n";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { usePanelRef } from "react-resizable-panels";
import { getSetting, setSetting } from "@/settings";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./ui/resizable";

export function WorkspacePanels({ collapsed, sidebar, children }: { collapsed: boolean; sidebar: ReactNode; children: ReactNode }) {
  const { t } = useLocale();
  const width = useRef(getSetting("sidebarWidth"));
  const group = useRef<HTMLDivElement>(null);
  const sidebarPanel = usePanelRef();
  const railWidth = 56;
  const expandedWidth = Math.min(480, Math.max(210, width.current));

  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => sidebarPanel.current?.resize(collapsed ? railWidth : expandedWidth));
    return () => cancelAnimationFrame(frame);
  }, [collapsed, expandedWidth, sidebarPanel]);

  return (
    <ResizablePanelGroup
      className="body"
      elementRef={group}
      onLayoutChanged={(layout, meta) => {
        if (!meta.isUserInteraction || collapsed || !group.current) return;
        const pixels = Math.round((group.current.clientWidth - 1) * layout.sidebar / 100);
        width.current = pixels;
        setSetting("sidebarWidth", pixels);
      }}
    >
      <ResizablePanel
        id="sidebar"
        panelRef={sidebarPanel}
        groupResizeBehavior="preserve-pixel-size"
        defaultSize={collapsed ? railWidth : expandedWidth}
        minSize={collapsed ? railWidth : 210}
        maxSize={collapsed ? railWidth : 480}
      >
        {sidebar}
      </ResizablePanel>
      <ResizableHandle aria-label={t("Resize sidebar")} disabled={collapsed} className={collapsed ? "hidden" : ""} />
      <ResizablePanel id="workspace" minSize={360}>{children}</ResizablePanel>
    </ResizablePanelGroup>
  );
}

export function ProjectPanes({ header, tabs, children }: { header: ReactNode; tabs: ReactNode; children: ReactNode }) {
  const { t } = useLocale();
  const [savedHeight, setSavedHeight] = useState(() => getSetting("detailHeaderHeight"));
  const [tabHeight, setTabHeight] = useState(35);
  const [maxHeight, setMaxHeight] = useState(Math.floor(window.innerHeight * 0.6));
  const root = useRef<HTMLDivElement>(null);
  const headerElement = useRef<HTMLDivElement>(null);
  const tabElement = useRef<HTMLDivElement>(null);
  const headerPanel = usePanelRef();

  useLayoutEffect(() => {
    const container = root.current;
    const heading = headerElement.current;
    const tabList = tabElement.current;
    if (!container || !heading || !tabList) return;
    const measure = () => {
      const tabPixels = tabList.offsetHeight;
      const limit = Math.max(48, Math.min(Math.floor(window.innerHeight * 0.6), container.clientHeight - tabPixels - 64));
      setTabHeight(tabPixels);
      setMaxHeight(limit);
      const height = Math.max(48, Math.min(limit, savedHeight || heading.offsetHeight)) + tabPixels;
      if (Math.abs((headerPanel.current?.getSize().inPixels ?? 0) - height) > 1) headerPanel.current?.resize(height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(heading);
    observer.observe(tabList);
    return () => observer.disconnect();
  }, [headerPanel, savedHeight]);

  return (
    <div ref={root} className="project-panes">
      <ResizablePanelGroup
        orientation="vertical"
        onLayoutChanged={(layout, meta) => {
          if (!meta.isUserInteraction || !root.current) return;
          const pixels = (root.current.clientHeight - 1) * layout["project-header"] / 100;
          const value = Math.max(48, Math.round(pixels - tabHeight));
          setSavedHeight(value);
          setSetting("detailHeaderHeight", value);
        }}
      >
        <ResizablePanel
          id="project-header"
          groupResizeBehavior="preserve-pixel-size"
          defaultSize={(savedHeight || 160) + tabHeight}
          minSize={48 + tabHeight}
          maxSize={maxHeight + tabHeight}
          panelRef={headerPanel}
        >
          <div className="project-header-pane">
            <div className="project-header-scroll"><div ref={headerElement}>{header}</div></div>
            <div ref={tabElement}>{tabs}</div>
          </div>
        </ResizablePanel>
        <ResizableHandle aria-label={t("Resize project header")} />
        <ResizablePanel id="project-content">{children}</ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
