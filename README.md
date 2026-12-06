# ArtRelay

ArtRelay is a planned game-art delivery tool: build versioned GLB artifacts from Blender source files and sync them into Godot or Unity projects.

**状态：设计阶段。** 仓库目前只有规划文档，CLI、示例工程和跨机器交付流程尚未实现。

## 它要解决什么？

美术和开发通常各自使用自己的电脑。ArtRelay 计划把美术交付中的手动导出、传文件和对版本变成一条可重复的流程：

1. **美术发布** Blender 源文件的一个确定版本。
2. **共享构建机** 自动导出静态模型 GLB，并生成包含来源与内容摘要的制品清单。
3. **开发同步** 指定版本到自己的 Godot 或 Unity 工程，不需要 Blender 和源资产仓库。

第一版不做 PR 检查、编辑器插件、界面或资产存储平台。首个里程碑是让同一个静态模型在两个引擎的最小示例中实际导入成功。

- [V1 规划与验收](V1-PLAN.md)
- [仓库开发约定](AGENTS.md)
