import { useLocale } from "@/i18n";
import { Button, InputGroup } from "@heroui/react";
import { Search, X } from "./icons";

export default function ProjectSearch({ value, onChange, label = "Search projects", placeholder = "Search" }: {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  placeholder?: string;
}) {
  const { t } = useLocale();
  return (
    <InputGroup className="project-search">
      <InputGroup.Prefix><Search size={14} /></InputGroup.Prefix>
      <InputGroup.Input
        aria-label={t(label)}
        placeholder={t(placeholder)}
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <InputGroup.Suffix>
          <Button isIconOnly size="sm" variant="ghost" aria-label={t("Clear search")} onPress={() => onChange("")}>
            <X size={13} />
          </Button>
        </InputGroup.Suffix>
      )}
    </InputGroup>
  );
}
