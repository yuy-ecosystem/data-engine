# B003 沿河商铺与可复用选件

DeepSeek 实验中的酱园沿用既有构件库，在本栋新增了酱菜坛、杆秤等器物。公开版保留 34 种构件的参数与算子树，按 45 组、126 次调用装配。其他模型可读取同一组数据，调整参数后用同一引擎重建。无需运行推理服务。

```js
import * as THREE from 'three';
import { buildB003, buildB003Part } from './model.js';

const shelf = await buildB003Part(THREE, 'G58', { shelves: 6 });
const shop = await buildB003(THREE);
const changed = await buildB003(THREE, { variant: true });
```

将任一结果的 root 加入场景。改件仅将二层三组方格窗改为直棂。独立件以本栋第一处实例为默认值，去掉装配位姿。长度以米计。

|选件|装配出处|可改参数示例|
|---|---|---|
|G02 槛窗格心|sash|style 取 grid 或 straight，cols 取 2–6|
|G52 卷草雀替|sparrow-eave|arms 取 1 或 2，armLen 取 0.3–0.9|
|G58 木货架|shelves|shelves 取 1–10，len 取 0.6–8|
|G101 酱菜坛|shop-goods-jars|seal 取 0–4，chip 取 0 或 1|
|G105 杆秤|shop-goods-counter-tools|rodL 取 0.35–0.8，panD 取 0.1–0.26|

台基顶中心为原点，Y 向上，正面朝 +Z。整栋可从 (10, 7, 19) 看向 (0, 4, 0)，窗格近景从 (0, 4.7, 9) 看向 (0, 4.7, 4.4)。

公开版固化装配尺寸和锚点求值结果。使用原例默认盒体的 2 毫米切角，保留显式边型。外部青砖贴图换成 128 像素程序青砖，青石降至 256 像素。未移植平台的属性混色、夜光、动态细节层级和场地环境。
