# 数据引擎

**数据引擎是元悠为大语言模型（LLM）设计的可编程存储与构建引擎。它把一件作品是怎样造出来的，留给下一位创作者和他的 AI。**

[中文](README.md) · [English](README.en.md) · [源码](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

[参与共创](#参与共创) · [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud) · 元悠 QQ 群 `1138467596`

想象你对 AI 说：“把沿河铺子改成茶馆。保留木作，给轮椅留条路。”AI 试着摆出几种桌椅布局，给你看效果。你选定一个方案，下一位创作者即使换了模型，也能接着改。

| B003 沿河商铺 · 浏览器整栋渲染 | B003 · 窗棂、木纹与瓦面 |
| --- | --- |
| ![B003 浏览器整栋渲染](examples/b003/assets/overview.png) | ![B003 原版窗棂、木纹与瓦面](examples/b003/assets/detail-before.png) |

**可运行案例** · [B003 沿河商铺：整栋渲染、材质近景与五种可复用构件](examples/b003/README.md) · [完整模型](examples/b003/model.js)

## 快速开始

需要 Node.js 22 或更高版本。在仓库根目录运行：

```sh
npm ci
npm run demo
```

在支持 WebGL 的浏览器打开 `http://127.0.0.1:4173/`。查看可运行的 B003 整栋建筑和材质近景，在同一机位修改窗棂、恢复原件或保存 PNG。本仓库可运行的是 B003 建筑演示。开头的 AI 对话是创作设想。

## 元悠：在玩中完成工作

元悠芥子中的柳桥渡口目前是早期流式世界技术演示。近处的环境先开放交互，随着探索逐步加载细节。

我们设想，个人 AI 伙伴能记住你的偏好，创作者能在工坊分享作品和可复用的方法。经你授权，伙伴还能通过 MCP 接入外部工具和工作流。比如在芥子里改造茶馆时，你可以从工坊沿用另一位创作者的木作。我们还设想开发一个插件，按选定的布局导出用料清单。

[Civ](https://github.com/YIncg03/yuy-civ) 是独立项目，用来沉淀、检验和改进可复用的方法。

## 工作方式

数据引擎把结构、参数、构件关系、材料做法和生成规则保存为可编辑配方。宿主可登记的[十类定义](docs/capabilities.md#registration)是原语、模板算子、宏、值算子、表达式函数、材质、材质基底、材质做法、纹理、分层纹理。创作者把这些定义组合成构件与装配。导入、转换、插件、MCP 接入和玩法由宿主扩展。

配方保存参数和引用，不内嵌生成器实现或版本包。复算需要兼容的已登记依赖和所引用的资产。序列化保留配方、实例和引用。

以 B003 的陶罐为例，罐身用的是 `clay-glaze` 材质。它的 `clay.glazed` 纹理以 `jiangnan.clay` 陶土为基底，用 `wheel` 这道做工画出轮制纹。想做配套的茶叶罐，可以复用这份材质，保留配方种子 `3047` 和纹理种子 `13`，沿用相同参数和兼容依赖。只换纹理种子，就能在保留陶土和做工的同时试出不同纹样。

宿主可以截图选取陶罐，用对象 ID 预览修改。用户采用草稿后，宿主用 `serializeScene` 保存 `snapshot()` 返回的已采用稿。读回时，`deserializeScene` 只检查外层结构，还需补齐兼容的登记与资产，重新校验、构建和绘制。

## 可复用的构造

命名参数让人和模型可以修改配方，再按规则重建。构件和装配组合柱、窗棂、柜台和瓦片等部件。材质可以引用程序纹理和图像资产。观察与选取接口让宿主捕获画面并识别对象。草稿编辑支持 `preview`、`accept`、`discard` 和 `undo`。异步场景构建可以优先处理可见对象，并取消后续批次。

## Token 平权

**Token 平权**就是让后来者把推理预算花在新决定上，不用为同样的试错反复付费。我们的愿景是推动 Token 平权，建设 AI 原生生态，逐步推进对现实世界的覆写。比如，店主实测铺面尺寸，在数字空间里试造几种布局，采纳其中一种交给木工现场施工，再把施工中改进的做法带回社区。

LLM 理解改造意图，数据引擎按配方复算布局，宿主据此从尺寸算出通道净宽。挪动桌椅后哪里可能拥堵，则是我们参考 [V-JEPA 2-AC](https://arxiv.org/abs/2506.09985) 探索的预测问题。预测还需用实际使用情况验证，本仓库没有提供训练好的 JEPA 模型。

## 可复算的存储对比

同一规则阵列包含 120 个环面结。完整配方为 **353 B**，一份索引原型加 120 组平移为 **20,160 B**，展开几何缓冲为 **8,847,360 B**。数字只比较这个样例的未压缩内容载荷，排除引擎、生成器登记代码、共享材质定义、贴图和封装。简单平面直接存网格更小。安装依赖后可运行 `node tools/compare-storage.js` 复算。[测量方法与边界](docs/storage-comparison.md)

| 样例 | 配方 JSON | 展开几何 | 索引原型与实例平移 |
| --- | ---: | ---: | ---: |
| 1 × 1 平面，2 个三角面 | 227 B | 144 B | 108 B |
| 10 × 12 环面结，92,160 个三角面 | 353 B | 8,847,360 B | 20,160 B |

## 参与共创

可以从一个小而具体的贡献开始：提交一份配方和前后对比图，或记录别人能复现的失败步骤。构件、材质、纹理、测试、适配器、示例和领域规则也都欢迎参与。请看[贡献指南](CONTRIBUTING.md)，浏览 [Issues](https://github.com/YIncg03/data-engine/issues) 和 [Pull Requests](https://github.com/YIncg03/data-engine/pulls)，或写信到 [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)。我们诚挚邀请你长期参与共创和维护。

优先通过邮箱联系：[contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)。也可以在下表找到我们：

| 平台 | 账号或入口 |
| --- | --- |
| 邮箱 | [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud) |
| X | [@YIncg03](https://x.com/YIncg03) |
| 小红书 | `qingxian_dev` |
| B站 | 轻弦_dev |
| QQ 群 | `1138467596` |
| 共创 | [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls) |

在 QQ 中搜索群号 `1138467596`，或扫描下方二维码加入元悠群交流。

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="元悠 QQ 群 1138467596 二维码" width="280"></a>

## 接口与安全

[Node 入口](src/index.js) 的 `createEngine()` 创建隔离实例；[浏览器入口](src/browser.js) 使用模块共享实例。锁文件固定 Three.js 0.160.0。大场景可以使用 `createSceneGraphAsync(engine, spec, { signal, objectsPerFrame, visibleIds, onBatch })`，同步的 `createSceneGraph` 仍可用。

扩展代码在宿主环境执行。引擎不会替宿主提供权限隔离、沙箱或资产许可判断。请只加载可信扩展，并确认有权使用输入资产、纹理和外部代码。图片资产在浏览器中解码，Node 环境不能直接解码图片。读回序列化作品时，需要重新提供兼容扩展与外部资产。

[能力地图](docs/capabilities.md) · [架构](docs/architecture.md) · [创作会话](docs/authoring.md) · [资源发现](docs/discovery.md) · [观察与选取](docs/observation.md) · [扩展指南](docs/extend/README.md) · [安全说明](SECURITY.md) · [贡献指南](CONTRIBUTING.md)

## 许可证

代码采用 [Apache License 2.0](LICENSE)。另见[第三方许可](THIRD_PARTY_NOTICES.md)、[声明](NOTICE)和[商标说明](TRADEMARK.md)。许可不授予元悠商标权。请确认有权使用输入资产、纹理和扩展代码。
