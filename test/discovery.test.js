import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph } from '../src/index.js';
import { createEngine as createBrowserEngine } from '../src/browser.js';
import { discoverAssets } from '../src/discovery.js';

const scene = objects => ({ format: 'data-engine-scene', version: 1, objects });
const recipe = root => ({ format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 1, budget: { nodes: 32, depth: 6, triangles: 1000 }, root });

test('按实时登记发现原语、算子、值算子和对象依赖', () => {
  const engine = createEngine();
  assert.equal(engine.registerOperator({ name: 'sampleRow', label: '样例行', params: ['count', 'gap'], template: { type: 'BoxGeometry', parameters: { width: 1, height: 1, depth: 1 } } }, 'author').ok, true);
  assert.equal(engine.registerValueOperator({ id: 'sample.width', run: () => 1 }, 'author').ok, true);
  const spec = scene([{ id: 'row-a', recipe: recipe({ $op: { name: 'sampleRow', args: { count: 3, gap: 0.2 } } }), valueOperators: ['sample.width'] }]);
  const result = discoverAssets(engine, spec, { limit: 100 });
  assert.equal(result.ok, true);
  assert.equal(result.items.find(item => item.id === 'row-a').dependencies.find(item => item.id === 'sampleRow').available, true);
  assert.deepEqual(result.items.find(item => item.id === 'sampleRow').parameters, ['count', 'gap']);
  assert.deepEqual(result.items.find(item => item.id === 'sample.width').uses, ['objects[0].valueOperators[0]']);
  assert.ok(result.items.some(item => item.id === 'BoxGeometry' && item.kind === 'primitive'));
});

test('撤销登记后不再报告可用，并搜到对象内联材质', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'samplewood', color: '#123456' }, 'author').ok, true);
  const spec = scene([{ id: 'beam', recipe: { ...recipe({ type: 'BoxGeometry', material: 'samplewood', parameters: {} }), materials: { localwood: { color: '#abcdef' } } } }]);
  let result = discoverAssets(engine, spec, { query: 'localwood' });
  assert.equal(result.items[0].id, 'localwood');
  assert.equal(result.items[0].source, null);
  assert.equal(discoverAssets(engine, spec, { kind: 'material' }).items.find(item => item.id === 'samplewood').available, true);
  engine.unregister('material', 'samplewood', 'author');
  result = discoverAssets(engine, spec, { kind: 'material' });
  assert.equal(result.items.find(item => item.id === 'samplewood'), undefined);
  assert.equal(result.items.find(item => item.id === 'localwood').available, null);
});

test('过滤、限量与输入路径错误有稳定结果', () => {
  const engine = createEngine();
  const spec = scene([{ id: 'first', recipe: recipe({ type: 'BoxGeometry', parameters: {} }) }, { id: 'second', recipe: recipe({ type: 'SphereGeometry', parameters: {} }) }]);
  const filtered = discoverAssets(engine, spec, { kind: 'object', query: 'second' });
  assert.deepEqual(filtered.items.map(item => item.id), ['second']);
  const limited = discoverAssets(engine, spec, { kind: 'object', limit: 1 });
  assert.equal(limited.items.length, 1);
  assert.equal(limited.truncated, true);
  assert.deepEqual(discoverAssets(engine, { format: 'data-engine-scene', version: 2, objects: [] }).error.path, 'spec');
  assert.deepEqual(discoverAssets(engine, spec, { kind: 'texture' }).error.path, 'kind');
  assert.deepEqual(discoverAssets(engine, spec, { limit: 101 }).error.path, 'limit');
});

