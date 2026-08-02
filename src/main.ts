import {
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  FileSystemAdapter,
  TFile,
  type App,
} from "obsidian";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { discoverPdfs, isEligiblePdf } from "./core/discovery";
import { markSiblingSourceMissing, moveSiblingNote, siblingNotePath } from "./core/lifecycle";
import { syncHighlightsToVault } from "./core/sync";
import { defaultSioyekDatabasePath, readSioyekHighlights } from "./sioyek/database";
import { defaultSioyekExecutable, openExactPosition } from "./sioyek/launch";
import { CoalescingRunner } from "./core/coalescing-runner";
import { resolveVaultSourcePath } from "./core/source-path";
import { configurePdfWorker } from "./core/page";

interface SioyekSettings {
  excludedFolders: string[];
  databasePath: string;
  executablePath: string;
  pollIntervalSeconds: number;
  moveConflicts: Record<string, string>;
}

const DEFAULT_SETTINGS: SioyekSettings = {
  excludedFolders: [],
  databasePath: "",
  executablePath: "",
  pollIntervalSeconds: 3,
  moveConflicts: {},
};

export default class SioyekHighlightsPlugin extends Plugin {
  settings = DEFAULT_SETTINGS;
  private readonly managedPdfPaths = new Set<string>();
  private readonly syncRunner = new CoalescingRunner(() => this.syncAll());

