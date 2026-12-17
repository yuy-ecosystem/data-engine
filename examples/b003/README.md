# B003 沿河商铺与可复用选件

[浏览器整栋](assets/overview.png) · [改件前材质近景](assets/detail-before.png) · [完整模型](model.js) · [引擎能力地图](../../docs/capabilities.md)

## 实验与公开移植

![DeepSeek 实验原始渲染：左为 2026 年 12 月 11 日正面，右为 12 月 9 日较早的转角版本](../../docs/b003/shop.jpg)

*两幅图是不同版本的原实验出图裁切，未补绘或调色。*

DeepSeek V4.1 Flash 使用数据引擎搭建这栋酱园。它复用了 Claude 留下的建造经验和部分构件生成器，按图纸装配、渲染，再按反馈修订。实验没有另行导入美术素材，也没有使用 Blender 等外部建模工具。照片只用作视觉参考。

![B003 实验室渲染中的构件与材质近景](../../docs/b003/detail.jpg)

[瓦当与滴水](../../docs/b003/tiles.jpg) · [木柱与柜台](../../docs/b003/shop-floor.jpg) · [楼梯与梁架](../../docs/b003/stairs.jpg) · [楼板木纹](../../docs/b003/planks.jpg)

面宽 9.5 米，三开间，两层，下店上宅。每垄盖瓦有弧面，瓦当和滴水分别定义尺寸与位置。下一栋建筑可以复用铺瓦方法，并调整瓦距、搭接和出檐。

实验可使用随包的 Poly Haven 青砖贴图；公开移植改用 `brick.grey` 程序生成 128 像素青砖，青石纹理为 256 像素。示例仍依赖仓库声明的 Three.js 包，不能据此概括为“没有外部依赖”。材质、光照和镜头与实验不同。公开版固化装配尺寸和锚点求值结果；缺省盒体通过 `ShopBoxGeometry` 加 2 毫米切角，显式 `edge: 'sharp'` 保留尖角。平台实验中的属性混色、夜光、动态细节层级和场地环境未移植。

## 同一处改动，三栋建筑如何验证

多件木构的边缘偏锐。DeepSeek 把问题缩小到一个盒子：参数表把没写的边型填为 `sharp`，建造器却要在边型缺省时才走默认切角。直调实验室内核，传入边型登记表和几何扩展，单位盒的三种输入分别得到 12 个三角面（显式尖角）、44 个（省略边型）和 300 个（显式 `chamfer`）。

2026 年 12 月 17 日，我们在同一实验室工作副本里复算。每次在独立 Node 进程构建，只改变解释器是否移除 `sharp`。六次构建检查均正常退出。

| 建筑 | 不含该行（三角面） | 保留该行（三角面） |
|---|---:|---:|
| B003 | 221,404 | 455,804 |
| B001 | 159,090 | 307,986 |
| B002 | 261,486 | 479,470 |

共同原因能解释三栋建筑的变化，也带来几何开销。切角值不值得，仍须看轮廓、高光和运行表现。实验室按值删掉 `sharp`，不能区分系统补值与作者明确选择的尖角。这里的[独立移植](model.js)在补值前只包装未指定边型的盒体。移植整栋为 457,824 个三角面，比实验室多 2,020 个，不是逐网格复刻。

**公开版保留历史网格。** 上述 300 面来自接入几何扩展的实验室单位盒。当前示例未接入可选的外部 `RoundedBoxGeometry` 构造器，两件 G15 方柱础的底盒虽写了 `edge: 'chamfer'`，仍各为 12 面直边盒。它们也不走缺省的 2 毫米切角。

