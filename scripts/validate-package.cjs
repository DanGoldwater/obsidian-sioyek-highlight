const Module = require("node:module");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");

// Obsidian runs community plugins in Electron's renderer process. sql.js uses
// this flag to choose between filesystem reads and browser fetch(), so the
// package test must expose the same runtime branch as Obsidian itself.
Object.defineProperty(process, "type", { value: "renderer", configurable: true });

// Obsidian's Electron renderer supplies these browser geometry primitives.
global.DOMMatrix ??= class DOMMatrix {};
global.ImageData ??= class ImageData {};
global.Path2D ??= class Path2D {};

class Plugin {
  constructor(app, manifest) {
    this.app = app;
    this.manifest = manifest;
  }
  async loadData() { return this._data; }
  addSettingTab() {}
  addCommand() {}
  registerEvent() {}
  registerObsidianProtocolHandler() {}
  registerInterval(intervalId) { clearInterval(intervalId); }
}
class PluginSettingTab {}
class Setting {}
class TFile {
  constructor(filePath) {
    this.path = filePath;
    const name = filePath.split("/").at(-1);
    const dot = name.lastIndexOf(".");
    this.basename = dot < 0 ? name : name.slice(0, dot);
    this.extension = dot < 0 ? "" : name.slice(dot + 1);
    this.parent = { path: filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/")) : "" };
  }
}
class FileSystemAdapter {
  constructor(basePath) {
    this.basePath = basePath;
  }
  getBasePath() {
    return this.basePath;
  }
}
const notices = [];
global.window ??= { setInterval };
class Notice {
  constructor(message) {
    notices.push(message);
  }
}

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === "obsidian") {
    return { Plugin, PluginSettingTab, Setting, TFile, FileSystemAdapter, Notice };
  }
  return originalLoad.call(this, request, parent, isMain);
};

async function main() {
  const vaultRoot = path.resolve("smoke-vault");
  const configDir = ".vault-1-config";
  const pluginDir = path.join(vaultRoot, configDir, "plugins", "sioyek-highlights");
  await fsp.mkdir(pluginDir, { recursive: true });
  await Promise.all(["main.js", "manifest.json"].map(
    (artifact) => fsp.copyFile(artifact, path.join(pluginDir, artifact)),
  ));
  await fsp.rm(path.join(pluginDir, "sql-wasm.wasm"), { force: true });

  const plugin = require(path.join(pluginDir, "main.js"));
  if (typeof plugin.default !== "function") {
    throw new Error("main.js does not expose an Obsidian plugin as its default CommonJS export");
  }
  const bundle = await fsp.readFile(path.join(pluginDir, "main.js"), "utf8");
  if (!bundle.includes("pdfjsWorker")) {
    throw new Error("main.js does not contain the bundled PDF.js worker handler");
  }
  const vault = new DiskVault(vaultRoot, configDir);
  const instance = new plugin.default(
    {
      vault,
      workspace: { onLayoutReady() {} },
    },
    { id: "sioyek-highlights" },
  );
  instance._data = {
    excludedFolders: ["Attachments"],
    databasePath: path.join(vaultRoot, "sioyek-shared.db"),
    executablePath: "",
    pollIntervalSeconds: 3,
    moveConflicts: {},
  };
  await instance.onload();
  await instance.syncAll();
  if (notices.length) throw new Error(`production bundle reported: ${notices.join("; ")}`);
  const note = await fsp.readFile(path.join(vaultRoot, "Papers", "Adopted Ünicode.md"), "utf8");
  if (!note.includes("edited smoke comment")) {
    throw new Error("production bundle did not synchronize the dummy vault");
  }
  console.log("Production plugin bundle loaded and synchronized the dummy vault");
}

class DiskVault {
  constructor(basePath, configDir) {
    this.adapter = new FileSystemAdapter(basePath);
    this.basePath = basePath;
    this.configDir = configDir;
  }
  getFiles() {
    return fs
      .readdirSync(this.basePath, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => new TFile(path.relative(this.basePath, path.join(entry.parentPath, entry.name)).replaceAll("\\", "/")));
  }
  on() { return {}; }
  getAbstractFileByPath(filePath) {
    return fs.existsSync(path.join(this.basePath, filePath)) ? new TFile(filePath) : null;
  }
  read(file) {
    return fsp.readFile(path.join(this.basePath, file.path), "utf8");
  }
  create(filePath, content) {
    return fsp.writeFile(path.join(this.basePath, filePath), content);
  }
  modify(file, content) {
    return fsp.writeFile(path.join(this.basePath, file.path), content);
  }
  rename(file, newPath) {
    return fsp.rename(path.join(this.basePath, file.path), path.join(this.basePath, newPath));
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => {
    Module._load = originalLoad;
  });
