import { parseArgs } from "node:util";
import {
  inspectProject,
  messageOf,
  plainReport,
  type InspectionOptions,
} from "../inspect/project.js";
import { defaultLanguage } from "../inspect/language.js";

export async function runInspect(
  args: string[],
  output: { out(message: string): void; error(message: string): void },
) {
  let options: InspectionOptions;
  let plain: boolean;
  try {
    const { values } = parseArgs({
      args,
      options: {
        config: { type: "string" },
        "artifact-dir": { type: "string" },
        godot: { type: "string" },
        unity: { type: "string" },
        "scene-dir": { type: "string" },
        lang: { type: "string" },
        plain: { type: "boolean", default: false },
      },
    });
    if (!values.config) throw new Error("inspect requires --config.");
    if (values.unity !== undefined && values.godot !== undefined) {
      throw new Error("Use --unity or --godot, not both.");
    }
    if (values.lang !== undefined && values.lang !== "en" && values.lang !== "zh") {
      throw new Error("--lang must be en or zh.");
    }
    options = {
      config: values.config,
      godot: values.godot ?? "godot",
      ...(values["scene-dir"] === undefined ? {} : { sceneDir: values["scene-dir"] }),
      ...(values.unity === undefined ? {} : { unity: values.unity }),
      lang: values.lang ?? defaultLanguage(),
      ...(values["artifact-dir"] ? { artifactDir: values["artifact-dir"] } : {}),
    };
    plain = values.plain || !process.stdin.isTTY || !process.stdout.isTTY;
  } catch (error) {
    output.error(`${messageOf(error)} See inspect --help.`);
    return 2;
  }
  try {
    const data = await inspectProject(options);
    if (plain) {
      output.out(plainReport(data, options.lang));
      return data.complete ? 0 : 1;
    }
    const { showInspection } = await import("../tui/inspection.js");
    await showInspection(data, options);
    return 0;
  } catch (error) {
    output.error(messageOf(error));
    return 1;
  }
}
