import { parseArgs } from "node:util";
import { blenderProcessor } from "../build/blender.js";
import { buildArtifact } from "../build/build.js";
import { syncArtifact } from "../sync/sync.js";

interface CliOutput {
  out(message: string): void;
  error(message: string): void;
}

const help = [
  "ArtRelay — game art delivery",
  "",
  "Usage: art-relay [--help | --version]",
  "",
  "       art-relay build --config <source.yaml> --out <new-directory>",
  "                      [--blender <executable>] [--source-commit <sha>]",
  "       art-relay sync --config <project.yaml> --artifact-dir <directory> [--dry-run]",
  "       art-relay inspect --config <project.yaml> [--artifact-dir <directory>]",
  "                        [--godot <executable> | --unity <executable>] [--scene-dir <directory>]",
  "                        [--lang en|zh] [--plain]",
  "",
  "Export a complete GLB artifact. Existing output directories are never replaced.",
  "Blender is located on PATH unless --blender is supplied.",
  "Sync verifies the artifact and protects unmanaged or edited project files.",
].join("\n");

export async function runCli(
  args: readonly string[],
  output: CliOutput,
  version: string,
): Promise<number> {
  const [arg, ...rest] = args;
  if (
    args.length === 0 ||
    (args.length === 1 && (arg === "--help" || arg === "-h")) ||
    ((arg === "build" || arg === "sync" || arg === "inspect") &&
      rest.length === 1 &&
      (rest[0] === "--help" || rest[0] === "-h"))
  ) {
    output.out(help);
    return 0;
  }
  if (args.length === 1 && (arg === "--version" || arg === "-v")) {
    output.out(version);
    return 0;
  }
  if (arg === "build") {
    try {
      const { values } = parseArgs({
        args: rest,
        options: {
          config: { type: "string" },
          out: { type: "string" },
          blender: { type: "string", default: "blender" },
          "source-commit": { type: "string" },
        },
      });
      if (!values.config || !values.out || !values.blender) {
        throw new Error("build requires --config and --out; --blender must not be empty.");
      }
      try {
        const result = await buildArtifact({
          config: values.config,
          out: values.out,
          cliVersion: version,
          ...(values["source-commit"] === undefined
            ? {}
            : { sourceCommit: values["source-commit"] }),
          processor: blenderProcessor(values.blender),
          onAsset: (id) => output.out(`Exporting ${id}…`),
        });
        output.out(`Built ${result.manifest.assets.length} asset(s): ${result.output}`);
        return 0;
      } catch (error) {
        output.error(error instanceof Error ? error.message : String(error));
        return 1;
      }
    } catch (error) {
      output.error(`${error instanceof Error ? error.message : String(error)} See build --help.`);
      return 2;
    }
  }
  if (arg === "sync") {
    try {
      const { values } = parseArgs({
        args: rest,
        options: {
          config: { type: "string" },
          "artifact-dir": { type: "string" },
          "dry-run": { type: "boolean", default: false },
        },
      });
      if (!values.config || !values["artifact-dir"]) {
        throw new Error("sync requires --config and --artifact-dir.");
      }
      try {
        const result = await syncArtifact({
          config: values.config,
          artifactDir: values["artifact-dir"],
          dryRun: values["dry-run"],
          onResult: (message) => output.out(message),
        });
        output.out(
          `${values["dry-run"] ? "Dry run" : "Sync complete"}: ${result.target}, build ${result.buildId}, ${result.count} asset(s).`,
        );
        return 0;
      } catch (error) {
        output.error(error instanceof Error ? error.message : String(error));
        return 1;
      }
    } catch (error) {
      output.error(`${error instanceof Error ? error.message : String(error)} See sync --help.`);
      return 2;
    }
  }
  if (arg === "inspect") {
    const { runInspect } = await import("./inspect.js");
    return runInspect(rest, output);
  }
  output.error(`Unsupported arguments: ${args.join(" ")}. See --help.`);
  return 2;
}
