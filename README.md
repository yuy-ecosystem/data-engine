# Data Engine · 三维作品的构造配方

[English](README.en.md) · [能力地图](docs/capabilities.md) · [参与共创](#参与共创)

两组层架用同一种板材、同一个层距。下次打开作品，怎样只给左架加一层？**把排板规则写进配方，把层数留给每个对象。** 读回场景后，按对象 ID 改一个参数，就能从新生成的几何量出改动。

[yuy（元悠）](https://github.com/YIncg03/yuy-harness) 是元悠的主开源项目，也是产品与生态共创入口，[data-engine](https://github.com/YIncg03/data-engine) 是可独立运行的作品构建子库，[yuy-civ](https://github.com/YIncg03/yuy-civ) 提供可选的经验协议。

## 读回两组层架，给左架加一层

使用 Node.js 22 或更高版本，在仓库根目录运行 `npm ci`。将以下代码保存为根目录下的 `shelves.mjs`，运行 `node shelves.mjs`。示例在内存中读写 JSON，用 Three.js 测量两组层板各自的包围盒，无需浏览器。

```js
import {
  THREE, createEngine, createSceneGraph, serializeScene, deserializeScene,
} from './src/index.js';

function checked(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const recipe = {
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
  seed: 9, budget: { nodes: 16, depth: 4, triangles: 96 },
  materials: { oak: { color: '#a47750' } },
  root: {
    type: 'array', count: { $param: 'count' }, step: [0, 0.32, 0],
    child: {
      type: 'BoxGeometry', material: 'oak',
      parameters: { width: 0.8, height: 0.02, depth: 0.3 },
    },
  },
};
const rack = (id, x) => ({ id, position: [x, 0, 0], recipe, parameters: { count: 3 } });
const scene = {
  format: 'data-engine-scene', version: 1,
  objects: [rack('left', -0.5), rack('right', 0.5)],
};

function heights(spec) {
  const graph = checked(createSceneGraph(createEngine(), spec));
  return ['left', 'right'].map(id => {
    const box = new THREE.Box3().setFromObject(graph.objects.get(id));
    return Number((box.max.y - box.min.y).toFixed(2));
  });
}

const saved = serializeScene(scene);
if (typeof saved !== 'string') throw new Error(saved.error.message);
const reopened = checked(deserializeScene(saved)).scene;
console.log(heights(reopened));
reopened.objects.find(item => item.id === 'left').parameters.count = 4;
console.log(heights(reopened));
```

按左、右顺序，输出为 `[ 0.66, 0.66 ]` 和 `[ 0.98, 0.66 ]`。板厚 0.02，相邻板中心相距 0.32。四块板之间有三个间隔，总高为 `3 × 0.32 + 0.02`。再做一组层架，仍可沿用这份配方，单独给它一个 ID、位置和层数。

试把最后的 `4` 改成 `9`。每块板有 12 个三角面，九块板需要 108 个，超过配方的 96 面预算。内核返回 `triangles-limit`，错误路径 `objects[0].recipe.root` 指向左架的阵列。

## 从配方到几何

| 环节 | 层架是怎样生成的 |
| --- | --- |
| [求值](src/runtime.js#L99) | 运行时按顺序执行对象指定的值算子，再将计算结果与实例参数代入 `recipe.root`。这里的 `$param` 取出当前层架的 `count`。 |
| [校验](src/vendor/recipe-kernel.cjs#L5189) | 内核展开宏，检查节点类型、参数和纹理引用，遍历节点树核对节点数、深度和预估三角面数。预算作用于单份配方。 |
| [构建](src/vendor/recipe-build.cjs#L1270) | `buildRecipe` 让 `array` 按步距排列 `BoxGeometry`，解析 `oak` 材质，返回几何与材质。直接调用时还要检查 `textureErrors`。 |
| [装配与显示](src/scene.js) | `createSceneGraph` 按对象 ID 组织 Three.js 网格和变换。浏览器中可用 `createScene` 配置相机和 WebGL 渲染器，再调用 `render()`。 |

普通阵列的位置由步距决定。换成散布或噪声时，[构建器](src/vendor/recipe-build.cjs#L82)会把配方种子、节点种子和节点路径组合成随机种子。调换节点顺序可能改变分布。要复现一次生成，需保留参数、种子和节点顺序，使用相同版本的确定性生成器和相同资产。

[Node 入口](src/index.js)每次调用 `createEngine()` 都建立独立的登记表。[浏览器入口](src/browser.js)在同一模块实例内共享引擎，需让浏览器能解析 `three`，可参考[示例页面](examples/browser-demo/index.html)。本仓锁定 Three.js 0.160.0。大场景可用 `createSceneGraphAsync` 分批构建，通过 `visibleIds` 优先处理可见对象，用 `signal` 取消后续批次。

## 从画面选取对象，预览和保存修改

**选中画面里的对象。** [资源发现](docs/discovery.md)能静态查找对象、材质和依赖。要从画面定位对象，用 [`createObserver(view)`](docs/observation.md) 的 `capture({ revision })` 取得 PNG 和 `frameRef`。调用 `pick({ frameRef, revision, x, y })` 时传入同一帧和版本，坐标从图像左上角起算，范围为 0 到 1。射线与该帧保存的几何相交后返回 `objectId`。版本不符、相机或几何已变时，重新取帧。

**预览并采用。** 用 `createAuthoring(engine, spec)` 开启[创作会话](docs/authoring.md)，按对象 ID 提交修改。将当前 `revision` 和操作列表 `ops` 交给 `preview`，用返回的场景显示候选版本。每次操作都沿用上次成功返回的新版本号。`accept` 把多轮预览合为一次变更，`discard` 丢弃预览，处理完预览后可用 `undo` 撤销已采用的变更。更新 `parameters` 时传入该字段的完整新值。

**保存并重建。** 把 `session.snapshot()` 交给 [`serializeScene`](src/serialization.js)，由宿主保存已采用场景的 JSON。预览和撤销历史留在会话中。`deserializeScene` 检查外层格式。上例将材质写在配方里，换一个引擎也能直接重建。使用外部依赖时，先恢复兼容的登记和资产，再校验、构建。图片由浏览器解码，检查场景图的 `await graph.ready` 结果后重绘。

## 复用生成器与表面做工

把板宽或层距也改写成 `$param`，同一棵节点树就能生成不同规格的层架。需要新形状时，用 `registerPrimitive` 声明参数约束、面数估算和构建函数。常用组合可以用 `registerOperator` 登记为模板，供多份配方按名称调用。

材质令牌可以指向配方内的定义，也可以通过 `registerMaterial` 共享。程序化纹理有两种写法。用 `registerTexture` 登记直接写像素的生成器，或先用 `registerMaterialBase` 和 `registerMaterialFinish` 登记基底与做工，再用 `registerLayeredTexture` 组合它们。这样，同一种料可以换做工，同一种做工也能用于兼容的基底。详见[扩展指南](docs/extend/README.md)和[架构与数据流](docs/architecture.md)。

## 构建实验 · B003 沿河商铺

在仓库根目录运行 `npm run demo`，用支持 WebGL 的浏览器打开 `http://127.0.0.1:4173/`。在材质近景中切换窗棂并恢复原件，可保存 PNG。要试同帧拾取、采用、撤销和读回，打开[双窗示例](examples/browser-demo/README.md)对应的 `http://127.0.0.1:4173/examples/browser-demo/`。

| 整栋装配 | 窗棂、木纹与瓦面 |
| --- | --- |
| ![沿河商铺整栋渲染](examples/b003/assets/overview.png) | ![改换窗棂前的材质近景](examples/b003/assets/detail-before.png) |

[完整模型](examples/b003/model.js)按组构建，每组有自己的种子和预算。[窗棂变体](examples/b003/model.js#L32)只改 G02 的 `style: 'straight'` 和 `cols: 5`。[独立查看器](examples/b003/viewer.js)缓存两版模型，方便从同一机位比较。

沿着[陶罐组](examples/b003/model.js#L835)的第一件 G101 可以追到表面生成规则。组配方用 `seed: 3047`，构件选用 `material: 'clay-glaze'`。[材质定义](examples/b003/model.js#L1198)通过 `texture.id` 引用程序化纹理 `clay.glazed`，纹理自己的 `seed` 为 `13`。[分层登记](examples/b003/model.js#L1747)将陶土基底 `base: 'jiangnan.clay'` 与轮制做工 `finish: 'wheel'` 组合起来。

想让轮纹更密，可在 `texture.params` 中提高 `wheelPitch`（默认 14），`wheel` 控制强度。想换一组表面随机细节，改 `texture.seed`。[纹理生成器](src/vendor/recipe-kernel.cjs#L3465)会结合配方种子、纹理种子、纹理 ID、版本和参数计算随机种子。同一材质定义会影响所有引用它的构件，若只改一个陶罐，在调色板中复制材质定义，给它单独的材质令牌，并将令牌加入该组的 `tokens`。

[实验说明](examples/b003/README.md) · [整栋与选件测试](test/b003-model.test.js) · [存储测量方法](docs/storage-comparison.md)（运行 `node tools/compare-storage.js` 对照配方、展开几何与索引原型加实例平移的载荷）

## 参与共创

欢迎带一份能复现的配方和预期尺寸来讨论，也欢迎提交生成器、材质、适配器和回归测试。我们邀请愿意长期维护引擎和示例的开发者一起参与。

[贡献指南](CONTRIBUTING.md) · [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls) · [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)

[X @YIncg03](https://x.com/YIncg03) · 小红书 `qingxian_dev` · B站 `轻弦_dev` · QQ 群 `1138467596`（扫码加入）

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="元悠 QQ 群 1138467596 二维码" width="280"></a>

## 许可与扩展安全

代码采用 [Apache License 2.0](LICENSE)，不授予元悠商标权。扩展在宿主 JavaScript 环境中执行，引擎不提供代码沙箱。只加载可信扩展，并确认拥有输入资产、纹理和外部代码的使用权。

[安全说明](SECURITY.md) · [第三方许可](THIRD_PARTY_NOTICES.md) · [声明](NOTICE) · [商标说明](TRADEMARK.md)
