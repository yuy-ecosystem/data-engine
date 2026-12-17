# 数据引擎浏览器示例

## 本地运行 / Run locally

使用 Node.js 22 或更高版本，在仓库根目录运行以下命令。

With Node.js 22 or later, run these commands from the repository root.

```sh
npm ci
node tools/serve-browser-demo.js
```

用支持 WebGL 的浏览器打开 [http://127.0.0.1:4173/](http://127.0.0.1:4173/)。

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/) in a browser with WebGL enabled.

## 编辑场景 / Edit the scene

示例通过 `src/browser.js` 登记材质、方块原语和竖棂模板算子。`createScene()` 用 Three.js 绘制墙体和两扇窗。配方构建器取出材质实例，场景图用它创建 `THREE.Mesh`。

拖动滑块调整主窗宽度或竖棂数量。`updateObject()` 只替换主窗配方，随后重建整个场景图。

The demo uses `src/browser.js` to register materials, a block primitive and a template operator for vertical bars. `createScene()` renders a wall and two windows with Three.js. The recipe builder extracts the material instance that the scene graph passes to `THREE.Mesh`.

Move the sliders to change the main window’s width or bar count. `updateObject()` replaces only the main window’s recipe, then rebuilds the entire scene graph.

## 保存与读回 / Save and reload

点击「保存场景」，再调整主窗，然后点击「重新载入」。示例将场景 JSON 存入当前站点的 `localStorage`。读回时，示例校验场景，核对主窗对象与存档一致、副窗对象与载入前一致，再重建视图。

Click **Save**, change the main window again, then click **Reload**. The demo stores the scene JSON in `localStorage` for the current origin. On reload, it validates the scene and checks the main window against the saved object and the side window against its state just before loading. It then rebuilds the view.

读回检查只比较两扇窗的对象数据，无法验证跨浏览器或跨设备的画质和渲染性能。

The read-back check compares data for the two windows. It does not measure visual quality or rendering performance across browsers or devices.
