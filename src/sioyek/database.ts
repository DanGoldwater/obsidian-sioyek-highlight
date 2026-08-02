import { readFile, stat } from "node:fs/promises";
import { homedir, platform } from "node:os";
import path from "node:path";
// Use sql.js's asm build rather than its WebAssembly build.  Community-plugin
// installers are allowed to install only main.js and manifest.json; depending
// on a separate sql-wasm.wasm file made plugin activation fail immediately
// when that optional asset was not copied alongside the bundle.
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js/dist/sql-asm.js";

export interface SioyekRow {
  documentPath: string;
  text: string;
  comment?: string;
  type: string;
  beginX: number;
  beginY: number;
  endX: number;
  endY: number;
  id: string;
  createdAt?: string;
  modifiedAt?: string;
}

let sqlPromise: Promise<SqlJsStatic> | undefined;
const databaseCache = new Map<string, { key: string; rows: SioyekRow[] }>();

export function defaultSioyekDatabasePath(
  os = platform(),
  home = homedir(),
  xdgDataHome = process.env.XDG_DATA_HOME,
): string {
  if (os === "darwin") return path.join(home, "Library", "Application Support", "sioyek", "shared.db");
  return path.join(xdgDataHome || path.join(home, ".local", "share"), "sioyek", "shared.db");
}

export async function readSioyekHighlights(
  databasePath: string,
): Promise<SioyekRow[]> {
  const before = await stableStat(databasePath);
  const key = `${before.size}:${before.mtimeMs}`;
  const cached = databaseCache.get(databasePath);
  if (cached?.key === key) return cached.rows;
  const bytes = await readFile(databasePath);
  const after = await stat(databasePath);
  if (after.size !== before.size || after.mtimeMs !== before.mtimeMs) {
    throw new Error("Sioyek database changed while it was being read; retrying on the next sync");
  }
  // This build is entirely JavaScript, so initialization does not fetch or
  // read a companion file from the installed plugin directory.
  const SQL = await (sqlPromise ??= initSqlJs());
  let db: Database | undefined;
  try {
    db = new SQL.Database(bytes);
    const columns = assertReadable(db);
    const currentSchema = columns.includes("uuid");
    const result = db.exec(currentSchema
      ? `SELECT document_path, desc, text_annot, type, begin_x, begin_y, end_x, end_y,
                uuid, creation_time, modification_time
           FROM highlights`
      : `SELECT document_path, desc, NULL, type, begin_x, begin_y, end_x, end_y,
                'legacy:' || id, NULL, NULL
           FROM highlights`)[0];
    if (!result) {
      databaseCache.set(databasePath, { key, rows: [] });
      return [];
    }
    const rows = result.values.map((row) => ({
      documentPath: String(row[0]),
      text: String(row[1] ?? ""),
      comment: row[2] == null || row[2] === "" ? undefined : String(row[2]),
      type: String(row[3] ?? ""),
      beginX: Number(row[4]),
      beginY: Number(row[5]),
      endX: Number(row[6]),
      endY: Number(row[7]),
      id: String(row[8]),
      createdAt: row[9] == null ? undefined : String(row[9]),
      modifiedAt: row[10] == null ? undefined : String(row[10]),
    }));
    databaseCache.set(databasePath, { key, rows });
    return rows;
  } finally {
    db?.close();
  }
}

async function stableStat(databasePath: string): Promise<{ size: number; mtimeMs: number }> {
  const first = await stat(databasePath);
  await new Promise((resolve) => setTimeout(resolve, 75));
  const second = await stat(databasePath);
  if (first.size !== second.size || first.mtimeMs !== second.mtimeMs) {
    throw new Error("Sioyek database is being updated; retrying on the next sync");
  }
  return second;
}

function assertReadable(db: Database): string[] {
  const integrity = db.exec("PRAGMA integrity_check")[0]?.values[0]?.[0];
  if (integrity !== "ok") throw new Error(`Sioyek database integrity check failed: ${integrity}`);
  const columns = db.exec("PRAGMA table_info(highlights)")[0]?.values.map((row) => String(row[1])) ?? [];
  const baseRequired = ["id", "document_path", "desc", "type", "begin_x", "begin_y", "end_x", "end_y"];
  const currentRequired = ["text_annot", "uuid", "creation_time", "modification_time"];
  if (
    !baseRequired.every((column) => columns.includes(column)) ||
    (columns.includes("uuid") && !currentRequired.every((column) => columns.includes(column)))
  ) {
    throw new Error("Sioyek highlights schema is unsupported");
  }
  return columns;
}
