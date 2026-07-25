import {
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile,
  type App,
} from "obsidian";
import { discoverPdfs, isEligiblePdf } from "./core/discovery";

interface SioyekSettings {
  excludedFolders: string[];
  databasePath: string;
  executablePath: string;
  pollIntervalSeconds: number;
}

const DEFAULT_SETTINGS: SioyekSettings = {
  excludedFolders: [],
  databasePath: "",
  executablePath: "",
  pollIntervalSeconds: 3,
};

export default class SioyekHighlightsPlugin extends Plugin {
  settings = DEFAULT_SETTINGS;

  async onload(): Promise<void> {
    this.settings = { ...DEFAULT_SETTINGS, ...(await this.loadData()) };
    this.addSettingTab(new SioyekSettingTab(this.app, this));
    this.addCommand({
      id: "sync-sioyek-highlights",
      name: "Sync Sioyek highlights",
      callback: () => void this.syncAll(),
    });

    this.registerEvent(
      this.app.vault.on("create", (file) => {
        if (file instanceof TFile && isEligiblePdf(file, this.settings.excludedFolders)) {
          void this.syncAll();
        }
      }),
    );

    this.app.workspace.onLayoutReady(() => void this.syncAll());
  }

  async syncAll(): Promise<void> {
    try {
      await discoverPdfs(this.app.vault, this.settings.excludedFolders);
    } catch (error) {
      console.error("Sioyek Highlights sync failed", error);
      new Notice(`Sioyek Highlights: ${error instanceof Error ? error.message : String(error)}`);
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
            await this.plugin.syncAll();
          }),
      );
  }
}
