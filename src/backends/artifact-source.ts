/** 两个来源都必须提供一个明确的本地只读目录，不隐式解引用 latest。 */
export type ArtifactReference =
  | { readonly kind: "directory"; readonly directory: string }
  | {
      readonly kind: "github-actions";
      readonly repository: string;
      readonly runId: string;
      readonly runAttempt: number;
      readonly manifestSha256: string;
    };

/** 来源负责下载和临时目录的生命周期；消费方负责清单校验和写入。 */
export interface ArtifactSource<T extends ArtifactReference> {
  withArtifactDirectory<Result>(
    reference: T,
    consume: (directory: string) => Promise<Result>,
  ): Promise<Result>;
}
