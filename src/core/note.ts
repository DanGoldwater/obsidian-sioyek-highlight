export const START_MARKER = "<!-- sioyek-highlights:start -->";
export const END_MARKER = "<!-- sioyek-highlights:end -->";

export class ManagedSectionError extends Error {}

export interface ImportedHighlight {
  id: string;
  text: string;
  comment?: string;
  page: number;
  pageX?: number;
  pageY?: number;
  beginX: number;
  beginY: number;
  endX: number;
  endY: number;
}

export function initialManagedSection(sourcePath = ""): string {
  const source = sourcePath
    ? `\n<!-- sioyek-pdf:path=${encodeURIComponent(sourcePath)} -->`
    : "";
  return `${START_MARKER}${source}\n## Sioyek highlights\n\n_No highlights yet._\n${END_MARKER}`;
}

export function adoptNote(content: string, sourcePath = ""): string {
  const starts = count(content, START_MARKER);
  const ends = count(content, END_MARKER);
  if (starts === 1 && ends === 1 && content.indexOf(START_MARKER) < content.indexOf(END_MARKER)) {
    return content;
  }
  if (starts !== 0 || ends !== 0) {
    throw new ManagedSectionError("managed-section markers are missing or ambiguous");
  }

  const separator = content.length === 0 || content.endsWith("\n") ? "" : "\n";
  return `${content}${separator}\n${initialManagedSection(sourcePath)}\n`;
}

export function updateManagedSection(
  content: string,
  highlights: ImportedHighlight[],
  sourcePath: string,
): string {
  const adopted = adoptNote(content);
  const start = adopted.indexOf(START_MARKER);
  const end = adopted.indexOf(END_MARKER);
  const sorted = [...highlights].sort(
    (a, b) =>
      a.beginY - b.beginY ||
      a.beginX - b.beginX ||
      a.endY - b.endY ||
      a.endX - b.endX ||
      a.id.localeCompare(b.id),
  );
  const body = renderManagedSection(sorted, sourcePath);
  return `${adopted.slice(0, start)}${body}${adopted.slice(end + END_MARKER.length)}`;
}

function renderManagedSection(highlights: ImportedHighlight[], sourcePath: string): string {
  const entries = highlights.map((highlight) => {
    const query = new URLSearchParams({
      path: sourcePath,
      page: String(highlight.page),
      x: String(highlight.pageX ?? highlight.beginX),
      y: String(highlight.pageY ?? highlight.beginY),
      id: highlight.id,
    });
    const lines = [
      `<!-- sioyek-highlight:id=${escapeComment(highlight.id)} -->`,
      `> ${highlight.text.replaceAll("\n", "\n> ")}`,
    ];
    if (highlight.comment) lines.push(`>\n> **Comment:** ${highlight.comment.replaceAll("\n", "\n> ")}`);
    lines.push(`>\n> Page ${highlight.page} · [Open in Sioyek](obsidian://sioyek-highlight?${query})`);
    return lines.join("\n");
  });

  return [
    START_MARKER,
    `<!-- sioyek-pdf:path=${encodeURIComponent(sourcePath)} -->`,
    "<!-- sioyek-source:present -->",
    "## Sioyek highlights",
    "",
    entries.length ? entries.join("\n\n") : "_No highlights yet._",
    END_MARKER,
  ].join("\n");
}

export function markSourceMissing(content: string): string {
  const adopted = adoptNote(content);
  const start = adopted.indexOf(START_MARKER);
  const end = adopted.indexOf(END_MARKER);
  const managed = adopted.slice(start, end + END_MARKER.length);
  const marked = managed.includes("<!-- sioyek-source:present -->")
    ? managed.replace("<!-- sioyek-source:present -->", "<!-- sioyek-source:missing -->")
    : managed.replace(START_MARKER, `${START_MARKER}\n<!-- sioyek-source:missing -->`);
  return `${adopted.slice(0, start)}${marked}${adopted.slice(end + END_MARKER.length)}`;
}

function count(content: string, value: string): number {
  return content.split(value).length - 1;
}

function escapeComment(value: string): string {
  return value.replaceAll("--", "—");
}
