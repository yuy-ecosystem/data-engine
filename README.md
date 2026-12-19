# 数据引擎

**元悠是面向全球的 AI 驱动开放式创作与内容平台。** 用户自行选择模型，与 AI 伙伴共同创作；底层的数据引擎为 3D 内容提供可编程存储与构建。Node.js 和浏览器均可用同一套配方 API，保存结构、参数、构件关系、材料做法和生成规则，让作品可查看、可修改、可接续。

[English](README.en.md) · [源码](https://github.com/YIncg03/data-engine) · [yuy](https://github.com/YIncg03/yuy-harness) · [Civ](https://github.com/YIncg03/yuy-civ) · [参与共创](#参与共创)

| 这份引擎直接提供 | 元悠产品如何使用 | 开发者可以扩展 |
| --- | --- | --- |
| 3D 配方、参数、构件装配、材质纹理、校验构建、观察选取、预览采用撤回、序列化 | 芥子呈现持续流式世界技术演示；伙伴参与创作，工坊供人发现和复用获授权的方法 | 开发者可登记原语、算子、材料与纹理，并由宿主接入导入转换、插件、MCP 工具、玩法与社区服务 |

用户可以手动编辑，也可让自己选用的模型提出修改。配方保留作品的可编辑结构和引用，读回后用兼容登记与资产重新校验、构建；个人和获授权的社区方法都能由后来者接续。在元悠的三个项目中，数据引擎保存和构建场景配方，[yuy](https://github.com/YIncg03/yuy-harness) 提供连接模型、工具和宿主预览的早期 Harness 接口，[yuy-civ](https://github.com/YIncg03/yuy-civ) 用过程协议记录备选做法、结果与修订依据，方便后来者检验和复用方法。

## 一次有证据的参数改动

下面的多行示例用 `span` 参数构建窗楣石，并读取实际生成几何的包围盒宽度。修改前后读数分别为 `0.9` 和 `1.2` 个单位。

```js
import { Vector3 } from 'three';
import { createEngine } from './src/index.js';

const engine = createEngine();
engine.registerMaterial({ id: 'window-stone', color: '#778899' });

const recipe = {
  format: 'qpet-recipe',
  recipeVersion: 1,
  generator: 'qpet-recipe-build@1.0.0',
  seed: 9,
  budget: { nodes: 32, depth: 6, triangles: 5000 },
  root: {
    type: 'BoxGeometry',
    material: 'window-stone',
    parameters: { width: { $param: 'span' }, height: 0.12, depth: 0.18 },
  },
};

function measure(span) {
  const result = engine.buildRecipe(recipe, { parameters: { span } });
  if (!result.ok) throw new Error(JSON.stringify(result.validation));
  const geometry = result.meshes[0].geometry;
  geometry.computeBoundingBox();
  return geometry.boundingBox.getSize(new Vector3()).x;
}

console.log({ before: measure(0.9), after: measure(1.2) });
```

从[能力地图](docs/capabilities.md)和[创作会话](docs/authoring.md)开始，可了解值算子、节点组合与预览采用流程。

## 从目标到可验证配方

元悠把产品定位为面向全球的 AI 驱动开放式创作与内容平台。人可以自己选择模型，也可以亲自编辑，让 AI 伙伴参与创作。数据引擎负责把可理解、可检查、可继续修改的内容结构留下来。它也是一层外置认知底座：用户授权的偏好、过程、纠正、失败原因、适用条件和判据可以由宿主保存为可检索、可版本化的过程资产，供下一次工作继续参考。个人记忆、私人作品和社区共享范围由宿主管理，不能从这段引擎 API 推断为默认公开或自动训练。

四个概念要分开。**原语**保存值与结构，例如一个盒子的尺寸、材料基底或年数档。**算子**是对输入执行明确计算的代码函数，例如阵列、车削或材质做法。**求值器**按声明的维度和顺序编排算子，把材料、做法和年数求成运行时描述。**判据**保存目标读数、容差和一致性要求，用来核验结果。原语不执行算法，算子不伪装成数据文本，任意扩展也不能绕过登记、依赖和校验。

一个窗棂间距可以把四层串起来：原语给出窗洞内宽 `0.92`、棂宽 `0.02` 和棂数 `4`，值算子按 `（内宽 − 棂数 × 棂宽）÷（棂数 + 1）` 求得 `0.168`，构建规则按该值放置构件，判据再检查净间距是否非负且落在项目容差内。模型提出目标与动作，宿主决定是否展示和采用，实际结果仍以引擎校验、运行时构建和用户反馈为准。

## 配方怎样留下做法

配方可以组合柱、窗棂、柜台和瓦片等构件，也可以引用程序纹理和图像资产。命名参数让人和模型按规则重建，而不是为每次试错保存一份展开网格。宿主的创作会话提供 `preview`、`accept`、`discard` 和 `undo`。异步场景构建可以优先处理可见对象，并在需要时取消后续批次。

## 元悠怎样把它接成创作产品

芥子是早期持续流式世界技术演示，近处先可交互，细节随探索加载。产品方向是让用户在作品上直接选择和修改，让伙伴结合用户授权的记忆与工具协助创作，并在工坊发现获授权分享的作品与方法。MCP 是宿主连接外部工具的通道，元碎片与插件是产品扩展形态，均由宿主管理。

发展方向是 LLM 解读目标并提出动作，JEPA 式世界模型研究预测后果，运行时执行，再由实际反馈与判据验证。

账号、记忆、工坊、MCP Host、插件与社区协作由宿主产品实现。引擎 API 提供配方和登记能力；MCP 本身不是引擎登记类型。官方与用户扩展共用相应的登记、校验和构建规则。

## Token 平权与更长的方向

数据引擎与元悠平台的共同目标是建设一个 AI 原生生态。我们希望能力较弱或成本较低的模型也能复用强模型、人类创作者和社区积累的方法、构件、工作流和判据，并在每次创作中持续改进这些成果。

以上文的窗楣石为例，假如社区分享了经过验证的配方和尺寸判据，下一位创作者就能把有限的推理预算用在新的设计决定上。我们希望通过这样的复用与迭代，缩小不同模型在创作能力和使用成本上的差距，推动 **Token 平权**。

我们的长远愿景是让人们把在数字世界里反复推演、验证的设计付诸实施，**逐步推进对现实世界的覆写**。

## 实验案例：B003 沿河商铺

需要 Node.js 22 或更高版本。在仓库根目录运行 `npm ci`，再运行 `npm run demo`，并在支持 WebGL 的浏览器打开 `http://127.0.0.1:4173/`。案例展示整栋渲染、材质近景、对象选取、窗棂修改、恢复与 PNG 保存。

| B003 浏览器整栋渲染 | B003 窗棂、木纹与瓦面 |
| --- | --- |
| ![B003 浏览器整栋渲染](examples/b003/assets/overview.png) | ![B003 窗棂、木纹与瓦面](examples/b003/assets/detail-before.png) |

[案例说明](examples/b003/README.md) · [完整模型](examples/b003/model.js)

陶罐的四个可复用要素是材质 `clay-glaze`、基底 `jiangnan.clay`、做法 `wheel`、配方种子 `3047`（纹理种子 `13`）。沿用材质与配方，只调整纹理种子即可尝试不同轮制纹。

## 可复算的存储对比

同一规则阵列包含 120 个环面结。完整配方为 **353 B**，索引原型加 120 组平移为 **20,160 B**，展开几何缓冲为 **8,847,360 B**。这是该样例的未压缩内容载荷，排除了引擎、生成器登记代码、共享材质定义、贴图和封装。简单平面直接存网格更小。安装依赖后运行 `node tools/compare-storage.js` 复算，[测量方法与边界](docs/storage-comparison.md)说明了口径。

| 样例 | 配方 JSON | 展开几何 | 索引原型与实例平移 |
| --- | ---: | ---: | ---: |
| 1 × 1 平面，2 个三角面 | 227 B | 144 B | 108 B |
| 10 × 12 环面结，92,160 个三角面 | 353 B | 8,847,360 B | 20,160 B |

## 参与共创

从一个具体、可复现的贡献开始。提交配方和前后对比图，记录别人能复现的失败步骤，或补充构件、材质、纹理、测试、适配器、示例和领域规则。请看[贡献指南](CONTRIBUTING.md)，浏览 [Issues](https://github.com/YIncg03/data-engine/issues) 和 [Pull Requests](https://github.com/YIncg03/data-engine/pulls)，或联系 [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)。

欢迎加入共创，也诚邀愿意长期投入的贡献者一起维护这个引擎与它的生态。

| 平台 | 入口 |
| --- | --- |
| 邮箱 | [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud) |
| X | [@YIncg03](https://x.com/YIncg03) |
| 小红书 | `qingxian_dev` |
| B站 | 轻弦_dev |
| QQ 群 | `1138467596` |
| 代码协作 | [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls) |

在 QQ 搜索群号 `1138467596`，或扫码加入元悠群。

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="元悠 QQ 群 1138467596 二维码" width="280"></a>

## 接口、安全与边界

Node 入口的 `createEngine()` 创建隔离登记状态。浏览器入口使用模块共享实例。锁文件固定 Three.js 0.160.0。大场景可使用 `createSceneGraphAsync(engine, spec, { signal, objectsPerFrame, visibleIds, onBatch })`，同步的 `createSceneGraph` 仍可用。

扩展代码在宿主 JavaScript 环境执行。引擎不提供不可信扩展的权限隔离或代码沙箱，也不替宿主判断资产许可。只加载可信扩展，并确认有权使用输入资产、纹理和外部代码。图片资产在浏览器中解码，Node 环境不能直接解码图片。读回序列化作品时，宿主需要重新提供兼容扩展与外部资产。

[能力地图](docs/capabilities.md) · [架构与数据流](docs/architecture.md) · [创作会话](docs/authoring.md) · [资源发现](docs/discovery.md) · [观察与选取](docs/observation.md) · [扩展指南](docs/extend/README.md) · [安全说明](SECURITY.md) · [贡献指南](CONTRIBUTING.md)

## 许可证

代码采用 [Apache License 2.0](LICENSE)。另见[第三方许可](THIRD_PARTY_NOTICES.md)、[声明](NOTICE)和[商标说明](TRADEMARK.md)。许可不授予元悠商标权。请确认有权使用输入资产、纹理和扩展代码。
