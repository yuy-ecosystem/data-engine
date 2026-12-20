import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeEntry from 'data-engine';
import * as browserEntry from 'data-engine/browser';
import { installStockFlow } from '../examples/stock-flow.js';

const box = { type: 'BoxGeometry', material: 'coat', parameters: { width: 1, height: 1, depth: 1 } };
const recipe = {
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
  seed: 10, budget: { nodes: 12, depth: 4, triangles: 1000 }, root: box,
};

for (const [label, entry] of [['Node', nodeEntry], ['浏览器模块', browserEntry]]) {
  test(label + ' 十类登记、归属、版本和撤销都反映到同一份依赖检查', () => {
    const engine = entry.createEngine();
    const definitions = [
      ['primitive', { id: 'TestGeometry', params: {}, triangles: () => 12, build: ({ THREE }) => new THREE.BoxGeometry() }],
      ['operator', { name: 'testBlock', params: [], template: box }],
      ['macro', { id: 'unit', root: box }],
      ['expressionFunction', { name: 'test.cost', params: ['x'], expr: 'x*3' }],
      ['valueOperator', { id: 'value', run: () => 1 }],
      ['material', { id: 'coat', color: '#eeddbb' }],
      ['materialBase', { id: 'test.base', params: {}, paint() {} }],
      ['materialFinish', { id: 'test.finish', params: {}, paint() {} }],
      ['texture', { id: 'test.grain', generate() {} }],
      ['layeredTexture', { id: 'test.layer', base: 'test.base', finish: 'test.finish' }],
    ];
    const dependencies = [];
    for (const [index, [kind, definition]] of definitions.entries()) {
      const owner = ['official', 'user', 'plugin'][index % 3];
      const id = definition.id || definition.name;
      const version = index + 2;
      assert.equal(engine.register(kind, { ...definition, version: 0 }, owner).error.code, 'extension-version');
      const registered = engine.register(kind, { ...definition, version }, owner);
      assert.equal(registered.ok, true, kind + ' ' + JSON.stringify(registered));
      const expected = { kind, id, version, owner };
      const info = engine.registration(kind, id);
      assert.deepEqual(info, expected);
      info.version++;
      assert.equal(engine.register(kind, { ...definition, version: 40 }, 'another').ok, false);
      assert.equal(engine.unregister(kind, id, 'another').ok, false);
      assert.deepEqual(engine.registration(kind, id), expected);
      assert.equal(engine.checkDependencies([{ ...expected, owner: 'another' }]).error.code, 'dependency-owner');
      assert.equal(engine.checkDependencies([info]).error.code, 'dependency-version');
      dependencies.push(expected);
    }
    assert.deepEqual(engine.checkDependencies(dependencies), { ok: true });
    assert.equal(engine.registration('texture', 'test.layer'), null);
    assert.equal(engine.registration('layeredTexture', 'test.grain'), null);
    assert.equal(engine.checkDependencies([null]).error.code, 'dependency-invalid');
    assert.equal(engine.checkDependencies({}).error.code, 'dependency-list');
    for (const dep of dependencies.reverse()) {
      const { kind, id, owner } = dep;
      assert.equal(engine.unregister(kind, id, owner).ok, true, kind);
      assert.equal(engine.registration(kind, id), null);
      assert.equal(engine.checkDependencies([dep]).error.code, 'dependency-missing');
    }
  });

  test(label + ' 同一个函数登记可供直接求值、模型规则和配方参数使用', () => {
    const engine = entry.createEngine();
    const fn = { name: 'shared.double', params: ['x'], expr: 'x*2', version: 3 };
    assert.equal(engine.registerExpressionFunction(fn, 'plugin').ok, true);
    const dependencies = [engine.registration('expressionFunction', fn.name)];
    const input = { ...recipe, materials: { coat: { color: '#112233' } },
      root: { ...box, parameters: { ...box.parameters, width: { $expr: 'shared.double(x)' } } } };
    const options = { dependencies, parameters: { x: 0.4 } };
    const model = {
      format: 'data-engine-model', version: 1, revision: 0, seed: 1, dependencies,
      objects: [{ id: 'a', state: { width: 0.4 } }], relations: [],
      rules: [{ id: 'grow', target: 'a', field: 'width', expr: 'shared.double(to.width)' }],
    };
    assert.equal(engine.evaluateExpression('shared.double(x)', options.parameters).value, 0.8);
    assert.equal(engine.stepModel(model).model.objects[0].state.width, 0.8);
    const checked = engine.validateRecipe(input, options);
    assert.equal(checked.ok, true, JSON.stringify(checked));
    const built = engine.buildRecipe(input, options);
    assert.equal(built.ok, true, JSON.stringify(built.errors));
    const { geometry, material } = built.meshes[0];
    geometry.computeBoundingBox();
    assert.ok(Math.abs(geometry.boundingBox.max.x - geometry.boundingBox.min.x - 0.8) < 1e-6);
    geometry.dispose();
    material.dispose();
    engine.unregister('expressionFunction', fn.name, 'plugin');
    assert.equal(engine.buildRecipe(input, options).error.code, 'dependency-missing');
    assert.equal(engine.stepModel(model).error.code, 'dependency-missing');
  });

  test(label + ' 配方和场景优先拦截版本不符，存档换版本后禁止重建和采用旧草稿', async () => {
    const engine = entry.createEngine();
    let runs = 0;
    const install = version => engine.registerMaterial({ id: 'coat', color: '#eeeeee', version }, 'plugin');
    assert.equal(install(3).ok, true);
    engine.registerValueOperator({ id: 'count', run() { runs++; return 1; } });
    const dep = engine.registration('material', 'coat');
    const bad = { ...dep, version: 4 };
    const options = { valueOperators: ['count'], dependencies: [bad] };
    assert.equal(engine.validateRecipe(recipe, options).error.code, 'dependency-version');
    assert.equal(engine.buildRecipe(recipe, options).error.code, 'dependency-version');
    const item = { id: 'box', recipe, ...options };
    const scene = { format: 'data-engine-scene', version: 1, objects: [item] };
    assert.equal(engine.validateScene(scene).errors[0].path, 'objects[0].dependencies[0]');
    assert.equal(entry.createSceneGraph(engine, scene).ok, false);
    assert.equal((await entry.createSceneGraphAsync(engine, scene)).ok, false);
    assert.equal(runs, 0);
    item.dependencies = [dep];
    scene.dependencies = [engine.registration('valueOperator', 'count')];
    assert.equal(engine.validateRecipe(recipe, item).ok, true);
    const edit = entry.createAuthoring(engine, scene);
    const preview = edit.preview({ revision: 0, ops: [{ op: 'update', id: 'box', patch: { position: [2, 0, 0] } }] });
    assert.equal(preview.ok, true);
    const saved = entry.serializeScene(preview.preview);
    const restored = entry.deserializeScene(saved).scene;
    assert.deepEqual(restored.dependencies, scene.dependencies);
    assert.equal(engine.unregister('material', 'coat', 'plugin').ok, true);
    assert.equal(install(4).ok, true);
    assert.equal(entry.createSceneGraph(engine, restored).errors[0].code, 'dependency-version');
    assert.equal(edit.accept({ revision: preview.revision }).ok, false);
    assert.deepEqual(edit.snapshot(), scene);
    assert.equal(engine.unregister('material', 'coat', 'plugin').ok, true);
    assert.equal(install(3).ok, true);
    assert.equal(edit.accept({ revision: preview.revision }).ok, true);
    assert.equal(engine.unregister('valueOperator', 'count').ok, true);
    assert.equal(engine.assemble(restored).errors[0].path, 'dependencies[0]');
    engine.unregister('material', 'coat', 'plugin');
  });
}

