# 扩展指南

[项目首页](../../README.md) · [English](../../README.en.md) · [架构与数据流](../architecture.md) · [能力地图](../capabilities.md) · [English reference](../capabilities.en.md)

先调整实例参数或配方。需要新的几何、材质或计算规则时，使用引擎登记口。公开登记、真实消费端和未实现边界见[能力地图](../capabilities.md)。扩展回调在当前 JavaScript 环境执行，owner 是归属标记，不是安全沙箱。

## 登记个人构件并构建

从仓库根目录运行下面的 Node ES 模块，确认构件登记后真正进入场景图。

```js
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph } from './src/index.js';

const engine = createEngine();
const owner = 'my-model';
assert.ok(engine.registerMaterial({ id: 'mywood', color: '#765432' }, owner).ok);
assert.ok(engine.registerPrimitive({
  id: 'MyBeamGeometry',
  params: { width: { kind: 'number', def: 0.5, min: 0.1, max: 3 } },
  triangles: () => 12,
  build: ({ THREE, p }) => new THREE.BoxGeometry(p.width, 0.08, 0.06),
}, owner).ok);
const recipe = {
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 7,
  budget: { nodes: 16, depth: 6, triangles: 1000 },
  root: { type: 'MyBeamGeometry', material: 'mywood', parameters: { width: 1.2 } },
};
const spec = { format: 'data-engine-scene', version: 1, objects: [{ id: 'beam', recipe }] };
const graph = createSceneGraph(engine, spec);
assert.equal(graph.ok, true, JSON.stringify(graph.errors));
assert.equal(graph.objects.size, 1);
const mesh = graph.objects.get('beam').children[0];
assert.ok(mesh.isMesh && mesh.geometry.getAttribute('position').count >= 3);
mesh.geometry.computeBoundingBox();
assert.ok(Math.abs(mesh.geometry.boundingBox.max.x - mesh.geometry.boundingBox.min.x - 1.2) < 1e-6);
assert.equal(mesh.material.color.getHexString(), '765432');
graph.scene.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
```

`registerPrimitive` 的 `build` 必须返回真实 Three.js 几何。`registerOperator` 展开 `template` 数据，不能执行任意几何代码。用自定义叶子和模板算子组合新增构建规则。`registerMacro` 展开可复用子树，`registerValueOperator` 和 `registerExpressionFunction` 为配方提供计算结果。

## 保存、重载和重新登记

场景 JSON 只保存对象、配方、参数和变换，不包含登记回调或图片字节。应用应将扩展函数、owner、版本和依赖一起保存，在反序列化场景后、调用 `validateScene` 或构建前，重新运行同一登记函数。完整的双实例编辑、存档、重新登记和读回示例见[能力地图的扩展 API 部分](../capabilities.md#api)。Node 每次 `createEngine()` 创建隔离登记表。浏览器入口在同一模块实例内共享登记表。

## 登记口与真实消费端

- `registerMaterial` 由材质解析器与构建器消费。贴图可引用生成器 ID 或图片资产哈希。`materialFor` 只创建材质对象，不应用贴图。
- `registerTexture` 接入 `applyTexture`。逐项检查 `textureReport`、`textureErrors` 和材质通道。登记描述中的贴图也会被消费。
- `registerMaterialBase` 和 `registerMaterialFinish` 只由分层纹理组合器调用，不会单独修改材质或网格。
- `registerLayeredTexture` 组合已登记的基底和做法。
- `unregister(kind, id, owner)` 按逆依赖顺序撤销登记，不会销毁现有网格或清空所有缓存。
- 预留的 CSG、SDF、地形、树、L-system、减面和简化名称没有默认几何消费者。自行实现为 `registerPrimitive` 叶子，再用数据模板组合。
- `light` 记录不会自动变成点光源。粒子与动画只附着元数据。效果库缺失时会报告回退。LOD 字段仅验证数据，不切换或简化构建网格。
- 平台认证、云存储、MCP Host、社区协作和工作流编排由宿主应用实现，开源引擎不提供这些服务。

图片资产使用 `texture: { asset: hash }`。浏览器构建需要资产适配器。检查 `await graph.ready` 或 `await view.ready`，确认最终解码成功后再视作场景就绪并重绘；失败结果会定位到对象与材质。Node 不提供图片解码，会返回 `texture-no-dom`。缺失图、解码失败或其他回退不能算贴图成功。`createSceneGraph` 对构建错误、空网格和同步贴图回退返回带对象路径的失败。

## 扩展回归

1. 检查合法、边界及非法登记结果和错误码。
2. 构建完整配方，确认网格有有限顶点并检查材质和贴图状态。
3. 修改两个实例中的一个，确认另一个及存档数据不变。
4. 保存并解析场景，在新 Node 引擎重新登记依赖，再校验和构建，比较实际尺寸与材质。
5. 撤销登记后再次构建，确认缺失依赖返回错误。
6. 浏览器渲染或图片解码改动走仓库资源闸运行 Playwright 回归。真实 WebGL 像素和修改后回看不能由 Node 构建替代。

字段约束和调用示例以[能力地图](../capabilities.md)及源码为准。宿主需保存扩展代码和版本并处理迁移。
