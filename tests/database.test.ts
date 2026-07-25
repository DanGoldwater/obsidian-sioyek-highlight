import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import initSqlJs from "sql.js";
import { describe, expect, it } from "vitest";
import { defaultSioyekDatabasePath, readSioyekHighlights } from "../src/sioyek/database";

const wasmPath = path.resolve("node_modules/sql.js/dist/sql-wasm.wasm");

describe("Sioyek database adapter", () => {
  it("reads the supported upstream highlight schema including stable UUID and comment", async () => {
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const db = new SQL.Database();
    db.run(`CREATE TABLE highlights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_path TEXT, desc TEXT, text_annot TEXT, type char,
      creation_time timestamp, modification_time timestamp, uuid TEXT,
      begin_x real, begin_y real, end_x real, end_y real
    )`);
    db.run("INSERT INTO highlights (document_path, desc, text_annot, type, creation_time, modification_time, uuid, begin_x, begin_y, end_x, end_y) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [
      "/vault/Papers/Book.pdf", "quoted text", "my comment", "a",
      "2026-01-01", "2026-01-02", "uuid-1", 12.5, 42, 30, 50,
    ]);
    const target = path.join("/tmp", `sioyek-test-${process.pid}.db`);
    await writeFile(target, db.export());
    db.close();

    const rows = await readSioyekHighlights(target, wasmPath);

    expect(rows).toEqual([expect.objectContaining({
      documentPath: "/vault/Papers/Book.pdf",
      text: "quoted text",
      comment: "my comment",
      id: "uuid-1",
      beginY: 42,
    })]);
  });

  it("supports the stable Sioyek 2 schema using its row ID as identity", async () => {
    const SQL = await initSqlJs({ locateFile: () => wasmPath });
    const db = new SQL.Database();
    db.run(`CREATE TABLE highlights (
      id INTEGER PRIMARY KEY AUTOINCREMENT, document_path TEXT, desc TEXT, type char,
      begin_x real, begin_y real, end_x real, end_y real
    )`);
    db.run("INSERT INTO highlights VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
      42, "/vault/Book.pdf", "legacy text", "b", 1, 2, 3, 4,
    ]);
    const target = path.join("/tmp", `sioyek-v2-${process.pid}.db`);
    await writeFile(target, db.export());
    db.close();

    expect(await readSioyekHighlights(target, wasmPath)).toEqual([
      expect.objectContaining({ id: "legacy:42", text: "legacy text", comment: undefined }),
    ]);
  });

  it("uses upstream Linux and macOS data locations", () => {
    expect(defaultSioyekDatabasePath("linux", "/home/me", "/data")).toBe("/data/sioyek/shared.db");
    expect(defaultSioyekDatabasePath("darwin", "/Users/me")).toBe(
      "/Users/me/Library/Application Support/sioyek/shared.db",
    );
  });

  it("rejects an unreadable schema rather than treating it as no highlights", async () => {
    const target = path.join("/tmp", `not-sioyek-${process.pid}.db`);
    await writeFile(target, await readFile(wasmPath));
    await expect(readSioyekHighlights(target, wasmPath)).rejects.toThrow();
  });
});
