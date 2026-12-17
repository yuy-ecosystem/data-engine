import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph, deserializeScene, serializeScene } from '../src/index.js';

const budget = { nodes: 64, depth: 8, triangles: 20_000 };
const recipe = (width = 1, token = 'sample-wood') => ({
  format: 'qpet-recipe',
  recipeVersion: 1,
  generator: 'qpet-recipe-build@1.0.0',
  seed: 23,
  budget,
  root: { type: 'BoxGeometry', material: token, parameters: { width, height: 1, depth: 0.12 } },
});

test('extensions share registration, recipe validation, and geometry construction', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'sample-wood', color: '#8b5e3c', roughness: 0.72 }).ok, true);
  const built = engine.buildRecipe(recipe());
  assert.equal(built.ok, true, JSON.stringify(built));
  assert.equal(built.meshes.length, 1);
  assert.ok(built.meshes[0].geometry.getAttribute('position').count > 0);
});

test('value operators return numbers and report bad outputs and exceptions', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'value-wood', color: '#8b5e3c' }).ok, true);
  assert.equal(engine.registerValueOperator({ id: 'sample.spacing', run: state => state.spec.span / (state.spec.count + 1) }).ok, true);
  assert.deepEqual(engine.evaluateValue('sample.spacing', { span: 1, count: 3 }), { ok: true, id: 'sample.spacing', value: 0.25 });
  assert.equal(engine.evaluateValue('missing', {}).error.code, 'value-operator-missing');
  assert.equal(engine.registerValueOperator({ id: 'sample.bad', run: () => NaN }).ok, true);
  assert.equal(engine.evaluateValue('sample.bad', {}).error.code, 'value-operator-output');
  const parameterRecipe = recipe();
  parameterRecipe.root.material = 'value-wood';
  parameterRecipe.root.parameters.width = { $param: 'sample.spacing' };
  const built = engine.buildRecipe(parameterRecipe, {
    valueOperators: ['sample.spacing'],
    parameters: { span: 1, count: 3 },
  });
  assert.equal(built.ok, true, JSON.stringify(built));
  built.meshes[0].geometry.computeBoundingBox();
  assert.equal(built.meshes[0].geometry.boundingBox.max.x - built.meshes[0].geometry.boundingBox.min.x, 0.25);
});

test('custom primitives and data-template operators participate in recipe build', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'custom-wood', color: '#8b5e3c', roughness: 0.72 }).ok, true);
  assert.equal(engine.registerPrimitive({
    id: 'SampleBlockGeometry',
    label: 'Sample block',
    params: { width: { kind: 'number', def: 0.2, min: 0.05, max: 2 } },
    triangles: () => 12,
    build: ({ THREE, p }) => new THREE.BoxGeometry(p.width, 0.3, 0.1),
  }, 'sample-extension').ok, true);
  assert.equal(engine.registerOperator({
    name: 'sampleRow',
    params: ['count', 'gap', 'child'],
    template: { $each: { over: { $range: [0, { $param: 'count' }] }, as: 'i', child: { type: 'transform', transform: { position: [{ $expr: 'i*gap' }, 0, 0] }, child: { $param: 'child' } } } },
  }, 'sample-extension').ok, true);
  const row = recipe();
  row.root = { type: 'merge', children: [{ $op: { name: 'sampleRow', args: { count: 3, gap: 0.3, child: { type: 'SampleBlockGeometry', material: 'custom-wood', parameters: { width: 0.2 } } } } }] };
  const built = engine.buildRecipe(row);
  assert.equal(built.ok, true, JSON.stringify(built));
});

test('material bases and finishes use the shared registration route', () => {
  const engine = createEngine();
  const base = { id: 'sample.base', label: 'Sample base', params: {}, paint: state => { state.color = [0.5, 0.5, 0.5]; } };
  const finish = { id: 'sample.finish', label: 'Sample finish', params: {}, paint: state => { state.finish = 1; } };
  assert.equal(engine.register('materialBase', base, 'sample-author').ok, true);
  assert.equal(engine.registerMaterialFinish(finish, 'sample-author').ok, true);
  assert.deepEqual(engine.list('materialBase'), ['sample.base']);
  assert.deepEqual(engine.list('materialFinish'), ['sample.finish']);
  assert.equal(engine.unregister('materialBase', 'sample.base', 'other-author').ok, false);
  assert.equal(engine.unregister('materialFinish', 'sample.finish', 'sample-author').ok, true);
});

