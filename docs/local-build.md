# 本地批量构建 Blender 资产

准备 Node.js、pnpm 和 Blender（已验证版本：Blender 4.5.3 LTS）。在仓库根目录安装并编译：

```sh
pnpm install --frozen-lockfile
pnpm build
```

把 [示例配置](../examples/art-source/source.yaml) 复制到自己的源资产目录，改为你的文件和资产 ID。每个条目的源文件路径相对 YAML 所在目录，不是命令启动目录：

```yaml
schemaVersion: 1
assets:
  - id: props/chair
    source: chair.blend
  - id: props/table
    source: furniture/table.blend
```

```sh
node dist/cli/main.js build --config "art-source/source.yaml" --out ".art-relay/release-01"
```

如果 Blender 不在 PATH，追加 `--blender "<Blender 可执行文件路径>"`。适用范围是独立的静态模型：不要使用外链 Blender 库；外部图片需要打包进 `.blend`。每个模型使用默认的 `static-glb` 预设。

成功后，目标目录包含 `manifest.json`、`assets/props/chair.glb` 和 `assets/props/table.glb`。清单记录资产 ID、来源相对路径、产物路径、大小、SHA-256 和工具版本。如果在已知来源的构建环境里，可以传 `--source-commit <40 位提交 SHA>`；本地默认没有来源提交，工具不会把未提交的资产猜成当前 Git 版本。

**输出目录必须是新的。** 任何资产失败，CLI 返回非零并显示失败资产；不会发布目标目录，也不会覆盖上一版。修正错误后可用原命令重试。GLB 在发布前检查基础文件头，并非完整 glTF 格式验证。命令不将文件写进游戏工程。

## 实测

- 用后台 Blender 生成原创椅子和桌子的 `.blend`，从带空格的源目录运行编译后的 CLI。两件资产分别生成 9,644 和 8,116 字节的 GLB，并独立重新计算摘要，与清单逐项匹配。
- 以相同输出目录重建，退出码为 1；将第二个输入换成伪造的 `table.blend` 后向新目录构建，Blender 实际拒绝该文件，CLI 指出 `props/table` 并返回 1。新目录未发布，暂存目录已清理，上一版的清单和两个 GLB 摘要不变。
- 将 **CLI 本次产出的椅子 GLB** 放进两个独立示例工程。Godot 4.5.1 和 Unity 6000.3.29f1（glTFast 6.21.0）均实际导入并实例化，分别读到 6 个网格、144 个顶点。未检查渲染效果。
- 共享构建环境和跨机器交付未验证，属于后续阶段。
