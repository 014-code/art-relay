import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { AssetProcessor } from "./processor.js";

const execute = promisify(execFile);
const exportScript = fileURLToPath(new URL("../../scripts/blender/export-glb.py", import.meta.url));

export function blenderProcessor(executable: string) {
  async function run(args: string[]) {
    try {
      return (
        await execute(executable, args, {
          timeout: 180_000,
          maxBuffer: 2 * 1024 * 1024,
          windowsHide: true,
        })
      ).stdout;
    } catch (error) {
      const processError = error as { message: string; stderr?: string; stdout?: string };
      const detail =
        [processError.stderr, processError.stdout].filter(Boolean).join("\n").trim().slice(-4000) ||
        processError.message.split("\n")[0];
      throw new Error(`Blender failed (${executable}): ${detail}`, { cause: error });
    }
  }

  return {
    async version() {
      const version = (await run(["--version"])).match(/^Blender (.+)$/m)?.[1]?.trim();
      if (!version) throw new Error("Could not read the Blender version.");
      return version;
    },
    async process({ sourcePath, outputPath, preset }) {
      await run([
        "--background",
        "--factory-startup",
        "--disable-autoexec",
        sourcePath,
        "--python-exit-code",
        "1",
        "--python",
        exportScript,
        "--",
        "--output",
        outputPath,
        "--preset",
        preset,
      ]);
    },
  } satisfies AssetProcessor & { version(): Promise<string> };
}
