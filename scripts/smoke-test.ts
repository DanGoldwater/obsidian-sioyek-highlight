import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import initSqlJs from "sql.js";
import { discoverPdfs, type DiscoveryVault, type VaultFile } from "../src/core/discovery";
import { syncHighlightsToVault } from "../src/core/sync";
import { readSioyekHighlights } from "../src/sioyek/database";

const root = path.resolve("smoke-vault");
const papers = path.join(root, "Papers");
const attachments = path.join(root, "Attachments");
const pluginDir = path.join(root, ".obsidian", "plugins", "sioyek-highlights");
const wasm = path.resolve("node_modules/sql.js/dist/sql-wasm.wasm");
const dbPath = path.join(root, "sioyek-shared.db");
const localDbPath = path.join(root, "sioyek-local.db");
const legacyDbPath = path.join(root, "sioyek-legacy.db");
const adoptedOriginal = await readFile(path.join(papers, "Adopted.md"), "utf8");

await mkdir(attachments, { recursive: true });
await mkdir(pluginDir, { recursive: true });
for (const generated of [
  "Root.pdf",
  "Papers/Created.pdf",
  "Papers/Created.md",
  "Papers/Adopted Ünicode.pdf",
  "Papers/Adopted Ünicode.md",
  "Attachments/Ignored.pdf",
  "Attachments/Ignored.md",
  "sioyek-shared.db",
  "sioyek-local.db",
  "sioyek-legacy.db",
]) {
  await rm(path.join(root, generated), { force: true });
}
await writeFile(path.join(papers, "Adopted Ünicode.md"), adoptedOriginal);

await Promise.all([
  makePdf(path.join(root, "Root.pdf")),
  makePdf(path.join(papers, "Created.pdf")),
  makePdf(path.join(papers, "Adopted Ünicode.pdf")),
  makePdf(path.join(attachments, "Ignored.pdf")),
]);
await makeDatabase(dbPath, localDbPath, path.join(papers, "Adopted Ünicode.pdf"));

await copyFile("main.js", path.join(pluginDir, "main.js"));
await copyFile("manifest.json", path.join(pluginDir, "manifest.json"));
await copyFile("sql-wasm.wasm", path.join(pluginDir, "sql-wasm.wasm"));
await copyFile("pdf.worker.mjs", path.join(pluginDir, "pdf.worker.mjs"));

const vault = new DiskVault(root);
await discoverPdfs(vault, ["Attachments/"]);
const rows = await readSioyekHighlights(dbPath, wasm);
const problems: unknown[] = [];
await syncHighlightsToVault(vault, root, rows, ["Attachments"], (problem) => problems.push(problem));
if (problems.length) throw new Error(`Smoke sync problems: ${JSON.stringify(problems)}`);
const once = await readFile(path.join(papers, "Adopted Ünicode.md"), "utf8");
await syncHighlightsToVault(vault, root, rows, ["Attachments"], (problem) => problems.push(problem));
const twice = await readFile(path.join(papers, "Adopted Ünicode.md"), "utf8");

assert(!vault.exists("Root.md"), "root PDF was incorrectly adopted");
assert(!vault.exists("Attachments/Ignored.md"), "excluded PDF was incorrectly adopted");
assert(vault.exists("Papers/Created.md"), "eligible PDF note was not created");
assert(once.startsWith(adoptedOriginal), "handwritten note content changed");
assert(once.indexOf("First page") < once.indexOf("Second page"), "highlights are not in document order");
assert(once.includes("**Comment:** smoke comment"), "comment was not imported");
assert(once.includes("id=smoke-uuid-1"), "stable highlight identity is absent");
assert(once.includes("path=Papers%2FAdopted+%C3%9Cnicode.pdf"), "vault-relative source link is absent");
assert(!once.includes(root), "an absolute vault path was persisted in the note");
assert(once.includes("Page 1") && once.includes("Page 2"), "PDF page numbers were not calculated");
assert(once === twice, "second synchronization changed an unchanged note");

await updateDatabase(dbPath);
const updatedRows = await readSioyekHighlights(dbPath, wasm);
await syncHighlightsToVault(vault, root, updatedRows, ["Attachments"], (problem) => problems.push(problem));
const updated = await readFile(path.join(papers, "Adopted Ünicode.md"), "utf8");
assert(updated.includes("**Comment:** edited smoke comment"), "edited comment was not reconciled");
assert(!updated.includes("Second page"), "deleted highlight was not removed");
assert(updated.startsWith(adoptedOriginal), "source updates changed handwritten content");

await makeLegacyDatabase(legacyDbPath, path.join(papers, "Adopted Ünicode.pdf"));
await syncHighlightsToVault(
  vault,
  root,
  await readSioyekHighlights(legacyDbPath, wasm),
  ["Attachments"],
  (problem) => problems.push(problem),
);
const legacy = await readFile(path.join(papers, "Adopted Ünicode.md"), "utf8");
assert(
  legacy.includes("legacy checksum highlight"),
  "legacy Sioyek checksum highlight was not synchronized",
);

