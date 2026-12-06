import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildArtifact } from "../src/build/build.js";
import type { ProcessAssetRequest } from "../src/build/processor.js";

const glb = Buffer.alloc(24);
glb.write("glTF");
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(4, 12);
glb.write("JSON", 16);
glb.write("{}  ", 20);

const sampleConfig = `schemaVersion: 1
assets:
  - id: props/chair
    source: chair.blend
  - id: props/table
    source: table.blend
`;

let root: string;
let config: string;
let out: string;
const processor = {
  version: vi.fn(async () => "test Blender"),
  process: vi.fn(async ({ outputPath }: ProcessAssetRequest) => writeFile(outputPath, glb)),
};

beforeEach(async () => {
  vi.clearAllMocks();
  root = await mkdtemp(join(tmpdir(), "art-relay-test-"));
  config = join(root, "source.yaml");
  out = join(root, "release");
  await writeFile(config, sampleConfig);
  for (const file of ["chair.blend", "table.blend"]) {
    await writeFile(join(root, file), "fake input for orchestration tests");
  }
});

afterEach(async () => rm(root, { recursive: true, force: true }));

function build() {
  return buildArtifact({ config, out, processor, cliVersion: "0.0.0" });
}

describe("local build orchestration", () => {
  it("publishes an entire batch with verifiable paths, sizes and digests", async () => {
    const { manifest } = await build();
    expect(manifest.sourceCommit).toBeNull();
    expect(manifest.blenderVersion).toBe("test Blender");
    expect(manifest.assets.map((asset) => asset.id)).toEqual(["props/chair", "props/table"]);
    for (const asset of manifest.assets) {
      const actual = await readFile(join(out, asset.artifactPath));
      expect(asset.bytes).toBe(actual.length);
      expect(asset.sha256).toBe(createHash("sha256").update(actual).digest("hex"));
    }
    expect(JSON.parse(await readFile(join(out, "manifest.json"), "utf8"))).toEqual(manifest);
    expect((await readdir(root)).filter((entry) => entry.startsWith(".art-relay-build-"))).toEqual(
      [],
    );
  });

  it("cleans up a failed second export and does not replace an existing release", async () => {
    await build();
    const oldManifest = await readFile(join(out, "manifest.json"));
    await expect(build()).rejects.toThrow(/already exists/);
    expect(processor.process).toHaveBeenCalledTimes(2);
    const previousOut = out;
    out = join(root, "failed-release");
    processor.process
      .mockImplementationOnce(async ({ outputPath }) => writeFile(outputPath, glb))
      .mockRejectedValueOnce(new Error("invalid Blender input"));
    await expect(build()).rejects.toThrow(/props\/table.*invalid Blender input/);
    expect(await readdir(root)).not.toContain("failed-release");
    expect((await readdir(root)).filter((entry) => entry.startsWith(".art-relay-build-"))).toEqual(
      [],
    );
    expect(await readFile(join(previousOut, "manifest.json"))).toEqual(oldManifest);
  });

  it("fails if an exporter returns success but writes an invalid GLB", async () => {
    processor.process.mockImplementationOnce(async ({ outputPath }) =>
      writeFile(outputPath, "bogus"),
    );
    await expect(build()).rejects.toThrow(/valid GLB 2\.0 header/);
    expect(await readdir(root)).not.toContain("release");
  });

  it.each([
    ["../chair.blend", /relative .blend path/],
    ["missing.blend", /ENOENT/],
  ])("rejects source %s before calling Blender", async (source, error) => {
    await writeFile(config, sampleConfig.replace("chair.blend", source));
    await expect(build()).rejects.toThrow(error);
    expect(processor.version).not.toHaveBeenCalled();
  });

  it("rejects case-aliased ids before calling Blender", async () => {
    await writeFile(config, sampleConfig.replace("props/table", "Props/CHAIR"));
    await expect(build()).rejects.toThrow(/Duplicate asset ID/);
    expect(processor.version).not.toHaveBeenCalled();
  });

  it("rejects a directory link that resolves outside the source root", async () => {
    const sources = join(root, "sources");
    await mkdir(sources);
    config = join(sources, "source.yaml");
    const outside = join(root, "outside");
    await mkdir(outside);
    await writeFile(join(outside, "chair.blend"), "outside fixture");
    await symlink(outside, join(sources, "linked"), "junction");
    await writeFile(
      config,
      "schemaVersion: 1\nassets: [{id: chair, source: linked/chair.blend}]\n",
    );
    await expect(build()).rejects.toThrow(/inside the config directory/);
    expect(processor.version).not.toHaveBeenCalled();
  });
});
