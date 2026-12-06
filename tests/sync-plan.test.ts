import { describe, expect, it } from "vitest";
import { assertPortableRelativePath } from "../src/core/paths.js";
import { indexArtifactAssets } from "../src/core/artifact-index.js";
import { planSync } from "../src/sync/plan.js";

const assets = [
  { id: "props/chair", artifactPath: "assets/props/chair.glb" },
  { id: "props/table", artifactPath: "assets/props/table.glb" },
];

describe("portable protocol paths", () => {
  it.each([
    "",
    "../chair.glb",
    "props/./chair.glb",
    "/props/chair.glb",
    "C:/props/chair.glb",
    "props\\chair.glb",
    "props//chair.glb",
    "props/NUL.glb",
    "props/chair.glb.",
    "props/chair.glb ",
    "props/chair.glb:stream",
  ])("rejects %j", (path) => {
    expect(() => assertPortableRelativePath(path, "Test")).toThrow(/portable/);
  });
});

describe("artifact index", () => {
  it("rejects duplicate logical IDs, including case aliases", () => {
    expect(() =>
      indexArtifactAssets([...assets, { id: "Props/Chair", artifactPath: "assets/other.glb" }]),
    ).toThrow(/Duplicate asset ID/);
  });

  it("rejects artifact paths that alias on case-insensitive systems", () => {
    expect(() =>
      indexArtifactAssets([
        ...assets,
        { id: "props/other", artifactPath: "Assets/Props/Chair.glb" },
      ]),
    ).toThrow(/Duplicate artifact path/);
  });
});

describe("sync planning", () => {
  it("routes the same asset to two different projects without changing the source", () => {
    for (const destination of ["props/chair.glb", "environment/furniture/chair.glb"]) {
      expect(planSync(assets, [{ assetId: "props/chair", destination }])).toEqual([
        { id: "props/chair", artifactPath: "assets/props/chair.glb", destination },
      ]);
    }
  });

  it("rejects missing assets", () => {
    expect(() =>
      planSync(assets, [{ assetId: "props/missing", destination: "missing.glb" }]),
    ).toThrow(/Asset not found/);
  });

  it("rejects multiple routes for one asset in the same project", () => {
    expect(() =>
      planSync(assets, [
        { assetId: "props/chair", destination: "chair.glb" },
        { assetId: "props/chair", destination: "chair-copy.glb" },
      ]),
    ).toThrow(/Duplicate route/);
  });

  it("rejects destinations that differ only in case", () => {
    expect(() =>
      planSync(assets, [
        { assetId: "props/chair", destination: "Props/model.glb" },
        { assetId: "props/table", destination: "props/MODEL.glb" },
      ]),
    ).toThrow(/Duplicate destination/);
  });

  it("rejects file versus directory collisions", () => {
    expect(() =>
      planSync(assets, [
        { assetId: "props/chair", destination: "Props/chair.glb" },
        { assetId: "props/table", destination: "props/CHAIR.glb/table.glb" },
      ]),
    ).toThrow(/File\/directory destination conflict/);
  });

  it.each(["chair.glb.META", "table.glb.import"])("reserves engine metadata %s", (destination) => {
    expect(() => planSync(assets, [{ assetId: "props/chair", destination }])).toThrow(/metadata/);
  });
});
