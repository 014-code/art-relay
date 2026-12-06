# 把本地制品同步到游戏工程

这个命令在开发侧运行，不需要 Blender、源资产目录或网络。把已有的完整构建产物（包含 `manifest.json` 和 `assets/`）拿到本地；当前工具不会替你下载它。

在真实游戏工程根目录放一个 `project.yaml`，按需要选择并映射资产。例子见 [Godot](../examples/godot/project.yaml) 和 [Unity](../examples/unity/project.yaml)。

```yaml
schemaVersion: 1
target: forest-unity
destinationRoot: Assets/Art/Generated
assets:
  props/chair: chair.glb
  props/table: Furniture/table.glb
```

`destinationRoot` 相对配置文件，映射路径相对生成目录：

```sh
node dist/cli/main.js sync --config /path/to/game/project.yaml --artifact-dir /path/to/release --dry-run
node dist/cli/main.js sync --config /path/to/game/project.yaml --artifact-dir /path/to/release
```

想升级或回退，只需改为另一个完整的制品目录。命令校验所有选中的制品及目标冲突后才开始写入；`--dry-run` 做相同的预检，但不写文件或收据。

- 新文件在已有本地文件系统支持硬链接时以不覆盖的方式发布；已托管文件在同一目录暂存后替换。文件内容相同就跳过。
- 同步器以工程内 `.art-relay/sync-receipt.json` 记录自己写过的文件。设为 Git 忽略项，不用其他工作区的收据；相同内容的已有手工文件可跳过，但不会自动认领。
- 不覆盖被手工改动的托管文件或不同内容的手工文件；不删除旧产物，也不触碰引擎元数据。
- 写入以单文件为单位，不承诺整批事务，请勿并行同步同一工程。若中途报错，先看已完成及未处理项，解决冲突后重试。若报告「文件已写、收据未确认」，先备份该文件，再恢复之前的托管版本或移走首次写入的文件后重试，不手工伪造收据。

## 真实验证

用 Blender 4.5.3 导出两批制品，各含椅子和桌子，仅第二批椅子改动。使用独立的开发侧目录进行预览、首次同步、重复同步、升级与回退。预览未写入；换版本仅改动椅子，同步和回退均匹配所选制品的 SHA-256，桌子和引擎元数据保持不变。校验篡改的第二个产物时没有先覆盖第一个；手工修改过的已托管文件也没有被覆盖。

Windows 可在仓库根目录用下面的命令将包含椅子和桌子的制品同步到独立示例工程，再验证真实引擎导入：

```powershell
./scripts/verify-engine-imports.ps1 -ArtifactDirectory <release-dir> -Godot <Godot_console.exe> -Unity <Editor/Unity.exe>
```

实测从第二批制品同步后，Godot 4.5.1 和 Unity 6000.3.29f1（glTFast 6.21.0）均导入并实例化椅子，各读到 6 个网格、144 个顶点。未做视觉检查。引擎验证是示例脚本的职责，CLI 只报告已同步。