test('未知引用保持不可用，浏览器引擎使用同一发现实现', () => {
  const engine = createBrowserEngine();
  const spec = scene([{ id: 'unknown-user', recipe: recipe({ $op: { name: 'missingOperator', args: {} } }), valueOperators: ['missingValue'] }]);
  const result = discoverAssets(engine, spec, { kind: 'object' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.items[0].dependencies.map(item => item.available), [false, false]);
  assert.equal(discoverAssets(engine, spec, { query: 'missingOperator' }).items[0].kind, 'object');
});

test('超过扫描深度时返回可见对象并显式标记截断', () => {
  const engine = createEngine();
  let nested = { value: true };
  for (let depth = 0; depth < 80; depth += 1) nested = { child: nested };
  const spec = scene([{ id: 'deep-object', recipe: recipe({ type: 'BoxGeometry', parameters: {}, metadata: nested }) }]);
  const result = discoverAssets(engine, spec, { kind: 'object' });
  assert.equal(result.ok, true);
  assert.equal(result.items[0].id, 'deep-object');
  assert.equal(result.scanTruncated, true);
  assert.equal(result.totalExact, false);
});

test('真实原语登记与全部撤销立即反映到发现结果和依赖', () => {
  const engine = createEngine();
  assert.equal(engine.registerPrimitive({
    id: 'DiscoveryGeometry', params: { size: { kind: 'number', def: 1, min: 0.1, max: 2 } },
    triangles: () => 12, build: ({ THREE, p }) => new THREE.BoxGeometry(p.size, 1, 1),
  }, 'discovery').ok, true);
  assert.equal(engine.registerOperator({ name: 'discoveryOp', params: [], template: { type: 'BoxGeometry' } }, 'discovery').ok, true);
  let runs = 0;
  assert.equal(engine.registerValueOperator({ id: 'discoveryValue', run: () => { runs += 1; return 1; } }, 'discovery').ok, true);
  const spec = scene([{ id: 'subject', recipe: recipe({ $op: { name: 'discoveryOp', args: { child: { type: 'DiscoveryGeometry' } } } }), valueOperators: ['discoveryValue'] }]);
  for (const [kind, id] of [['primitive', 'DiscoveryGeometry'], ['operator', 'discoveryOp'], ['valueOperator', 'discoveryValue']]) {
    assert.equal(discoverAssets(engine, spec, { kind, query: id }).items[0].available, true);
    assert.equal(engine.unregister(kind, id, 'wrong-owner').ok, false);
    assert.equal(discoverAssets(engine, spec, { kind, query: id }).items[0].available, true);
    assert.equal(engine.unregister(kind, id, 'discovery').ok, true);
    assert.equal(discoverAssets(engine, spec, { kind, query: id }).items.length, 0);
  }
  const result = discoverAssets(engine, spec, { kind: 'object' });
  assert.equal(result.items[0].available, false);
  assert.ok(result.items[0].dependencies.every(dep => dep.available === false));
  assert.equal(runs, 0);
});

test('合法内联材料构建与作用域保持一致，同名登记不会覆盖内联用途', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'wood', color: '#123456' }, 'discovery').ok, true);
  const spec = scene(['a', 'b'].map(id => ({ id, recipe: {
    ...recipe({ type: 'BoxGeometry', material: 'wood', parameters: { width: 1, height: 1, depth: 1 } }),
    materials: { wood: { color: id === 'a' ? '#ffffff' : '#000000' } },
  } })));
  assert.equal(engine.validateScene(spec).ok, true);
  const graph = createSceneGraph(engine, spec);
  assert.equal(graph.ok, true);
  assert.equal(graph.objects.size, 2);
  graph.scene.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
  const built = engine.buildRecipe(spec.objects[0].recipe);
  assert.equal(built.ok, true);
  assert.equal(built.meshes[0].material.color.getHexString(), 'ffffff');
  for (const mesh of built.meshes) { mesh.geometry.dispose(); mesh.material.dispose(); }
  const before = structuredClone(spec);
  const result = discoverAssets(engine, spec, { kind: 'material', query: 'WOOD' });
  assert.equal(result.total, 3);
  assert.deepEqual(result.items.filter(item => item.inline).map(item => item.scope), ['objects[0]', 'objects[1]']);
  assert.deepEqual(result.items.find(item => !item.inline).uses, []);
  assert.ok(result.items.filter(item => item.inline).every(item => item.uses.length === 2));
  assert.deepEqual(spec, before);
  result.items[0].uses.push('changed');
  assert.equal(discoverAssets(engine, spec, { kind: 'material' }).items[0].uses.includes('changed'), false);
});

