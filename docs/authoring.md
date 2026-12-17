# 场景创作与版本撤回

用 `createAuthoring(engine, spec, { brief } = {})` 管理一份 `data-engine-scene` v1 底稿。AI 可以先读全场目标、对象和待改范围，再针对某个 ID 连续提案。宿主决定何时展示、采用或丢弃预览。

## 试改两个方块中的一个

下面的模块可以从仓库根目录运行。浏览器环境将第一行的导入路径换成 `./src/browser.js`，并按浏览器示例配置 Three.js。两个入口都复用同一份创作代码。

```js
import { createEngine, serializeScene, deserializeScene } from './src/index.js';
import { createAuthoring } from './src/authoring.js';

function checked(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const engine = createEngine();
checked(engine.registerMaterial({ id: 'draft-stone', color: '#778899' }));
const block = (id, x) => ({
  id, position: [x, 0, 0],
  recipe: {
    format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 7,
    budget: { nodes: 32, depth: 6, triangles: 5000 },
    root: { type: 'BoxGeometry', material: 'draft-stone', parameters: { width: 1, height: 1, depth: 1 } },
  },
});
const spec = { format: 'data-engine-scene', version: 1, objects: [block('left', -1), block('right', 1)] };
const session = createAuthoring(engine, spec, { brief: '左块向外移并加高，保留右块' });
const first = checked(session.preview({
  revision: session.context().revision,
  ops: [{ op: 'update', id: 'left', patch: { position: [-2, 0, 0] } }],
}));
const second = checked(session.preview({
  revision: first.revision,
  ops: [{ op: 'update', id: 'left', patch: { scale: [1, 2, 1] } }],
}));

// 此时可以把 second.preview 交给 createScene 展示。示例假定已确认采用。
console.log(session.query('left'), session.context().pendingTargets);
const accepted = checked(session.accept({ revision: second.revision }));
const text = serializeScene(session.snapshot());
if (typeof text !== 'string') throw new Error(text.error.message);
const restored = checked(deserializeScene(text));
console.log(createAuthoring(engine, restored.scene).snapshot());
const original = checked(session.undo({ revision: accepted.revision }));
console.log(original.spec);
```

## 读取与修改

- `context()` 给出当前 `revision`、文字简述 `brief`、全场对象副本 `objects`、预览状态 `hasPreview` 和待改 ID 列表 `pendingTargets`。`impact.objectCount` 和 `impact.objectIds` 描述当前工作稿。`impact.pendingCount` 和 `impact.operations` 汇总工作稿相对于已采用稿的对象变化，每项只含 `op` 和 `id`。同一对象改多次只计一次，新增后又删除的对象不计入。
- `query(id)` 返回当前工作稿中的对象副本。找不到时返回 `{ ok: false, error }`。预览期间可以继续查询刚改过的对象。
- `snapshot()` 只返回最近已采用的场景数据副本，未采用过时返回初始场景副本。简述、版本、预览和撤回历史都留在会话中。

`preview({ revision, ops })` 将一批操作原子地应用到最新工作稿。每批至少一项，同一 ID 在一批中只能出现一次。成功返回 `{ ok: true, revision, preview, targets }`，其中 `preview` 是可供宿主渲染的场景副本，`targets` 与此时的 `pendingTargets` 一致。

| 操作 | 数据 | 行为 |
| --- | --- | --- |
| 更新 | `{ op: 'update', id, patch }` | 按对象顶层字段覆盖，不能改 ID。传入配方或参数时提供该字段的完整新值 |
| 新增 | `{ op: 'add', id, object }` | 追加完整对象，要求 `object.id === id` 且 ID 尚未使用 |
| 删除 | `{ op: 'remove', id }` | 移除指定对象，保留其他对象的相对顺序 |

## 版本与失败处理

会话从版本 0 开始。每次成功预览、采用、丢弃或撤回后，使用返回的新版本继续操作。旧版本返回 `authoring-stale-revision`。后三种操作成功时都返回 `{ ok: true, revision, spec }`。

- `accept({ revision })` 采用最新预览，将多轮修改合并为一次可撤回的变更。内容没有变化时不增加撤回记录。
- `discard({ revision })` 丢弃整份预览，保留采用历史。
- `undo({ revision })` 按采用顺序逐层回退，版本号继续增加。有未处理预览时返回 `authoring-preview-pending`。撤回历史仅保存在当前会话内存中。

初始场景、预览、采用和撤回均执行 JSON 保存读回检查，复用 `engine.assemble()` 和 `createSceneGraph()` 校验与构建全场。成功构建后释放临时几何与材质。初始场景无效会抛出带 `errors` 的 `TypeError`。后续修改失败返回 `{ ok: false, error }` 或 `{ ok: false, errors }`，已采用稿、上次有效预览、版本和历史均保留。

场景只保存 JSON 数据。宿主负责持久化、展示和维护登记，读回到新引擎时需先恢复配方依赖。撤销外部登记可能影响已有快照的再次构建，恢复登记后可以重试失败的采用或撤回。
