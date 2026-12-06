#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { runCli } from "./run.js";

const metadata: unknown = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
);
if (
  metadata === null ||
  typeof metadata !== "object" ||
  !("version" in metadata) ||
  typeof metadata.version !== "string"
) {
  throw new Error("Missing ArtRelay version in package.json.");
}

process.exitCode = await runCli(
  process.argv.slice(2),
  { out: console.log, error: console.error },
  metadata.version,
);
