# 在终端查看场景引用并替换模型

支持 **Godot 4 已保存的 .tscn 场景**，以及 **Unity 已保存的 .unity 场景里直接实例化的 GLB Prefab**。

```powershell
pnpm install --frozen-lockfile
pnpm build
node dist/cli/main.js inspect --config ./game/project.yaml --artifact-dir ./release-v2 --godot <Godot_console.exe> --lang zh
```

- `--lang zh` 中文，`--lang en` English。不指定时，中文系统使用中文，其余使用英文。资产 ID、路径和引擎原始错误不翻译。
- 配置放在游戏工程根目录。Godot 需要先导入项目，默认扫描 `scenes/`。Unity 默认扫描 `Assets/Scenes/`。两者都可用 `--scene-dir` 指定工程内的扫描目录。
- 不传 `--artifact-dir` 可只看引用；`--plain` 打印只读报告，重定向输出时也自动用纯文本。

| 按键 | 操作 |
| --- | --- |
| ↑ / ↓ | 选择资产 |
| [ / ] | 翻页查看引用 |
| s | 重扫已保存场景 |
| r | 预览当前资产的替换 |
| y / Esc | 确认 / 取消 |
| q | 退出 |

确认只同步选中的资产。画面显示 SHA-256 摘要和制品版本；确认前后重新校验目标和制品，发生变化时要求重新预览。引擎需重新导入后才会刷新正在使用的模型。场景文件不由 ArtRelay 改写。

### Unity 一次性准备

先在 Unity 工程装好 glTFast 并保存场景。将 [ArtRelaySceneScan.cs](../scripts/unity/ArtRelaySceneScan.cs) 放到该工程的 `Assets/Editor/ArtRelaySceneScan.cs`，关闭正在使用该工程的 Unity Editor，再运行：

```powershell
node dist/cli/main.js inspect --config ./game/project.yaml --artifact-dir ./release-v2 --unity "<Editor/Unity.exe>" --lang zh
```

需要真实 Unity Editor 可执行文件（不是 Unity Hub），以及可用的本地 Editor 授权。扫描器以批处理启动工程，读取保存的场景；ArtRelay 不自动安装脚本，不保存场景，Unity 本身可能更新导入缓存。只在可信的本地工程使用扫描器。若工程已打开、未安装脚本或场景无法加载，命令显示未扫描或部分扫描，而不是 0 引用。

引用仅限扫描目录里的已保存场景直接实例化的 GLB。动态加载、独立副本、通过其他场景或普通 Prefab 间接引用的 GLB、单独挂到 MeshFilter 的网格不计入；部分扫描或扫描失败时保留状态提示，禁止在该状态下从 TUI 替换。

## 实测记录

### Godot

- Godot 4.5.1 真扫两个示例场景：椅子三处直接引用（酒馆两处、营地一处），桌子一处。独立椅子副本没有被计作共享引用。中文和英文纯文本均打印了具体对象路径。
- 在 Windows 伪终端实测两套界面：112 列英文预览后按 Esc，模型与收据摘要均未改变；76 列中文界面预览并确认新版；再通过英文界面确认回退。三次均用 q 退出。
- 每次重新导入后在真实 Godot 中实例化两个场景：三把共享椅子的靠背高度从 0.79 变为 0.89，再回到 0.79。独立副本保持 0.79；桌子和两个场景文件摘要没有变化。验证的是场景几何数据，不是画面效果。

### Unity

- Unity 6000.3.29f1 / glTFast 6.21.0。使用 [示例验证脚本](../examples/unity/Assets/Editor/VerifySceneReplacement.cs) 生成并保存 Tavern、Camp 两个场景。扫描实际输出 Tavern 的 `Furniture/Chair_A`、`Furniture/Chair_B`，以及 Camp 的 `Props/Chair`。桌子单独匹配到一处，独立副本没有计入共享椅子的引用。
- Windows 伪终端实测：英文预览并取消，中文预览并确认更新，再用英文界面回退。取消时 GLB 和同步收据摘要不变。
- 再打开两个已保存的场景读取真实实例几何，三把共享椅子的靠背高度是 **0.79 → 0.89 → 0.79**；独立副本始终为 0.79。桌子、两个 `.unity` 文件及检查的 `.meta` 摘要未变化。未验证画面效果、嵌套 Prefab 或运行时引用。
