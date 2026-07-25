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

    await openExactPosition(executable, "/vault/Papers/Ünicode book.pdf", 12.5, 600.25);
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(await readFile(log, "utf8")).toBe(
      [
        "/vault/Papers/Ünicode book.pdf",
        "--call-end--",
        "--execute-command",
        "set_view_state",
        "--execute-command-data",
        "12.5 600.25 1 1",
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
