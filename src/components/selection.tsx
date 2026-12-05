import { ListBox, Select, ToggleButton, ToggleButtonGroup } from "@heroui/react";
import type { ReactNode } from "react";
import { useLocale } from "@/i18n";
import { cn } from "@/lib/utils";
import { Check, ChevronDown } from "./icons";

type Option<T extends string> = readonly [value: T, label: string, content?: ReactNode];

interface SelectionProps<T extends string> {
  label: string;
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  className?: string;
}

export function Segments<T extends string>({ label, value, options, onChange, className }: SelectionProps<T>) {
  const { t } = useLocale();
  return (
    <ToggleButtonGroup
      aria-label={label}
      size="sm"
      isDetached
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[value]}
      onSelectionChange={(keys) => {
        const option = options.find(([key]) => keys.has(key));
        if (option) onChange(option[0]);
      }}
      className={cn("segments", className)}
    >
      {options.map(([key, label, content]) => (
        <ToggleButton id={key} key={key} variant="ghost" aria-label={t(label)} isIconOnly={content != null}>
          {content ?? t(label)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

export function ChoiceSelect<T extends string>({ label, value, options, onChange, className, leading, isDisabled }: SelectionProps<T> & { leading?: ReactNode; isDisabled?: boolean }) {
  const { t } = useLocale();
  return (
    <Select
      aria-label={label}
      className={className}
      isDisabled={isDisabled}
      value={value}
      onChange={(key) => {
        const option = options.find(([id]) => id === key);
        if (option) onChange(option[0]);
      }}
    >
      <Select.Trigger>
        {leading}
        <Select.Value />
        <Select.Indicator><ChevronDown size={14} /></Select.Indicator>
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map(([key, label, content]) => (
            <ListBox.Item key={key} id={key} textValue={t(label)}>
              {content ?? t(label)}
              <ListBox.ItemIndicator><Check size={14} /></ListBox.ItemIndicator>
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
