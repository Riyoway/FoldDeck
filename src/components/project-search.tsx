import { Button, InputGroup } from "@heroui/react";
import { Search, X } from "./icons";

export default function ProjectSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <InputGroup className="project-search">
      <InputGroup.Prefix><Search size={14} /></InputGroup.Prefix>
      <InputGroup.Input
        aria-label="Search projects"
        placeholder="Search"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <InputGroup.Suffix>
          <Button isIconOnly size="sm" variant="ghost" aria-label="Clear search" onPress={() => onChange("")}>
            <X size={13} />
          </Button>
        </InputGroup.Suffix>
      )}
    </InputGroup>
  );
}
