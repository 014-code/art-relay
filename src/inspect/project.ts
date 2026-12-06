import { stat } from "node:fs/promises";
import { join } from "node:path";
import { readProjectConfig } from "../sync/sync.js";
import { scanGodot } from "./godot.js";
import { scanUnity } from "./unity.js";
import type { SceneReport } from "./report.js";
import { inspectionCopy, type Language } from "./language.js";

export interface InspectionOptions {
  config: string;
  artifactDir?: string;
  sceneDir?: string;
  godot: string;
  unity?: string;
  lang: Language;
}

export const messageOf = (error: unknown) => {
  // Scene paths and engine diagnostics must not inject terminal escape sequences.
  return (error instanceof Error ? error.message : String(error)).replace(
    /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g,
    "",
  );
};

export async function inspectProject(options: InspectionOptions) {
  const project = await readProjectConfig(options.config);
  const copy = inspectionCopy[options.lang];
  const unityMarker = await stat(
    join(project.project, "ProjectSettings", "ProjectVersion.txt"),
  ).catch(() => undefined);
  const engine = options.unity || unityMarker?.isFile() ? "Unity" : "Godot";
  const sceneDir = options.sceneDir ?? (engine === "Unity" ? "Assets/Scenes" : "scenes");
  let report: SceneReport | undefined;
  let status: string;
  try {
    if (engine === "Unity" && !unityMarker?.isFile())
      throw new Error(
        "Unity inspection requires ProjectSettings/ProjectVersion.txt alongside the project YAML.",
      );
    report =
      engine === "Unity"
        ? await scanUnity(project.project, sceneDir, options.unity)
        : await scanGodot(project.project, sceneDir, options.godot);
    status = report.failed.length
      ? copy.partial(report.scanned.length, report.failed.join(", "))
      : report.scanned.length
        ? copy.scanned(report.scanned.length, sceneDir)
        : copy.empty(sceneDir);
  } catch (error) {
    status = copy.failed(messageOf(error));
  }
  const references = new Map<string, SceneReport["references"]>();
  for (const reference of report?.references ?? []) {
    const list = references.get(reference.resource);
    if (list) list.push(reference);
    else references.set(reference.resource, [reference]);
  }
  return {
    target: project.target,
    engine,
    status,
    complete: Boolean(report?.scanned.length && !report.failed.length),
    assets: project.routes.map(({ assetId, destination }) => {
      const resource = `${project.destinationRoot}/${destination}`;
      return { id: assetId, resource, references: references.get(resource) ?? [] };
    }),
  };
}

export type Inspection = Awaited<ReturnType<typeof inspectProject>>;

export function plainReport(data: Inspection, lang: Language) {
  const copy = inspectionCopy[lang];
  return [
    `ArtRelay / ${data.target}`,
    data.status,
    ...data.assets.flatMap((asset) => [
      `${asset.id} -> ${asset.resource}`,
      ...(asset.references.length
        ? asset.references.map(({ scene, object }) => `  ${scene} :: ${object}`)
        : [`  ${data.complete ? copy.noMatch : copy.unavailable}`]),
    ]),
  ]
    .map(messageOf)
    .join("\n");
}
