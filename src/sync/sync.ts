import { copyFile, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { manifestSchema, sha256 } from "../core/manifest.js";
import { assertPortableRelativePath } from "../core/paths.js";
import { existingFile, fileFingerprint, publishFile } from "./files.js";
import { planSync } from "./plan.js";

const configSchema = z.strictObject({
  schemaVersion: z.literal(1),
  target: z.string().min(1),
  destinationRoot: z.string().min(1),
  assets: z.record(z.string(), z.string()),
});

const receiptPath = ".art-relay/sync-receipt.json";
const receiptSchema = z.strictObject({
  schemaVersion: z.literal(1),
  files: z.record(z.string(), z.object({ id: z.string().min(1), sha256 })),
});

interface SyncOptions {
  config: string;
  artifactDir: string;
  assetId?: string;
  expectedPreview?: SyncPreview;
  dryRun?: boolean;
  onResult?: (result: string) => void;
}

function within(root: string, path: string) {
  const relation = relative(root, path);
  return !isAbsolute(relation) && relation !== ".." && !relation.startsWith(`..${sep}`);
}

async function verifiedArtifact(path: string, expected: { bytes: number; sha256: string }) {
  const actual = await fileFingerprint(path);
  if (actual.bytes !== expected.bytes || actual.sha256 !== expected.sha256) {
    throw new Error(`Artifact size or SHA-256 mismatch: ${path}`);
  }
}

export async function readProjectConfig(config: string) {
  const configFile = await realpath(config);
  const project = dirname(configFile);
  const parsed = configSchema.safeParse(parse(await readFile(configFile, "utf8")));
  if (!parsed.success)
    throw new Error(`Invalid sync config: ${config}\n${z.prettifyError(parsed.error)}`);
  const { destinationRoot, target, assets } = parsed.data;
  assertPortableRelativePath(destinationRoot, "Destination root");
  const routes = Object.entries(assets).map(([assetId, destination]) => ({ assetId, destination }));
  if (!routes.length) throw new Error("Sync config must map at least one asset.");
  // Validate all mappings and collisions, even if the caller selects just one asset.
  planSync(
    routes.map(({ assetId }) => ({ id: assetId, artifactPath: `assets/${assetId}.glb` })),
    routes,
  );
  return { project, target, destinationRoot, routes };
}

async function prepareSync(config: string, artifactDir: string, assetId?: string) {
  const { project, target, destinationRoot, routes } = await readProjectConfig(config);
  const artifact = await realpath(artifactDir);
  const generated = join(project, destinationRoot);
  if (
    within(artifact, generated) ||
    within(generated, artifact) ||
    within(artifact, join(project, receiptPath))
  ) {
    throw new Error("Artifact directory must not overlap the destination root or sync receipt.");
  }
  const selected =
    assetId === undefined ? routes : routes.filter((route) => route.assetId === assetId);
  if (!selected.length) throw new Error(`Asset is not mapped in the project: ${assetId}`);

  const manifestFile = await existingFile(artifact, "manifest.json");
  if (!manifestFile) throw new Error(`No manifest.json in artifact directory: ${artifact}`);
  const decoded = manifestSchema.safeParse(JSON.parse(await readFile(manifestFile, "utf8")));
  if (!decoded.success)
    throw new Error(`Invalid artifact manifest:\n${z.prettifyError(decoded.error)}`);
  const manifest = decoded.data;
  const plan = planSync(manifest.assets, selected);
  const byId = new Map(manifest.assets.map((asset) => [asset.id, asset]));
  for (const asset of manifest.assets) {
    if (asset.artifactPath !== `assets/${asset.id}.glb`) {
      throw new Error(`Unexpected artifact path for ${asset.id}: ${asset.artifactPath}`);
    }
  }

  const receiptFile = await existingFile(project, receiptPath);
  const receipt = receiptFile
    ? receiptSchema.parse(JSON.parse(await readFile(receiptFile, "utf8")))
    : { schemaVersion: 1 as const, files: {} as z.infer<typeof receiptSchema>["files"] };
  const entries = [];
  for (const item of plan) {
    const destination = `${destinationRoot}/${item.destination}`;
    if (
      !item.destination.toLowerCase().endsWith(".glb") ||
      destination.split("/").some((segment) => /\.(meta|import)$/i.test(segment))
    ) {
      throw new Error(`Destination must be a GLB outside engine metadata paths: ${destination}`);
    }
    const source = await existingFile(artifact, item.artifactPath);
    if (!source) throw new Error(`Missing artifact file: ${item.artifactPath}`);
    const asset = byId.get(item.id);
    if (!asset) throw new Error(`Missing manifest entry: ${item.id}`);
    await verifiedArtifact(source, asset);

    const existing = await existingFile(project, destination);
    const current = existing ? (await fileFingerprint(existing)).sha256 : undefined;
    const tracked = receipt.files[destination];
    if (existing && tracked && (tracked.id !== item.id || tracked.sha256 !== current)) {
      throw new Error(`Managed file was modified or belongs to another asset: ${destination}`);
    }
    if (existing && !tracked && current !== asset.sha256) {
      throw new Error(`Refusing to overwrite an unmanaged file: ${destination}`);
    }
    const action = current === asset.sha256 ? "unchanged" : existing ? "update" : "create";
    entries.push({ action, destination, source, asset, current } as const);
  }

  return { project, target, manifest, entries, receipt, receiptFile };
}

function summarize(plan: Awaited<ReturnType<typeof prepareSync>>) {
  return {
    project: plan.project,
    target: plan.target,
    buildId: plan.manifest.buildId,
    entries: plan.entries.map(({ action, destination, asset, current }) => ({
      assetId: asset.id,
      action,
      destination,
      currentSha256: current ?? null,
      nextSha256: asset.sha256,
    })),
  };
}

export type SyncPreview = ReturnType<typeof summarize>;

export async function previewSync(config: string, artifactDir: string, assetId: string) {
  return summarize(await prepareSync(config, artifactDir, assetId));
}

export async function syncArtifact({
  config,
  artifactDir,
  assetId,
  expectedPreview,
  dryRun,
  onResult,
}: SyncOptions) {
  const plan = await prepareSync(config, artifactDir, assetId);
  if (expectedPreview && JSON.stringify(expectedPreview) !== JSON.stringify(summarize(plan))) {
    throw new Error(
      "The project or artifact changed since preview. Preview again before applying.",
    );
  }
  const { project, target, manifest, entries, receipt, receiptFile } = plan;
  let hasReceipt = Boolean(receiptFile);
  for (const [index, entry] of entries.entries()) {
    const { action, destination, source, asset, current } = entry;
    if (dryRun || action === "unchanged") {
      onResult?.(`${action}: ${destination}`);
      continue;
    }
    let written = false;
    try {
      const output = join(project, destination);
      await existingFile(project, destination, true);
      await publishFile(output, action === "update", async (staged) => {
        await copyFile(source, staged);
        await verifiedArtifact(staged, asset);
        const now = await existingFile(project, destination);
        if ((now ? (await fileFingerprint(now)).sha256 : undefined) !== current) {
          throw new Error("Destination changed after preflight.");
        }
      });
      written = true;
      receipt.files[destination] = { id: asset.id, sha256: asset.sha256 };
      const state = join(project, receiptPath);
      await existingFile(project, receiptPath, true);
      await publishFile(state, hasReceipt, (staged) =>
        writeFile(staged, JSON.stringify(receipt, null, 2) + "\n"),
      );
      hasReceipt = true;
      onResult?.(`${action === "create" ? "created" : "updated"}: ${destination}`);
    } catch (error) {
      const remaining = entries
        .slice(index + 1)
        .map((entry) => entry.destination)
        .join(", ");
      throw new Error(
        `Sync stopped at ${destination}${written ? " (file written; receipt not confirmed)" : ""}: ${error instanceof Error ? error.message : String(error)}` +
          (remaining ? `\nNot processed: ${remaining}` : ""),
        { cause: error },
      );
    }
  }
  return { target, buildId: manifest.buildId, count: entries.length };
}
