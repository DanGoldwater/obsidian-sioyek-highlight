import { describe, expect, it } from "vitest";
import { markSiblingSourceMissing, moveSiblingNote, type LifecycleVault } from "../src/core/lifecycle";
import { updateManagedSection } from "../src/core/note";
import type { VaultFile } from "../src/core/discovery";

class LifecycleMemoryVault implements LifecycleVault {
  files = new Map<string, string>();

  constructor(entries: Record<string, string>) {
    Object.entries(entries).forEach(([key, value]) => this.files.set(key, value));
  }

  getFiles(): VaultFile[] {
    return [...this.files.keys()].map(file);
  }
  getAbstractFileByPath(path: string): VaultFile | null {
    return this.files.has(path) ? file(path) : null;
  }
  async read(target: VaultFile): Promise<string> {
    return this.files.get(target.path)!;
  }
  async create(path: string, content: string): Promise<void> {
    this.files.set(path, content);
  }
  async modify(target: VaultFile, content: string): Promise<void> {
    this.files.set(target.path, content);
  }
  async rename(target: VaultFile, newPath: string): Promise<void> {
    const content = this.files.get(target.path)!;
    this.files.delete(target.path);
    this.files.set(newPath, content);
  }
}

describe("PDF lifecycle", () => {
  it("moves and renames the whole sibling note without changing any content", async () => {
    const content = "Handwritten bytes  \n<!-- sioyek-highlights:start -->\nimported\n<!-- sioyek-highlights:end -->\n";
    const vault = new LifecycleMemoryVault({ "Papers/Old.md": content });

    expect(await moveSiblingNote(vault, "Papers/Old.pdf", "Books/New.pdf")).toMatchObject({
      status: "moved",
    });
    expect(vault.files.has("Papers/Old.md")).toBe(false);
    expect(vault.files.get("Books/New.md")).toBe(content);
  });

  it("reports a destination conflict without overwriting or merging either note", async () => {
    const vault = new LifecycleMemoryVault({
      "Papers/Old.md": "source note",
      "Books/New.md": "destination note",
    });

    expect(await moveSiblingNote(vault, "Papers/Old.pdf", "Books/New.pdf")).toEqual({
      status: "conflict",
      oldNotePath: "Papers/Old.md",
      newNotePath: "Books/New.md",
    });
    expect(vault.files.get("Papers/Old.md")).toBe("source note");
    expect(vault.files.get("Books/New.md")).toBe("destination note");
  });

  it("retains handwritten/imported content and marks the source missing on deletion", async () => {
    const synchronized = updateManagedSection(
      "Handwritten\n",
      [{ id: "h1", text: "Imported", page: 1, beginX: 1, beginY: 2, endX: 3, endY: 4 }],
      "/vault/Papers/Book.pdf",
    );
    const vault = new LifecycleMemoryVault({ "Papers/Book.md": synchronized });

    expect(await markSiblingSourceMissing(vault, "Papers/Book.PDF")).toBe(true);
    expect(vault.files.get("Papers/Book.md")).toContain("Handwritten");
    expect(vault.files.get("Papers/Book.md")).toContain("Imported");
    expect(vault.files.get("Papers/Book.md")).toContain("sioyek-source:missing");
  });
});

function file(path: string): VaultFile {
  const name = path.split("/").at(-1)!;
  const dot = name.lastIndexOf(".");
  return {
    path,
    basename: dot < 0 ? name : name.slice(0, dot),
    extension: dot < 0 ? "" : name.slice(dot + 1),
    parent: { path: path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "" },
  };
}
