import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, mkdtemp, open, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fingerprint, type ArtifactManifest } from "../core/manifest.js";
import { loadBuildInputs } from "./config.js";
import type { AssetProcessor } from "./processor.js";

interface BuildOptions {
  config: string;
  out: string;
  cliVersion: string;
  sourceCommit?: string;
  onAsset?: (id: string) => void;
  processor: AssetProcessor & { version(): Promise<string> };
}

async function ensureNewOutput(path: string) {
  try {
    await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  throw new Error(`Output already exists: ${path}. Choose a new directory.`);
}

async function inspectGlb(path: string) {
  const file = await open(path, "r");
  let bytes: number;
  try {
    const info = await file.stat();
    const header = Buffer.alloc(20);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    bytes = info.size;
    if (
      !info.isFile() ||
      bytesRead !== header.length ||
      header.toString("ascii", 0, 4) !== "glTF" ||
      header.readUInt32LE(4) !== 2 ||
      header.readUInt32LE(8) !== bytes ||
      header.toString("ascii", 16, 20) !== "JSON" ||
      header.readUInt32LE(12) === 0 ||
      header.readUInt32LE(12) + 20 > bytes
    ) {
      throw new Error("Exporter did not produce a valid GLB 2.0 header.");
    }
  } finally {
    await file.close();
  }
  return fingerprint(createReadStream(path));
}

export async function buildArtifact(options: BuildOptions) {
  const { config, out, cliVersion, sourceCommit, processor, onAsset } = options;
  if (sourceCommit !== undefined && !/^[0-9a-f]{40}$/i.test(sourceCommit)) {
    throw new Error("--source-commit must be a full 40-character Git commit SHA.");
  }
  const inputs = await loadBuildInputs(config);
  const requested = resolve(out);
  await ensureNewOutput(requested);
  const blenderVersion = await processor.version();
  await mkdir(dirname(requested), { recursive: true });
  const parent = await realpath(dirname(requested));
  const output = join(parent, basename(requested));
  const stage = await mkdtemp(join(parent, ".art-relay-build-"));
  let published = false;
  try {
    const assets = [];
    for (const { id, source, sourcePath, preset, artifactPath } of inputs) {
      onAsset?.(id);
      const outputPath = join(stage, ...artifactPath.split("/"));
      try {
        await mkdir(dirname(outputPath), { recursive: true });
        await processor.process({ sourcePath, outputPath, preset });
        assets.push({ id, source, preset, artifactPath, ...(await inspectGlb(outputPath)) });
      } catch (error) {
        throw new Error(
          `Asset ${id} (${source}): ${error instanceof Error ? error.message : String(error)}`,
          {
            cause: error,
          },
        );
      }
    }
    const manifest: ArtifactManifest = {
      schemaVersion: 1,
      buildId: randomUUID(),
      sourceCommit: sourceCommit?.toLowerCase() ?? null,
      blenderVersion,
      cliVersion,
      assets,
    };
    await writeFile(join(stage, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", {
      flag: "wx",
    });
    // Same parent/volume: readers never see a partially exported output directory.
    await ensureNewOutput(output);
    await rename(stage, output);
    published = true;
    return { output, manifest };
  } finally {
    if (!published) await rm(stage, { recursive: true, force: true });
  }
}
