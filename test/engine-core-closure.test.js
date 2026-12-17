import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEngine as createNodeEngine,
  createSceneGraph as createNodeSceneGraph,
  serializeScene,
  deserializeScene,
} from '../src/index.js';
import {
  createEngine as createBrowserEngine,
  createSceneGraph as createBrowserSceneGraph,
} from '../src/browser.js';
import { createAuthoring } from '../src/authoring.js';

const owner = 'clone-closure-test';
const budget = { nodes: 64, depth: 8, triangles: 20_000 };
const recipe = root => ({
  format: 'qpet-recipe',
  recipeVersion: 1,
  generator: 'qpet-recipe-build@1.0.0',
  seed: 11,
  budget: { ...budget },
  root,
});
const scene = objects => ({ format: 'data-engine-scene', version: 1, objects });

function installPersonalModel(engine) {
  assert.equal(engine.registerMaterial({ id: 'citizen-wood', color: '#765432', roughness: 0.7 }, owner).ok, true);
  assert.equal(engine.registerPrimitive({
    id: 'CitizenBeam',
    params: { width: { kind: 'number', def: 1, min: 0.1, max: 5 } },
    triangles: () => 12,
    build: ({ THREE, p }) => new THREE.BoxGeometry(p.width, 0.2, 0.1),
  }, owner).ok, true);
  assert.equal(engine.registerMacro({
    id: 'citizenBeam',
    params: { width: { type: 'number', min: 0.1, max: 5 } },
    root: {
      type: 'CitizenBeam',
      material: 'citizen-wood',
      parameters: { width: { $param: 'width' } },
    },
  }, owner).ok, true);
  assert.equal(engine.registerOperator({
    name: 'personalBeam',
    params: ['width'],
    template: {
      type: 'macro',
      macro: 'citizenBeam',
      params: { width: { $param: 'width' } },
    },
  }, owner).ok, true);
  assert.equal(engine.registerValueOperator({
    id: 'personalWidth',
    run: ({ spec }) => spec.width,
  }, owner).ok, true);
}

