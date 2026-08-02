import path from "node:path";
import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import type { ImportedHighlight } from "./note";
import { updateManagedSection } from "./note";
import { isEligiblePdf, notePathFor, type DiscoveryVault, type VaultFile } from "./discovery";
import { locatePdfPositions } from "./page";
import type { SioyekRow } from "../sioyek/database";

export interface SyncProblem {
  path: string;
  error: unknown;
}

export async function syncHighlightsToVault(
  vault: DiscoveryVault,
  vaultBasePath: string,
  rows: SioyekRow[],
  excludedFolders: string[],
  onProblem: (problem: SyncProblem) => void = () => {},
  ignoredPdfPaths: ReadonlySet<string> = new Set(),
): Promise<void> {
  const rowsByChecksum = new Map<string, SioyekRow[]>();
  for (const row of rows) {
    const key = normalizedChecksum(row.documentPath);
    if (!key) continue;
    rowsByChecksum.set(key, [...(rowsByChecksum.get(key) ?? []), row]);
  }

  const pdfs = vault
    .getFiles()
    .filter((file) => isEligiblePdf(file, excludedFolders) && !ignoredPdfPaths.has(file.path));
  for (const pdf of pdfs) {
    try {
      const absolutePdfPath = path.resolve(vaultBasePath, pdf.path);
      const sourceRows = rowsByChecksum.get(await pdfChecksum(absolutePdfPath)) ?? [];
      const locations = sourceRows.length
        ? await locatePdfPositions(
            absolutePdfPath,
            sourceRows.map((row) => ({ x: row.beginX, y: row.beginY })),
          )
        : [];
      const imported = sourceRows.map(
        (row, index): ImportedHighlight => {
          const location = locations[index]!;
          return {
            id: row.id,
            text: row.text,
            comment: row.comment,
            page: location.page,
            pageX: location.x,
            pageY: location.y,
            beginX: row.beginX,
            beginY: row.beginY,
            endX: row.endX,
            endY: row.endY,
          };
        },
      );
      const note = vault.getAbstractFileByPath(notePathFor(pdf)) as VaultFile | null;
      if (!note) throw new Error(`Missing sibling note for ${pdf.path}`);
      const before = await vault.read(note);
      const after = updateManagedSection(before, imported, pdf.path);
      if (after !== before) await vault.modify(note, after);
    } catch (error) {
      onProblem({ path: pdf.path, error });
    }
  }
}

const checksumCache = new Map<string, { key: string; checksum: string }>();

async function pdfChecksum(pdfPath: string): Promise<string> {
  const before = await stat(pdfPath);
  const key = `${before.size}:${before.mtimeMs}`;
  const cached = checksumCache.get(pdfPath);
  if (cached?.key === key) return cached.checksum;
  const bytes = await readFile(pdfPath);
  const after = await stat(pdfPath);
  if (after.size !== before.size || after.mtimeMs !== before.mtimeMs) {
    throw new Error("PDF changed while its checksum was being read; retrying on the next sync");
  }
  const checksum = createHash("md5").update(bytes).digest("hex");
  checksumCache.set(pdfPath, { key, checksum });
  return checksum;
}

function normalizedChecksum(value: string): string | undefined {
  const checksum = value.toLowerCase();
  return /^[a-f0-9]{32}$/.test(checksum) ? checksum : undefined;
}
