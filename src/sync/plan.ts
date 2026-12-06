import { indexArtifactAssets, type ArtifactAsset } from "../core/artifact-index.js";
import { assertPortableRelativePath } from "../core/paths.js";

export interface SyncRoute {
  readonly assetId: string;
  /** 相对目标项目的生成目录，不是绝对路径。 */
  readonly destination: string;
}

export interface SyncPlanEntry extends ArtifactAsset {
  readonly destination: string;
}

/** 纯路由规划，不读写文件，不代表已经通过磁盘预检。 */
export function planSync(
  assets: readonly ArtifactAsset[],
  routes: readonly SyncRoute[],
): readonly SyncPlanEntry[] {
  const byId = indexArtifactAssets(assets);
  const routed = new Set<string>();
  const destinations = new Set<string>();
  const entries = routes.map(({ assetId, destination }) => {
    const asset = byId.get(assetId);
    if (!asset) throw new Error(`Asset not found: ${assetId}`);
    if (routed.has(assetId)) throw new Error(`Duplicate route: ${assetId}`);
    assertPortableRelativePath(destination, "Destination");
    const destinationKey = destination.toLowerCase();
    if (destinationKey.endsWith(".meta") || destinationKey.endsWith(".import")) {
      throw new Error(`Reserved engine metadata destination: ${destination}`);
    }
    if (destinations.has(destinationKey)) {
      throw new Error(`Duplicate destination: ${destination}`);
    }
    routed.add(assetId);
    destinations.add(destinationKey);
    return { ...asset, destination };
  });

  for (const { destination } of entries) {
    const segments = destination.toLowerCase().split("/");
    for (let i = 1; i < segments.length; i += 1) {
      if (destinations.has(segments.slice(0, i).join("/"))) {
        throw new Error(`File/directory destination conflict: ${destination}`);
      }
    }
  }
  return entries;
}
