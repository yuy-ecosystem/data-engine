import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createEngine, createSceneGraph } from '../src/index.js';
import { createEngine as createBrowserEngine } from '../src/browser.js';
import { discoverAssets } from '../src/discovery.js';
import { createStudio } from '../examples/browser-demo/studio.js';
import { model } from '../examples/browser-demo/personal-model.js';

function disposeGraph(graph) {
  graph.scene.traverse(item => { item.geometry?.dispose(); for (const material of Array.isArray(item.material) ? item.material : [item.material]) material?.dispose(); });
}
function fixture(storage = new Map(), { captureFails = false } = {}) {
  const engine = createEngine();
  model.register(engine);
  const canvas = {};
  const calls = [];
  let observerId = 0;
  let frameId = 0;
  const app = createStudio({ engine, model, canvas,
    storage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    createView(spec) {
      let current = structuredClone(spec);
      return { ok: true, render: () => ({ ok: true }), resize: () => ({ ok: true }), dispose() {},
        updateObject(id, patch) {
          calls.push(id);
          const next = structuredClone(current);
          const index = next.objects.findIndex(item => item.id === id);
          next.objects[index] = { ...next.objects[index], ...patch };
          const graph = createSceneGraph(engine, next);
          assert.equal(graph.ok, true);
          disposeGraph(graph);
          current = next;
          return { ok: true };
        },
      };
    },
    // 仅验证宿主传参和生命周期，此替身不提供 GPU 或 PNG 真实性证据。
    observe(view) {
      assert.equal(view.canvas, canvas);
      const id = ++observerId;
      let disposed = false;
      const records = new Map();
      return {
        capture({ revision, focusId }) {
          assert.equal(disposed, false);
          if (captureFails) return { ok: false, error: { code: 'test-capture-unavailable' } };
          const frame = { ok: true, revision, focusId, frameRef: `test-frame-${id}-${++frameId}`, image: 'test-only-image', width: 640, height: 480 };
          records.set(frame.frameRef, frame);
          return frame;
        },
        pick({ frameRef, revision, x, y }) {
          const record = records.get(frameRef);
          return record?.revision === revision && x >= 0 && x <= 1 && y >= 0 && y <= 1
            ? { ok: true, objectId: 'window-side', revision, frameRef } : { ok: false, error: { code: 'test-invalid-frame' } };
        },
        dispose() { disposed = true; records.clear(); },
      };
    },
  });
  return { app, engine, storage, calls };
}

test('个人文件在 Node 与 browser 引擎登记并构建同配方双实例', () => {
  for (const factory of [createEngine, createBrowserEngine]) {
    const engine = factory();
    model.register(engine);
    const scene = model.scene();
    assert.equal(engine.validateScene(scene).ok, true);
    const graph = createSceneGraph(engine, scene);
    assert.equal(graph.ok, true);
    assert.equal(graph.objects.size, 3);
    for (const id of ['window-main', 'window-side']) {
      const meshes = graph.objects.get(id).children;
      assert.ok(meshes.length > 0);
      assert.ok(meshes.every(mesh => mesh.isMesh && mesh.geometry.attributes.position.count > 0));
      assert.ok(scene.objects.find(item => item.id === id).recipe.root.children.some(item => item.$op?.name === 'personalVerticalBars'));
    }
    assert.deepEqual(model.parameters(scene), { mainWidth: 1.35, barCount: 3 });
    const assets = discoverAssets(engine, scene, { query: 'personal', kind: 'primitive', limit: 10 });
    assert.equal(assets.ok, true);
    assert.ok(assets.items.some(item => item.id === 'PersonalBlock'));
    disposeGraph(graph);
  }
});