test('缺失纹理和外部资产依赖如实报告，不猜测许可或内部模板依赖', () => {
  const engine = createEngine();
  assert.equal(engine.registerTexture({ id: 'discovery.texture', generate() {} }, 'discovery').ok, true);
  const spec = scene([{ id: 'textured', source: 'user-source', license: 'CC0-1.0', recipe: {
    ...recipe({ type: 'mesh', parameters: { hash: '0123456789abcdef' }, material: 'local' }),
    materials: { local: { color: '#123456', texture: { id: 'discovery.texture' } }, external: { texture: { asset: 'abcdef0123456789' } } },
  } }]);
  const material = () => discoverAssets(engine, spec, { kind: 'material', query: 'local' }).items[0];
  assert.equal(material().dependencies[0].available, true);
  assert.equal(engine.unregister('texture', 'discovery.texture', 'discovery').ok, true);
  assert.equal(material().available, false);
  assert.equal(material().dependencies[0].available, false);
  const object = discoverAssets(engine, spec, { kind: 'object' }).items[0];
  assert.equal(object.source, 'user-source');
  assert.equal(object.license, 'CC0-1.0');
  assert.ok(object.dependencies.some(dep => dep.kind === 'asset' && dep.available === null));
  const primitive = discoverAssets(engine, spec, { kind: 'primitive', query: 'BoxGeometry' }).items[0];
  assert.equal(primitive.source, null);
  assert.equal(primitive.license, null);
  assert.equal(primitive.parameters, null);
  assert.equal(primitive.dependencies, null);
});

test('禁用或撤销状态的描述条目、对象及内联材料均不能冒充可用', () => {
  const engine = {
    list(kind) { return kind === 'operator' ? [
      { name: 'enabledOp', params: ['size'], owner: 'owner', source: 'explicit-source', license: 'MIT' },
      { name: 'disabledOp', enabled: false }, { name: 'revokedOp', status: 'revoked' }, { name: 'offOp', disabled: true },
    ] : []; },
  };
  const spec = scene([
    { id: 'disabledObject', disabled: true },
    { id: 'active', recipe: { ...recipe({ type: 'merge', children: [{ type: 'BoxGeometry', material: 'off' }] }), materials: { off: { enabled: false } } } },
  ]);
  const result = discoverAssets(engine, spec, { limit: 100 });
  assert.ok(!result.items.some(item => ['disabledObject', 'disabledOp', 'revokedOp', 'offOp', 'off'].includes(item.id)));
  const operator = result.items.find(item => item.id === 'enabledOp');
  assert.equal(operator.source, 'explicit-source');
  assert.equal(operator.license, 'MIT');
  const object = result.items.find(item => item.id === 'active');
  assert.equal(object.available, false);
  assert.ok(!object.dependencies.some(dep => dep.id === 'merge'));
  assert.equal(object.dependencies.find(dep => dep.id === 'off').available, false);
});

test('大规模场景与详情长度均有显式截断，循环配方返回确切路径', () => {
  const engine = createEngine();
  const spec = scene([{ id: 'wide', recipe: recipe({ type: 'merge', children: Array.from({ length: 6000 }, () => ({ type: 'BoxGeometry' })) }) }]);
  let result = discoverAssets(engine, spec, { kind: 'object' });
  assert.equal(result.scanTruncated, true);
  assert.equal(result.totalExact, false);
  assert.equal(result.items[0].detailsTruncated, true);
  assert.ok(result.items[0].dependencies[0].uses.length <= 24);
  // 使用最小循环配方核验错误，避免宽数组先达到扫描上限。
  const root = { type: 'transform' };
  root.child = root;
  result = discoverAssets(engine, scene([{ id: 'cyclic', recipe: recipe(root) }]));
  assert.equal(result.ok, false);
  assert.equal(result.error.code, 'scene-cycle');
  assert.equal(result.error.path, 'objects[0].recipe.root.child');
});

