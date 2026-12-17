import { createAuthoring } from '../../src/authoring.js';
import { createObserver } from '../../src/observation.js';
import { serializeScene, deserializeScene } from '../../src/serialization.js';

const copy = value => structuredClone(value);
const fail = (code, message) => ({ ok: false, error: { code, message } });
export function requireOk(result) {
  if (!result?.ok) throw new Error(result?.error?.message || result?.errors?.map(item => item.message || item.code).join('，') || result?.error?.code || '操作失败');
  return result;
}

// 手动与脚本共享同一编辑上下文，仅允许修改主窗实例。
export function createStudio({ engine, model, canvas, createView, storage, observe = createObserver }) {
  const storageKey = 'data-engine-personal-scene-v1';
  let authoring = createAuthoring(engine, model.scene(), { brief: '仅修改主窗，保留副窗与墙体。' });
  let revisionOffset = 0;
  let rendered = authoring.snapshot();
  let view;
  let observer;
  let selectedId = 'window-main';
  let pair = null;
  let disposed = false;
  let undoPair = null;

  function revision() { return revisionOffset + authoring.context().revision; }
  function check(expected) {
    if (disposed) return fail('studio-disposed', '工作台已释放');
    return expected === revision() && Number.isInteger(expected) ? null : fail('studio-stale-revision', '版本已变化，请重新读取 context()');
  }
  function draw(spec) {
    if (!view) {
      view = requireOk(createView(spec));
      // 当前公开视图未保证返回 canvas，通过宿主持有的画布接通观察接口。
      view = { ...view, canvas, THREE: engine.THREE };
    } else {
      for (const item of spec.objects) {
        if (JSON.stringify(item) !== JSON.stringify(rendered.objects.find(previous => previous.id === item.id))) {
          requireOk(view.updateObject(item.id, item));
        }
      }
    }
    requireOk(view.render());
    rendered = copy(spec);
  }
  draw(rendered);
  observer = observe(view);

  function context() {
    return { ...authoring.context(), revision: revision(), selectedId, editableIds: ['window-main'], parameters: model.parameters(rendered) };
  }
  function capture({ revision: expected = revision(), focusId } = {}) {
    const invalid = check(expected);
    if (invalid) return invalid;
    return observer.capture({ revision: expected, ...(focusId ? { focusId } : {}) });
  }
  function pick({ frameRef, x, y, revision: expected = revision() } = {}) {
    const invalid = check(expected);
    if (invalid) return invalid;
    const hit = observer.pick({ frameRef, x, y, revision: expected });
    if (hit.ok) selectedId = hit.objectId;
    return hit;
  }
  function preview({ revision: expected, ops } = {}) {
    const invalid = check(expected);
    if (invalid) return invalid;
    if (!Array.isArray(ops) || ops.length !== 1 || ops[0]?.op !== 'update' || ops[0]?.id !== 'window-main') {
      return fail('studio-main-only', '本示例一次仅允许更新 window-main');
    }
    const continuing = authoring.context().hasPreview;
    const before = continuing ? pair.before : authoring.snapshot();
    const beforeFrame = continuing ? pair.beforeFrame : capture({ revision: expected, focusId: 'window-main' });
    const proposed = authoring.preview({ revision: authoring.context().revision, ops });
    if (!proposed.ok) return proposed;
    draw(proposed.preview);
    pair = { before, after: copy(proposed.preview), beforeFrame, frameRefs: [] };
    return { ...proposed, revision: revision() };
  }
  function setMainParameters(params) {
    const next = { ...model.parameters(rendered), ...params };
    const invalid = model.validateParameters(next);
    if (invalid) return invalid;
    const recipe = model.scene(next).objects.find(item => item.id === 'window-main').recipe;
    return preview({ revision: revision(), ops: [{ op: 'update', id: 'window-main', patch: { recipe } }] });
  }
  function accept({ revision: expected } = {}) {
    const invalid = check(expected);
    if (invalid) return invalid;
    const accepted = authoring.accept({ revision: authoring.context().revision });
    if (accepted.ok) {
      const afterFrame = capture({ revision: revision(), focusId: 'window-main' });
      if (pair?.beforeFrame?.ok && afterFrame.ok) pair.frameRefs = [pair.beforeFrame.frameRef, afterFrame.frameRef];
      undoPair = pair && copy(pair);
    }
    return accepted.ok ? { ...accepted, revision: revision() } : accepted;
  }
  function discard({ revision: expected } = {}) {
    const invalid = check(expected);
    if (invalid) return invalid;
    const result = authoring.discard({ revision: authoring.context().revision });
    if (!result.ok) return result;
    draw(result.spec);
    pair = null;
    return { ...result, revision: revision() };
  }
  function undo({ revision: expected } = {}) {
    const invalid = check(expected);
    if (invalid) return invalid;
    const result = authoring.undo({ revision: authoring.context().revision });
    if (!result.ok) return result;
    draw(result.spec);
    pair = undoPair ? { before: copy(undoPair.after), after: copy(result.spec), frameRefs: [] } : null;
    undoPair = null;
    return { ...result, revision: revision() };
  }
  function save() {
    if (disposed) return fail('studio-disposed', '工作台已释放');
    if (authoring.context().hasPreview) return fail('studio-preview-pending', '请先采用或撤销预览，再保存');
    try {
      const encoded = serializeScene(authoring.snapshot());
      if (typeof encoded !== 'string') return encoded;
      storage.setItem(storageKey, encoded);
      return { ok: true, revision: revision(), bytes: new TextEncoder().encode(encoded).length };
    } catch (error) { return fail('studio-save', error.message); }
  }
  function reload() {
    if (disposed) return fail('studio-disposed', '工作台已释放');
    if (authoring.context().hasPreview) return fail('studio-preview-pending', '请先采用或撤销预览，再重载');
    try {
      const encoded = storage.getItem(storageKey);
      if (!encoded) return fail('studio-save-missing', '当前浏览器尚无存档');
      const decoded = deserializeScene(encoded);
      if (!decoded.ok) return decoded;
      const validation = engine.validateScene(decoded.scene);
      if (!validation.ok) return validation;
      const prior = authoring.snapshot();
      if (decoded.scene.objects.length !== prior.objects.length || prior.objects.some(item => item.id !== 'window-main' && JSON.stringify(item) !== JSON.stringify(decoded.scene.objects.find(saved => saved.id === item.id)))) {
        return fail('studio-unrelated-change', '存档中的副窗或墙体与当前个人模型不同');
      }
      const next = createAuthoring(engine, decoded.scene);
      draw(decoded.scene);
      revisionOffset = revision() + 1;
      authoring = next;
      observer.dispose();
      observer = observe(view);
      pair = null;
      undoPair = null;
      return { ok: true, revision: revision(), spec: authoring.snapshot() };
    } catch (error) { return fail('studio-reload', error.message); }
  }
  function exportExample() {
    if (disposed) return fail('studio-disposed', '工作台已释放');
    if (authoring.context().hasPreview) return fail('studio-preview-pending', '采用预览后再导出');
    if (!pair) return fail('studio-change-required', '先完成一次主窗修改并采用');
    if (pair.frameRefs.length !== 2) return fail('studio-frames-required', '修改前后截图不可用，请重新预览并采用');
    return { ok: true, example: { format: 'scene-revision-example', version: 1, targetId: 'window-main', before: copy(pair.before), after: authoring.snapshot(), frameRefs: [...pair.frameRefs] } };
  }
  function resize(width, height) {
    if (disposed) return fail('studio-disposed', '工作台已释放');
    if (!(width > 0 && height > 0)) return fail('studio-size', '画布尺寸必须大于零');
    requireOk(view.resize(width, height));
    return view.render();
  }
  function dispose() { if (disposed) return; observer.dispose(); view.dispose(); disposed = true; }
  return Object.freeze({ context, query: id => authoring.query(id), snapshot: () => authoring.snapshot(), preview, accept, discard, undo, setMainParameters, capture, pick, save, reload, exportExample, resize, dispose });
}
