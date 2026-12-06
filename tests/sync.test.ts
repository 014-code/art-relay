import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  symlink,
  writeFile,
  utimes,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { previewSync, syncArtifact } from "../src/sync/sync.js";

let root: string;
let project: string;
let config: string;
let first: string;
let second: string;
const destination = "Assets/Generated";
const chair = `${destination}/chair.glb`;
const table = `${destination}/table.glb`;
const receipt = ".art-relay/sync-receipt.json";

async function fixture(name: string, chairContents: string) {
  const artifact = join(root, name);
  const assets = [];
  for (const [id, contents] of [
    ["props/chair", chairContents],
    ["props/table", "table-v1"],
  ] as const) {
    const artifactPath = `assets/${id}.glb`;
    await write(join(artifact, artifactPath), contents);
    assets.push({
      id,
      source: `${id}.blend`,
      preset: "static-glb",
      artifactPath,
      bytes: Buffer.byteLength(contents),
      sha256: createHash("sha256").update(contents).digest("hex"),
    });
  }
  await write(
    join(artifact, "manifest.json"),
    JSON.stringify({
      schemaVersion: 1,
      buildId: "ba608ca8-a904-4eb5-ab31-ec6e214eebfd",
      sourceCommit: null,
      blenderVersion: "fixture",
      cliVersion: "0.0.0",
      assets,
    }),
  );
  return artifact;
}

async function write(path: string, contents: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, contents);
}

async function run(artifactDir = first, dryRun = false, onResult?: (message: string) => void) {
  return syncArtifact({ config, artifactDir, dryRun, ...(onResult ? { onResult } : {}) });
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "art-relay-sync-"));
  project = join(root, "game");
  config = join(project, "project.yaml");
  await write(
    config,
    `schemaVersion: 1
target: unity
destinationRoot: ${destination}
assets:
  props/chair: chair.glb
  props/table: table.glb
`,
  );
  first = await fixture("release-v1", "chair-v1");
  second = await fixture("release-v2", "chair-v2");
});

afterEach(async () => rm(root, { recursive: true, force: true }));

describe("local sync", () => {
  it("a selected replacement writes only the selected asset", async () => {
    const preview = await previewSync(config, first, "props/chair");
    expect(preview.entries.map((entry) => entry.assetId)).toEqual(["props/chair"]);
    await syncArtifact({
      config,
      artifactDir: first,
      assetId: "props/chair",
      expectedPreview: preview,
    });
    expect(await readdir(join(project, destination))).toEqual(["chair.glb"]);
  });

  it("rejects a replacement if a different artifact is presented after preview", async () => {
    const preview = await previewSync(config, first, "props/chair");
    const sync = { config, artifactDir: second, assetId: "props/chair", expectedPreview: preview };
    await expect(syncArtifact(sync)).rejects.toThrow(/changed since preview/);
    expect(await readdir(project)).toEqual(["project.yaml"]);
  });
  it("can preview without creating project files or state", async () => {
    const log: string[] = [];
    await run(first, true, (message) => log.push(message));
    expect(log).toEqual([`create: ${chair}`, `create: ${table}`]);
    expect(await readdir(project)).toEqual(["project.yaml"]);
  });

  it("creates, skips, updates and rolls back only the changed GLB, leaving engine metadata alone", async () => {
    await run();
    expect(await readFile(join(project, chair), "utf8")).toBe("chair-v1");
    expect(await readFile(join(project, table), "utf8")).toBe("table-v1");
    await write(join(project, chair + ".meta"), "keep Unity GUID");
    await write(join(project, chair + ".import"), "keep Godot metadata");
    const time = new Date("2025-01-01T00:00:00Z");
    for (const path of [chair, table, receipt]) await utimes(join(project, path), time, time);
    await run();
    for (const path of [chair, table, receipt]) {
      expect((await stat(join(project, path))).mtimeMs).toBe(time.getTime());
    }
    await run(second);
    expect(await readFile(join(project, chair), "utf8")).toBe("chair-v2");
    expect((await stat(join(project, table))).mtimeMs).toBe(time.getTime());
    expect(await readFile(join(project, chair + ".meta"), "utf8")).toBe("keep Unity GUID");
    expect(await readFile(join(project, chair + ".import"), "utf8")).toBe("keep Godot metadata");
    await run(first);
    expect(await readFile(join(project, chair), "utf8")).toBe("chair-v1");
  });

  it("preflights all selected hashes before writing anything", async () => {
    await writeFile(join(first, "assets/props/table.glb"), "wrong-v1");
    await expect(run()).rejects.toThrow(/SHA-256 mismatch/);
    expect(await readdir(project)).toEqual(["project.yaml"]);
  });

  it("does not adopt a same-content unmanaged file", async () => {
    await write(join(project, chair), "chair-v1");
    await run();
    const state = JSON.parse(await readFile(join(project, receipt), "utf8"));
    expect(Object.keys(state.files)).toEqual([table]);
    await expect(run(second)).rejects.toThrow(/unmanaged/);
    expect(await readFile(join(project, chair), "utf8")).toBe("chair-v1");
  });

  it("does not write earlier entries when a later destination is unmanaged", async () => {
    await write(join(project, table), "handmade");
    await expect(run()).rejects.toThrow(/unmanaged/);
    expect(await readdir(join(project, destination))).toEqual(["table.glb"]);
  });

  it("does not replace a managed file that has been edited", async () => {
    await run();
    await writeFile(join(project, chair), "hand-edited");
    await expect(run(second)).rejects.toThrow(/was modified/);
    expect(await readFile(join(project, chair), "utf8")).toBe("hand-edited");
  });

  it("refuses a project folder junction without writing to its target", async () => {
    const outside = join(root, "outside");
    await mkdir(outside);
    await symlink(outside, join(project, "Assets"), "junction");
    await expect(run()).rejects.toThrow(/junctions/);
    expect(await readdir(outside)).toEqual([]);
  });

  it("rejects existing destination aliases with different casing", async () => {
    await write(join(project, destination, "Chair.glb"), "unmanaged");
    await expect(run()).rejects.toThrow(/casing conflict/);
  });

  it("keeps completed files and allows retry after a destination changes mid-run", async () => {
    await expect(
      run(first, false, (message) => {
        if (message.endsWith(chair)) {
          // Make the next operation fail after the first file and receipt were committed.
          writeFileSync(join(project, table), "new manual file", { flag: "wx" });
        }
      }),
    ).rejects.toThrow(/Destination changed after preflight/);
    expect(await readFile(join(project, chair), "utf8")).toBe("chair-v1");
    expect(await readFile(join(project, table), "utf8")).toBe("new manual file");
    await rm(join(project, table));
    await run();
    expect(await readFile(join(project, table), "utf8")).toBe("table-v1");
  });
});