test('engine instances isolate registries and return caller-realm mutable list copies', () => {
  const first = createEngine();
  const second = createEngine();
  assert.equal(first.registerMaterialBase({ id: 'isolated.base', params: {}, paint() {} }, 'author').ok, true);
  assert.equal(first.registerOperator({ name: 'isolatedOperator', params: ['size'], template: { type: 'BoxGeometry', parameters: { width: { $param: 'size' }, height: 1, depth: 1 } } }, 'author').ok, true);
  const listed = first.list('materialBase');
  assert.equal(Object.getPrototypeOf(listed), Array.prototype);
  assert.deepEqual(listed, ['isolated.base']);
  listed.push('caller-added');
  assert.deepEqual(first.list('materialBase'), ['isolated.base']);
  assert.deepEqual(second.list('materialBase'), []);

  const operators = first.list('operator');
  assert.equal(Object.getPrototypeOf(operators), Array.prototype);
  const customOperator = operators.find(item => item.name === 'isolatedOperator');
  assert.ok(customOperator);
  assert.equal(Object.getPrototypeOf(customOperator), Object.prototype);
  assert.equal(Object.getPrototypeOf(customOperator.params), Array.prototype);
  assert.deepEqual(customOperator.params, ['size']);
  customOperator.params.push('caller-added');
  assert.deepEqual(first.list('operator').find(item => item.name === 'isolatedOperator').params, ['size']);
  assert.equal(second.list('operator').some(item => item.name === 'isolatedOperator'), false);
});

test('scene data validates, builds a Three scene graph, and survives JSON round trip', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'scene-wood', color: '#8b5e3c', roughness: 0.72 }).ok, true);
  const locallyOverriddenRecipe = recipe(0.8, 'scene-wood');
  locallyOverriddenRecipe.materials = { 'scene-wood': { color: '#123456' } };
  const spec = { format: 'data-engine-scene', version: 1, objects: [
    { id: 'window-a', recipe: locallyOverriddenRecipe, position: [-0.6, 0, 0] },
    { id: 'window-b', recipe: recipe(1.2, 'scene-wood'), position: [0.6, 0, 0] },
  ] };
  assert.equal(engine.validateScene(spec).ok, true);
  const graph = createSceneGraph(engine, spec);
  assert.equal(graph.ok, true);
  assert.equal(graph.scene.children.filter(child => child.isGroup).length, 2);
  const firstMesh = graph.objects.get('window-a').children[0];
  const secondMesh = graph.objects.get('window-b').children[0];
  assert.ok(firstMesh.material instanceof graph.THREE.Material);
  assert.ok(secondMesh.material instanceof graph.THREE.Material);
  assert.equal(firstMesh.material.color.getHexString(), '123456');
  assert.equal(secondMesh.material.color.getHexString(), '8b5e3c');
  const encoded = serializeScene(spec);
  assert.equal(typeof encoded, 'string');
  const restored = deserializeScene(encoded);
  assert.equal(restored.ok, true);
  assert.deepEqual(restored.scene, spec);
  const invalid = engine.validateScene({ ...spec, objects: [{ ...spec.objects[0], position: [0, NaN, 0] }] });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.some(error => error.path === 'objects[0].position'));
});

test('registry removal reports ownership and disconnects removed extensions', () => {
  const first = createEngine();
  const second = createEngine();
  assert.equal(first.registerMaterial({ id: 'private-wood', color: '#8b5e3c' }, 'author-a').ok, true);
  assert.equal(first.unregister('material', 'private-wood', 'author-b').error.code, 'material-owner');
  assert.deepEqual(second.list('material'), []);
  assert.equal(first.unregister('material', 'private-wood', 'author-a').ok, true);
  assert.equal(first.buildRecipe(recipe(1, 'private-wood')).ok, false);
});

test('unknown geometry and malformed scene data return path-specific errors', () => {
  const engine = createEngine();
  const malformed = { ...recipe(), root: { type: 'MissingSampleGeometry', parameters: {} } };
  const result = engine.buildRecipe(malformed);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(error => error.path.includes('root')));
  assert.equal(deserializeScene('{broken').error.code, 'scene-parse');
});

test('scene construction rejects a material that has no registered description', () => {
  const engine = createEngine();
  const spec = { format: 'data-engine-scene', version: 1, objects: [
    { id: 'missing-material-window', recipe: recipe(1, 'missing-wood') },
  ] };
  const result = createSceneGraph(engine, spec);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(error => error.code === 'unknown-material' || error.code === 'material-missing'));
});

test('bundled textures are rejected with a generic capability error', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'bundle-negative', color: '#667788' }).ok, true);
  const data = recipe(1, 'bundle-negative');
  data.materials = { 'bundle-negative': { texture: { bundled: 'unlisted-pack' } } };
  const result = engine.buildRecipe(data);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(error => error.code === 'texture-bundled-unsupported'));
});
