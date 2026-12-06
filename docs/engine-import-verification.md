# 阶段 0：同一个 GLB 的双引擎导入验证

## 运行方法

Windows PowerShell 7，在仓库根目录运行。传入真实的 Unity Editor，而不是 Hub 或版本管理命令：

```powershell
./scripts/verify-engine-imports.ps1 -Blender <blender.exe> -Godot <Godot_console.exe> -Unity <Editor/Unity.exe>
```

Unity 需要本机已有可用的 Editor 授权，首次运行可能需要联网拉取 glTFast 及依赖。脚本在忽略的 `.art-relay/import-check-…` 新建工作目录，不修改示例或其他项目。它生成原创椅子的 `.blend`，另启后台 Blender 导出同一份 GLB，复制到两个独立工程后分别调用实际导入器。最后既检查进程退出状态，也检查完成几何断言后输出的标记。

## 实测版本和结果

| 步骤 | 版本 | 观测结果 |
| --- | --- | --- |
| 后台 Blender 导出 | Blender 4.5.3 LTS，`67807e1800cc` | 正常退出，生成 9,644 字节的 `chair.glb` |
| Godot 原生导入 | 4.5.1 stable，`f62fdbde1` | 导入为 `PackedScene`，实例化并加入场景树；6 个网格、6 个表面、144 个顶点 |
| Unity glTFast 导入 | Unity 6000.3.29f1，`96d2fe17529c`；glTFast 6.21.0 | AssetDatabase 导入为 GameObject，实例化到场景；6 个网格、144 个顶点，并核对导入器确实来自 glTFast |

本次输出 SHA-256：`8028627d27f9caf5c57709077646791513e21ebfecd7b7073d974449dbe8aca3`。这是一次运行的产物标识，不是对任意机器的字节级可重现承诺。

```text
ARTRELAY_GODOT_IMPORT_OK meshes=6 surfaces=6 vertices=144
ARTRELAY_UNITY_IMPORT_OK meshes=6 vertices=144 glTFast=6.21.0
```

另用未放入 GLB 的独立 Godot 工程运行验证脚本，得到 `cannot load imported PackedScene` 和退出码 `1`。

## 验证边界

这里验证的是**真实导入和场景实例化**，不是仅检查文件是否存在；没有验证视觉效果一致、编辑器交互、桌子样例、CLI 制品构建、同步或跨机器交付。两个引擎的验证脚本仅属于示例，不是 ArtRelay 的运行时插件。下一步在 TypeScript `build` 模块接入已验证的 Blender 导出脚本，再实现配置、整批暂存及清单。
