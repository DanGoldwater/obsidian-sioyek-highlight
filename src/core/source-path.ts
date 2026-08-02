import path from "node:path";

/** Resolves a vault-relative note link without permitting vault traversal. */
export function resolveVaultSourcePath(vaultBasePath: string, sourcePath: string): string | undefined {
  if (!sourcePath || path.isAbsolute(sourcePath)) return undefined;
  const resolved = path.resolve(vaultBasePath, sourcePath);
  const relative = path.relative(vaultBasePath, resolved);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    return undefined;
  }
  return resolved;
}
