import { describe, expect, it } from "vitest";
import { discoverPdfs, type DiscoveryVault, type VaultFile } from "../src/core/discovery";

class MemoryVault implements DiscoveryVault {
  files = new Map<string, string>();

  constructor(entries: Record<string, string>) {
    for (const [path, content] of Object.entries(entries)) this.files.set(path, content);
  }

  getFiles(): VaultFile[] {
    return [...this.files.keys()].map((path) => {
      const name = path.split("/").at(-1)!;
      const dot = name.lastIndexOf(".");
      return {
        path,
        extension: dot < 0 ? "" : name.slice(dot + 1),
        basename: dot < 0 ? name : name.slice(0, dot),
        parent: { path: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "" },
      };
    });
  }

  getAbstractFileByPath(path: string): VaultFile | null {
    return this.files.has(path) ? this.getFiles().find((file) => file.path === path)! : null;
  }

  async read(file: VaultFile): Promise<string> {
    return this.files.get(file.path)!;
  }

  async create(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }

  async modify(file: VaultFile, content: string): Promise<void> {
    this.files.set(file.path, content);
  }
}

describe("startup PDF discovery", () => {
  it("creates a managed sibling note for each eligible PDF and adopts an existing note", async () => {
    const vault = new MemoryVault({
      "Root.pdf": "",
      "Papers/New.PDF": "",
      "Papers/Existing.pdf": "",
      "Papers/Existing.md": "# My irreplaceable notes\n",
      "Attachments/Ignored.pdf": "",
    });

    await discoverPdfs(vault, ["Attachments/"]);

    expect(vault.files.has("Root.md")).toBe(false);
    expect(vault.files.has("Attachments/Ignored.md")).toBe(false);
    expect(vault.files.get("Papers/New.md")).toContain("<!-- sioyek-highlights:start -->");
    expect(vault.files.get("Papers/New.md")).toContain(
      "<!-- sioyek-pdf:path=Papers%2FNew.PDF -->",
    );
    expect(vault.files.get("Papers/Existing.md")).toMatch(
      /^# My irreplaceable notes\n\n<!-- sioyek-highlights:start -->/,
    );
  });

  it("isolates a damaged note so unrelated PDFs are still discovered", async () => {
    const vault = new MemoryVault({
      "Papers/Broken.pdf": "",
      "Papers/Broken.md": "<!-- sioyek-highlights:start -->\nmissing end",
      "Papers/Healthy.pdf": "",
    });
    const problems: string[] = [];

    await discoverPdfs(vault, [], (path) => problems.push(path));

    expect(problems).toEqual(["Papers/Broken.pdf"]);
    expect(vault.files.get("Papers/Broken.md")).toBe(
      "<!-- sioyek-highlights:start -->\nmissing end",
    );
    expect(vault.files.get("Papers/Healthy.md")).toContain("sioyek-highlights:start");
  });

  it("does not adopt a destination note while a PDF move conflict is unresolved", async () => {
    const vault = new MemoryVault({
      "Books/Moved.pdf": "",
      "Books/Moved.md": "Destination user's note\n",
    });

    await discoverPdfs(vault, [], undefined, new Set(["Books/Moved.pdf"]));

    expect(vault.files.get("Books/Moved.md")).toBe("Destination user's note\n");
  });
});