`buildB003()` 只返回 `{ root }`，不转发 `legacy-box-chamfer`。构建自己的配方时，可从 `engine.buildRecipe(recipe)` 成功结果的 `warnings` 或 `validation.warnings` 查看警告和节点路径。需要实体圆角时，参见 [`edge: 'round'` 和 `RoundedBoxGeometry` 示例](../../docs/capabilities.md#box-edges)。

## 怎么决定改几何、材质还是装配

- **轮廓不清，先定位构件。** 檐口原先被归因于 `darkMaterial`。它只控制卧瓦底板，瓦当和滴水引用的是 `TILE` 材质。经反馈，瓦当圆周分段从 10 增至 16，半径系数从 0.40 调到 0.42，位置前移 15 毫米。看[檐口近景](../../docs/b003/tiles.jpg)时，分开判断圆形轮廓和瓦色。
- **局部偏色，先检查继承。** 第七轮把楼板偏色追到桐油老化的目标色，通过继承江南标准的局部配置包调整。留存图的楼板样区红、蓝通道均值之差约为 +18，这是该样区的一次测量。
- **参数存在，先确认落在哪块面。** 实验给 `wood-counter` 增加了斑块和环形分布。展开配方显示两个柜身 `body` 使用它，两块台面 `top` 却用没有这两项的 `wood-dark`。从目标面反查材质槽，能避免反复调整没有接到台面的水渍参数。

### 用生成结果检验公式

12 月 17 日，我们重建了实验室配方，与留存的展开数据逐组核对。

| 设计意图 | 实际配方 | 下一步怎么验证 |
|---|---|---|
| 五层货架各有厚薄 | 两架、五层、每层两块半板，20 块全是 35.0025 毫米。原复核纸算的五种厚度未出现。 | `j*7-(j*7/5)*5` 用普通除法，五层里都为零。对展开后的厚度去重。 |
| 榫头外伸 8 毫米 | 宽 16 毫米，中心内退 3 毫米，外伸 5 毫米。 | 量榫端到侧板外表面的距离，侧面特写再验形态。 |
| 不同楼板深浅有别 | 37 块板的 `fire` 输入约为 0.23，转成单精度后仅一个值。 | `i*37-(i*37/11)*11` 同样抵消。分开检查逐板输入、纹理和光照。 |

楼板证明脚本曾在中断后留下关闭配置，后来已恢复。存档开关图每隔两像素采样，RGB 绝对差之和大于 6 的点有 143,077 / 270,000（52.99%），每点差值之和的均值为 13.42。两图却分别显示 66 件、259,661 面和 46 件、241,948 面。脚本沿用旧基准帧，无法把这些差异归因于一个开关。

复验应固定版本、场地、镜头、光照与种子，连续生成开、关、再开三张图。分别对照目标表面和未改表面，最后重新加载交付配置。上述属性混色属于实验室路径，下面只演示本仓库提供的构件参数。

### 用当前示例复验一次

在示例页控制台执行下列代码，检查整栋的分组、贴图与独立选件。取自同一装配组的两个酱菜坛只改变封口和缺口参数。这里只检查几何，画面对照使用下方浏览器入口。

```js
{
  const THREE = await import('three');
  const { buildB003, buildB003Part } = await import('/examples/b003/model.js');
  const shop = await buildB003(THREE);
  const jars = shop.root.getObjectByName('shop-goods-jars');
  const before = await buildB003Part(THREE, 'G101');
  const after = await buildB003Part(THREE, 'G101', { seal: 3, chip: 1 });
  const signature = root => root.children.map(mesh =>
    Array.from(mesh.geometry.attributes.position.array).join(',')).join('|');
  console.log({
    groups: shop.root.children.length,
    mapped: jars.children.some(mesh => mesh.material.map?.isDataTexture),
    geometryChanged: signature(before.root) !== signature(after.root),
  });
}
```

预期得到 `groups: 45`、`mapped: true` 和 `geometryChanged: true`。仓库内还可运行 `node --test test/b003-model.test.js`，检查独立选件参数变化、纹理通道和整栋三角计数。

## 运行示例

从仓库根目录运行，需 Node.js 22 或更高版本：

```sh
npm ci
npm run demo
```

在支持 WebGL 的浏览器打开 `http://127.0.0.1:4173/`。选择材质近景，再切换窗棂版本，可从同一机位比较窗棂和檐口。拖动旋转、滚轮缩放、右键平移。可恢复原件或保存 PNG。

首页两张 PNG 来自公开版 [WebGL 回归脚本](../../tools/b003-browser.mjs)。按[工作流](../../.github/workflows/ci.yml)准备 Playwright 和 Chromium 后，在根目录运行 `node tools/b003-browser.mjs`。取默认输出目录 `work/b003-evidence/` 的 `overview.png` 和 `detail-before.png`，保留原分辨率和改件前机位。脚本使用 SwiftShader，浏览器版本和渲染环境可能影响像素。

## 五种独立选件

以下模块代码以本目录为基准。公开版保留 34 种构件的参数与算子树，整栋按 45 组、126 次调用装配。以下选件可脱离整栋单独构建，默认尺寸取自商铺中的首个实例并移除装配位姿。长度以米计。

```js
import * as THREE from 'three';
import { buildB003, buildB003Part } from './model.js';

const bracket = await buildB003Part(THREE, 'G52', { arms: 1 });
const scale = await buildB003Part(THREE, 'G105', { rodL: 0.72 });
const shop = await buildB003(THREE);
const changed = await buildB003(THREE, { variant: true });
```

将任一结果的 `root` 加入场景。改件只把二层三组方格窗改为直棂。

| 选件 | 装配出处 | 可改参数示例 |
| --- | --- | --- |
| G02 槛窗格心 | `sash` | `style` 取 `grid` 或 `straight`，`cols` 取 2–6 |
| G52 卷草雀替 | `sparrow-eave` | `arms` 取 1 或 2，`armLen` 取 0.3–0.9 |
| G58 木货架 | `shelves` | `shelves` 取 1–10，`len` 取 0.6–8 |
| G101 酱菜坛 | `shop-goods-jars` | `seal` 取 0–4，`chip` 取 0 或 1 |
| G105 杆秤 | `shop-goods-counter-tools` | `rodL` 取 0.35–0.8，`panD` 取 0.1–0.26 |

台基顶中心为原点，Y 向上，正面朝 +Z。整栋观察位置为 `(10, 7, 19)`，看向 `(0, 4, 0)`；窗格近景位置为 `(0, 4.7, 9)`，看向 `(0, 4.7, 4.4)`。
