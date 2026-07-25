export interface VaultFile {
  path: string;
  extension: string;
  basename: string;
  parent?: { path: string } | null;
}

export interface DiscoveryVault {
  getFiles(): VaultFile[];
  getAbstractFileByPath(path: string): unknown;
  read(file: VaultFile): Promise<string>;
  create(path: string, content: string): Promise<unknown>;
  modify(file: VaultFile, content: string): Promise<void>;
}

import { adoptNote } from "./note";

export function normalizeExcludedFolder(path: string): string {
  return path.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
}

export function isEligiblePdf(file: VaultFile, excludedFolders: string[]): boolean {
  if (file.extension.toLowerCase() !== "pdf" || !file.parent?.path) return false;
  const folder = normalizeExcludedFolder(file.parent.path);
  if (!folder) return false;

  return !excludedFolders
    .map(normalizeExcludedFolder)
    .filter(Boolean)
    .some((excluded) => folder === excluded || folder.startsWith(`${excluded}/`));
}

export function notePathFor(file: VaultFile): string {
  return `${file.parent!.path}/${file.basename}.md`;
}

export async function discoverPdfs(
  vault: DiscoveryVault,
  excludedFolders: string[],
  onProblem: (path: string, error: unknown) => void = () => {},
  ignoredPdfPaths: ReadonlySet<string> = new Set(),
): Promise<void> {
  for (const pdf of vault
    .getFiles()
    .filter((file) => isEligiblePdf(file, excludedFolders) && !ignoredPdfPaths.has(file.path))) {
    try {
      const notePath = notePathFor(pdf);
      const existing = vault.getAbstractFileByPath(notePath) as VaultFile | null;
      if (!existing) {
        await vault.create(notePath, adoptNote("", pdf.path));
        continue;
      }

      const before = await vault.read(existing);
      const after = adoptNote(before, pdf.path);
      if (after !== before) await vault.modify(existing, after);
    } catch (error) {
      onProblem(pdf.path, error);
    }
  }
}
