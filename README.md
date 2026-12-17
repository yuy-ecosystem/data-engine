# 数据引擎

[中文](README.md) · [English](README.en.md) · [源码](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

**数据引擎是一套面向 LLM 的可编程数据存储与转换工具。** 它用 JSON 配方描述对象的构造规则、参数和装配关系。模型可以直接调整参数，让引擎重建几何与材质，再根据实际渲染结果继续修改。

适合需要反复修改、跨模型复用和保存创作过程的 Three.js 应用。设计目标是用可执行的规则表达能用数学描述的结构和变化。当前仓库实现三维构建、浏览器渲染与编辑，可独立运行。

## 快速开始

需要 Node.js 22 或更高版本。在仓库根目录运行：

```sh
npm ci
npm run demo
```

随后在支持 WebGL 的浏览器打开 `http://127.0.0.1:4173/`。可切换近景、修改构件并保存 PNG。

## 工作方式

- **命名参数**：模型修改 `shelves: 6` 这类有含义的参数，运行时按规则生成细节，不必逐顶点描述几何。
- **原语、算子和值算子**：原语生成基础构件，算子组合原语，值算子计算尺寸等参数。应用可以登记可信的 JavaScript 扩展，无需修改引擎核心。
- **配方与实例**：配方引用生成器，场景实例分别保存 ID、配方和变换。修改共享生成规则会影响依赖它的重建结果；只改一个实例时可覆写其参数。序列化保存配方与引用，读回前需重新提供兼容的扩展和外部资产。
- **跨模型复用与反馈**：不同模型可使用同一生成器和配方。模型可以检查依赖、提出局部修改、复算约束，再检查实际渲染图并继续调整。已有规则的执行不需要再次调用模型。

一个模型写好生成器，另一个就可以复用它，不必重新推导几何关系。比如把四层货架改成六层，生成器负责重排层板，模型只需检查层间距是否仍能容纳货物。[Civ](https://github.com/YIncg03/yuy-civ) 可记录这类判断的适用条件、检验方法和失败后的修订。元悠将两者用于协作创作，两个仓库可以独立使用。

## 可复算的存储对比

同一规则阵列包含 120 个环面结。完整配方为 **353 B**，一份索引原型加 120 组平移为 **20,160 B**，展开几何缓冲为 **8,847,360 B**。对这个样例，配方分别少约 **98.25%** 和 **99.996%**。数字仅比较未压缩内容载荷，排除引擎、生成器登记代码、共享材质定义、贴图和封装。

| 样例 | 配方 JSON | 展开几何 | 索引原型与实例平移 |
| --- | ---: | ---: | ---: |
| 1 × 1 平面，2 个三角面 | 227 B | 144 B | 108 B |
| 10 × 12 环面结，92,160 个三角面 | 353 B | 8,847,360 B | 20,160 B |

小平面直接存网格更省。环面结结果来自同一生成规则，索引表示展开后逐字节核对几何属性。配方保留行列、间距和管径，改管径会重建整组；单独改一个结需另存例外。数字不代表普遍压缩率，也不外推到总磁盘占用、游戏体积或显存。安装依赖后可运行 `node tools/compare-storage.js` 复算。[测量方法、字节拆分与边界](docs/storage-comparison.md)

## 与其他交付方式

选择取决于要保存和继续编辑的内容。glTF 便于交换节点、网格和变换；Three.js `InstancedMesh` 共享几何与材质并保存实例变换；Unity Prefab 管理对象层级和实例覆盖；Unreal Blueprint 以节点图封装构造逻辑并暴露变量。数据引擎保存可编辑配方和实例，由应用负责扩展、版本迁移与持久化。它们解决的问题有重叠，不能仅凭格式判断整体优劣。

- [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)
- [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)
- [Unity Prefab](https://docs.unity3d.com/cn/6000.0/Manual/prefab-instance-inspector-reference.html)
- [Unreal Engine Blueprints](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprints-visual-scripting-in-unreal-engine)

**可运行案例** · [B003 沿河商铺：整栋渲染、材质近景与五种独立构件](examples/b003/README.md)

## 接口与边界

[Node 入口](src/index.js) 的 `createEngine()` 创建隔离实例；[浏览器入口](src/browser.js) 使用模块共享实例。两者提供创作、资源发现、画面观察、场景序列化与读回接口。锁文件固定 Three.js 0.160.0。引擎不能从任意网格还原原始配方，扩展代码在宿主环境执行，`owner` 标记不提供权限隔离，只加载可信代码。

[架构](docs/architecture.md) · [创作会话](docs/authoring.md) · [资源发现](docs/discovery.md) · [画面观察与选取](docs/observation.md) · [扩展指南](docs/extend/README.md) · [安全说明](SECURITY.md) · [贡献指南](CONTRIBUTING.md)

代码采用 [Apache License 2.0](LICENSE)。另见[第三方许可](THIRD_PARTY_NOTICES.md)、[声明](NOTICE)和[商标说明](TRADEMARK.md)。许可不授予元悠商标权。请确认有权使用输入资产、纹理和扩展代码。
