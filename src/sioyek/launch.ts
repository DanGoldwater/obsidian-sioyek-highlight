import { execFile, spawn } from "node:child_process";
import { platform } from "node:os";

export function defaultSioyekExecutable(os = platform()): string {
  return os === "darwin" ? "/Applications/sioyek.app/Contents/MacOS/sioyek" : "sioyek";
}

export async function openExactPosition(
  executable: string,
  pdfPath: string,
  absoluteX: number,
  absoluteY: number,
): Promise<void> {
  const opener = spawn(executable, [pdfPath], {
    detached: true,
    stdio: "ignore",
  });
  opener.unref();
  await new Promise((resolve) => setTimeout(resolve, 750));
  await run(executable, [
    "--execute-command",
    "set_view_state",
    "--execute-command-data",
    `${absoluteX} ${absoluteY} 1 1`,
  ]);
}

function run(executable: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile(executable, args, (error) => (error ? reject(error) : resolve()));
  });
}
