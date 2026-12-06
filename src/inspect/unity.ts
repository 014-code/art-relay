import { execFile } from "node:child_process";
import { lstat, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { collectScenePaths, decodeReport, type SceneReport } from "./report.js";

const run = promisify(execFile);
const scanner = "Assets/Editor/ArtRelaySceneScan.cs";

export async function scanUnity(project: string, sceneDir: string, executable?: string) {
  if (!executable) throw new Error("Pass --unity with the path to the Unity Editor executable.");
  if (sceneDir !== "Assets" && !sceneDir.startsWith("Assets/")) {
    throw new Error("Unity --scene-dir must be inside Assets/.");
  }
  const scenes = await collectScenePaths(project, sceneDir, ".unity");
  if (!scenes.length) return { scanned: [], failed: [], references: [] } satisfies SceneReport;

  if (!(await lstat(join(project, scanner)).catch(() => undefined))?.isFile()) {
    throw new Error(
      `Copy scripts/unity/ArtRelaySceneScan.cs to the project's ${scanner} before scanning.`,
    );
  }

  const scratch = await mkdtemp(join(tmpdir(), "art-relay-unity-"));
  const input = join(scratch, "scenes.json");
  const output = join(scratch, "report.json");
  const log = join(scratch, "editor.log");
  try {
    await writeFile(input, JSON.stringify({ paths: scenes }));
    try {
      await run(
        executable,
        [
          "-batchmode",
          "-nographics",
          "-quit",
          "-projectPath",
          project,
          "-executeMethod",
          "ArtRelaySceneScan.Run",
          "-logFile",
          log,
          "-artRelayScenes",
          input,
          "-artRelayReport",
          output,
        ],
        { timeout: 180_000, maxBuffer: 2 * 1024 * 1024, windowsHide: true },
      );
      return decodeReport(await readFile(output, "utf8"), scenes);
    } catch (error) {
      const editorLog = await readFile(log, "utf8").catch(() => "");
      const hints = editorLog
        .split(/\r?\n/)
        .filter((line) =>
          /already open|multiple Unity|authoriz|license|error CS|executeMethod|ArtRelay Unity scan/i.test(
            line,
          ),
        );
      const details = hints.slice(-5).join("\n") || String(error).split("\n")[0];
      throw new Error(`Unity scan failed: ${details}`, { cause: error });
    }
  } finally {
    // Windows can keep the editor log briefly open even after the process exits.
    // Cleanup must not turn a successful scan into an incomplete report.
    await rm(scratch, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(
      () => undefined,
    );
  }
}
