import { readFile, realpath, stat } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { indexArtifactAssets } from "../core/artifact-index.js";

const configSchema = z.strictObject({
  schemaVersion: z.literal(1),
  assets: z
    .array(
      z.strictObject({
        id: z.string().min(1),
        source: z.string().min(1),
        preset: z.literal("static-glb").default("static-glb"),
      }),
    )
    .min(1),
});

export async function loadBuildInputs(configPath: string) {
  const configFile = await realpath(configPath);
  const root = dirname(configFile);
  const config = configSchema.safeParse(parse(await readFile(configFile, "utf8")));
  if (!config.success)
    throw new Error(`Invalid build config: ${configPath}\n${z.prettifyError(config.error)}`);
  const assets = config.data.assets.map((asset) => ({
    ...asset,
    artifactPath: `assets/${asset.id}.glb`,
  }));
  indexArtifactAssets(assets);
  const outputPaths = new Set(assets.map((asset) => asset.artifactPath.toLowerCase()));

  const inputs = [];
  for (const asset of assets) {
    const { id, source, artifactPath } = asset;
    if (
      artifactPath.split("/").some(
        (_, index, segments) =>
          index < segments.length - 1 &&
          outputPaths.has(
            segments
              .slice(0, index + 1)
              .join("/")
              .toLowerCase(),
          ),
      )
    ) {
      throw new Error(`Asset ${id}: file/directory collision at ${artifactPath}`);
    }
    const segments = source.split("/");
    if (
      !source.toLowerCase().endsWith(".blend") ||
      segments.some(
        (segment) =>
          !segment ||
          segment === "." ||
          segment === ".." ||
          /[\\:<>|?*"\u0000-\u001f]/u.test(segment) ||
          /[. ]$/u.test(segment),
      )
    ) {
      throw new Error(`Asset ${id}: source must be a relative .blend path: ${source}`);
    }
    try {
      const sourcePath = await realpath(join(root, ...segments));
      const relation = relative(root, sourcePath);
      if (
        !relation ||
        relation === ".." ||
        relation.startsWith(`..${sep}`) ||
        isAbsolute(relation) ||
        !(await stat(sourcePath)).isFile()
      ) {
        throw new Error("source must be a regular file inside the config directory");
      }
      inputs.push({ ...asset, sourcePath });
    } catch (error) {
      throw new Error(`Asset ${id} (${source}): ${String(error)}`, { cause: error });
    }
  }
  return inputs;
}
