import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph, serializeScene, deserializeScene, THREE } from '../src/index.js';
import {
  createEngine as browserEngine, createSceneGraph as browserGraph,
  serializeScene as browserSave, deserializeScene as browserLoad, THREE as browserThree,
} from '../src/browser.js';
import { createAuthoring } from '../src/authoring.js';

const recipe = (width, material = 'stone') => ({
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 7,
  budget: { nodes: 32, depth: 6, triangles: 5000 },
  root: { type: 'BoxGeometry', material, parameters: { width, height: 1, depth: 1 } },
});
const scene = () => ({
  format: 'data-engine-scene', version: 1,
  objects: [
    { id: 'left', recipe: recipe(1), position: [-1, 0, 0] },
    { id: 'right', recipe: recipe(2), position: [1, 0, 0] },
  ],
});
const update = (id, patch) => ({ op: 'update', id, patch });
const move = x => update('left', { position: [x, 0, 0] });
const remove = id => ({ op: 'remove', id });
const add = { op: 'add', id: 'extra', object: { id: 'extra', recipe: recipe(0.5) } };

function success(result) {
  assert.equal(result.ok, true, JSON.stringify(result.errors ?? result.error));
  return result;
}

for (const [name, factory, build, save, load, Three] of [
  ['Node', createEngine, createSceneGraph, serializeScene, deserializeScene, THREE],
  ['浏览器模块', browserEngine, browserGraph, browserSave, browserLoad, browserThree],
]) {
  function setup(t) {
    const engine = factory();
    success(engine.registerMaterial({ id: 'stone', color: '#778899' }, 'authoring'));
    t.after(() => success(engine.unregister('material', 'stone', 'authoring')));
    return engine;
  }

  test(name + ' 同稿两轮修改，隔离输入输出，采用后读回并构建双对象', t => {
    const engine = setup(t);
    const input = scene();
    const session = createAuthoring(engine, input, { brief: '保留右侧方块' });
    input.objects.pop();
    const initial = session.context();
    assert.equal(initial.brief, '保留右侧方块');
    assert.deepEqual(initial.impact.objectIds, ['left', 'right']);
    assert.equal(initial.hasPreview, false);
    const op = move(-2);
    const first = success(session.preview({ revision: initial.revision, ops: [op] }));
    op.patch.position[0] = 99;
    first.preview.objects[0].position[0] = 99;
    first.targets.push('right');
    session.context().objects[1].recipe.root.parameters.width = 99;
    session.query('left').position[0] = 99;
    session.snapshot().objects.pop();
    const second = success(session.preview({ revision: first.revision, ops: [update('left', { recipe: recipe(3) })] }));
    assert.deepEqual(second.preview.objects[0].position, [-2, 0, 0]);
    assert.deepEqual(second.preview.objects[1], scene().objects[1]);
    assert.deepEqual(session.context().pendingTargets, ['left']);
    assert.deepEqual(session.snapshot(), scene());
    for (const method of ['preview', 'accept', 'discard', 'undo']) {
      assert.equal(session[method]({ revision: first.revision, ops: [remove('right')] }).error.code, 'authoring-stale-revision');
    }
    const accepted = success(session.accept({ revision: second.revision }));
    assert.deepEqual(accepted.spec, second.preview);
    accepted.spec.objects.pop();
    const text = save(session.snapshot());
    assert.equal(typeof text, 'string');
    const restored = success(load(text)).scene;
    assert.deepEqual(restored, second.preview);
    success(engine.assemble(restored));
    const graph = success(build(engine, restored));
    t.after(() => graph.scene.traverse(item => {
      item.geometry?.dispose();
      item.material?.dispose();
    }));
    assert.equal(graph.objects.size, 2);
    for (const [id, width, x] of [['left', 3, -2], ['right', 2, 1]]) {
      const group = graph.objects.get(id);
      assert.ok(group.children[0] instanceof Three.Mesh);
      assert.equal(group.position.x, x);
      assert.equal(new Three.Box3().setFromObject(group).getSize(new Three.Vector3()).x, width);
    }
    assert.deepEqual(success(session.undo({ revision: accepted.revision })).spec, scene());
  });

  test(name + ' 失败批次不覆盖有效草稿，旧版本及改名被拒绝', t => {
    const session = createAuthoring(setup(t), scene());
    const first = success(session.preview({ revision: 0, ops: [move(-4)] }));
    const context = session.context();
    for (const ops of [
      [], [remove('absent')], [move(2), remove('left')], [update('left', { id: 'right' })],
      [remove('right'), move(NaN)], [remove('right'), update('left', { position: [1, 2] })],
      [update('right', { recipe: recipe(2, 'absent') })], [update('left', { parameters: { fn() {} } })],
      [update('left', { parameters: { missing: undefined } })], [{ ...add, id: 'other' }],
    ]) {
      assert.equal(session.preview({ revision: first.revision, ops }).ok, false);
      assert.deepEqual(session.context(), context);
      assert.deepEqual(session.snapshot(), scene());
    }
    assert.equal(session.undo({ revision: first.revision }).error.code, 'authoring-preview-pending');
    assert.deepEqual(success(session.accept({ revision: first.revision })).spec, first.preview);
    assert.equal(session.accept({ revision: first.revision }).ok, false);
  });

  test(name + ' 多轮增删改按已采用稿汇总，丢弃恢复全场', t => {
    const session = createAuthoring(setup(t), scene());
    const first = success(session.preview({ revision: 0, ops: [move(-3), add] }));
    const second = success(session.preview({ revision: first.revision, ops: [remove('right')] }));
    assert.deepEqual(second.targets, ['left', 'extra', 'right']);
    assert.deepEqual(session.context().impact.operations, [
      { op: 'update', id: 'left' }, { op: 'add', id: 'extra' }, { op: 'remove', id: 'right' },
    ]);
    assert.equal(session.query('right').ok, false);
    const third = success(session.preview({ revision: second.revision, ops: [remove('extra'), move(-1)] }));
    assert.deepEqual(third.targets, ['right']);
    assert.equal(session.context().impact.pendingCount, 1);
    const discarded = success(session.discard({ revision: third.revision }));
    assert.deepEqual(discarded.spec, scene());
    assert.deepEqual(session.context().pendingTargets, []);
    assert.equal(session.accept({ revision: discarded.revision }).error.code, 'authoring-no-preview');
  });

  test(name + ' 连续采用增删，丢弃后仍可逐层撤回，版本持续递增', t => {
    const session = createAuthoring(setup(t), scene());
    const first = success(session.preview({ revision: 0, ops: [add] }));
    const a = success(session.accept({ revision: first.revision }));
    const second = success(session.preview({ revision: a.revision, ops: [remove('extra')] }));
    const b = success(session.accept({ revision: second.revision }));
    assert.deepEqual(b.spec, scene());
    const third = success(session.preview({ revision: b.revision, ops: [move(3)] }));
    const discarded = success(session.discard({ revision: third.revision }));
    const back = success(session.undo({ revision: discarded.revision }));
    assert.deepEqual(back.spec, a.spec);
    const original = success(session.undo({ revision: back.revision }));
    assert.deepEqual(original.spec, scene());
    assert.deepEqual([first, a, second, b, third, discarded, back, original].map(r => r.revision), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(session.undo({ revision: original.revision }).error.code, 'authoring-undo-unavailable');
  });

  test(name + ' 构建异常和嵌套写入保留原稿，失败后可继续', t => {
    const engine = setup(t);
    let hook = () => {};
    const wrapped = { ...engine, buildRecipe(...args) { hook(); return engine.buildRecipe(...args); } };
    const session = createAuthoring(wrapped, scene());
    const first = success(session.preview({ revision: 0, ops: [move(-2)] }));
    const context = session.context();
    hook = () => { throw new Error('测试构建异常'); };
    assert.equal(session.preview({ revision: first.revision, ops: [move(-3)] }).ok, false);
    assert.deepEqual(session.context(), context);
    assert.deepEqual(session.snapshot(), scene());
    hook = () => {
      assert.equal(session.discard({ revision: first.revision }).error.code, 'authoring-busy');
    };
    success(session.accept({ revision: first.revision }));
    assert.deepEqual(session.snapshot(), first.preview);
  });

  test(name + ' 登记失效时拒绝创建、采用或撤回，恢复登记后原版本可重试', t => {
    const engine = setup(t);
    const initial = scene();
    initial.objects[0].recipe = recipe(1, 'clay');
    const register = () => success(engine.registerMaterial({ id: 'clay', color: '#aa6633' }, 'authoring'));
    const unregister = () => success(engine.unregister('material', 'clay', 'authoring'));
    assert.throws(() => createAuthoring(engine, initial), error => error instanceof TypeError && error.errors.length > 0);
    register();
    t.after(() => { if (engine.list('material').includes('clay')) unregister(); });
    const session = createAuthoring(engine, scene());
    const proposal = success(session.preview({ revision: 0, ops: [update('left', { recipe: recipe(1, 'clay') })] }));
    unregister();
    assert.equal(session.accept({ revision: proposal.revision }).ok, false);
    assert.deepEqual(session.snapshot(), scene());
    assert.equal(session.context().hasPreview, true);
    register();
    const accepted = success(session.accept({ revision: proposal.revision }));
    const next = success(session.preview({ revision: accepted.revision, ops: [remove('left')] }));
    const removed = success(session.accept({ revision: next.revision }));
    unregister();
    assert.equal(session.undo({ revision: removed.revision }).ok, false);
    assert.deepEqual(session.snapshot(), removed.spec);
    register();
    assert.deepEqual(success(session.undo({ revision: removed.revision })).spec, initial);
  });
}
