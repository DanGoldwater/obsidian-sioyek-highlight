import { readFile } from "node:fs/promises";
import { homedir, platform } from "node:os";
import path from "node:path";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";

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
  wasmPath: string,
): Promise<SioyekRow[]> {
  const bytes = await readFile(databasePath);
  const SQL = await (sqlPromise ??= initSqlJs({ locateFile: () => wasmPath }));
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
    if (!result) return [];
    return result.values.map((row) => ({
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
  } finally {
    db?.close();
  }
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
