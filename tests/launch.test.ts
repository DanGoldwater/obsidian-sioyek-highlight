import { chmod, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defaultSioyekExecutable, openExactPosition } from "../src/sioyek/launch";

describe("exact Sioyek source links", () => {
  it("passes Unicode paths as an argument and then sends the absolute view position", async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "fake-sioyek-"));
    const executable = path.join(directory, "fake-sioyek");
    const log = path.join(directory, "arguments.log");
    await writeFile(
      executable,
      `#!/bin/sh\nfor arg in "$@"; do printf '%s\\n' "$arg" >> "${log}"; done\nprintf '%s\\n' --call-end-- >> "${log}"\n`,
    );
    await chmod(executable, 0o755);

    await openExactPosition(executable, "/vault/Papers/Ünicode book.pdf", 2, 212.5, 100.25);

    await expect.poll(
      async () => {
        try {
          return await readFile(log, "utf8");
        } catch (error: unknown) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
          throw error;
        }
      },
      { timeout: 1_000 },
    ).toBe(
      [
        "/vault/Papers/Ünicode book.pdf",
        "--page",
        "2",
        "--xloc",
        "212.5",
        "--yloc",
        "100.25",
        "--call-end--",
        "",
      ].join("\n"),
    );
  });

  it("uses equivalent supported-platform executable defaults", () => {
    expect(defaultSioyekExecutable("linux")).toBe("sioyek");
    expect(defaultSioyekExecutable("darwin")).toBe(
      "/Applications/sioyek.app/Contents/MacOS/sioyek",
    );
  });
});
