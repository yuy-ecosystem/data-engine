# 浏览器接口回归夹具

公开案例见 [B003 整栋商铺与材质近景](../b003/README.md)。本目录保留旧版接口回归所需的文件和维护说明。

## 启动

只需克隆此公开仓库并安装公开依赖，无需账号、模型服务、元悠产品或 yuy-civ。在仓库根目录使用 Node.js 22 或更高版本运行。

```sh
npm ci
node tools/serve-browser-demo.js
```

浏览器打开 `http://127.0.0.1:4173/examples/browser-demo/` 进入双窗测试。根路径默认展示 B003 沿河商铺。服务仅绑定 `127.0.0.1`，默认端口 4173，可用 `PORT` 环境变量覆盖。

## 测试输入

编辑 `examples/browser-demo/personal-model.js` 并刷新页面。这个普通 JS 文件集中承载个人材质、图元、算子、场景和可编辑参数，无需修改内核。

- `model.params` 给出默认主窗宽度、竖棂数量和材质颜色。
- `model.register(engine)` 登记个人材质、`PersonalBlock` 图元与 `personalVerticalBars` 模板算子。可在图元的 `build({ THREE, p })` 中换成自己的几何。
- `model.scene({ mainWidth, barCount })` 用同一个 `makeWindow` 配方创建 `window-main` 和 `window-side` 两个实例。主窗参数可变，副窗保持独立。
- `model.parameters(spec)` 从当前配方读回可编辑值，`model.validateParameters(params)` 限定公开参数范围。改用其他参数时同步修改这两处及页面控件。

测试输入只使用仓库文件。

## 换成自己写的竖棂

在 [personal-model.js](./personal-model.js) 的 `model.register(engine)` 内，保留 `PersonalBlock` 的登记，在 `checked(engine.registerOperator(...))` 之前插入以下代码。它用沿 Y 轴的十二边圆柱生成椭圆截面的竖棂，侧面和两个端盖合计 48 个三角形。

```js
checked(engine.registerPrimitive({
  id: 'PersonalRoundBar', label: '椭圆截面竖棂',
  params: {
    width:  { kind: 'number', def: 0.035, min: 0.02, max: 8 },
    height: { kind: 'number', def: 1.27,  min: 0.02, max: 8 },
    depth:  { kind: 'number', def: 0.1,   min: 0.02, max: 2 },
  },
  triangles: () => 48,
  build: ({ THREE, p }) => new THREE.CylinderGeometry(0.5, 0.5, 1, 12)
    .scale(p.width, p.height, p.depth),
}, this.owner));
```

只在 `personalVerticalBars` 的 `$each` 模板中，把 `child: { type: 'PersonalBlock',` 换成 `child: { type: 'PersonalRoundBar',`。保留后面的材质和参数映射，保留 `scene()` 中的 `box`。刷新后，两扇窗的重复竖棂都使用新图元，墙、窗框和固定中柱仍用方块。若要换自己的形状，让 `build` 返回几何体，并同步调整 `triangles` 预算。

[demo.js](./demo.js) 先调用 `createEngine()` 和 `model.register(engine)`，再由 [studio.js](./studio.js) 将 `model.scene()` 的初稿交给 `createScene(engine, spec, { canvas, width, height, background })`。编辑时，`window.demo.setMainParameters({ barCount: 4 })` 重新生成主窗配方，工作台用原视图的 `updateObject` 和 `render()` 显示预览。采用后可继续用相同接口修改，无需单独创建渲染器。图元是本地 JS 登记的，场景 JSON 只保存配方和参数。只运行可信的个人脚本。

替换后，在已安装依赖的仓库根目录运行以下命令。默认配方下，主窗的 3 根和 4 根重复竖棂分别对应整扇窗 216 和 264 个三角形，副窗始终为 168。这里构建 Three.js 场景图，不需要浏览器。

