import { execFile } from "node:child_process";
import { lstat, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { collectScenePaths, decodeReport, type SceneReport } from "./report.js";

const scanScript = fileURLToPath(new URL("../../scripts/godot/scan-scenes.gd", import.meta.url));
const run = promisify(execFile);

export async function scanGodot(project: string, sceneDir: string, executable: string) {
  if (!(await lstat(join(project, "project.godot"))).isFile()) {
    throw new Error("Godot inspection requires project.godot alongside the project YAML.");
  }
  const scenes = await collectScenePaths(project, sceneDir, ".tscn");
  if (!scenes.length) return { scanned: [], failed: [], references: [] } satisfies SceneReport;

  const scratch = await mkdtemp(join(tmpdir(), "art-relay-scenes-"));
  try {
    const input = join(scratch, "scenes.json");
    const output = join(scratch, "report.json");
    await writeFile(input, JSON.stringify(scenes));
    const process = await run(
      executable,
      ["--headless", "--path", project, "--script", scanScript, "--", input, output],
      { timeout: 90_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
    ).catch((error: NodeJS.ErrnoException & { stderr?: string }) => {
      throw new Error(
        `Godot scan failed: ${error.stderr?.trim().slice(-800) || error.message.split("\n")[0]}`,
      );
    });
    const report = decodeReport(await readFile(output, "utf8"), scenes);
    if (/^(?:SCRIPT )?ERROR:/m.test(process.stderr) && !report.failed.length) {
      throw new Error(
        `Godot reported scene load errors. Import and reopen the project before scanning.\n${process.stderr.trim().slice(-800)}`,
      );
    }
    return report;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
