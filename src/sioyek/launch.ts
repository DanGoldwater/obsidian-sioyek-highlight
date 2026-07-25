import { spawn } from "node:child_process";
import { platform } from "node:os";

export function defaultSioyekExecutable(os = platform()): string {
  return os === "darwin" ? "/Applications/sioyek.app/Contents/MacOS/sioyek" : "sioyek";
}

export async function openExactPosition(
  executable: string,
  pdfPath: string,
  page: number,
  pageX: number,
  pageY: number,
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const opener = spawn(executable, [
      pdfPath,
      "--page",
      String(page),
      "--xloc",
      String(pageX),
      "--yloc",
      String(pageY),
    ], {
      detached: true,
      stdio: "ignore",
    });
    opener.once("error", reject);
    opener.once("spawn", () => {
      opener.unref();
      resolve();
    });
  });
}