```sh
node --input-type=module -e "import {createEngine,createSceneGraph} from './src/index.js'; import {model} from './examples/browser-demo/personal-model.js'; const e=createEngine(); model.register(e); for(const barCount of [3,4]) { const g=createSceneGraph(e,model.scene({barCount})); if(!g.ok) throw Error(JSON.stringify(g.errors)); const count=id=>g.objects.get(id).children.reduce((n,m)=>n+(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0); console.log(barCount,count('window-main'),count('window-side')); }"
```

## 同一条创作路径

1. 打开页面查看真实 WebGL 场景。点击画布会截取当前全景并按同帧几何选中，或点击“全景截图”“所选近景”后在截图上选中。
2. 调整主窗宽度或竖棂数。当前视图显示预览，作者上下文保留尚未采用的候选稿。墙体与副窗不变，选中副窗也不会改变编辑目标。
3. 检查后点击“采用预览”，或点击“撤销预览”恢复上次采用的场景。采用直接确认当前候选稿，不会另造配方。
4. “保存场景”将已采用的场景 JSON 写入当前站点的 `localStorage`。“重载并继续改”重新校验并恢复存档，再调整、预览和采用。关闭并重新打开浏览器后，也可点击重载恢复。未采用的预览须先采用或撤销。
5. 展开“构件与脚本”，按需查询清单或导出本地修改示例。PNG 可通过截图下的“保存 PNG”下载。没有自动对外发送。

本地保存依赖同一浏览器与同一来源地址，清理站点数据会删除存档。修改了个人文件中的固定墙体或副窗后，旧存档会明确拒绝重载，避免覆盖新的个人模型。存档只含场景数据，继续渲染仍需要本地个人 JS 中的登记定义。

## 浏览器脚本入口

页面启动完成后，`window.demo` 提供公开可调用对象。脚本与按钮共用 `studio.js` 中的同一创作上下文，可供支持浏览器工具的模型使用。参数传对象，操作返回 `{ ok: true, ... }` 或 `{ ok: false, error }`，失败后不要继续采用。

```js
const app = window.demo;
function checked(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.error ?? result.errors));
  return result;
}
app.context();
app.query('window-main');
const before = checked(app.capture({ focusId: 'window-main' }));
// 用 before.image 查看 PNG，坐标取自这张图。
const hit = checked(app.pick({
  frameRef: before.frameRef, revision: before.revision, x: 0.5, y: 0.5,
}));
const proposed = checked(app.setMainParameters({ mainWidth: 1.5, barCount: 4 }));
const preview = checked(app.capture({ focusId: 'window-main' }));
```

查看 `preview.image` 后，确认要保留修改再执行下一段。若不保留，改用 `app.discard({ revision: proposed.revision })`。请在重载或下一次预览前取出本次修订。

```js
checked(app.accept({ revision: proposed.revision }));
const example = checked(app.exportExample()).example;
checked(app.save());
checked(app.reload());
const next = checked(app.setMainParameters({ barCount: 2 }));
checked(app.discard({ revision: next.revision }));
await app.discover({ query: 'personal', kind: 'primitive', limit: 10 });
```

坐标以对应 PNG 的左上角为原点，`x`、`y` 都在 0 到 1 之间。请使用返回的 `frameRef` 与当前 `revision`。修改、重载、尺寸改变或观察器帧过期后，旧帧拾取会失败，需要重新取图。截图由观察接口生成，不使用占位图或预置图片。

需要直接修改主窗对象时可调用底层操作形状。

```js
const current = window.demo.context();
window.demo.preview({
  revision: current.revision,
  ops: [{ op: 'update', id: 'window-main', patch: { position: [-1.72, 1.45, 0.215] } }],
});
window.demo.accept({ revision: window.demo.context().revision });
window.demo.undo({ revision: window.demo.context().revision });
```

