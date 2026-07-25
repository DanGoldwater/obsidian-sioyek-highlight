import path from "node:path";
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
  const rowsByPath = new Map<string, SioyekRow[]>();
  for (const row of rows) {
    const key = normalizedAbsolute(row.documentPath);
    rowsByPath.set(key, [...(rowsByPath.get(key) ?? []), row]);
  }

  const pdfs = vault
    .getFiles()
    .filter((file) => isEligiblePdf(file, excludedFolders) && !ignoredPdfPaths.has(file.path));
  for (const pdf of pdfs) {
    try {
      const absolutePdfPath = path.resolve(vaultBasePath, pdf.path);
      const sourceRows = rowsByPath.get(normalizedAbsolute(absolutePdfPath)) ?? [];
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
      const after = updateManagedSection(before, imported, absolutePdfPath);
      if (after !== before) await vault.modify(note, after);
    } catch (error) {
      onProblem({ path: pdf.path, error });
    }
  }
}

function normalizedAbsolute(value: string): string {
  return path.normalize(path.resolve(value));
}
