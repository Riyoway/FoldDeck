import type { ReactNode } from "react";
import type { IconProps } from "./animated-icon";

function SystemIcon({ size = 16, className, children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <span className={className ? `folddeck-icon system-icon ${className}` : "folddeck-icon system-icon"} aria-hidden={props["aria-label"] ? undefined : true} {...props}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

export function Minus(props: IconProps) {
  return <SystemIcon {...props}><path d="M5 12h14" /></SystemIcon>;
}

export function Square(props: IconProps) {
  return <SystemIcon {...props}><rect x="4" y="4" width="16" height="16" rx="1" /></SystemIcon>;
}

export function Trash2(props: IconProps) {
  return (
    <SystemIcon {...props}>
      <path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m5 4v6m4-6v6" />
    </SystemIcon>
  );
}
