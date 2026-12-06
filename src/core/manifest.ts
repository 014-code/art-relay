import { createHash } from "node:crypto";
import { z } from "zod";

export const sha256 = z.string().regex(/^[a-f0-9]{64}$/);

export const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  buildId: z.string().uuid(),
  sourceCommit: z
    .string()
    .regex(/^[a-f0-9]{40}$/)
    .nullable(),
  blenderVersion: z.string().min(1),
  cliVersion: z.string().min(1),
  assets: z
    .array(
      z.object({
        id: z.string().min(1),
        source: z.string().min(1),
        preset: z.literal("static-glb"),
        artifactPath: z.string().min(1),
        bytes: z.number().int().positive(),
        sha256,
      }),
    )
    .min(1),
});

export type ArtifactManifest = z.infer<typeof manifestSchema>;

export async function fingerprint(chunks: AsyncIterable<Uint8Array>) {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of chunks) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { bytes, sha256: hash.digest("hex") };
}
