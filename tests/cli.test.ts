import { describe, expect, it, vi } from "vitest";
import { runCli } from "../src/cli/run.js";

describe("CLI", () => {
  it("documents local build and sync", async () => {
    const output = { out: vi.fn(), error: vi.fn() };
    expect(await runCli(["--help"], output, "0.0.0")).toBe(0);
    expect(output.out).toHaveBeenCalledWith(expect.stringContaining("build --config"));
    expect(output.out).toHaveBeenCalledWith(expect.stringContaining("sync --config"));
    expect(output.error).not.toHaveBeenCalled();
  });

  it("prints the package version passed by the entry point", async () => {
    const output = { out: vi.fn(), error: vi.fn() };
    expect(await runCli(["--version"], output, "0.0.0")).toBe(0);
    expect(output.out).toHaveBeenCalledWith("0.0.0");
  });

  it("rejects unimplemented commands rather than reporting success", async () => {
    const output = { out: vi.fn(), error: vi.fn() };
    expect(await runCli(["watch"], output, "0.0.0")).toBe(2);
    expect(output.error).toHaveBeenCalledWith(expect.stringContaining("watch"));
  });

  it("requires a local artifact directory for sync", async () => {
    const output = { out: vi.fn(), error: vi.fn() };
    expect(await runCli(["sync", "--config", "project.yaml"], output, "0.0.0")).toBe(2);
    expect(output.error).toHaveBeenCalledWith(expect.stringContaining("--artifact-dir"));
  });

  it("explains missing build arguments without launching Blender", async () => {
    const output = { out: vi.fn(), error: vi.fn() };
    expect(await runCli(["build", "--out", "deliverable"], output, "0.0.0")).toBe(2);
    expect(output.error).toHaveBeenCalledWith(expect.stringContaining("--config"));
  });
});
