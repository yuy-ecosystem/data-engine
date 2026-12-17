# 场景画面观察

`createObserver` 已从 Node 与浏览器公开入口导出，可直接与 `createScene` 返回的运行视图配合使用。视图包含场景、相机、渲染器、创建时使用的 canvas 和对应 Three.js 命名空间。也可以从 `src/observation.js` 显式导入。

```js
import { createEngine, createScene, createObserver } from '../src/index.js';

const engine = createEngine();
const view = createScene(engine, sceneSpec, { canvas });
if (!view.ok) throw new Error(JSON.stringify(view.errors));

const observer = createObserver(view);
const panorama = observer.capture({ revision: 12 });
if (panorama.ok) {
  // panorama.image 是这次 WebGL 绘制得到的 PNG data URL。
  const hit = observer.pick({ frameRef: panorama.frameRef, x: 0.5, y: 0.5, revision: 12 });
  console.log(hit);
}

const closeView = observer.capture({ revision: 12, focusId: 'window-a' });
observer.dispose();
view.dispose();
```

`capture()` 同步绘制当前场景并读取 canvas 的 PNG。只有浏览器 WebGL canvas 能真实导出 PNG 时才返回 `ok: true`。无 WebGL context、丢失的 context、canvas 导出异常或无有效几何都会返回明确错误。近景通过临时相机对准 `view.objects` 中对应的对象生成，截图完成后会把画布恢复到原机位。原 camera、场景对象和当前 spec 不会被相机取景流程改写。

每次成功结果含 `frameRef`、`image`、像素宽高和调用方提供的 `revision`。frameRef 只在当前 observer 中有效，最多保留 8 帧，每帧最长保留 2 分钟。超限时最早的帧会释放。调用方应把截图和 frameRef 一起交给 AI 或其他观察者。图片送达只说明图像字节已交给调用方，不能证明图片已发送、对方已收到或已理解。

`pick()` 的 `x` 和 `y` 是相对于截图左上角的 0 到 1 归一化坐标。它对截图时复制的网格几何执行 Three.js 射线检测，并返回最近可见网格的 `objectId`、世界坐标交点、距离和面索引。`objectId` 来自 `createSceneGraph()` 保存的对象组映射。场景变换、几何、可见性、材质可见状态、相机或投影矩阵发生变化时，旧帧会以 `frame-stale` 拒绝。调用方 revision 与帧 revision 不同也会拒绝，避免用过期草稿误选对象。

失败结果使用 `{ ok: false, error: { code } }`。常见错误包括 `revision-required`、`revision-mismatch`、`normalized-point-required`、`frame-expired-or-unknown`、`frame-stale`、`no-geometric-hit`、`capture-unavailable` 和 `geometry-budget-exceeded`。动态蒙皮、实例化及变形网格目前会返回 `unsupported-dynamic-geometry`，避免把不完整快照误报为命中。

该模块给出几何命中证据，不解析材质纹理、透明排序、后处理、遮挡语义或对象业务含义。无 DOM 单测使用真实 Three.js 几何验证射线定位和失效拒绝。真实浏览器 WebGL 截图与集成验收由集成项目负责。
