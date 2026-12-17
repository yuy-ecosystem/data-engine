import { createSceneGraph } from './scene.js';
import { serializeScene, deserializeScene } from './serialization.js';

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const failure = (code, details = {}) => ({ ok: false, error: { code, ...details } });

// 场景只保存 JSON 数据。比较读回结果也能发现被省略的字段和变成 null 的非有限数。
function sameData(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b) || Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}

function checkScene(engine, spec) {
  try {
    const text = serializeScene(spec);
    if (typeof text !== 'string') return text;
    const result = deserializeScene(text);
    if (!result.ok) return result;
    if (!sameData(spec, result.scene)) return failure('authoring-json', { message: '场景数据无法无损保存。' });

    // 先走引擎的公开装配入口，再用同一读回数据构造可渲染场景图。
    const assembled = engine.assemble(result.scene);
    if (!assembled.ok) return assembled;
    const canonical = assembled.scene ?? result.scene;
    const graph = createSceneGraph(engine, canonical);
    if (!graph.ok) return graph;
    graph.scene.traverse(object => {
      object.geometry?.dispose();
      if (object.material) {
        for (const material of [object.material].flat()) material.dispose();
      }
    });
    return { ok: true, scene: canonical };
  } catch (error) {
    return failure('authoring-build', { message: error?.message || String(error) });
  }
}

// 只记录相对已采用稿的净变化，反复修改同一目标时合并，新增后删除则抵消。
function changesBetween(current, candidate) {
  const before = new Map(current.objects.map(item => [item.id, item]));
  const changes = [];
  for (const item of candidate.objects) {
    const previous = before.get(item.id);
    if (!previous) changes.push({ op: 'add', id: item.id });
    else if (!sameData(previous, item)) changes.push({ op: 'update', id: item.id });
    before.delete(item.id);
  }
  for (const id of before.keys()) changes.push({ op: 'remove', id });
  return changes;
}

function applyOps(candidate, ops) {
  const seen = new Set();
  for (const [index, operation] of ops.entries()) {
    if (!isRecord(operation) || typeof operation.id !== 'string' || !operation.id) {
      return failure('authoring-op', { index });
    }
    const { op, id, patch, object } = operation;
    if (seen.has(id)) return failure('authoring-duplicate-target', { id, index });
    seen.add(id);
    const at = candidate.objects.findIndex(item => item.id === id);
    if (op === 'add') {
      if (at >= 0 || !isRecord(object) || object.id !== id) return failure('authoring-add', { id, index });
      candidate.objects.push(object);
    } else if (op === 'update' || op === 'remove') {
      if (at < 0) return failure('authoring-target-missing', { id, index });
      if (op === 'remove') candidate.objects.splice(at, 1);
      else {
        if (!isRecord(patch) || Object.hasOwn(patch, 'id') || !Object.keys(patch).length) {
          return failure('authoring-patch', { id, index });
        }
        candidate.objects[at] = { ...candidate.objects[at], ...patch };
      }
    } else return failure('authoring-op-unsupported', { index, op });
  }
  return { ok: true };
}

export function createAuthoring(engine, spec, { brief = '' } = {}) {
  const initial = checkScene(engine, spec);
  if (!initial.ok) {
    throw Object.assign(new TypeError('初始场景无法保存或装配。'), { errors: initial.errors || [initial.error] });
  }

  const goal = String(brief);
  const history = [];
  let current = initial.scene;
  let draft = null;
  let changes = [];
  let revision = 0;
  let busy = false;

  function query(id) {
    const item = (draft ?? current).objects.find(object => object.id === id);
    return item ? structuredClone(item) : failure('authoring-target-missing', { id });
  }

  function context() {
    const objects = structuredClone((draft ?? current).objects);
    return {
      revision, brief: goal, objects, hasPreview: draft !== null,
      pendingTargets: changes.map(change => change.id),
      impact: {
        objectCount: objects.length, objectIds: objects.map(object => object.id),
        pendingCount: changes.length, operations: structuredClone(changes),
      },
    };
  }

  // 登记的扩展可能在装配期间回调本会话，避免嵌套写入越过版本检查。
  function edit(action) {
    return input => {
      if (busy) return failure('authoring-busy');
      busy = true;
      try {
        const expected = input?.revision;
        if (expected !== revision) return failure('authoring-stale-revision', { expected: revision, received: expected });
        return action(input);
      } catch (error) {
        return failure('authoring-input', { message: error?.message || String(error) });
      } finally {
        busy = false;
      }
    };
  }

  function preview({ ops }) {
    if (!Array.isArray(ops) || !ops.length) return failure('authoring-ops');
    const candidate = structuredClone(draft ?? current);
    const applied = applyOps(candidate, structuredClone(ops));
    if (!applied.ok) return applied;
    const checked = checkScene(engine, candidate);
    if (!checked.ok) return checked;
    changes = changesBetween(current, checked.scene);
    draft = checked.scene;
    return { ok: true, revision: ++revision, preview: structuredClone(checked.scene), targets: changes.map(change => change.id) };
  }

  function finish(next) {
    current = next;
    draft = null;
    changes = [];
    return { ok: true, revision: ++revision, spec: structuredClone(current) };
  }

  function accept() {
    if (!draft) return failure('authoring-no-preview');
    // 登记可能在预览后被撤销。确认可装配以后才更新历史。
    const checked = checkScene(engine, draft);
    if (!checked.ok) return checked;
    if (!sameData(current, draft)) history.push(current);
    return finish(checked.scene);
  }

  function discard() {
    return draft ? finish(current) : failure('authoring-no-preview');
  }

  function undo() {
    if (draft) return failure('authoring-preview-pending');
    if (!history.length) return failure('authoring-undo-unavailable');
    const checked = checkScene(engine, history.at(-1));
    if (!checked.ok) return checked;
    history.pop();
    return finish(checked.scene);
  }

  return {
    context, query, snapshot: () => structuredClone(current),
    preview: edit(preview), accept: edit(accept), discard: edit(discard), undo: edit(undo),
  };
}
