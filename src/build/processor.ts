/** 技术适配器接收解析后的绝对路径；由构建协调层管理暂存目录。 */
export interface ProcessAssetRequest {
  readonly sourcePath: string;
  readonly outputPath: string;
  readonly preset: string;
}

/** Blender 是首个实现；PNG 转换器可复用同一单文件接口。 */
export interface AssetProcessor {
  process(request: ProcessAssetRequest): Promise<void>;
}
