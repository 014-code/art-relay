import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { assertPortableRelativePath } from "../core/paths.js";

export const reportSchema = z.object({
  scanned: z.array(z.string()),
  failed: z.array(z.string()),
  references: z.array(z.object({ scene: z.string(), object: z.string(), resource: z.string() })),
});

export type SceneReport = z.infer<typeof reportSchema>;

export async function collectScenePaths(project: string, sceneDir: string, extension: string) {
  assertPortableRelativePath(sceneDir, "Scene directory");
  let scanRoot = project;
  for (const segment of sceneDir.split("/")) {
    scanRoot = join(scanRoot, segment);
    if (!(await lstat(scanRoot)).isDirectory()) {
      throw new Error(`Not a scene directory (links are not supported): ${sceneDir}`);
    }
  }

  async function walk(directory: string, prefix: string): Promise<string[]> {
    const scenes = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const relative = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) scenes.push(...(await walk(join(directory, entry.name), relative)));
      else if (entry.isFile() && entry.name.endsWith(extension)) scenes.push(relative);
    }
    return scenes;
  }
  return (await walk(scanRoot, sceneDir)).sort();
}

export function decodeReport(content: string, requested: string[]) {
  const report = reportSchema.parse(JSON.parse(content));
  const reported = [...report.scanned, ...report.failed].sort();
  if (reported.length !== requested.length || reported.some((path, i) => path !== requested[i])) {
    throw new Error("The engine did not report each requested scene exactly once.");
  }
  return report;
}
