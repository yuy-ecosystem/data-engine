# data-engine

面向 Three.js 的可编辑三维作品数据引擎。

[English](README.en.md) · [能力地图](docs/capabilities.md) · [架构与数据流](docs/architecture.md) · [扩展指南](docs/extend/README.md) · [yuy](https://github.com/YIncg03/yuy) · [yuy-civ](https://github.com/YIncg03/yuy-civ)

## 保存作品的构造方法

data-engine 将作品表达为可编辑、可验证、可重建的数据配方。配方保存对象、构件、参数、材质引用、种子和组合关系；运行时登记提供执行规则。重新加载时，宿主恢复所需登记和资产，重新求值、校验、构建，再由 Three.js 绘制。

这套构造模型包含四个相互协作的部分：

| 部分 | 职责 |
| --- | --- |
| **原语（primitive / value）** | 几何叶子与可复用输入，例如 BoxGeometry、LatheGeometry、尺寸、路径和种子。 |
| **算子（operation）** | 组合、变换、阵列、散布、切分、挤出、条件分支和模板展开。 |
| **求值器（evaluator）** | 运行值算子、代入参数和表达式、展开宏与模板，得到本次构建数据。 |
| **判据与验证（criteria / validation）** | 检查格式、参数、依赖、节点/深度/三角面预算及构建结果；宿主可继续添加尺寸、画面和业务验收规则。 |

数据描述“构造什么、各部分如何关联”，登记实现描述“规则如何执行”。分层设计使配方可在不同实例间复用，也让新增构件、材质和计算规则走同一扩展入口。

## 从配方到可编辑场景

1. **设计整体结构**：以 data-engine-scene v1 记录场景对象，每个对象有 ID、配方、实例参数和空间变换。
2. **登记构件与表面**：通过登记口添加几何原语、组合模板、值计算、材质、纹理和分层表面规则。
3. **发现依赖**：discoverAssets(engine, spec, options) 查询配方引用的对象、材质、原语、算子和值算子；engine.list(kind) 查看运行时登记。
4. **求值和验证**：`engine.buildRecipe()` 顺序运行值算子、代入参数和表达式，再展开宏并检查节点、参数、预算及纹理引用；`engine.validateScene()` 验证整个场景。
5. **构建和装配**：构建器将配方转换为 Three.js BufferGeometry 与材质。createSceneGraph() 按对象 ID 组织 Group 和 Mesh；createSceneGraphAsync() 支持分批、可见对象优先和取消。
6. **绘制和观察**：createScene() 创建相机、WebGL renderer 与基础灯光。createObserver(view) 捕获带版本的 PNG，并在同帧拾取对象、交点、面和材质索引。
7. **预览和采用修改**：createAuthoring() 以对象 ID 管理 add、update、remove；宿主展示 preview，再用 accept 采用或用 discard 放弃；无草稿时可用 undo 撤销已采用的修改。revision 防止过期提案覆盖新状态。
8. **保存和重建**：serializeScene() 输出已采用场景的 JSON；deserializeScene() 读回并检查外层格式。重建前恢复兼容登记与资产，再次验证和构建。

~~~text
整体设计 → 构件/材质登记 → 依赖发现 → 求值与验证
→ 几何/材质构建 → Three.js 场景图 → 观察与拾取
→ preview → accept / discard / undo → serialize → 重建
~~~

## 配方语法示例

同一配方可由多个场景对象复用，每个实例持有自己的参数和变换。

~~~js
import {
  createEngine, createSceneGraph, serializeScene, deserializeScene,
} from './src/index.js';

const recipe = {
  format: 'qpet-recipe',
  recipeVersion: 1,
  generator: 'qpet-recipe-build@1.0.0',
  seed: 9,
  budget: { nodes: 16, depth: 4, triangles: 96 },
  materials: { oak: { color: '#a47750', roughness: 0.72 } },
  root: {
    type: 'merge',
    children: [
      {
        type: 'array',
        count: { $param: 'count' },
        step: [0, 0.32, 0],
        child: {
          type: 'BoxGeometry',
          material: 'oak',
          parameters: { width: 0.8, height: 0.02, depth: 0.3 },
        },
      },
      {
        type: 'transform',
        transform: { position: [0, 0.8, 0] },
        child: {
          type: 'BoxGeometry',
          material: 'oak',
          parameters: {
            width: { $expr: 'width' },
            height: 0.04,
            depth: 0.34,
          },
        },
      },
    ],
  },
};

const scene = {
  format: 'data-engine-scene',
  version: 1,
  objects: [{
    id: 'rack',
    recipe,
    parameters: { count: 3, width: 0.9 },
  }],
};

function checked(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const saved = serializeScene(scene);
if (typeof saved !== 'string') throw new Error(saved.error.message);
const reopened = checked(deserializeScene(saved)).scene;
const graph = checked(createSceneGraph(createEngine(), reopened));
console.log(graph.objects.has('rack'));
~~~

示例中，BoxGeometry 是原语，merge、transform、array 是组合算子，$param 绑定实例层数，$expr 读取尺寸参数，oak 是材质令牌；seed 与 budget 是可追踪的构建输入。配方还支持 $when、$pick、$range、$each、$fold、$chunk、$op 和 $pathFrames；预装模板 splitRun、alongPath 可用于等分排布和沿路径装配。仓库提供 28 类预装叶子。参数、节点和预算详见[能力地图](docs/capabilities.md)。

## 十类登记口

官方示例和用户扩展可通过同一组入口加入能力。owner 用于来源记录和撤销归属。

| 登记口 | 定义与消费端 |
| --- | --- |
| registerPrimitive | 自定义几何叶子、参数约束、三角面估算和 build({ THREE, p })；由校验器与构建器消费。 |
| registerOperator | 可复用的 template 数据规则；由 $op 展开。 |
| registerMacro | 带参数的可复用节点子树；由内核展开和校验。 |
| registerValueOperator | 通过 run(state) 计算派生值；供 evaluateValue、runValueOperators 和 buildRecipe 使用。 |
| registerExpressionFunction | 为 $expr 增加表达式函数或宿主函数；由表达式求值器调用。 |
| registerMaterial | 登记颜色、粗糙度、金属度、透明度、发光和纹理引用；由材质解析器与纹理应用消费。 |
| registerMaterialBase | 登记基底 paint(S, p)，如陶土、石材或灰泥基础表面；由分层纹理组合器消费。 |
| registerMaterialFinish | 登记做工/工法 paint(S, p)，如轮制、刨削和施釉痕迹；由分层纹理组合器消费。 |
| registerTexture | 以 generate(ctx) 登记程序化纹理生成器；接入 generateTexture 和 applyTexture。 |
| registerLayeredTexture | 组合基底、做工、默认参数和可选层；由分层纹理流程消费。 |

十类 kind 为 primitive、operator、macro、valueOperator、expressionFunction、material、materialBase、materialFinish、texture、layeredTexture。泛型 register(kind, definition, owner) 提供同一注册路由；list(kind) 查询，unregister(kind, id, owner) 按归属撤销。字段与可运行扩展样例见[扩展指南](docs/extend/README.md)。

### 自定义原语、算子和值算子

`registerPrimitive({ id, params, triangles, build }, owner)` 定义几何叶子；`registerOperator({ name, template, params }, owner)` 登记数据模板；`registerValueOperator({ id, run }, owner)` 计算派生值。可运行的定义和读回核验见[能力地图的个人登记示例](docs/capabilities.md#api)。

## 材质、做工与种子

材质描述表达颜色、粗糙度、金属度、透明度、发光和纹理引用。分层纹理先调用 `base.paint(S, p)` 生成基础颗粒、孔隙和颜色变化；启用做工时，再调用 `finish.paint(S, p)` 叠加轮制、刨削或施釉等工艺特征。普通纹理由 generate(ctx) 直接生成像素；分层纹理组合已登记的基底与做工，可输出颜色、法线、粗糙度及遮蔽通道。

种子参与散布、噪声、边缘磕损和纹理生成。散布和噪声的随机值由节点路径、配方种子和节点种子共同决定，重排节点可能改变结果。纹理生成还使用引用种子、纹理 ID、纹理定义中的 `version`（默认 1）和规范化参数。复算需固定这些输入、实现、资产与执行顺序，并使用确定性函数；宿主应保存依赖版本。B003 的 clay.glazed 组合 jiangnan.clay 基底和 wheel 轮制做工，展示材质本体、基底与表面工艺如何协作。细节见[材质机制](docs/capabilities.md#materials)。

## Three.js 与协作关系

`createSceneGraph` 同步构建场景图，按对象 ID 组织 Three.js Group 和 Mesh，并加入半球光和方向光。`createScene` 再创建透视相机与 WebGLRenderer。程序纹理生成 DataTexture；浏览器图片资产异步解码，检查 `await graph.ready` 或 `await view.ready` 的结果，确认解码成功后再重绘。

Three.js 是本库的渲染基础设施。data-engine 专注构造数据、登记、求值、验证、场景装配、观察和创作接口；产品级相机策略、后处理、资源分发、交互界面、账号和云服务由宿主应用提供。yuy 是 AI 原生创作产品与生态入口；data-engine 专注构造数据与场景运行时；yuy-civ 聚焦过程资产、反馈和社会化协作协议。三者可组合使用，职责分层。

## 观察、预览与版本控制

用 `createObserver(view)` 创建观察器，调用 `capture({ revision, focusId })` 获取 PNG 截图和帧引用 `frameRef`。在同一观察器上调用 `pick({ frameRef, revision, x, y })`，即可取得对象 ID、世界坐标交点、距离、面索引和材质索引。坐标以截图左上角为原点，按宽高归一化到 0–1。相机、场景或版本变化后，重新截图。

接着上面的层架示例，先预览把 `rack` 从三层改为四层，再保存采用后的场景：

~~~js
import { createAuthoring } from './src/index.js';

const session = createAuthoring(createEngine(), reopened);
const draft = checked(session.preview({
  revision: session.context().revision,
  ops: [{
    op: 'update',
    id: 'rack',
    patch: { parameters: { count: 4, width: 0.9 } },
  }],
}));

// 宿主展示 draft.preview，用户确认后再采用。
checked(session.accept({ revision: draft.revision }));
const updated = serializeScene(session.snapshot());
~~~

`preview` 支持按对象 ID 添加、修改和移除对象。用最新的 `revision` 调用 `accept` 采用草稿，或调用 `discard` 放弃草稿；无草稿时可用 `undo` 撤销已采用的修改。会话拒绝过期版本。`snapshot()` 只返回已采用的场景，宿主负责同步视图，并在重建前恢复登记和资产。

## B003 案例：沿河商铺

沿河商铺用 34 类构件、126 次构件调用组成 45 个装配组，展示构件配方、装配表和程序化表面如何共同构成一栋建筑。

~~~sh
npm ci
npm run demo
~~~

在支持 WebGL 的浏览器打开 http://127.0.0.1:4173/。参见 [B003 文档](examples/b003/README.md)、[装配模型](examples/b003/model.js)和[实例测试](test/b003-model.test.js)。

## 配方与网格的表示方式

[存储对比工具](tools/compare-storage.js)和[测量方法](docs/storage-comparison.md)比较三种表示：配方、展开后的几何数据，以及带实例平移量的索引网格原型。规则阵列和程序化构件可用紧凑的配方保留数量、间距、尺寸、材质和种子，便于继续编辑。形状不规则或需要单独修改的部件可拆成独立对象或变体。测量结果对应文中的具体案例。

### 存储与传输对比

这些实测值显示了可编辑构造规则带来的载荷差异。每格为**原始字节 / gzip 字节**，只计内容载荷。

| 样例 | 配方 | 展开几何 | 索引原型 + 平移 |
| --- | ---: | ---: | ---: |
| 1 × 1 平面 | 227 B / 179 B | 144 B / 46 B | 108 B / 56 B |
| 120 个环面结 | 353 B / 249 B | 8,847,360 B / 714,200 B | 20,160 B / 12,691 B |

对 120 个环面结，配方相对展开几何约为 **25,063 倍原始体积**、约为 **2,868 倍 gzip 体积**。索引原型加平移相对展开几何的原始体积减少约 **99.77%**，gzip 体积减少约 **98.22%**。gzip 字节可以作为网络传输载荷的参考，实际传输还会受到协议和链路条件影响。

下面是仅按载荷比特数计算的理论传输时间下限，不含 HTTP、TLS 和往返延迟。

| 载荷 | 10 Mbps | 100 Mbps | 1 Gbps |
| --- | ---: | ---: | ---: |
| 353 B 配方 | 0.282 ms | 0.028 ms | 0.003 ms |
| 249 B gzip 配方 | 0.199 ms | 0.020 ms | 0.002 ms |
| 8,847,360 B 展开几何 | 7.078 s | 0.708 s | 0.071 s |
| 714,200 B gzip 几何 | 0.571 s | 0.057 s | 0.006 s |

同一配方可以被多个场景对象引用，每个对象保有自己的参数和变换。同一构件、材质或纹理登记也可以跨场景复用。阵列通过 `rows`、`columns`、`spacing` 和 `seed` 重建，修改这些参数可以整体变更阵列。需要单独编辑时，将目标拆成独立对象或变体。这里描述的是当前的配方、登记和重建模型，不声称已经提供通用 CDN、增量网络协议或自动量化压缩。

与 Blender 或 Unity 的定位不同，data-engine 重点保存可编辑的构造规则，并支持跨实例复建。网格导出、完整 DCC 能力和游戏编辑器生态仍由宿主提供。

## 当前能力范围

从配方求值、验证和场景构建，到拾取对象、预览修改、保存并重新构建，公开运行时支持完整的编辑流程。新增的通用模型运行时还支持对象、状态、关系、条件规则、确定性求值、版本和跨实例续算，并在构建前后检查显式依赖，发现失效时避免交付半成品。可用自定义原语生成几何，用模板算子组合构件，用值算子计算参数，再通过材质和纹理登记扩展表面效果。

扩展回调在宿主的 JavaScript 环境中执行，请只加载可信代码。各字段的实际用途见[能力地图](docs/capabilities.md)。

## 开发与共创

需要 Node.js 22 或更高版本。

~~~sh
npm ci
npm test
~~~

测试覆盖登记、配方校验与构建、材质纹理、场景生命周期、异步分批、观察拾取、创作版本、依赖发现、存储对比和 B003 实例。欢迎贡献配方、原语、算子、材质、纹理生成器、宿主适配器和回归测试。

[贡献指南](CONTRIBUTING.md) · [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls)

## 联系方式

邮箱：[contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)。加入 QQ 群可搜索元悠共创群 **1138467596**，或扫描二维码。

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="元悠 QQ 群 1138467596 二维码" width="280"></a>

## 许可

代码采用 [Apache License 2.0](LICENSE)。Three.js 和其他依赖的许可见[第三方许可](THIRD_PARTY_NOTICES.md)。
