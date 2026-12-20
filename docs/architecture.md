# 从数据到场景

[项目首页](../README.md) · [English](../README.en.md) · [扩展指南](extend/README.md)

要先处理对象、关系和状态变化，可从[通用模型与库存示例](model.md)开始。模型消费者可以输出统计结果，也可以生成这里的场景配方。

## 数据与执行规则

配方描述输入数据。它包含 `format: 'qpet-recipe'`、`recipeVersion: 1`、生成器标识、随机种子、预算和根节点。节点以原语标识、参数、材质标识和组合关系描述几何。值算子可在参数代入前计算值，登记算子可展开模板。

这些执行规则由调用方登记。登记项在运行时注册表中供配方校验和构建使用。owner 字符串用于记录扩展来源并检查撤销归属，不提供权限隔离。

## 实际数据流

Node 入口 `src/index.js` 加载配方内核、表达式求值器、构建器和材质登记，再由 `src/runtime.js` 组合。浏览器入口 `src/browser.js` 加载浏览器模块副本并提供模块级共享运行时。

1. 用 `registerPrimitive()`、`registerOperator()`、`registerValueOperator()` 和其他公开登记方法添加实现或规则。
2. `buildRecipe(recipe, { parameters, valueOperators })` 执行请求的值算子、替换参数、校验配方，并调用构建器生成网格。
3. `validateScene(spec)` 校验场景中的对象、配方与变换。`assemble(spec)` 返回场景数据副本；`createSceneGraph(engine, spec)` 构造 Three.js 场景图。
4. `createScene(engine, spec, { canvas })` 创建 renderer 和相机。调用 `render()` 绘制，结束时调用 `dispose()`。

Node 中每次 `createEngine()` 创建独立注册状态。浏览器入口返回共享状态的引擎实例，集成方应协调扩展标识和撤销时机。

## 配方与场景

场景使用 `format: 'data-engine-scene'`、`version: 1` 和 `objects`。每个场景对象有唯一 `id` 和一个配方，可带 `parameters`、`valueOperators`、位置、旋转和缩放。坐标与长度单位由应用约定，旋转按 Three.js 弧度表示。

例如，可通过值算子按 **（内宽 − 根数 × 棂宽）÷（根数 + 1）** 计算窗棂间距。内宽 0.92、棂宽 0.02、根数 4 时，净间距为 0.168。应用应自行补充非负间距等业务约束。

## 保存与读回

`serializeScene(spec)` 将数据编码为 JSON 字符串，不会写入文件，也不验证业务语义。若调用失败会返回错误对象。`deserializeScene(text)` 解析 JSON 并检查场景外层格式，不恢复 JavaScript 扩展函数。读回后重新登记所需扩展，再调用 `engine.validateScene()` 或 `engine.assemble()`。应用负责持久化、扩展版本和迁移策略。

保存的场景数据可引用配方和登记标识，但不能单独保存登记代码、WebGL 资源或宿主应用状态。调用方还需管理资产来源和授权。

## 能力边界

扩展代码会在宿主 JavaScript 环境内执行。引擎不提供不可信扩展的隔离。JSON 外层格式检查不能代替资源、业务规则和依赖验证。`updateObject()` 当前重建整个场景图，不能据此承诺局部几何重建性能。文档说明与类型声明不替代实际源码和目标环境检查。
