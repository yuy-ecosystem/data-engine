# 数据引擎能力地图

[项目首页](../README.md) · [English](capabilities.en.md) · [B003 案例说明](../examples/b003/README.md)

[登记清单](#registration) · [配方与节点](#recipe) · [叶子参数表](#leaves) · [材质与种子](#materials) · [整栋与近景](#browser) · [其余五类登记](#api) · [验证](#checks)

先从要修改的对象定位配方、构件参数和材质，再决定改实例、改共享定义还是补一个登记。登记成功只说明引擎接受了定义。几何、贴图、目标机位下的变化和在新引擎中的重建要分别检查。

运行 `npm ci`、`npm run demo`，在 WebGL 浏览器打开 `http://127.0.0.1:4173/`。对照 [B003 完整模型](../examples/b003/model.js) 看整栋和材质近景。浏览器截图见[整栋](../examples/b003/assets/overview.png)与[改件前近景](../examples/b003/assets/detail-before.png)。[原实验整栋图](b003/shop.jpg)和[近景](b003/detail.jpg)用于理解构造，公开移植使用自己的光照、材质和相机。

## 从登记到读回

[Node 入口](../src/index.js) 每次 `createEngine()` 在独立上下文加载内核。[浏览器入口](../src/browser.js) 在同一模块实例内共享引擎。两者导出 `THREE`、`createEngine` 和下表中的模块函数。包入口为 `data-engine` 与 `data-engine/browser`，源码示例走相对路径，浏览器需解析裸导入 `three`。只加载可信扩展，隔离登记状态不提供代码沙箱。

| 阶段 | 输入、执行与可检查结果 |
| --- | --- |
| 发现 | [discoverAssets](../src/discovery.js)`(engine, spec, { query, kind, limit })` 静态检索 `object / material / primitive / operator / valueOperator`，默认 20 条，范围 1–100。看 `items`、`uses`、`dependencies`、`total` 和 `truncated`，截断时看 `scanTruncated / totalExact`。不展开模板、不执行扩展、不查外部库。`available` 不能证明可构建。其他登记查 `engine.list(kind)`。 |
| 求值 | [运行时](../src/runtime.js) 的 `prepareRecipe` 先按 `valueOperators` 顺序执行 `runValueOperators`，再用计算值覆盖同名 `parameters`，只对 `recipe.root` 执行 `substituteParams`。`materials`、预算、场景变换等字段由宿主直接填值。 |
| 校验与装配 | `engine.validateScene(spec)` 校验外层、对象、变换，逐项求值并调用 [内核](../src/vendor/recipe-kernel.cjs) `validate`，其中 `expandMacros` 展开宏，`walk` 统计节点与面数。`engine.assemble(spec)` 校验后克隆原始数据。两者都可能运行用户函数，都不生成网格。 |
| 构建 | `engine.buildRecipe(recipe, { parameters, valueOperators, assets, textures })` 自行准备并校验，再进入 [build](../src/vendor/recipe-build.cjs)，重新展开宏、带资产校验，`walkNode → leafGeometry → build` 产生几何。分组、合并后由 [material](../src/materials.js) 和 `applyTexture` 配材质。检查 `meshes`、`stats`、`validation`、`warnings`、`textureErrors` 和每组 `effectReports`。单独调用时，贴图回退会记录在 `textureErrors`，调用方必须检查。 |
| 场景与绘制 | [createSceneGraph](../src/scene.js)`(engine, spec, options)` 先验场景再逐对象构建，以 ID 映射 `Group`，加入 `Mesh`、半球光和方向光。缺失构建错误、空网格或同步贴图回退会立即返回失败，并带对象路径。图片解码异步完成后检查 `await graph.ready`，成功返回 `{ ok: true }`，失败会列出对象和材质路径。`createScene(engine, spec, { canvas, width, height, pixelRatio, ...options })` 再建透视相机与 `WebGLRenderer`，需调用 `view.render()`；`await view.ready` 检查当前场景的最终图片解码结果。宿主管理画布、`resize`、重绘及 `dispose`。旧同步构建入口保持可用。 |
| 观察与定位 | [createObserver](../src/observation.js)`(view).capture({ revision, focusId })` 渲染并返回 PNG 数据 URL、宽高和 `frameRef`。省略 `focusId` 取当前视角。用同一观察器 `pick({ frameRef, revision, x, y })`，坐标从截图左上角归一化到 0–1。返回 `objectId`、世界交点、距离、面和材质索引。 |
| 修改 | [createAuthoring](../src/authoring.js)`(engine, spec, { brief })` 提供 `context() / query(id)`。按最新 `revision` 调 `preview({ revision, ops })`，操作为 `add + object`、`update + patch` 或 `remove`，每项带唯一目标 `id`。宿主展示草稿，再用新版本 `accept / discard`，无草稿时可 `undo`。`snapshot()` 只取已采用稿。 |
| 保存与读回 | [serializeScene](../src/serialization.js)`(spec)` 成功返回字符串，由宿主写盘或存入浏览器。`deserializeScene(text)` 只解析并检查外层。补齐登记与资产，重新校验、构建、绘制和截图。场景不含登记表、相机、GPU 资源、截图、编辑历史或外部字节。 |

观察器最多保留 8 帧，每帧 120 秒，几何快照限 512 个网格、32 MiB。版本不符、场景或相机已变时重新截图。射线按快照几何命中，无法判断透明像素或业务含义。动态蒙皮、实例化和变形网格受限。结束时先释放观察器，再释放视图。

创作会话会检查 JSON 往返、装配及场景图，不自动同步视图。`view.updateObject(id, patch)` 浅合并并重建整张场景图，嵌套字段要传完整对象，随后重绘。增删对象时用新数据重建视图。`view.spec()` 取当前显示数据，可能含预览。单独序列化不会阻止 JSON 静默丢字段或将非有限数变成 `null`。

交互宿主可把[截图与选取](observation.md)接到[创作会话](authoring.md)。截图和命中都用 `context()` 的版本。以 `hit.objectId` 调 `query` 并指定 `preview` 目标。渲染 `draft.preview`，用 `draft.revision` 重新截图。采用或放弃后同步返回的 `spec` 和版本。采用后持久化 `snapshot()`。

<a id="registration"></a>

## 十类登记的定义与消费端

按 [createEngineRuntime](../src/runtime.js) 返回对象和 [类型声明](../src/index.d.ts) 计，**10 个具名方法 + 1 个泛型入口 = 11 个调用入口，10 种登记**。每行 `registerX(definition, owner)` 等价于 `register(kind, definition, owner)`。例如 `engine.register('material', { id: 'oak' }, owner)` 与同定义的 `registerMaterial` 二选一。两个入口模块共用路由。`list`、`unregister` 负责管理。内核还暴露 `registerAttribute / registerEdgeProfile / registerTextureChannel`，公开引擎没有这些方法或对应路由。

B003 显式登记五类，另用预装模板、内置函数和局部材质。末列为同一 `owner` 重复登记的结果和新引擎重建所需内容。不同所有者不能覆盖已有项。可移植的数据定义也需另存并重新登记。

| 方法与 `kind` | 定义字段 | B003 实证与消费端 | 重复登记 / 读回 |
| --- | --- | --- | --- |
| `registerPrimitive` · `primitive` | `id`, `params`, `triangles(p)`, `build?`, `label?`, `open?`, `external?`, `size?` | [登记](../examples/b003/model.js#L17)并构建。`place` 将缺省边型的盒体改成 `ShopBoxGeometry`。`checkParameters` 和面数估算后，`leafGeometry` 调 `build({ THREE, G, p, edgeProfile })` 返回 `BufferGeometry`。省略 `build` 可登记，自定义叶子仍缺几何。 | 可更新 / JS |
| `registerOperator` · `operator` | `name`, `template`, `params?`, `label?` | 只调用预装模板。[G38](../examples/b003/model.js#L4074) 的 `$op` 在 `substitute` 中展开 `splitRun`。`params` 最多列 16 个名字，不强制检查实参集合。 | 可更新 / 模板 |
| `registerMacro` · `macro` | `id`, `root`, `params?`, `label?` | 未使用。`expandMacros` 校验 `type: 'macro', macro, params` 并代入子树，可包 `transform`，展开根无材质时补 `material`。 | 拒绝 / 宏数据 |
| `registerValueOperator` · `valueOperator` | `id`, `run(state)` | 未使用。`evaluateValue` 单算，`runValueOperators` 按 `valueOperators` 顺序求值，结果供 `$param / $expr` 使用。 | 可更新 / JS |
| `registerExpressionFunction` · `expressionFunction` | `name, params?, expr` 或 `name, fn, arity?` | 只用[求值器](../src/vendor/expr-eval.cjs)预装函数，如 `$expr` 中的 `max`。数据函数最多 8 个形参，JS 接收位置参数，返回有限数。 | 可更新 / 表达式或 JS |
| `registerMaterial` · `material` | `id`, `label?`, `color?`, `roughness?`, `metalness?`, `opacity?`, `transparent?`, `emissive?`, `emissiveIntensity?`, `texture?` | B003 未登记。一般构建由 `resolve` 合并登记描述和局部覆盖，`material` 建 `MeshStandardMaterial`。登记描述中的 `texture` 会交给 `applyTexture` 消费，支持参数化纹理 ID 或图片资产哈希。 | 可更新 / 材质描述与贴图引用 |
| `registerMaterialBase` · `materialBase` | `id`, `paint(S,p)`, `params?`, `family?`, `families?`, `label?`, `say?` | 登记 8 个。`layeredGenerate` 先调 `base.paint`，如[陶土](../examples/b003/model.js#L1648)的砂粒与气孔。 | 可更新 / JS |
| `registerMaterialFinish` · `materialFinish` | `id`, `paint(S,p)`, `params?`, `family?`, `families?`, `label?`, `say?` | 登记 7 个。启用时 `finish.paint` 在基底上绘制，如[轮制](../examples/b003/model.js#L1729)的同心棱。 | 可更新 / JS |
| `registerTexture` · `texture` | `id`, `generate(ctx)`, `version?`, `desc?`, `params?`, `worker?`, `sourceExtra?` | 登记 3 个。`plaster-wall` 引用 [plaster.wall](../examples/b003/model.js#L1262)，`generateTexture` 调生成器，`applyTexture` 挂 `DataTexture`。 | 拒绝 / JS |
| `registerLayeredTexture` · `layeredTexture` | `id`, `base`, `finish?`, `defaults?`, `layers?`, `version?`, `desc?` | 登记 8 个。`clay-glaze` 引用 [clay.glazed](../examples/b003/model.js#L1747)。登记时合并参数并包装为纹理生成器，生成时再查绘制函数。 | 拒绝 / 先补绘制函数再补组合 |

- `owner` 默认 `extension`。统一显式传入同一个非空值，逆依赖调用 `unregister(kind, id, owner)`，按名称登记的种类传 `name`。基底、做法和两种纹理撤销严格匹配所有者，其余六类省略时可跳过归属检查。不要使用 `builtin` 或改动预装项。撤销不级联，不销毁已有网格或清空所有缓存。
- 两种纹理共享 ID 空间、列表和撤销函数。`list('operator')` 与 `list('expressionFunction')` 返回描述对象，其他已知种类返回标识。`portable` 表示可移植性，场景仍只保存引用。`materialFor(token)` 可单取登记材质及描述，不挂贴图。

### 核心构建消费与扩展边界

个人模型的最小闭环可使用登记的原语、数据模板算子、宏、值算子、表达式函数、材质和纹理。原语的 `build` 必须返回 Three.js 几何。算子登记只展开 `template` 数据，不提供任意 JavaScript 几何算子。基底与做法登记由分层纹理生成器消费，本身不会改变网格材质。完整的构建、存档、重新登记代码见[扩展 API 示例](#api)。

预留的 `union / subtract / csg / sdf / terrain / tree / lsystem / simplify / decimate` 节点没有默认几何消费者。用 `registerPrimitive` 登记自己实现的几何叶子，再用模板算子组合已有节点。效果节点在效果库缺失时报告回退。灯光、粒子和动画节点仅携带元数据，场景图不会将它们转换成真实灯光或行为。LOD 只做数据校验，构建仍使用完整配方。主机服务、账号、云存储、MCP Host 和社区编排不属于开源引擎 API。
- 公开入口先检查 `id` 或 `name`，英文字母开头，随后可用字母、数字、点、下划线和连字符，最长 64。原语仅字母数字下划线，最长 48。模板名同字符集，最长 24。宏小写字母起，最长 48。函数可带点，不可带连字符，最长 48。材质用小写字母起、小写字母数字下划线连字符，最长 32。层 ID 用小写字母起、小写字母数字点连字符，最长 48。纹理用小写字母起的点分小写字母数字串。
- 原语的 `external: true` 会进入外部模型校验，普通构件应省略。原语 `params` 逐键写 `kind, def`，数值用 `min, max, int?`。内核还处理 `boolean / string / points / points3 / loops / path / edgeMask / hash` 及专用 `edge`。宏参数改用 `type, def?, min?, max?`，类型有 `number / integer / boolean / string / color`。`evaluateValue(id, inputs, { family })` 要有限数，`runValueOperators(ids, spec)` 按序共享 `{ family: null, spec, v }`，输入克隆，非 `undefined` 返回值写到 `v[id]`，也可直接写 `v`。重复校验会再次执行，函数应无副作用。

<a id="recipe"></a>

## 配方、参数与场景字段

- 场景 `{ format: 'data-engine-scene', version: 1, objects: [...] }`。每项必填唯一 `id` 和内联 `recipe`，可带 `parameters`、有序 `valueOperators`、`position / rotation / scale`。后三者为三个有限数，旋转用弧度。场景 ID 沿用公开入口的 64 字符规则。没有按名称加载另一份配方的公开路由。
- 配方必填 `format: 'qpet-recipe'`、`recipeVersion: 1`、`generator`、`seed`、`budget`、`root`。`generator` 写成 `name@x.y.z`，构建器对照 `qpet-recipe-build@1.0.0`，不匹配可产生警告，不负责下载或切换版本。可带 `materials, name, description, tags, rationale`，其中 `rationale` 最多 600 字符。`stand` 可写 `groundY / waterY`，不自动贴地。
- `budget` 只接受三个正整数，上限 `nodes: 512, depth: 16, triangles: 300000`。根深度为 0。`array` 和 `scatter` 各自累计上限 4096。面数校验依赖估算，含外部 `mesh` 时还会查生成面数。自定义 `triangles(p)` 需如实估算，宿主仍应检查实际成本。`lods` 能识别 1–4 档 `{ at, drop?, keep?, show?, cell? }`（`drop / keep` 二选一），引用节点 `group`。它只校验元数据，不切换或简化实际网格，完整配方仍受原面数预算限制。
- 配方保持 JSON 树。替换后的数据仍受 `checkForbidden` 检查，包括残留的 `$` 键、可执行代码式字符串及保留字段。不要把回调塞进配方。

### 替换语法

每种写成只有一个键的对象。生成一组节点时放进 `merge.children` 数组，避免把内部展开标记直接当作根节点。

| 键 | 值与行为 |
| --- | --- |
| `$param` | 参数名，按完整键取值并复制。缺失时可能得到 `undefined`，必要参数由宿主先检查。 |
| `$expr` | 有限数值、变量、括号、函数、`+ - * / %` 和 `< <= > >= == !=`，比较得到 0 或 1。 |
| `$when` / `$pick` | `{ if, then, else? }` 按条件选取，或 `{ on, cases, default? }` 按字符串键选取。 |
| `$hash` | 数组或 `{ of, seed? }`，稳定编码后取 31 位整数。 |
| `$range` | `[from,to,step?]` 或 `{ from?, to, step? }`，步长非零，项数按 `floor((to-from)/step)`，最多 512。 |
| `$each` | `{ over, as?, child }`，最多 512 项。`__i / __n` 为索引和总数，标量可用 `__v` 或别名，对象的标量字段直接绑定。 |
| `$fold` | `{ over, init, step: { emit, next }, after? }`，最多 512 项，先输出再更新累积状态。 |
| `$chunk` | `{ of, size? }` 分层合并，默认 100，取 2–128 以满足单组子节点限制。 |
| `$op` | `{ name, args? }`，先在外层求实参，再覆盖同名绑定，最多嵌套 16 层。 |
| `$pathFrames` | `{ path, count?, spacing?, start?, end? }` 沿路径取样，输出 `x,y,z,rx,ry,rz,t,s`，供 `$each` 使用。 |

预装 15 个函数 `abs, atan2, ceil, clamp, cos, floor, lerp, max, min, pow, round, sin, smoothstep, sqrt, tan`。预装两个模板 `splitRun(axis,len,unit,seam,fit,w,h,d,x,y,z,mat)`、`alongPath(path,count,spacing,start,end,child)`，括号内为 `args` 键，分别等分排盒、沿切线放置构件。路径 `kind` 可用 `polyline / catmull / bezier` 加 `points`，`arc` 加 `radius,start,end`，或 `catenary` 加 `span,sag`。另可指定 `tol, up`。

### 节点与引用

[内核](../src/vendor/recipe-kernel.cjs) 的 `NODE_FIELDS / walkInner` 与[构建器](../src/vendor/recipe-build.cjs) 的 `walkNode` 分别决定可解析和可生成的内容。浏览器对应[内核](../src/vendor/recipe-kernel.browser.js)、[求值器](../src/vendor/expr-eval.browser.js)和[构建器](../src/vendor/recipe-build.browser.js)，默认[模块作用域](../src/vendor/browser-scope.js)只预置 Three.js。

| `type` | 写法和当前结果 |
| --- | --- |
| `macro` | 见登记表。展开只沿 `child / children` 递归，深度 4、总次数 64。不要依赖 `split.parts` 内的宏自动展开。 |
| `transform / merge` | `transform: { position?, rotation?, scale? }, child` 变换子树，可覆盖材质，节点缩放为正。`merge` 用 `children` 合并 1–128 个子节点。 |
| `array / scatter` | 都用 `child`，可写 `material`，当前构建沿用子材质。阵列用 `count, step?` 或 `rows, columns, spacing?`，间距为 `[x,z]`。线性阵列的三维 `step` 三个分量都会参与位置计算。网格阵列固定使用 Y=0。散布用 `count, area?: [x,z], seed?, rotation?: boolean, scale?: [min,max]`。 |
| `split` | `axis, length, parts: [{ size, child, fit? }]`。可用 `material` 覆盖子材质。尺寸取米数、`'1fr'` 或 `'~1.2'`，比例和重复不能混用。最长 500，最多 32 段、256 格。 |
| `noise` | `child, amplitude?, frequency?, octaves?, seed?` 扰动顶点。即便写 `material`，构建仍沿用子材质。 |
| `extrudeLinear / extrudeRotate / lathe` | 轮廓 `profile` 为 2–64 个二维点。线性拉伸可写 `depth, steps, bevel`，旋转可改用 `points` 并写 `segments, phiStart, phiLength`。支持 `material, transform, edge, edgeSize, edgeDensity, edgeSeed`，运算节点拒绝圆角边型。 |
| `effect / particle / anim` | 包住 `child`，同名字段写 `{ id, params? }`。效果库缺失时 `effect` 保持默认材质并报告 `effect-lib-unavailable`。粒子和动画只写入网格元数据，需由宿主消费。 |
| `light / primitive` | 包住 `child`，写 `light: { color?, intensity?, range? }` 或 `primitive: { kind, id, params? }`。可见 `meshes[].nodes` 记录。场景图不据此增加点光源或执行行为。几何原语应直接用登记 ID 作 `type`。 |
| `union, subtract, intersect, csg.union, csg.subtract, csg.intersect, sdf, lsystem, terrain, tree, simplify, decimate` | 保留名。校验可记录 `stats.unavailable`，默认构建缺几何扩展，`registerOperator` 只能展开模板。 |

允许 `role` 的叶子、变换、合并、阵列、散布、切分以及灯光和行为包装可写 `floor / wall / roof`。节点 `group` 可用于统计。`attrs` 支持 `age`（0–300 年）与 `char, damp, dust, fire, moss, soak, wear, weather, wet`（0–1），可带入元数据。公开材质字段不接受 `attrMix`。边型有 `sharp, chamfer, round, chipped`，效果取决于几何实现。

[保留字段](../src/vendor/recipe-kernel.cjs#L2316)共用 `type, material, transform, parameters`。布尔运算可写 `children`，减面可写 `child, ratio, triangles, error`。`terrain` 对应 `generator, seed, resolution, size, minHeight, maxHeight, frequency, steps, turbulent`，`lsystem` 对应 `axiom, rules, iterations, angle, length, radius, seed`，`tree` 对应 `seed`，`sdf` 对应 `children, child, profile, depth, axiom, rules, iterations, generator, seed`。这些列表只说明校验识别的键。

<a id="leaves"></a>

### 28 个预装叶子与参数键

`engine.list('primitive')` 返回类型名，`parameters` 填下表各键，按需加 `material, transform, role`。下表从 `primitiveIds / primitiveOf` 对照，两个入口在 Node 中以 `materials: { wood: {} }`、默认参数、最大预算逐项试建，27 项产生网格。`RoundedBoxGeometry` 使用内置圆角盒几何实现。`mesh` 需要资产。能产出网格也要检查形状，例如缺少凸包库时 `PolyhedronGeometry` 回退成包围盒，`TextGeometry` 使用内置点阵字形。

| `type` | `parameters` |
| --- | --- |
| `BoxGeometry` | `width, height, depth, widthSegments, heightSegments, depthSegments, edge, edgeSize, edgeDensity, edgeSeed, edgeMask` |
| `CapsuleGeometry` | `radius, length, capSegments, radialSegments` |
| `CircleGeometry` | `radius, segments, thetaStart, thetaLength` |
| `ConeGeometry` | `radius, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength` |
| `CylinderGeometry` | `radiusTop, radiusBottom, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength` |
| `DodecahedronGeometry` | `radius, detail` |
| `HelixGeometry` | `radius, tube, pitch, turns, radialSegments, tubularSegments` |
| `IcosahedronGeometry` | `radius, detail` |
| `LatheGeometry` | `points, segments, phiStart, phiLength, edge, edgeSize, edgeDensity, edgeSeed, edgeMask` |
| `LoftGeometry` | `path, sections, caps, twist, edge, edgeSize, edgeMask, edgeDensity, edgeSeed` |
| `MirrorGeometry` | `half, depth` |
| `OctahedronGeometry` | `radius, detail` |
| `PlaneGeometry` | `width, height, widthSegments, heightSegments` |
| `PolyhedronGeometry` | `points` |
| `RingGeometry` | `innerRadius, outerRadius, thetaSegments, phiSegments, thetaStart, thetaLength` |
| `RockGeometry` | `width, height, depth, angular, weather, bump, detail, seed` |
| `RoundedBoxGeometry` | `width, height, depth, segments, radius` |
| `ShapeExtrudeGeometry` | `outer, holes, depth, edge, edgeSize, edgeDensity, edgeSeed` |
| `ShellGeometry` | `width, height, depth, thickness` |
| `SphereGeometry` | `radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength` |
| `SubdivisionGeometry` | `size, levels` |
| `SweepGeometry` | `path, profile, holes, caps, scaleStart, scaleEnd, twist, edge, edgeSize, edgeMask, edgeDensity, edgeSeed` |
| `TetrahedronGeometry` | `radius, detail` |
| `TextGeometry` | `text, size, depth` |
| `TorusGeometry` | `radius, tube, radialSegments, tubularSegments, arc` |
| `TorusKnotGeometry` | `radius, tube, tubularSegments, radialSegments, p, q` |
| `TwistBoxGeometry` | `width, height, depth, twist, taper, segments` |
| `mesh` | `hash, lod` |

`mesh.parameters.hash` 为 16–128 位十六进制。宿主传同步 `assets(hash)` 或带 `resolve / pick` 的适配器，返回 `{ kind: 'model', bytes }`（GLB 2.0 字节，不支持 Draco 压缩）或 `{ ok: true, entry }`。无适配器时初验可只核哈希并警告，生成仍需真实资源。当前只支持 `lod: 0`，更高等级的派生字节通道未接通。`createSceneGraph` 转发 `options.assets`，创作会话内部建图未传资产适配器。

<a id="box-edges"></a>

**盒体圆角。** 给已有 `BoxGeometry` 加 `edge: 'round'` 和 `edgeSize`，内核用两段圆角，半径最多取最短边的 45%。要自行指定半径和分段数，用 `RoundedBoxGeometry`，半径不能超过最短边的一半。两种写法都能用内置实现生成实体圆角。在仓库根目录用 `node --input-type=module` 运行下面的代码。

```js
import { createEngine } from './src/index.js';

const engine = createEngine();
for (const root of [
  { type: 'BoxGeometry', parameters: { edge: 'round', edgeSize: 0.02 } },
  { type: 'RoundedBoxGeometry', parameters: { radius: 0.02, segments: 3 } },
]) {
  const result = engine.buildRecipe({
    format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
    seed: 0, budget: { nodes: 1, depth: 1, triangles: 600 }, materials: { wood: {} }, root,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  console.log(root.type, result.validation.stats.triangles, result.warnings);
}
```

**旧配方。** 未接入可选的外部 `RoundedBoxGeometry` 构造器时，v1 `BoxGeometry` 的内置 `edge: 'chamfer'` 保留历史直边网格。调用 `const result = engine.buildRecipe(recipe)` 成功后，`result.warnings` 和 `result.validation.warnings` 都含 `legacy-box-chamfer`，可按 `path` 定位节点。`validateScene()` 不返回这类警告。[B003](../examples/b003/README.md) 的两个 G15 柱础底盒沿用直边，`buildB003()` 只返回 `{ root }`，不转发警告。

**精度边界。** 极小圆角、长宽比悬殊的盒体或相距很近的切点，可能超出 Float32 坐标的分辨能力。即使原网格闭合，[拓扑检查](../src/vendor/recipe-kernel.cjs#L782)按包围盒对角线的百万分之一量化坐标时，仍可能把不同顶点焊在一起，报出退化面或非流形边。此步长不能用作最小安全半径。导出前请按目标工具的焊接容差复查轮廓和闭合性。

<a id="materials"></a>

## 材质、基底、做工、种子

“四元组”是**概念映射**。引擎没有固定的四字段结构。纯色材质无需基底与做法，种子也会参与几何生成。

| 概念 | [整栋装配中的第一只 G101 酱菜坛](../examples/b003/model.js#L835) |
| --- | --- |
| 材质本体 | [坛身](../examples/b003/model.js#L7263)用 `material: { $param: 'material' }` 选择 `clay-glaze`。[局部材质](../examples/b003/model.js#L1198)给出 `color: '#625340'`、`roughness: 0.4`，`texture.id` 指向 `clay.glazed`。 |
| 基底 | `base: 'jiangnan.clay'` 提供陶土表面。`sand: 0.6`、`pores: 0.5` 来自这次贴图引用的 `params`。 |
| 做工 | `finish: 'wheel'` 画轮制纹，`wheel: 0.45`。做旧 `aging` 是后续内置处理，没有单独登记口。`seal` 和 `chip` 在构件树里改变几何。 |
| 种子 | `shop-goods-jars` 的 `recipe.seed` 为 3047，`clay-glaze` 的 `texture.seed` 为 13。两者共同参与纹理求值，`size: 256` 和 `repeat: 3` 分别控制像素边长和重复。 |

### 从令牌到像素

1. **解析令牌。** 每份配方最多 32 个局部材质令牌。叶子省略 `material` 会查 `wood`，空引擎没有这个登记。局部定义可独立使用，也可按字段覆盖登记值。`label` 只用于登记。`color / emissive` 用 `#rrggbb`，`transparent` 为布尔，`roughness / metalness / opacity / emissiveIntensity` 用 0–1。`opacity < 1` 也会开启透明。内核允许局部 `emissiveIntensity` 到 8，但材质解析拒绝大于 1 的值。
2. **显式挂图。** `textureDefOf` 先合并登记材质和局部覆盖，再从最终描述读取 `texture`。登记描述和局部材质都可引用参数化纹理 `{ id }` 或图片资产 `{ asset }`，两者只能选一个。局部引用的生成器缺失会在配方校验时报错。登记描述中缺依赖会在构建报告贴图错误。`buildRecipe` 的 `textures: false` 跳过应用，仍校验局部引用。`createSceneGraph` 不转发这个开关，并会拒绝同步贴图回退。
3. **定义生成器。** 纹理 `version` 是登记字段，默认 1，范围 1–9999。`worker` 与 `sourceExtra` 有内部用途，公开同步调用不保证后台执行。生成器、基底与做法的 `params` 是规则表，合并后最多 20 项。参数名小写字母起、字母数字至多 32 位。每项写 `type, def`，`number / int` 加 `min, max`，`enum` 加 `values`（1–16 个选项），也可用 `boolean / color`。引用中的 `params` 只填实际值。
4. **普通纹理。** `generate(ctx)` 读取 `size, color, params, seed, layoutSeed, channels`，可用 `rand, noise, fbm, voronoi, mix, rgb`，经 `set / shade / setHeight / setRough / writeRow / writeTransRow` 写像素。`plaster.wall` 写入明暗、高度和粗糙度。
5. **分层纹理。** 先登记基底和可选做法。做法若限制 `families`，列表必须含基底的 `family`。各层参数不可重名，`defaults` 只能覆盖已知键。`base.paint → coarse / swirl → finish.paint → agingPaint → writeRow`。`layers.finish: false` 跳过做法，`layers.aging: false` 关闭做旧强度，仍走最后写出。内置 `age, chips, streaks, grime, damp, moss` 均为 0–1，`age` 与按年记录的 `attrs.age` 各自独立。另有 `coarse, swirl`（0–1）和 `fade`（0–2）。`S` 是内核工作对象，字段见 `texSurface`，无独立稳定类型保证。

### 贴图引用、通道和预算

- 生成图用 `id`，可带 `params, seed, size`，边长取 32、64、128、256（默认）、512。`normal / rough / ao / trans` 接受布尔或 0–4 强度，`bump` 是缺省 `normal` 时的输入。颜色、法线、粗糙度、遮蔽分别挂 `map / normalMap / roughnessMap / aoMap`。`transMap` 对应自定义 `jzTransMap`，不能据此断言标准材质实现了透光。每份配方最多 8 个贴图引用，按去重后的生成图通道张数乘边长平方累计，最多 1,572,864 像素。
- `repeat` 用数值或二元数组（0.01–64）。`rotate` 用度，`align` 只认 `long`。`vary` 接受 `offset, rotate, tint, seed`。`detile` 可校验，材质模块未提供相应着色器。`bundled` 明确拒绝。
- 图片资产和生成图互斥。图片可在 `texture.asset` 写 16–128 位哈希，并可附加 `tint, normalAsset, roughAsset, aoAsset`。浏览器入口向构建器提供原生 `Image / document`，在浏览器解码后才挂到材质，调用方应检查 `material.userData.jzTexture.state` 并重绘。Node 环境不能解码图片，会报告 `texture-no-dom`。缺失资产、错误类型或不可读内容会记入 `textureErrors`；`createSceneGraph` 会返回带对象路径的失败结果。图片加载后仍可能解码失败，状态会变成 `failed`。

### 可复算的范围

配方种子为 0–2147483647 的整数。`scatter / noise` 的 `nodeSeed` 将节点路径哈希、配方种子和节点种子异或，重排节点可能改变结果。`RockGeometry.parameters.seed`、磕损边 `edgeSeed`、`$hash` 自带种子及 `vary.seed` 各走自己的路径。普通阵列按步距排布。

`generateTexture` 将配方种子、引用种子与纹理 ID、版本和规范化参数的哈希异或，参数哈希排除 `fade`。`layoutSeed` 的哈希部分只用 ID 与版本。固定这些输入、实现、资产与执行顺序，使用确定性函数才有复算基础。宿主需保存依赖版本，种子无法约束任意 JS、运行环境差异或保证跨设备截图逐像素一致。

### 实现与类型的差异

`materialFor`、值算子别名 `evaluate` 和部分构建报告未完整列入声明。`list('expressionFunction')` 实际返回对象。模板登记成功可返回 `name`，失败可能只给 `why`。检查 `ok`、`error / errors / why` 和警告。运行时会保留构建器返回的完整 `errors` 与路径。直接调用 `buildRecipe` 时还需检查 `textureErrors`。

**读回后核对对象。** 缺少 `mesh` 资产或几何构建失败时，错误会保留对象 ID 与配方路径。`createSceneGraph` 对非空输入不得以丢弃对象的空图返回成功。仍应检查 `graph.objects.size === spec.objects.length`，逐项确认 `graph.objects.has(item.id)`，并检查网格顶点、材质贴图状态和实际画面。

<a id="browser"></a>

## 从整栋追到构件和材质

1. [页面](../examples/b003/index.html)加载 [viewer.js](../examples/b003/viewer.js#L78)。`show(false) → buildB003 → prepare` 在浏览器共享实例上以 `b003-example` 为所有者登记一次。案例直接读取内部 `scope.DataEngineRecipeKernel` 的盒体实现和参数替换方法，移植时要带上匹配的源码。通用调用只需把未展开的 `root` 和 `parameters` 交给 `buildRecipe`。
2. [装配表](../examples/b003/model.js#L103)用 34 种构件、126 次调用组成 45 组。[buildGroup](../examples/b003/model.js#L46) 逐组取 `seed, budget, tokens, items`。`place` 先取构件默认参数，再覆盖 `item.args` 和变体，替换 `parts[id].ops`，对缺省盒体加 2 毫米切角，再包旋转、平移和属性。每组独立组成 `merge` 配方，整栋可以超过单配方预算。
3. [G04 台基](../examples/b003/model.js#L1935)按 `$pick` 分支，`$chunk` 组织子树，`$each` 遍历 `$range`。[G49](../examples/b003/model.js#L2499) 用 `$fold` 沿 `openings` 移动 `cursor`，`$when` 决定是否补墙。`shopfront` 和 `front-2f` 的 G38 以 `$op` 调 `splitRun`，把 `w, boardW, gap` 传给 `len, unit, seam`。G101 用 `$expr` 算旋转轮廓、`$param` 取分段数。树中还可见 `array, transform, extrudeLinear, BoxGeometry, DodecahedronGeometry, ShapeExtrudeGeometry, TorusGeometry, CylinderGeometry, LatheGeometry`。分支存在不保证执行。默认台基选 `ashlar`，`rammed` 中的 `atan` 未预装。构件树没有用 `$hash / $pathFrames`。
4. `buildRecipe → validate → build → walkNode → leafGeometry` 后检查 `textureErrors`。按材质令牌命名 `Mesh`，按组键命名 `Group`。沿 `mesh.name → palette[token].texture.id` 可追到 3 种普通纹理 `plaster.wall, stone.wall, tile` 和 8 种分层纹理 `stone.dressed, fir.planed, tile.roof, porcelain.ware, clay.glazed, brick.grey, plaster.lime, iron.forged`。这些 ID 均在整栋有贴图的网格上找到。`tile-blue` 用 `tile`，`tile-b003` 用 `tile.roof`。对照[瓦当](b003/tiles.jpg)、[木柱与柜台](b003/shop-floor.jpg)、[楼梯](b003/stairs.jpg)和[楼板](b003/planks.jpg)时先找对表面。
5. 查看整栋，再进材质近景。`show(true)` 首次重建并缓存另一版，只把 G02 改为 `style: 'straight', cols: 5`，几何变化限于 `sash, sash-e, sash-3`。固定相机切换、恢复并保存 PNG。[capture](../examples/b003/viewer.js#L113) 调 `renderer.render` 和 `canvas.toDataURL`。这里使用独立 Three.js 视图，不调用 `createSceneGraph / createScene / createObserver / createAuthoring`，也不保存可编辑场景。
6. [buildB003Part](../examples/b003/model.js#L83) 只开放 G02、G52、G58、G101、G105 的选定参数，沿用首次装配的输入并移除位姿。下面在仓库根目录以 Node ES 模块执行，整栋和两种选件只构建到网格层。

```js
import * as THREE from 'three';
import { buildB003, buildB003Part } from './examples/b003/model.js';

const shop = await buildB003(THREE);
const bracket = await buildB003Part(THREE, 'G52', { arms: 1 });
const scale = await buildB003Part(THREE, 'G105', { rodL: 0.72 });
const mapped = new Set();
shop.root.traverse(m => { if (m.isMesh && m.material.map) mapped.add(m.name); });
console.log(shop.root.children.length, bracket.args.arms, scale.args.rodL, [...mapped]);
```

前三项应为 `45 1 0.72`。材质列表应包含 `clay-glaze`、`plaster-wall` 等令牌。按组检查纹理时用 `shop.root.getObjectByName('shop-goods-jars')`。场景对象定位需要另建 ID 与配方的对应关系，合并网格的材质名不等于源构件 ID。

<a id="api"></a>

## 用个人登记验证修改与读回

从仓库根目录将下面代码传给 `node --input-type=module`。它登记自己的几何原语、材质、值算子、表达式函数、宏和模板算子，构建实例、编辑、存档，再由新引擎重新登记依赖并构建读回结果。

```js
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph, createAuthoring, serializeScene, deserializeScene } from './src/index.js';

function install(e) {
  const owner = 'api-check';
  assert.ok(e.registerMaterial({ id: 'rod', color: '#625340' }, owner).ok);
  assert.ok(e.registerPrimitive({
    id: 'ApiRodGeometry',
    params: { width: { kind: 'number', def: 0.35, min: 0.35, max: 0.8 } },
    triangles: () => 12,
    build: ({ THREE, p }) => new THREE.BoxGeometry(p.width, 0.018, 0.014),
  }, owner).ok);
  assert.ok(e.registerValueOperator({ id: 'mm', run: ({ spec }) => spec.lengthMM }, owner).ok);
  assert.ok(e.registerExpressionFunction({ name: 'metres', params: ['x'], expr: 'x/1000' }, owner).ok);
  assert.ok(e.registerMacro({ id: 'shaft', params: { w: { type: 'number', min: 0.35, max: 0.8 } },
    root: { type: 'ApiRodGeometry', material: 'rod', parameters: { width: { $param: 'w' } } } }, owner).ok);
  assert.ok(e.registerOperator({ name: 'rodPart', params: ['len'],
    template: { type: 'macro', macro: 'shaft', params: { w: { $param: 'len' } } } }, owner).ok);
}
const e = createEngine();
install(e);
const recipe = {
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
  seed: 0, budget: { nodes: 10, depth: 4, triangles: 100 },
  root: { $op: { name: 'rodPart', args: { len: { $expr: 'metres(mm)' } } } },
};
const item = { id: 'rod', recipe, parameters: { lengthMM: 560 }, valueOperators: ['mm'] };
const side = { ...structuredClone(item), id: 'rod-side', parameters: { lengthMM: 430 }, position: [0, 0.2, 0] };
const session = createAuthoring(e, { format: 'data-engine-scene', version: 1, objects: [item, side] });
const draft = session.preview({ revision: session.context().revision,
  ops: [{ op: 'update', id: item.id, patch: { parameters: { lengthMM: 720 } } }] });
assert.ok(draft.ok && session.accept({ revision: draft.revision }).ok);
const saved = serializeScene(session.snapshot());
const restored = deserializeScene(saved);
assert.ok(restored.ok);
const fresh = createEngine();
assert.equal(fresh.validateScene(restored.scene).ok, false);
install(fresh);
assert.ok(fresh.validateScene(restored.scene).ok);
const graph = createSceneGraph(fresh, restored.scene);
assert.ok(graph.ok, JSON.stringify(graph.errors));
assert.equal(graph.objects.size, 2);
for (const [id, width] of [['rod', 0.72], ['rod-side', 0.43]]) {
  const mesh = graph.objects.get(id).children[0];
  mesh.geometry.computeBoundingBox();
  assert.ok(Math.abs(mesh.geometry.boundingBox.max.x - mesh.geometry.boundingBox.min.x - width) < 1e-6);
  assert.equal(mesh.material.color.getHexString(), '625340');
}
graph.scene.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
```

浏览器宿主用 `data-engine/browser` 入口，在每次页面加载后先运行相同的登记函数，再调用 `createScene(engine, scene, { canvas })` 和 `view.render()`。图片资产只在真实浏览器解码。当前的[个人模型演示](../examples/browser-demo/README.md)可检查 WebGL 画面、选取、改件、保存、刷新后重载并继续修改。浏览器入口在同一模块实例内共享引擎，Node 入口每次 `createEngine()` 创建隔离引擎。

<a id="checks"></a>

## 如何核验

```sh
node --test test/b003-model.test.js
node --test test/engine.test.js test/engine-public-api.test.js test/engine-browser.test.js test/texture-registration.test.js
node --test test/discovery.test.js test/authoring.test.js test/authoring-exports.test.js test/observation.test.js test/demo-entry.test.js
RUN_TEXTURE_BROWSER_TEST=1 node --test test/texture-asset.browser.mjs
node tools/b003-browser.mjs
```

前三行在 Node 中验证[整栋构建与选件](../test/b003-model.test.js)、登记与解析、发现、编辑、[观察](../test/observation.test.js)和服务入口。图片浏览器测试默认跳过，因此 `npm test` 无需安装 Playwright 或浏览器；按上方命令单独运行时需提供 Playwright 与支持 WebGL 的浏览器。`PLAYWRIGHT_MODULE` 可指定 Playwright 包名或模块 URL。最后一行需另备 Playwright 与 Chromium，可用 `B003_PLAYWRIGHT_MODULE` 和 `B003_BROWSER_EXECUTABLE` 指定模块 URL 和浏览器路径，`DEMO_ARTIFACT_DIR` 指定证据目录。图片测试核验真实 WebGL 像素、有效图片的最终就绪状态、损坏图片的对象路径失败和缺失图片的同步失败。[浏览器回归](../tools/b003-browser.mjs)使用 SwiftShader WebGL，检查非空画面、同机位改件差异和恢复、旋转缩放、窄屏与 PNG 下载。它不验证通用观察器选取、存档读回、硬件性能或人的视觉判断。