test('主窗预览采用为同稿，点选副窗不改变写入边界', () => {
  const { app, calls } = fixture();
  try {
    const before = app.snapshot();
    const frame = app.capture({ focusId: 'window-side' });
    assert.equal(app.pick({ ...frame, x: .5, y: .5 }).objectId, 'window-side');
    const preview = app.setMainParameters({ mainWidth: 1.7, barCount: 5 });
    assert.equal(preview.ok, true);
    assert.deepEqual(app.snapshot(), before);
    assert.equal(app.query('window-main').recipe.root.children[6].$op.args.count, 5);
    assert.deepEqual(app.query('window-side'), before.objects[2]);
    assert.equal(app.context().selectedId, 'window-side');
    assert.equal(app.save().error.code, 'studio-preview-pending');
    assert.equal(app.reload().error.code, 'studio-preview-pending');
    assert.equal(app.preview({ revision: app.context().revision, ops: [{ op: 'update', id: 'window-side', patch: { position: [0, 0, 0] } }] }).error.code, 'studio-main-only');
    const accepted = app.accept({ revision: app.context().revision });
    assert.equal(accepted.ok, true);
    assert.deepEqual(app.snapshot(), preview.preview);
    assert.deepEqual(calls, ['window-main']);
    const exported = app.exportExample();
    assert.equal(exported.ok, true);
    assert.deepEqual(exported.example.before, before);
    assert.deepEqual(exported.example.after, preview.preview);
    assert.equal(exported.example.frameRefs.length, 2);
    assert.equal(exported.example.targetId, 'window-main');
    const copied = app.snapshot();
    copied.objects[0].id = 'changed';
    assert.equal(app.snapshot().objects[0].id, 'wall-main');
  } finally { app.dispose(); }
});

test('保存后重新创建工作台重载，再继续修改和撤销', () => {
  const first = fixture();
  const initial = first.app.snapshot();
  first.app.setMainParameters({ mainWidth: 1.6, barCount: 4 });
  first.app.accept({ revision: first.app.context().revision });
  assert.equal(first.app.save().ok, true);
  const saved = first.app.snapshot();
  first.app.dispose();
  const second = fixture(first.storage);
  try {
    assert.deepEqual(second.app.snapshot(), initial);
    const oldRevision = second.app.context().revision;
    assert.equal(second.app.reload().ok, true);
    assert.deepEqual(second.app.snapshot(), saved);
    assert.ok(second.app.context().revision > oldRevision);
    assert.equal(second.app.preview({ revision: oldRevision, ops: [{ op: 'update', id: 'window-main', patch: {} }] }).error.code, 'studio-stale-revision');
    second.app.setMainParameters({ barCount: 2 });
    assert.equal(second.app.discard({ revision: second.app.context().revision }).ok, true);
    assert.deepEqual(second.app.snapshot(), saved);
    second.app.setMainParameters({ mainWidth: 1.1 });
    second.app.accept({ revision: second.app.context().revision });
    assert.equal(second.app.context().parameters.mainWidth, 1.1);
    assert.equal(second.app.undo({ revision: second.app.context().revision }).ok, true);
    assert.deepEqual(second.app.snapshot(), saved);
    assert.equal(second.app.reload().ok, true);
    assert.deepEqual(second.app.snapshot().objects[2], initial.objects[2]);
  } finally { second.app.dispose(); }
});

test('错误参数、过期版本、坏存档与无关对象修改均保留当前稿', () => {
  const { app, storage } = fixture();
  try {
    const before = app.snapshot();
    for (const params of [{ mainWidth: 100 }, { barCount: 2.5 }, { mainWidth: NaN }]) assert.equal(app.setMainParameters(params).ok, false);
    assert.equal(app.context().revision, 0);
    app.setMainParameters({ mainWidth: 1.5 });
    assert.equal(app.accept({ revision: 0 }).error.code, 'studio-stale-revision');
    app.discard({ revision: app.context().revision });
    assert.deepEqual(app.snapshot(), before);
    app.save();
    const key = [...storage.keys()][0];
    const encoded = storage.get(key);
    storage.set(key, '{bad json');
    assert.equal(app.reload().ok, false);
    assert.deepEqual(app.snapshot(), before);
    const altered = JSON.parse(encoded);
    altered.objects[2].position[0] = 99;
    storage.set(key, JSON.stringify(altered));
    assert.equal(app.reload().error.code, 'studio-unrelated-change');
    assert.deepEqual(app.snapshot(), before);
    assert.equal(app.exportExample().ok, false);
  } finally { app.dispose(); }
  assert.equal(app.capture().error.code, 'studio-disposed');
});

