export const START_MARKER = "<!-- sioyek-highlights:start -->";
export const END_MARKER = "<!-- sioyek-highlights:end -->";

export function initialManagedSection(): string {
  return `${START_MARKER}\n## Sioyek highlights\n\n_No highlights yet._\n${END_MARKER}`;
}

export function adoptNote(content: string): string {
  if (content.includes(START_MARKER) || content.includes(END_MARKER)) {
    return content;
  }

  const separator = content.length === 0 || content.endsWith("\n") ? "" : "\n";
  return `${content}${separator}\n${initialManagedSection()}\n`;
}