  async onload(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...(await this.loadData()) };
    configurePdfWorker(
      pathToFileURL(
        path.join(
          this.vaultBasePath(),
          this.app.vault.configDir,
          "plugins",
          this.manifest.id,
          "pdf.worker.mjs",
        ),
      ).href,
    );
    this.addSettingTab(new SioyekSettingTab(this.app, this));
    this.addCommand({
      id: "sync-sioyek-highlights",
      name: "Sync Sioyek highlights",
      callback: () => void this.requestSync(),
    });

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (file instanceof TFile && isEligiblePdf(file, this.settings.excludedFolders)) {
          void this.requestSync();
        }
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", (file, oldPath) => {
        if (file instanceof TFile && file.extension.toLowerCase() === "pdf") {
          void this.handlePdfRename(file, oldPath);
        }
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file instanceof TFile && file.extension.toLowerCase() === "pdf") {
          void this.handlePdfDeletion(file.path);
        }
      }),
    );
    this.registerObsidianProtocolHandler("sioyek-highlight", async (params) => {
      const x = Number(params.x);
      const y = Number(params.y);
      const page = Number(params.page);
      if (
        !params.path ||
        !Number.isInteger(page) ||
        page < 1 ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        new Notice("Sioyek Highlights: invalid source link");
        return;
      }
      const sourcePath = resolveVaultSourcePath(this.vaultBasePath(), params.path);
      if (!sourcePath) {
        new Notice("Sioyek Highlights: source link is outside this vault");
        return;
      }
      try {
        await openExactPosition(
          this.settings.executablePath || defaultSioyekExecutable(),
          sourcePath,
          page,
          x,
          y,
        );
      } catch (error) {
        new Notice(`Sioyek Highlights: could not open Sioyek (${String(error)})`);
      }
    });

    this.app.workspace.onLayoutReady(() => void this.requestSync());
    this.registerInterval(
      window.setInterval(() => void this.requestSync(), this.settings.pollIntervalSeconds * 1000),
    );
  }

  requestSync(): Promise<void> {
    return this.syncRunner.run();
  }

  async syncAll(): Promise<void> {
    try {
      await this.resolveMoveConflicts();
      const problems: string[] = [];
      const conflictedPaths = new Set(Object.keys(this.settings.moveConflicts));
      await discoverPdfs(
        this.app.vault,
        this.settings.excludedFolders,
        (affectedPath, error) =>
          problems.push(`${affectedPath}: ${error instanceof Error ? error.message : String(error)}`),
        conflictedPaths,
      );
      this.managedPdfPaths.clear();
      for (const file of this.app.vault.getFiles()) {
        if (
          isEligiblePdf(file, this.settings.excludedFolders) &&
          !conflictedPaths.has(file.path)
        ) {
          this.managedPdfPaths.add(file.path);
        }
      }
      const basePath = this.vaultBasePath();
      const databasePath = this.settings.databasePath || defaultSioyekDatabasePath();
      const rows = await readSioyekHighlights(databasePath);
      await syncHighlightsToVault(
        this.app.vault,
        basePath,
        rows,
        this.settings.excludedFolders,
        ({ path: affectedPath, error }) =>
          problems.push(`${affectedPath}: ${error instanceof Error ? error.message : String(error)}`),
        conflictedPaths,
      );
      if (problems.length) {
        console.error("Sioyek Highlights document errors", problems);
        new Notice(`Sioyek Highlights: ${problems.length} document(s) could not be synchronized`);
      }
    } catch (error) {
      console.error("Sioyek Highlights sync failed", error);
      new Notice(`Sioyek Highlights: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private vaultBasePath(): string {
    if (!(this.app.vault.adapter instanceof FileSystemAdapter)) {
      throw new Error("Only desktop filesystem vaults are supported");
    }
    return this.app.vault.adapter.getBasePath();
  }

  private async handlePdfRename(pdf: TFile, oldPdfPath: string): Promise<void> {
    const wasManaged = this.managedPdfPaths.delete(oldPdfPath);
    if (!isEligiblePdf(pdf, this.settings.excludedFolders)) return;
    this.managedPdfPaths.add(pdf.path);
    if (wasManaged) {
      const result = await moveSiblingNote<TFile>(this.app.vault, oldPdfPath, pdf.path);
      if (result.status === "conflict") {
        this.settings.moveConflicts[pdf.path] = result.oldNotePath;
        await this.saveData(this.settings);
        new Notice(
          `Sioyek Highlights: cannot move ${result.oldNotePath}; ${result.newNotePath} already exists`,
        );
        return;
      }
    }
    await this.requestSync();
  }

  private async resolveMoveConflicts(): Promise<void> {
    let changed = false;
    for (const [pdfPath, oldNotePath] of Object.entries(this.settings.moveConflicts)) {
      const pdf = this.app.vault.getAbstractFileByPath(pdfPath);
      const destination = this.app.vault.getAbstractFileByPath(siblingNotePath(pdfPath));
      const oldNote = this.app.vault.getAbstractFileByPath(oldNotePath);
      if (!(pdf instanceof TFile)) {
        delete this.settings.moveConflicts[pdfPath];
        changed = true;
      } else if (!destination && oldNote instanceof TFile) {
        await this.app.vault.rename(oldNote, siblingNotePath(pdfPath));
        delete this.settings.moveConflicts[pdfPath];
        changed = true;
      }
    }
    if (changed) await this.saveData(this.settings);
  }

  private async handlePdfDeletion(pdfPath: string): Promise<void> {
    if (!this.managedPdfPaths.delete(pdfPath)) return;
    try {
      await markSiblingSourceMissing(this.app.vault, pdfPath);
    } catch (error) {
      console.error(`Sioyek Highlights could not mark ${pdfPath} missing`, error);
      new Notice(`Sioyek Highlights: could not mark ${pdfPath} as missing`);
    }
  }
}

class SioyekSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: SioyekHighlightsPlugin) {
    super(app, plugin);
  }

  display(): void {
    this.containerEl.empty();
    new Setting(this.containerEl)
      .setName("Excluded folders")
      .setDesc("Vault-relative folders, one per line. Exclusions are recursive.")
      .addTextArea((text) =>
        text
          .setValue(this.plugin.settings.excludedFolders.join("\n"))
          .onChange(async (value) => {
            this.plugin.settings.excludedFolders = value
              .split("\n")
              .map((path) => path.trim())
              .filter(Boolean);
            await this.plugin.saveData(this.plugin.settings);
            await this.plugin.requestSync();
          }),
      );
    new Setting(this.containerEl)
      .setName("Sioyek database override")
      .setDesc("Leave empty to use the normal Sioyek shared.db location.")
      .addText((text) =>
        text.setValue(this.plugin.settings.databasePath).onChange(async (value) => {
          this.plugin.settings.databasePath = value.trim();
          await this.plugin.saveData(this.plugin.settings);
          await this.plugin.requestSync();
        }),
      );
    new Setting(this.containerEl)
      .setName("Sioyek executable override")
      .setDesc("Leave empty to use sioyek on Linux or the standard application path on macOS.")
      .addText((text) =>
        text.setValue(this.plugin.settings.executablePath).onChange(async (value) => {
          this.plugin.settings.executablePath = value.trim();
          await this.plugin.saveData(this.plugin.settings);
        }),
      );
  }
}