test('取图失败明确报告，仍可预览采用与保存，不导出伪造帧', () => {
  const { app } = fixture(new Map(), { captureFails: true });
  try {
    assert.equal(app.capture().error.code, 'test-capture-unavailable');
    assert.equal(app.setMainParameters({ mainWidth: 1.5 }).ok, true);
    assert.equal(app.accept({ revision: app.context().revision }).ok, true);
    assert.equal(app.context().parameters.mainWidth, 1.5);
    assert.equal(app.save().ok, true);
    assert.equal(app.exportExample().error.code, 'studio-frames-required');
  } finally { app.dispose(); }
});

async function withDemo(entry, run) {
  const child = spawn(process.execPath, ['tools/serve-browser-demo.js'], { cwd: new URL('..', import.meta.url), env: { ...process.env, PORT: '0', DEMO_ENTRY: entry }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  try {
    const base = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`服务启动超时 ${stderr}`)), 10000);
      child.stdout.on('data', chunk => { const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/); if (match) { clearTimeout(timer); resolve(match[0]); } });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error(`服务提前退出 ${code} ${stderr}`)); });
    });
    await run(base);
  } finally { child.kill(); }
}

test('旧双窗回归仍从根页加载完整工作台', { timeout: 20000 }, () =>
  withDemo('personal', async base => {
    const html = await (await fetch(base)).text();
    assert.match(html, /personal-model|demo.js/);
    assert.equal(html, await (await fetch(base + '/examples/browser-demo/')).text());
    assert.match(await (await fetch(base + '/examples/b003/')).text(), /沿河商铺/);
  }));

test('本地 HTTP 根页、双入口模块及逐文件白名单', { timeout: 20000 }, () =>
  withDemo('', async base => {
    for (const pathname of ['/examples/browser-demo/', '/examples/browser-demo/index.html']) {
      const response = await fetch(base + pathname);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /personal-model|demo.js/);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    }
    for (const pathname of ['/', '/examples/b003/', '/examples/b003/index.html']) {
      const response = await fetch(base + pathname);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.match(html, /沿河商铺/);
      assert.match(html, /\/examples\/b003\/viewer.js/);
      assert.match(html, /href="\/examples\/browser-demo\/"/);
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    }
    assert.equal((await fetch(base + '/examples/b003/viewer.js')).status, 200);
    assert.equal((await fetch(base + '/examples/b003/model.js')).status, 200);
    assert.equal((await fetch(base + '/node_modules/three/examples/jsm/controls/OrbitControls.js')).status, 200);
    for (const name of ['demo.js', 'studio.js', 'personal-model.js', 'style.css']) {
      const root = await fetch(`${base}/${name}`);
      const nested = await fetch(`${base}/examples/browser-demo/${name}`);
      assert.equal(root.status, 200);
      assert.equal(nested.status, 200);
      assert.equal(await root.text(), await nested.text());
    }
    for (const pathname of ['/src/browser.js', '/src/authoring.js', '/src/discovery.js', '/src/observation.js', '/src/vendor/browser-scope.js', '/node_modules/three/build/three.module.js']) assert.equal((await fetch(base + pathname)).status, 200);
    for (const pathname of ['/README.md', '/package.json', '/.git/config', '/.env', '/src/index.js', '/examples/browser-demo/README.md', '/node_modules/', '/src/%5c..%5cpackage.json', '/%00', '/%ZZ', '/%2e%2e/README.md', '/examples/b003/../../package.json', '/node_modules/three/examples/jsm/controls/MapControls.js', '/examples/b003/source.md']) assert.equal((await fetch(base + pathname)).status, 404, pathname);
    assert.equal((await fetch(base, { method: 'POST' })).status, 405);
    const head = await fetch(base, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const source = await readFile(new URL('../examples/browser-demo/demo.js', import.meta.url), 'utf8');
    assert.match(source, /window\.demo = Object\.freeze/);
    assert.match(source, /import\('\/src\/discovery.js'\)/);
  }));
