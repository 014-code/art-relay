# ArtRelay

ArtRelay is a planned game-art delivery tool: build versioned GLB artifacts from Blender source files and sync them into Godot or Unity projects.

**状态：本地构建和同步可用。** `art-relay build` 将一批 Blender 静态资产导出为 GLB；`art-relay sync` 将指定的本地制品同步到 Godot 或 Unity 项目，不需要 Blender。GitHub 制品下载与跨机器交付自动化尚未实现。

## 它要解决什么？

美术和开发通常各自使用自己的电脑。ArtRelay 计划把美术交付中的手动导出、传文件和对版本变成一条可重复的流程：

1. **美术发布** Blender 源文件的一个确定版本。
2. **共享构建机** 自动导出静态模型 GLB，并生成包含来源与内容摘要的制品清单。
3. **开发同步** 指定版本到自己的 Godot 或 Unity 工程，不需要 Blender 和源资产仓库。

第一版不做 PR 检查、编辑器插件、界面或资产存储平台。首个技术里程碑的复现命令和结果见 [双引擎导入验证](docs/engine-import-verification.md)。

## 本地开发

需要 Node.js 22.12+（22.x）或 24.x，以及 pnpm。

```sh
pnpm install --frozen-lockfile
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
node dist/cli/main.js --help
```

- [V1 规划与验收](V1-PLAN.md)
- [本地批量构建用法与验证](docs/local-build.md)
- [本地同步用法与验证](docs/local-sync.md)
- [Godot / Unity TUI：中英文用法与验证](docs/tui.md)
- [TUI 规划：场景引用与模型替换](docs/tui-plan.md)
- [仓库开发约定](AGENTS.md)
- [模块边界和扩展点](docs/architecture.md)
