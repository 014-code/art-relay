import { describe, expect, it } from "vitest";
import { defaultLanguage } from "../src/inspect/language.js";
import { plainReport } from "../src/inspect/project.js";
import { decodeReport } from "../src/inspect/report.js";

describe("inspection localization", () => {
  it("defaults to Chinese only for a Chinese system locale", () => {
    expect(defaultLanguage("zh-CN")).toBe("zh");
    expect(defaultLanguage("zh-TW")).toBe("zh");
    expect(defaultLanguage("de-DE")).toBe("en");
  });

  it("distinguishes empty findings from incomplete coverage in both languages", () => {
    const model = {
      target: "test",
      engine: "Godot",
      status: "test",
      assets: [{ id: "chair", resource: "chair.glb", references: [] }],
    };
    expect(plainReport({ ...model, complete: true }, "en")).toContain("No direct references");
    expect(plainReport({ ...model, complete: false }, "en")).toContain(
      "Reference coverage unavailable",
    );
    expect(plainReport({ ...model, complete: true }, "zh")).toContain("没有直接引用");
    expect(plainReport({ ...model, complete: false }, "zh")).toContain("覆盖情况未知");
  });
});

describe("engine scene reports", () => {
  it("keeps a failed Unity scene distinct from zero matching references", () => {
    const camp = "Assets/Scenes/Camp.unity";
    const tavern = "Assets/Scenes/Tavern.unity";
    const expected = { scanned: [camp], failed: [tavern], references: [] };
    expect(decodeReport(JSON.stringify(expected), [camp, tavern])).toEqual(expected);
  });

  it("rejects duplicated or omitted scenes", () => {
    const camp = "Assets/Scenes/Camp.unity";
    const tavern = "Assets/Scenes/Tavern.unity";
    const result = { scanned: [camp], failed: [camp], references: [] };
    expect(() => decodeReport(JSON.stringify(result), [camp, tavern])).toThrow(/exactly once/);
  });
});
