import { useRef, type ReactElement } from "react";
import {
  ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger,
} from "@/components/ui/context-menu";
import type { ReactNode } from "react";

export type MenuItem =
  | { key: string; divider: true }
  | { key: string; label: string; icon?: ReactNode; disabled?: boolean; danger?: boolean; onClick: () => unknown };

export default function ProjectContextMenu({ items, children }: { items: MenuItem[]; children: ReactElement }) {
  const focusTarget = useRef<HTMLElement | null>(null);

  return (
    <ContextMenu>
      <ContextMenuTrigger
        asChild
        onContextMenu={(event) => {
          const target = event.target instanceof Element ? event.target : event.currentTarget;
          focusTarget.current = target.closest<HTMLElement>('button, a, [tabindex="0"]') ?? event.currentTarget.querySelector<HTMLElement>('button, a, [tabindex="0"]')
            ?? event.currentTarget;
        }}
        onKeyDown={(event) => {
          if (event.defaultPrevented) return;
          if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
          event.preventDefault();
          event.stopPropagation();
          const target = event.target instanceof HTMLElement ? event.target : event.currentTarget;
          const { left, bottom } = target.getBoundingClientRect();
          target.dispatchEvent(new MouseEvent("contextmenu", {
            bubbles: true, cancelable: true, clientX: left, clientY: bottom, button: 2,
          }));
        }}
      >
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent onCloseAutoFocus={(event) => {
        if (!focusTarget.current?.isConnected) return;
        event.preventDefault();
        focusTarget.current.focus({ preventScroll: true });
      }}>
        {items.map((item) => "divider" in item
          ? <ContextMenuSeparator key={item.key} />
          : (
            <ContextMenuItem
              key={item.key}
              disabled={item.disabled}
              variant={item.danger ? "destructive" : "default"}
              onSelect={item.onClick}
            >
              {item.icon}
              {item.label}
            </ContextMenuItem>
          ))}
      </ContextMenuContent>
    </ContextMenu>
  );
}
