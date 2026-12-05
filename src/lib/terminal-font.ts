const nerdVariants = new Map([
  ["fira code", '"FiraCode Nerd Font Mono"'],
  ["jetbrains mono", '"JetBrainsMono Nerd Font Mono"'],
]);

export function terminalFontStack(fontFamily: string): string {
  const preferred = fontFamily.trim() || "monospace";
  const primary = preferred.split(",", 1)[0].trim().replace(/^['"]|['"]$/g, "").toLowerCase();
  const variant = nerdVariants.get(primary);

  const families = [preferred, '"Symbols Nerd Font Mono"', ...nerdVariants.values(), '"0xProto Nerd Font Mono"'];
  if (variant) families.unshift(variant);
  return [...new Set(families)].join(", ");
}