const validDatabase = await readFile(dbPath);
await writeFile(dbPath, "not a sqlite database");
await expectFailure(() => readSioyekHighlights(dbPath, wasm), "corrupt Sioyek data was accepted");
assert(
  (await readFile(path.join(papers, "Adopted Ünicode.md"), "utf8")) === legacy,
  "a source read failure erased the last imported snapshot",
);
await writeFile(dbPath, validDatabase);
await rm(localDbPath, { force: true });
await rm(legacyDbPath, { force: true });
console.log("Smoke test passed:", path.relative(process.cwd(), root));

async function makePdf(target: string): Promise<void> {
  const pdf = await PDFDocument.create();
  pdf.addPage([400, 500]);
  pdf.addPage([400, 500]);
  await writeFile(target, await pdf.save());
}

async function makeDatabase(target: string, localTarget: string, pdfPath: string): Promise<void> {
  const SQL = await initSqlJs({ locateFile: () => wasm });
  const checksum = createHash("md5").update(await readFile(pdfPath)).digest("hex");
  const db = new SQL.Database();
  db.run(`CREATE TABLE highlights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    document_path TEXT, desc TEXT, text_annot TEXT, type char,
    creation_time timestamp, modification_time timestamp, uuid TEXT,
    begin_x real, begin_y real, end_x real, end_y real
  )`);
  db.run("INSERT INTO highlights (document_path, desc, text_annot, type, creation_time, modification_time, uuid, begin_x, begin_y, end_x, end_y) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [
    checksum, "Second page", null, "a", "2026", "2026", "smoke-uuid-2", 20, 650, 80, 670,
  ]);
  db.run("INSERT INTO highlights (document_path, desc, text_annot, type, creation_time, modification_time, uuid, begin_x, begin_y, end_x, end_y) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", [
    checksum, "First page", "smoke comment", "a", "2026", "2026", "smoke-uuid-1", 10, 100, 70, 120,
  ]);
  await writeFile(target, db.export());
  db.close();

  const local = new SQL.Database();
  local.run("CREATE TABLE document_hash (path TEXT, hash TEXT)");
  local.run("INSERT INTO document_hash VALUES (?, ?)", [pdfPath, checksum]);
  await writeFile(localTarget, local.export());
  local.close();
}

async function makeLegacyDatabase(target: string, pdfPath: string): Promise<void> {
  const SQL = await initSqlJs({ locateFile: () => wasm });
  const checksum = createHash("md5").update(await readFile(pdfPath)).digest("hex");
  const db = new SQL.Database();
  db.run(`CREATE TABLE highlights (
    id INTEGER PRIMARY KEY AUTOINCREMENT, document_path TEXT, desc TEXT, type char,
    begin_x real, begin_y real, end_x real, end_y real
  )`);
  db.run("INSERT INTO highlights VALUES (?, ?, ?, ?, ?, ?, ?, ?)", [
    1, checksum, "legacy checksum highlight", "a", 10, 100, 70, 120,
  ]);
  await writeFile(target, db.export());
  db.close();
}

async function updateDatabase(target: string): Promise<void> {
  // Ensure the filesystem freshness key changes even on coarse timestamp filesystems.
  await new Promise((resolve) => setTimeout(resolve, 10));
  const SQL = await initSqlJs({ locateFile: () => wasm });
  const db = new SQL.Database(await readFile(target));
  db.run("UPDATE highlights SET text_annot = ? WHERE uuid = ?", [
    "edited smoke comment",
    "smoke-uuid-1",
  ]);
  db.run("DELETE FROM highlights WHERE uuid = ?", ["smoke-uuid-2"]);
  await writeFile(target, db.export());
  db.close();
}

class DiskVault implements DiscoveryVault {
  constructor(private readonly base: string) {}

  getFiles(): VaultFile[] {
    const glob = new Bun.Glob("**/*");
    return [...glob.scanSync({ cwd: this.base, onlyFiles: true, dot: false })].map(toFile);
  }

  getAbstractFileByPath(filePath: string): VaultFile | null {
    return this.exists(filePath) ? toFile(filePath) : null;
  }

  async read(file: VaultFile): Promise<string> {
    return readFile(path.join(this.base, file.path), "utf8");
  }

  async create(filePath: string, content: string): Promise<void> {
    await writeFile(path.join(this.base, filePath), content);
  }

  async modify(file: VaultFile, content: string): Promise<void> {
    await writeFile(path.join(this.base, file.path), content);
  }

  exists(filePath: string): boolean {
    return Bun.file(path.join(this.base, filePath)).size > 0;
  }
}

function toFile(filePath: string): VaultFile {
  const normalized = filePath.replaceAll("\\", "/");
  const name = normalized.split("/").at(-1)!;
  const dot = name.lastIndexOf(".");
  return {
    path: normalized,
    extension: dot < 0 ? "" : name.slice(dot + 1),
    basename: dot < 0 ? name : name.slice(0, dot),
    parent: { path: normalized.includes("/") ? normalized.slice(0, normalized.lastIndexOf("/")) : "" },
  };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function expectFailure(action: () => Promise<unknown>, message: string): Promise<void> {
  try {
    await action();
  } catch {
    return;
  }
  throw new Error(message);
}