for (const [name, create, buildScene] of [
  ['Node', createNodeEngine, createNodeSceneGraph],
  ['浏览器模块', createBrowserEngine, createBrowserSceneGraph],
]) {
  test(name + ' 登记的个人模型可验证、保存读回并继续修改', () => {
    const engine = create();
    installPersonalModel(engine);
    const original = scene([
      {
        id: 'beam-main',
        parameters: { width: 0.8 },
        valueOperators: ['personalWidth'],
        recipe: recipe({ $op: { name: 'personalBeam', args: { width: { $param: 'personalWidth' } } } }),
      },
      {
        id: 'beam-side',
        parameters: { width: 0.6 },
        valueOperators: ['personalWidth'],
        recipe: recipe({ $op: { name: 'personalBeam', args: { width: { $param: 'personalWidth' } } } }),
        position: [0, 0.4, 0],
      },
    ]);
    const authoring = createAuthoring(engine, original);
    const draft = authoring.preview({
      revision: authoring.context().revision,
      ops: [{ op: 'update', id: 'beam-main', patch: { parameters: { width: 1.4 } } }],
    });
    assert.equal(draft.ok, true, JSON.stringify(draft.errors));
    assert.equal(authoring.accept({ revision: draft.revision }).ok, true);

    const encoded = serializeScene(authoring.snapshot());
    const restored = deserializeScene(encoded);
    assert.equal(restored.ok, true);
    const fresh = create();
    if (name === 'Node') {
      assert.equal(fresh.validateScene(restored.scene).ok, false);
      installPersonalModel(fresh);
    } else {
      assert.equal(fresh, engine, '浏览器模块应共享模块作用域内的引擎实例');
    }
    assert.equal(fresh.validateScene(restored.scene).ok, true);

    const graph = buildScene(fresh, restored.scene);
    assert.equal(graph.ok, true, JSON.stringify(graph.errors));
    assert.equal(graph.objects.size, 2);
    for (const [id, width] of [['beam-main', 1.4], ['beam-side', 0.6]]) {
      const mesh = graph.objects.get(id).children[0];
      mesh.geometry.computeBoundingBox();
      const size = mesh.geometry.boundingBox.max.x - mesh.geometry.boundingBox.min.x;
      assert.ok(Math.abs(size - width) < 1e-6, id + ' 宽度 ' + size + ' 与存档 ' + width + ' 不符');
      assert.equal(mesh.material.color.getHexString(), '765432');
    }
    graph.scene.traverse(object => {
      object.geometry?.dispose();
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) material?.dispose();
    });
  });

  test(name + ' RoundedBoxGeometry 会生成带法线与 UV 的可构建网格', () => {
    const engine = create();
    assert.equal(engine.registerMaterial({ id: 'rounded-case', color: '#8899aa' }, owner).ok, true);
    const built = engine.buildRecipe(recipe({
      type: 'RoundedBoxGeometry',
      material: 'rounded-case',
      parameters: { width: 2, height: 1, depth: 0.5, segments: 2, radius: 0.1 },
    }));
    assert.equal(built.ok, true, JSON.stringify(built.errors));
    const { geometry, material } = built.meshes[0];
    geometry.computeBoundingBox();
    assert.ok(Math.abs(geometry.boundingBox.max.x - geometry.boundingBox.min.x - 2) < 1e-6);
    assert.ok(Math.abs(geometry.boundingBox.max.y - geometry.boundingBox.min.y - 1) < 1e-6);
    assert.ok(Math.abs(geometry.boundingBox.max.z - geometry.boundingBox.min.z - 0.5) < 1e-6);
    assert.ok(geometry.getAttribute('normal').array.every(Number.isFinite));
    assert.ok(geometry.getAttribute('uv').array.every(Number.isFinite));
    assert.equal(geometry.getAttribute('position').count / 3, 300);
    geometry.dispose();
    material.dispose();
  });

  test(name + ' 三轴线性阵列使用 Y 步长，LOD 元数据不会跳过面数预算', () => {
    const engine = create();
    assert.equal(engine.registerMaterial({ id: 'array-case', color: '#8899aa' }, owner).ok, true);
    const array = engine.buildRecipe(recipe({
      type: 'array',
      count: 3,
      step: [0, 2, 0],
      child: {
        type: 'BoxGeometry',
        material: 'array-case',
        parameters: { width: 1, height: 1, depth: 1 },
      },
    }));
    assert.equal(array.ok, true, JSON.stringify(array.errors));
    array.meshes[0].geometry.computeBoundingBox();
    assert.equal(array.meshes[0].geometry.boundingBox.min.y, -0.5);
    assert.equal(array.meshes[0].geometry.boundingBox.max.y, 4.5);
    for (const mesh of array.meshes) { mesh.geometry.dispose(); mesh.material.dispose(); }

    const withLods = recipe({
      type: 'merge',
      children: ['near', 'far'].map(group => ({
        group,
        type: 'BoxGeometry',
        material: 'array-case',
        parameters: { width: 1, height: 1, depth: 1 },
      })),
    });
    withLods.lods = [{ at: 0.5, drop: ['near'] }];
    assert.equal(engine.validateScene(scene([{ id: 'lod-valid', recipe: withLods }])).ok, true);
    const overBudget = structuredClone(withLods);
    overBudget.budget.triangles = 12;
    const rejected = engine.validateScene(scene([{ id: 'lod-over-budget', recipe: overBudget }]));
    assert.equal(rejected.ok, false);
    assert.ok(rejected.errors.some(error => error.code === 'triangles-limit'));
  });

  test(name + ' 缺失模型资产会让场景构建返回带对象路径的错误', () => {
    const engine = create();
    assert.equal(engine.registerMaterial({ id: 'missing-model-material', color: '#667788' }, owner).ok, true);
    const spec = scene([{
      id: 'missing-model',
      recipe: recipe({
        type: 'mesh',
        material: 'missing-model-material',
        parameters: { hash: '0123456789abcdef' },
      }),
    }]);
    const graph = buildScene(engine, spec, { assets: () => ({ ok: false, code: 'not-found' }) });
    assert.equal(graph.ok, false);
    assert.ok(graph.errors.some(error =>
      error.code === 'mesh-asset-missing' && error.path.includes('objects.missing-model')),
      JSON.stringify(graph.errors));
  });
}