test('错误选项、场景路径和失败登记返回错误数据，字符串列表保持未知信息', () => {
  const engine = createEngine();
  const empty = scene([]);
  for (const [options, path] of [[null, 'options'], [[], 'options'], [{ query: 1 }, 'query'], [{ query: 'a'.repeat(257) }, 'query'], [{ limit: 0 }, 'limit'], [{ limit: 1.5 }, 'limit'], [{ kind: 'missing' }, 'kind']]) {
    assert.equal(discoverAssets(engine, empty, options).error.path, path);
  }
  assert.equal(discoverAssets(null, empty).error.path, 'engine');
  assert.equal(discoverAssets(engine, scene([null])).error.path, 'objects[0].id');
  assert.equal(discoverAssets(engine, scene([{ id: 'x', recipe: recipe({}) }, { id: 'x', recipe: recipe({}) }])).error.path, 'objects[1].id');
  assert.equal(discoverAssets(engine, scene([{ id: 'x', recipe: recipe({}), valueOperators: 1 }])).error.path, 'objects[0].valueOperators');
  assert.equal(discoverAssets(engine, scene([{ id: 'x', recipe: {} }])).error.path, 'objects[0].recipe.root');
  assert.equal(discoverAssets({ list() { throw new Error('登记读取失败'); } }, empty).ok, false);
  assert.equal(discoverAssets({ list() { return {}; } }, empty).error.code, 'registry-list');
  assert.equal(engine.registerOperator({ name: 'invalid.name', template: {} }).ok, false);
  assert.equal(discoverAssets(engine, empty, { kind: 'operator', query: 'invalid.name' }).items.length, 0);
  assert.doesNotThrow(() => JSON.stringify(discoverAssets(engine, empty)));
});

test('对象参数指引来自当前值和占位符，查询未命中不会声称被截断', () => {
  const engine = createEngine();
  const spec = scene([{ id: 'parametric', parameters: { width: 1 }, recipe: recipe({
    type: 'BoxGeometry', parameters: { width: { $param: 'width' }, height: { $param: 'height' } },
  }) }]);
  const result = discoverAssets(engine, spec, { kind: 'object', query: 'height' });
  assert.deepEqual(result.items[0].parameters, ['width', 'height']);
  assert.equal(result.items[0].validated, false);
  assert.equal(result.items[0].available, null);
  const missing = discoverAssets(engine, spec, { query: 'does-not-exist' });
  assert.equal(missing.total, 0);
  assert.equal(missing.truncated, false);
  assert.equal(missing.totalExact, true);
});

test('标识命中优先于大量使用方，限量查询仍可直接找到登记项', () => {
  const engine = createEngine();
  const spec = scene(Array.from({ length: 40 }, (_, index) => ({ id: 'user' + index, recipe: recipe({ type: 'BoxGeometry' }) })));
  const result = discoverAssets(engine, spec, { query: 'BoxGeometry', limit: 1 });
  assert.equal(result.items[0].id, 'BoxGeometry');
  assert.equal(result.items[0].kind, 'primitive');
  const matchingPrimitives = engine.list('primitive').filter(id => id.toLowerCase().includes('boxgeometry'));
  assert.equal(result.total, spec.objects.length + matchingPrimitives.length);
  assert.equal(result.truncated, true);
});

test('浏览器引擎的真实登记和撤销同样即时生效，发现不执行值算子', () => {
  const engine = createBrowserEngine();
  const id = 'browserDiscoveryValue';
  let runs = 0;
  assert.equal(engine.registerValueOperator({ id, run() { runs += 1; return 1; } }, 'discovery-test').ok, true);
  try {
    const result = discoverAssets(engine, scene([]), { kind: 'valueOperator', query: id });
    assert.equal(result.items[0].id, id);
    assert.equal(result.items[0].available, true);
    assert.equal(runs, 0);
  } finally {
    assert.equal(engine.unregister('valueOperator', id, 'discovery-test').ok, true);
  }
  assert.equal(discoverAssets(engine, scene([]), { kind: 'valueOperator', query: id }).items.length, 0);
});

test('原语参数实例与登记规范分开，避免把场景参数误报为完整规范', () => {
  const engine = createEngine();
  const spec = scene([{ id: 'box', recipe: recipe({ type: 'BoxGeometry', parameters: { width: 1, depth: 0.1 } }) }]);
  const result = discoverAssets(engine, spec, { kind: 'primitive', query: 'width' });
  assert.equal(result.items[0].id, 'BoxGeometry');
  assert.deepEqual(result.items[0].observedParameters, ['width', 'depth']);
  assert.equal(result.items[0].parameters, null);
  assert.match(result.items[0].parameterGuide, /parameters/);
});