`preview`、`accept`、`discard`、`undo` 均检查版本。`context()` 和 `query(id)` 反映预览稿，`snapshot()` 返回已采用稿的副本。重载后的工作台版本继续递增，避免旧请求误用。页面的 `preview` 一次仅允许更新 `window-main`，通用核心接口的能力由核心文档说明。

## 在自己的页面复用公开接口

以下导入路径相对于示例目录。自建页面可按需组合创作、查询和观察接口。

```js
import { createAuthoring } from '../../src/authoring.js';
import { discoverAssets } from '../../src/discovery.js';
import { createObserver } from '../../src/observation.js';
```

- `createAuthoring(engine, spec, { brief } = {})` 返回 `context()`、`query(id)`、`preview({ revision, ops })`、`accept({ revision })`、`discard({ revision })`、`undo({ revision })`、`snapshot()`。`context().revision` 是单调整数，`ops` 使用 `{ op: 'update', id, patch }`。预览用返回的 `preview` 渲染，采用使用相同候选稿。
- `discoverAssets(engine, spec, { query, kind, limit } = {})` 返回 `{ ok: true, items }`。页面仅在点击或脚本请求时查询。每项包含 `id`、`kind` 等信息。
- `createObserver(view)` 返回同步 `capture({ revision, focusId })`、`pick({ frameRef, x, y, revision })`、`dispose()`。`capture` 返回 `{ ok: true, frameRef, image, width, height, revision }`，`image` 为真实 PNG data URL。示例宿主持有并补接 `view.canvas`，适配当前场景入口。

## 可选的本地修改样例

开始一轮预览前，工作台截取主窗近景。连续调参沿用第一张，采用后再截取主窗近景。两张引用按修改前、修改后排列。点击“导出修改示例”下载 `scene-revision-example.json`，或在脚本中检查 `window.demo.exportExample()` 返回的 `ok`，只将成功结果的 `example` 字段序列化为 JSON。

```js
{
  format: 'scene-revision-example',
  version: 1,
  targetId: 'window-main',
  before: /* 本次修改前已采用的场景 spec */ {},
  after: /* 本次修改后已采用的场景 spec */ {},
  frameRefs: ['修改前主窗近景引用', '修改后主窗近景引用'],
}
```

可选地在 yuy-civ 仓库根目录执行 `node examples/scene/run.js path/to/scene-revision-example.json`。确保主窗确有变化且其他对象未变。Civ 内置合成样本的两项是全景与近景，其文件入口对 `frameRefs` 只检查恰有两个去掉首尾空白后非空且互异的字符串，不读图或判定视角。后续交换演练使用其内置样本。

导出不依赖 yuy-civ，也不会发送给它。`frameRefs` 是本次浏览器会话内的图像引用，JSON 不内嵌 PNG，不会使帧引用永久有效。需要长期保存画面时另行下载 PNG。截图失败时仍可编辑，但导出会报告缺少截图，不伪造帧引用。

## 本地文件白名单

`tools/serve-browser-demo.js` 为逐文件白名单，没有目录浏览、任意文件读取或写盘接口。它只开放示例 HTML、CSS 和 JS，以及运行所需的公开 `src` 模块、vendor 浏览器文件和 Three.js 单文件。README、测试、`package.json`、`.git`、`.env` 及其他文件均不在清单中。新增个人 JS 文件时须显式加入白名单，不能改成静态托管整个仓库。只允许 GET 与 HEAD，请求路径含反斜杠、非法编码或空字节会被拒绝。

## 验证范围

```sh
node --test test/demo-entry.test.js
```

测试覆盖个人登记与真实几何构建、双实例隔离、预览采用撤销、版本拒绝、保存后新建工作台重载继续编辑、清单、观察接口接线以及 HTTP 白名单。观察接口在宿主测试中使用明确标注的替身，未冒充 GPU 截图证据。要核对实际显示，请启动页面，比较调整前后的主窗近景，确认副窗未变，再保存、重载并继续调参，另行打开下载的 PNG 检查画面。
