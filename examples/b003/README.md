# B003 沿河商铺与可复用选件

## 实验与公开移植

![DeepSeek 实验原始渲染：左为 2026 年 12 月 11 日正面，右为 12 月 9 日较早的转角版本](../../docs/b003/shop.jpg)

*两幅图是不同版本的原实验出图裁切，未补绘或调色。*

DeepSeek V4.1 Flash 使用数据引擎搭建这栋酱园。它复用了 Claude 留下的建造经验和部分构件生成器，按图纸装配、渲染，再按反馈修订。实验没有另行导入美术素材，也没有使用 Blender 等外部建模工具。照片只用作视觉参考。

![B003 实验室渲染中的构件与材质近景](../../docs/b003/detail.jpg)

[瓦当与滴水](../../docs/b003/tiles.jpg) · [木柱与柜台](../../docs/b003/shop-floor.jpg) · [楼梯与梁架](../../docs/b003/stairs.jpg) · [楼板木纹](../../docs/b003/planks.jpg)

面宽 9.5 米，三开间，两层，下店上宅。每垄盖瓦有弧面，瓦当和滴水分别定义尺寸与位置。下一栋建筑可以复用铺瓦方法，并调整瓦距、搭接和出檐。

实验室配置可引用引擎随包的 Poly Haven 青砖贴图。此公开移植改用 `brick.grey` 程序生成 128 像素青砖，不依赖外部美术素材、平台账号或模型服务；青石纹理降至 256 像素。材质、光照和镜头与实验不同。公开版固化装配尺寸和锚点求值结果，使用默认盒体的 2 毫米切角并保留显式边型。平台实验中的属性混色、夜光、动态细节层级和场地环境未移植。

## 运行示例

从仓库根目录运行，需 Node.js 22 或更高版本：

```sh
npm ci
npm run demo
```

在支持 WebGL 的浏览器打开 `http://127.0.0.1:4173/`。选择材质近景，再切换窗棂版本，可从同一机位比较窗棂和檐口。拖动旋转、滚轮缩放、右键平移。可恢复原件或保存 PNG。

## 在自己的场景中生成构件

在示例页面的开发者控制台运行下列代码。它按商铺的木料和装配规则单独生成六层货架。将 `6` 改为 `4` 后再次执行，会创建另一件独立对象。

```js
{
  const THREE = await import('three');
  const { buildB003Part } = await import('/examples/b003/model.js');
  const { root, args } = await buildB003Part(THREE, 'G58', { shelves: 6 });
  console.log(root, args.shelves);
}
```

`root` 是可传给 `scene.add(root)` 的 Three.js 对象。此代码只创建对象，不会修改页面中显示的商铺。

## 五种独立选件

公开版保留 34 种构件的参数与算子树，整栋按 45 组、126 次调用装配。以下选件可脱离整栋单独构建，默认尺寸取自商铺中的首个实例并移除装配位姿。长度以米计。

```js
import * as THREE from 'three';
import { buildB003, buildB003Part } from './model.js';

const shelf = await buildB003Part(THREE, 'G58', { shelves: 6 });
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