test('分批构建先检查全部显式依赖，已构建对象在回调中失去依赖时释放资源', async () => {
  const engine = nodeEntry.createEngine();
  engine.registerMaterial({ id: 'coat', color: '#777777' });
  const dep = engine.registration('material', 'coat');
  const spec = {
    format: 'data-engine-scene', version: 1,
    objects: [{ id: 'first', recipe }, { id: 'second', recipe, dependencies: [{ ...dep, version: 2 }] }],
  };
  let batches = 0;
  const failed = await nodeEntry.createSceneGraphAsync(engine, spec, {
    objectsPerFrame: 1, onBatch() { batches++; },
  });
  assert.equal(failed.ok, false);
  assert.equal(batches, 0);
  assert.equal(failed.errors[0].path, 'objects[1].dependencies[0]');
  spec.objects[1].dependencies = [dep];
  let releases = 0;
  const changed = await nodeEntry.createSceneGraphAsync(engine, spec, {
    objectsPerFrame: 1,
    onBatch({ completed, objects }) {
      if (completed !== 2) return;
      for (const group of objects.values()) group.children[0].geometry.addEventListener('dispose', () => { releases++; });
      engine.unregister('material', 'coat');
    },
  });
  assert.equal(changed.ok, false);
  assert.equal(changed.errors[0].code, 'dependency-missing');
  assert.equal(releases, 2);
});

test('非几何模型由两个消费者生成统计与柱图，换实例重建后核对真实网格尺寸', async () => {
  const first = nodeEntry.createEngine();
  const { model, report } = installStockFlow(first);
  const a = first.stepModel(model).model;
  assert.deepEqual(first.consumeModel(a, report).output, { counts: [9, 6], total: 15 });
  const saved = first.serializeModel(a);
  const second = nodeEntry.createEngine();
  assert.equal(second.deserializeModel(saved).error.code, 'dependency-missing');
  const { chart } = installStockFlow(second);
  const b = second.stepModel(second.deserializeModel(saved).model).model;
  assert.deepEqual(second.consumeModel(b, report).output, { counts: [7, 8], total: 15 });
  const spec = second.consumeModel(b, chart).output;
  const graph = await nodeEntry.createSceneGraphAsync(second, spec, { objectsPerFrame: 1 });
  assert.equal(graph.ok, true);
  assert.equal((await graph.ready).ok, true);
  for (const [id, units] of [['reserve', 7], ['shelf', 8]]) {
    const group = graph.objects.get(id);
    const bounds = new second.THREE.Box3().setFromObject(group);
    assert.ok(Math.abs(bounds.max.y - units / 5) < 1e-6);
    assert.ok(Math.abs(bounds.min.y) < 1e-6);
    group.children[0].geometry.dispose();
    group.children[0].material.dispose();
  }
});
