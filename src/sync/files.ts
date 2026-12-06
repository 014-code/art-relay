import { createReadStream } from "node:fs";
import { link, lstat, mkdir, mkdtemp, readdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fingerprint } from "../core/manifest.js";

/** Walk validated relative paths; refuse links and casing aliases even on case-sensitive systems. */
export async function existingFile(
  root: string,
  relative: string,
  makeParents = false,
): Promise<string | undefined> {
  const segments = relative.split("/");
  let current = root;
  for (const [index, segment] of segments.entries()) {
    const siblings = await readdir(current);
    const aliases = siblings.filter((name) => name.toLowerCase() === segment.toLowerCase());
    const final = index === segments.length - 1;
    if (aliases.length === 0) {
      if (!makeParents || final) return undefined;
      await mkdir(join(current, segment));
    } else if (aliases.length !== 1 || aliases[0] !== segment) {
      throw new Error(`Path casing conflict: ${relative} (found ${aliases.join(", ")})`);
    }
    current = join(current, segment);
    const info = await lstat(current);
    if (info.isSymbolicLink())
      throw new Error(`Symbolic links and junctions are not supported: ${current}`);
    if (!(final ? info.isFile() : info.isDirectory())) {
      throw new Error(`Unexpected file type: ${current}`);
    }
  }
  return current;
}

export function fileFingerprint(path: string) {
  return fingerprint(createReadStream(path));
}

/** Stage beside the target. A new file is published without ever replacing an existing one. */
export async function publishFile(
  target: string,
  replace: boolean,
  prepare: (staged: string) => Promise<void>,
) {
  const temporaryDirectory = await mkdtemp(join(dirname(target), ".art-relay-sync-"));
  const staged = join(temporaryDirectory, "content");
  try {
    await prepare(staged);
    if (replace) await rename(staged, target);
    else await link(staged, target);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}
