import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, THREE } from '../src/index.js';
import { createScene, createSceneGraphAsync } from '../src/scene.js';

const recipe = () => ({ format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 1,
  budget: { nodes: 8, depth: 3, triangles: 100 },
  root: { type: 'BoxGeometry', material: 'review-wood', parameters: { width: 1, height: 1, depth: 1 } } });
const spec = ids => ({ format: 'data-engine-scene', version: 1, objects: ids.map(id => ({ id, recipe: recipe() })) });
const deferred = () => { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; };
const tick = () => new Promise(r => setImmediate(r));
function setup({ slow, failCompile = false } = {}) {
  const base = createEngine();
  assert.equal(base.registerMaterial({ id: 'review-wood', color: '#777777' }).ok, true);
  const resources = [];
  let builds = 0;
  const engine = { ...base, buildRecipe(input, options) {
    const built = base.buildRecipe(input, options);
    builds++;
    for (const part of built.meshes || []) {
      const record = { geometry: 0, material: 0 };
      part.geometry.addEventListener('dispose', () => record.geometry++);
      part.material.addEventListener('dispose', () => record.material++);
      resources.push(record);
      if (slow && input.seed === 99) part.material.userData.jzTexture = { ready: slow.promise };
    }
    return built;
  } };
  class Renderer {
    constructor() { this.compiles = 0; this.afterDispose = 0; this.disposed = false; }
    setPixelRatio() {}
    setSize() {}
    render() {}
    async compileAsync() { this.compiles++; if (this.disposed) this.afterDispose++; if (failCompile) throw new Error('受控编译失败'); }
    dispose() { this.disposed = true; }
  }
  return { engine, resources, builds: () => builds, options: { canvas: {}, THREE: { ...THREE, WebGLRenderer: Renderer } } };
}

const slowRecipe = () => ({ ...recipe(), seed: 99 });

test('连续编辑保留仍存活对象的贴图失败，替换后恢复', async () => {
  const slow = deferred();
  const s = setup({ slow });
  const view = createScene(s.engine, spec(['a', 'b']), s.options);
  view.updateObject('a', { recipe: slowRecipe() });
  const a = view.objects.get('a');
  view.updateObject('b', { position: [1, 0, 0] });
  assert.equal(view.objects.get('a'), a);
  assert.equal(s.builds(), 4);
  let settled = false;
  view.ready.then(() => { settled = true; });
  await tick();
  assert.equal(settled, false);
  slow.resolve({ ok: false, code: 'texture-asset-decode' });
  assert.match((await view.ready).errors[0].path, /^objects\.a\./);
  assert.equal(view.renderer.compiles, 0);
  view.updateObject('a', { recipe: recipe() });
  assert.deepEqual(await view.ready, { ok: true });
  view.dispose();
});

test('已替换的等待任务不阻塞新场景，拒绝后不触发旧编译', async () => {
  const slow = deferred();
  const s = setup({ slow });
  const input = spec(['a']);
  input.objects[0].recipe = slowRecipe();
  const view = createScene(s.engine, input, s.options);
  const previous = view.ready;
  view.updateObject('a', { recipe: recipe() });
  assert.equal((await view.ready).ok, true);
  slow.reject(new Error('旧任务拒绝'));
  assert.equal((await previous).errors[0].code, 'scene-superseded');
  assert.equal(view.renderer.compiles, 1);
  view.dispose();
});

test('编辑或销毁时保留编译器仍在读取的材质，编译结束后再回收', async () => {
  for (const action of ['编辑', '销毁']) {
    const s = setup();
    const compiler = deferred();
    const view = createScene(s.engine, spec(['a']), s.options);
    let compiles = 0;
    view.renderer.compileAsync = () => {
      compiles++;
      return compiles === 1 ? compiler.promise : Promise.resolve();
    };
    const firstReady = view.ready;
    await tick();
    assert.equal(compiles, 1);
    const previous = view.objects.get('a');
    const firstResources = s.resources.slice(0, 1);
    if (action === '编辑') {
      assert.equal(view.updateObject('a', { position: [1, 0, 0] }).ok, true);
      assert.equal((await view.ready).ok, true);
    } else {
      view.dispose();
    }
    assert.deepEqual(firstResources[0], { geometry: 0, material: 0 });
    assert.equal(view.renderer.disposed, false);
    if (action === '编辑') assert.notEqual(view.objects.get('a'), previous);
    compiler.resolve();
    if (action === '销毁') assert.equal((await firstReady).errors[0].code, 'scene-disposed');
    else assert.equal((await firstReady).errors[0].code, 'scene-superseded');
    assert.deepEqual(firstResources[0], { geometry: 1, material: 1 });
    if (action === '销毁') assert.equal(view.renderer.disposed, true);
    else view.dispose();
    if (action === '编辑') assert.equal(view.renderer.disposed, true);
  }
});

test('编译器同步回调中销毁也会等编译任务完成后回收', async () => {
  const s = setup();
  const compiler = deferred();
  const view = createScene(s.engine, spec(['a']), s.options);
  view.renderer.compileAsync = () => {
    view.dispose();
    return compiler.promise;
  };
  const ready = view.ready;
  await tick();
  assert.deepEqual(s.resources[0], { geometry: 0, material: 0 });
  assert.equal(view.renderer.disposed, false);
  compiler.resolve();
  assert.equal((await ready).errors[0].code, 'scene-disposed');
  assert.deepEqual(s.resources[0], { geometry: 1, material: 1 });
  assert.equal(view.renderer.disposed, true);
});

for (const phase of ['立即', '更新后等待贴图', '编译中']) {
  test(phase + '销毁不会再启动编译或报告成功', async () => {
    const slow = deferred();
    const s = setup({ slow });
    const view = createScene(s.engine, spec(['a']), s.options);
    if (phase === '更新后等待贴图') {
      await view.ready;
      view.updateObject('a', { recipe: slowRecipe() });
    }
    if (phase === '编译中') {
      view.renderer.compileAsync = () => { view.renderer.compiles++; return slow.promise; };
      await tick();
      assert.equal(view.renderer.compiles, 1);
    }
    const count = view.renderer.compiles;
    view.dispose();
    view.dispose();
    slow.resolve({ ok: true });
    assert.equal((await view.ready).errors[0].code, 'scene-disposed');
    assert.equal(view.renderer.compiles, count);
    assert.equal(view.updateObject('a', {}).ok, false);
    for (const record of s.resources) assert.deepEqual(record, { geometry: 1, material: 1 });
  });
}

test('最后一批异步回调取消后完整回收', async () => {
  const s = setup();
  const controller = new AbortController();
  const result = await createSceneGraphAsync(s.engine, spec(['a','b']), {
    objectsPerFrame: 1, signal: controller.signal,
    async onBatch({ completed }) { await tick(); if (completed === 2) controller.abort(); },
  });
  assert.equal(result.errors[0].code, 'scene-build-cancelled');
  assert.equal(s.resources.length, 2);
  for (const record of s.resources) assert.deepEqual(record, { geometry: 1, material: 1 });
});

test('批内构建异常回收已完成对象', async () => {
  const s = setup();
  const build = s.engine.buildRecipe;
  s.engine.buildRecipe = (...args) => {
    if (s.builds()) throw new Error('受控失败');
    return build(...args);
  };
  const result = await createSceneGraphAsync(s.engine, spec(['a', 'b']));
  assert.equal(result.errors[0].code, 'scene-build-failed');
  assert.deepEqual(s.resources[0], { geometry: 1, material: 1 });
});
