const en = {
  assets: "Assets",
  scanned: (count: number, dir: string) => `Scanned ${count} scene(s) under ${dir}/`,
  partial: (count: number, failed: string) => `Partial scan: ${count} scanned; failed: ${failed}`,
  empty: (dir: string) => `No saved scenes found under ${dir}/`,
  failed: (reason: string) => `Not scanned: ${reason}`,
  referenceCount: (count: number) => `${count} direct reference(s)`,
  incomplete: "incomplete scan",
  noMatch: "No direct references in scanned scenes.",
  unavailable: "Reference coverage unavailable.",
  canceled: "Canceled. No files changed.",
  applying: "Applying checked replacement…",
  applied: (id: string, build: string, engine: string) =>
    `Synced ${id} from ${build}. Reimport in ${engine} to refresh scenes.`,
  scanning: "Scanning saved scenes…",
  checking: "Checking source and destination…",
  readonly: "Read-only: supply --artifact-dir to preview a replacement.",
  scanRequired: "Replacement unavailable until the scene scan succeeds.",
  preview: "Replacement preview",
  build: "Build",
  missing: "missing",
  nothing: "Nothing to replace. Esc back.",
  confirm: "y confirm  ·  Esc cancel",
  hotkeys: "↑↓ select  ·  [ ] references  ·  r preview  ·  s rescan  ·  q quit",
  actions: { create: "create", update: "update", unchanged: "unchanged" },
  error: "Operation blocked",
};

const zh: typeof en = {
  assets: "项目资产",
  scanned: (count, dir) => `已扫描 ${dir}/ 下的 ${count} 个场景`,
  partial: (count, failed) => `部分扫描：已扫描 ${count} 个；失败：${failed}`,
  empty: (dir) => `${dir}/ 下没有已保存的场景`,
  failed: (reason) => `未扫描：${reason}`,
  referenceCount: (count) => `${count} 处直接引用`,
  incomplete: "扫描不完整",
  noMatch: "已扫描的场景中没有直接引用。",
  unavailable: "引用覆盖情况未知。",
  canceled: "已取消，未写入文件。",
  applying: "正在应用已确认的替换…",
  applied: (id, build, engine) => `已从 ${build} 同步 ${id}，请在 ${engine} 中重新导入以刷新场景。`,
  scanning: "正在扫描已保存的场景…",
  checking: "正在检查制品和目标文件…",
  readonly: "只读：传入 --artifact-dir 才能预览替换。",
  scanRequired: "扫描成功后才能预览替换。",
  preview: "替换预览",
  build: "制品版本",
  missing: "文件不存在",
  nothing: "内容相同，无需替换。Esc 返回。",
  confirm: "y 确认  ·  Esc 取消",
  hotkeys: "↑↓ 选资产  ·  [ ] 翻引用  ·  r 预览  ·  s 重扫  ·  q 退出",
  actions: { create: "新增", update: "更新", unchanged: "无变化" },
  error: "操作已阻止",
};

export type Language = "en" | "zh";
export const inspectionCopy = { en, zh };

export function defaultLanguage(locale = Intl.DateTimeFormat().resolvedOptions().locale): Language {
  return /^zh(?:-|$)/i.test(locale) ? "zh" : "en";
}
