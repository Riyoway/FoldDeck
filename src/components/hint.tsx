import { Tooltip } from "@heroui/react";
import type { ReactElement } from "react";

export default function Hint({ text, children }: { text: string; children: ReactElement }) {
  return (
    <Tooltip>
      {children}
      <Tooltip.Content>{text}</Tooltip.Content>
    </Tooltip>
  );
}
