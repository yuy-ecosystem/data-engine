# 数据引擎

[中文](README.md) · [English](README.en.md) · [源码](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

**把构造世界的方法保存为数据，让不同的模型接着创造。**

做出一组复杂的几何体，最费力的往往是找出尺寸、排列和形状之间的关系。数据引擎把这些关系写成可复用的算子，用少量带名参数保存作品。下一位创作者或模型可以从上次完成的地方继续，改管径、调间距、换排列，沿用已经验证过的构造方法。一次解决难题的成本就能由多次使用分担。

**同一组 120 个环面结的规则阵列**，实测完整配方为 **353 B**。相对展开几何缓冲的 **8,847,360 B**，几何载荷少约 **99.996%**。相对一份索引原型加 120 组平移的 **20,160 B**，少约 **98.25%**。这是未压缩的样例对比。[复算方法与反例](docs/storage-comparison.md)

## 面向 LLM 的可编程数据存储与转换

设计上，凡是能用数学描述并落实为可执行规则的结构、变化和关系，都可以用数据表达、覆写和重构。例如，曲线与截面可以生成几何，频率与振幅包络可以定义声音。**本仓库实现的是基于 Three.js 的三维路径**，从 JSON 配方构建网格和场景，在浏览器中渲染并读回画面。

LLM 原生的关键在于让模型直接操作有名字、有约束的创作对象。

- **生成器复用方法。** 原语构建几何，算子组合原语，值算子计算参数。缺一种部件时，可以在应用中登记新的 JavaScript 原语或算子，无需改引擎核心。
- **实例保留差异。** 配方引用生成器，场景对象各有 ID、配方和变换。修改共享规则会影响依赖它的重建结果。只改一件作品时，可以单独覆写该实例的参数。
- **工具提供反馈。** 能调用工具的弱模型可以查找可用构件、核对配方依赖、提出局部修改，再复算尺寸约束、检查实际渲染的 PNG，发现偏差就撤销或修正。运行时负责展开细节，模型无需逐个生成顶点。

个人模型也能提出新方法，验证后留下可复用的规则。强模型可以加速探索，已有规则每次执行都无需调用模型。复用能在多大程度上缩小不同模型的任务表现差距，仍需按任务对照验证。

## 作品和判断依据怎样一起积累

[数据引擎](https://github.com/YIncg03/data-engine)把构造能力和作品保存在模型之外。[Civ](https://github.com/YIncg03/yuy-civ)保留选择方法的依据，让多条路径连同适用条件、失败、反例、反馈和来源一起供后来者查阅。元悠是这条路线的应用与实践环境。用户创作、检验和纠正作品，自主选择共享哪些构件和经验。后来者取用、改造并反馈，两类积累都能随之更新。

例如，给栏杆增加立柱时，先固定两端和柱宽，预测等距布置后最大净距会缩小。只增加一根，读回各段净距和两端位置。若端点移动，先检查定位规则，再修正方法。把同一思路用于音序时，可以固定一小节的时长，在循环中多排一次鼓点，预测相邻起音的最大间隔会缩短。导出一小段，连同跨小节的间隔一起测量。若末尾仍有长空拍，就检查循环边界。能迁移的是定义约束、提出可被推翻的预测、做小实验、对照读回并归因更新的方法。起音检测和听感阈值需要声音领域的知识与重新测试。

两库可独立运行，无需接入元悠。可选的本地交换只检查文件结构和修改前后的差异。Civ 不调用引擎，其 `--export-civ` 即使收到外部文件也只导出内置样例。这个流程不会自动分享个人数据或训练模型。

## 动手改一扇窗

使用 Node.js 22 或更高版本，在仓库根目录运行以下命令。

~~~sh
npm ci
npm run demo
~~~

用支持 WebGL 的浏览器打开[本地示例](http://127.0.0.1:4173/)，在开发者控制台运行以下代码。两扇窗共用构造规则，示例只允许编辑主窗。

~~~js
const app = window.demo;
const side = () => JSON.stringify(app.query('window-side'));
const original = side();
console.log(await app.discover({ query: 'personal', limit: 10 }));
const draft = app.setMainParameters({ mainWidth: 1.5, barCount: 4 });
if (!draft.ok) throw new Error(JSON.stringify(draft.error));
console.log(app.context().parameters, side() === original);
app.capture({ focusId: 'window-main' });
~~~

预期读回 `mainWidth: 1.5`、`barCount: 4` 和 `true`，表示主窗宽 1.5 米、竖棂参数为 4，副窗查询结果未变。检查页面上的主窗近景。满意时点击“采用预览”→“保存场景”→“重载并继续改”，否则点击“撤销预览”。存档位于同一浏览器、同一来源的 `localStorage`。

在 [personal-model.js](examples/browser-demo/personal-model.js) 中，`model.register(engine)` 登记材质、`PersonalBlock` 和 `personalVerticalBars`，`model.scene()` 生成墙体与两扇窗。修改默认参数或构件后刷新页面即可试用。[studio.js](examples/browser-demo/studio.js) 让按钮和脚本共用带版本检查的预览、采用和读回流程。[点选、脚本与本地导出](examples/browser-demo/README.md)

## 存储测量

安装依赖后运行 `node tools/compare-storage.js`。下表为**原始字节 / gzip 字节**，压缩级别为 9。脚本将索引表示重新展开并逐字节核对几何属性。压缩结果可能随环境变化。

| 样例 | 三角面 | 配方 JSON | 展开几何 | 索引与复用 |
| --- | ---: | ---: | ---: | ---: |
| 1 × 1 平面 | 2 | 227 / 179 | 144 / 46 | 108 / 56 |
| 10 × 12 环面结 | 92,160 | 353 / 249 | 8,847,360 / 714,200 | 20,160 / 12,691 |

小平面直接存网格更小。阵列配方保留行列、间距和管径，改管径会影响整组。单独改一个结需要另存例外。复用网格可以直接改一组平移，也可以用规则生成平移表，进一步缩小体积。

**历史推算。** 一栋 159,090 个三角面的参照建筑，其装配与外观数据实测为 62,057 B。按 30 件去除贴图字节的资产平均每个三角面约 41.65 B 推算，等面数未压缩几何约 6,626,099 B，约为前者的 107 倍，装配与外观数据少约 99.06%。这组数据来自历史样本，并非同一建筑的两次导出，本仓库脚本只复算上表。

对比只计相应内容载荷，排除引擎、登记代码、贴图和文件封装。结果不能外推到整盘占用、游戏体积、显存或 Draco、meshopt 压缩网格。运行时仍要花时间生成网格。[测量细节](docs/storage-comparison.md)

## 如何选择交付方式

同样要在重开后单独调整一扇窗，选择取决于希望保留哪些编辑能力。

| 方式 | 可复用的内容 | 需要另行处理的部分 |
| --- | --- | --- |
| [glTF](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) | 节点可共享网格并独立变换，便于跨工具交付。 | 要保留窗棂生成参数，需附加数据或保留建模源文件。 |
| [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) | 共享几何和材质，逐实例变换，减少绘制调用。 | 可自行编写参数化生成器并设计存档格式。 |
| [Unity Prefab](https://docs.unity3d.com/cn/6000.0/Manual/prefab-instance-inspector-reference.html) | 复用对象层级，可保留、应用或还原实例覆盖。 | 构造参数与运行时存档取决于项目组件和脚本。 |
| [Unreal Blueprint](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprints-visual-scripting-in-unreal-engine) | 用节点图封装行为和构造逻辑，向实例开放变量。 | 项目定义生成方式和持久化规则。 |
| 数据引擎 | 直接保存可编辑配方、独立实例和变换，按规则重建。 | 应用管理可信扩展、版本迁移和持久化。 |

## 接口与重建

[Node 入口](src/index.js) `data-engine` 的 `createEngine()` 每次创建隔离实例。[浏览器入口](src/browser.js) `data-engine/browser` 返回模块共享实例。两者均导出 `createAuthoring`、`discoverAssets`、`createObserver`、`serializeScene` 和 `deserializeScene`。锁文件固定 Three.js 0.160.0。

场景 JSON 保存配方和引用，扩展函数与外部资产需另行提供。读回时先加载兼容登记项，再校验并构建。任意网格无法自动还原原始配方。`updateObject()` 目前会重建场景图。扩展在宿主环境执行，只加载可信代码，`owner` 标记不提供权限隔离。

[架构](docs/architecture.md) · [创作会话](docs/authoring.md) · [资源发现](docs/discovery.md) · [画面观察与选取](docs/observation.md) · [扩展指南](docs/extend/README.md) · [安全说明](SECURITY.md)

代码采用 [Apache License 2.0](LICENSE)。参阅[第三方许可](THIRD_PARTY_NOTICES.md)、[声明](NOTICE)和[商标说明](TRADEMARK.md)。许可不授予元悠商标权。请确认你有权使用输入资产、纹理和扩展代码。
