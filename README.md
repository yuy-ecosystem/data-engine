# 数据引擎

[English](README.en.md) · [中文](README.md)

数据引擎是一个用于描述和构建参数化几何与场景的 JavaScript 运行时。它把**资产数据**（原语、配方、参数、实例和场景）与**执行规则**（算子、表达式函数和几何构建器）分开。扩展通过同一套登记 API 接入，因此应用可以登记能力，再用这些能力校验和构建配方。

这种结构让独立开发者和工具开发者能以明确的数据来编辑资产：多个实例可以共用一份配方并采用不同参数；场景数据可序列化、重新载入、依据当前登记项校验，并再次构建。保存的配方保留可编辑的意图与结构。一次性网格或最终导出文件通常只保留结果，不能提供同样的结构化编辑路径。当应用或获得授权的 AI 客户端需要提出、比较参数变化时，这种表示方式会很有用。引擎本身不理解提示词，也不决定哪些变化合适。

## 快速开始

需要 Node.js 22 或更新版本及 npm。在仓库根目录执行：

~~~sh
npm ci
npm run check:notice
npm test
~~~

下面的示例使用公开的 Node 入口，登记并执行一个值算子，再对空场景进行序列化和读回验证。把代码保存为仓库根目录的 `quickstart.mjs`，执行 `node quickstart.mjs`。

~~~js
import { createEngine, serializeScene, deserializeScene } from './src/index.js';

function requireOk(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const engine = createEngine();
requireOk(engine.registerValueOperator({
  id: 'window.spacing',
  run: ({ spec }) => (spec.width - spec.count * spec.bar) / (spec.count + 1),
}, 'example'));
console.log(requireOk(engine.evaluateValue('window.spacing', {
  width: 0.92, count: 4, bar: 0.02,
})).value);

const scene = { format: 'data-engine-scene', version: 1, objects: [] };
requireOk(engine.assemble(scene));
const text = serializeScene(scene);
if (typeof text !== 'string') throw new Error(JSON.stringify(text.error));
const loaded = requireOk(deserializeScene(text));
requireOk(engine.assemble(loaded.scene));
console.log(loaded.scene.format);
~~~

输出为 `0.168` 和 `data-engine-scene`。场景 JSON 不包含 JavaScript 扩展函数、GPU 资源或应用存储。读回后，需重新登记所需扩展，再校验和构建配方。本例不登记几何原语。

## 架构与数据流

- **数据：** 配方声明格式与版本、生成器标识、随机种子、预算和根节点。节点描述原语几何和组合结构。场景对象引用配方，并保存实例参数和变换。
- **规则：** 已登记的原语构建几何，已登记的算子展开可复用模板，值算子和表达式函数计算数值。登记项中的 owner 标签支持登记表的归属检查。它只是标识，不构成安全边界。
- **执行：** 引擎准备并校验配方，运行构建器，并可装配场景数据或构建 Three.js 场景图。浏览器入口公开一个模块级共享实例。Node 中每次调用 `createEngine()` 会创建相互隔离的运行时。
- **保存：** `serializeScene()` 生成 JSON 文本，`deserializeScene()` 检查场景外层格式。应用需恢复所需扩展、校验读回数据，并自行决定存储方式和迁移策略。

## 提供的能力

- 用于登记原语、算子、值算子、表达式函数和材质相关扩展的 JavaScript API。
- 参数替换、配方校验、几何构建、场景校验与装配，以及 Three.js 场景构建。
- 针对有版本场景数据的 JSON 序列化与解析。
- Node 与浏览器模块入口，运行时依赖固定为 Three.js 0.160.0。
- 可交互的本地浏览器示例。执行 `npm ci` 后，运行 `node tools/serve-browser-demo.js`，访问 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。

这些能力使使用编辑器、自动化或 AI 客户端的应用能够处理结构化几何资产。数据引擎本身不提供这些应用或模型。

## 范围与限制

- 项目不包含 JEPA 或其他预测世界模型、自主创作、自进化训练或模型运行功能。
- 项目不训练模型，也不提供训练数据。外置记忆、授权后训练或社区反馈工作流仍是平台方向，不属于本仓库已有功能。
- 项目不承诺任意 3D 创作，也不提供把任意文件自动转为可编辑配方的能力。调用方需提供兼容的配方、扩展、资产和约束。
- JavaScript 扩展以代码形式执行。运行时不会隔离不可信扩展。宿主应用应限制输入并控制资源使用。
- JSON 读回只检查外层格式。载入后仍须校验配方和依赖。持久化、扩展分发及版本迁移由应用负责。
- `updateObject()` 会重建场景图，API 不承诺局部几何重建性能。
- 静态检查和 Node 测试不能证明不同 GPU 和浏览器上的 WebGL 输出质量。

## 文档

- [架构与数据流](docs/architecture.md)
- [扩展指南](docs/extend/README.md)
- [浏览器交互示例](examples/browser-demo/index.html)
- [贡献说明](CONTRIBUTING.md)
- [安全说明](SECURITY.md)
- [Apache License 2.0](LICENSE) 与[第三方许可声明](THIRD_PARTY_NOTICES.md)

英文版 README 随 npm 包发布。仓库主 README.md 为中文，包含对应的核心信息。

## 支持环境

- **运行时：** Node.js 22 或更新版本。
- **开发检查：** CI 矩阵覆盖 Node.js 22、24 和 26。
- **依赖：** 锁文件固定 Three.js 0.160.0。
- **许可：** Apache License 2.0。第三方许可文本见 `THIRD_PARTY_NOTICES.md`。
