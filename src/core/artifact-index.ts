import { assertPortableRelativePath } from "./paths.js";

/** 同步规划所需的最小索引，不是完整的发布清单协议。 */
export interface ArtifactAsset {
  readonly id: string;
  readonly artifactPath: string;
}

export function indexArtifactAssets(
  assets: readonly ArtifactAsset[],
): ReadonlyMap<string, ArtifactAsset> {
  const byId = new Map<string, ArtifactAsset>();
  const ids = new Set<string>();
  const paths = new Set<string>();

  for (const asset of assets) {
    assertPortableRelativePath(asset.id, "Asset ID");
    assertPortableRelativePath(asset.artifactPath, "Artifact path");
    if (ids.has(asset.id.toLowerCase())) {
      throw new Error(`Duplicate asset ID: ${asset.id}`);
    }
    if (paths.has(asset.artifactPath.toLowerCase())) {
      throw new Error(`Duplicate artifact path: ${asset.artifactPath}`);
    }
    ids.add(asset.id.toLowerCase());
    paths.add(asset.artifactPath.toLowerCase());
    byId.set(asset.id, asset);
  }
  return byId;
}
