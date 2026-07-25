import type { DiscoveryVault, VaultFile } from "./discovery";
import { markSourceMissing } from "./note";

export interface LifecycleVault extends DiscoveryVault {
  rename(file: any, newPath: string): Promise<void>;
}

export type MoveSiblingResult =
  | { status: "moved" | "unchanged"; oldNotePath: string; newNotePath: string }
  | { status: "conflict"; oldNotePath: string; newNotePath: string };

export async function moveSiblingNote(
  vault: LifecycleVault,
  oldPdfPath: string,
  newPdfPath: string,
): Promise<MoveSiblingResult> {
  const oldNotePath = siblingNotePath(oldPdfPath);
  const newNotePath = siblingNotePath(newPdfPath);
  if (oldNotePath === newNotePath) return { status: "unchanged", oldNotePath, newNotePath };
  const oldNote = vault.getAbstractFileByPath(oldNotePath) as VaultFile | null;
  if (!oldNote) return { status: "unchanged", oldNotePath, newNotePath };
  if (vault.getAbstractFileByPath(newNotePath)) {
    return { status: "conflict", oldNotePath, newNotePath };
  }
  await vault.rename(oldNote, newNotePath);
  return { status: "moved", oldNotePath, newNotePath };
}

export async function markSiblingSourceMissing(
  vault: DiscoveryVault,
  pdfPath: string,
): Promise<boolean> {
  const note = vault.getAbstractFileByPath(siblingNotePath(pdfPath)) as VaultFile | null;
  if (!note) return false;
  const before = await vault.read(note);
  const after = markSourceMissing(before);
  if (after !== before) await vault.modify(note, after);
  return true;
}

export function siblingNotePath(pdfPath: string): string {
  return pdfPath.replace(/\.pdf$/i, ".md");
}
