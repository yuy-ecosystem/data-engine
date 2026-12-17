import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph, THREE } from '../src/index.js';
import * as browser from '../src/browser.js';

const recipe = root => ({ format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 7, budget: { nodes: 32, depth: 6, triangles: 5000 }, root });
const sceneOf = object => ({ format: 'data-engine-scene', version: 1, objects: [object] });

test('material registration returns actual failures and leaves registry unchanged', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'publicwood', color: '#123456' }, 'owner-a').ok, true);
  for (const [entry, code] of [[{ id: 'badcolor', color: 'oops' }, 'material-color'], [{ id: 'publicwood', color: '#ffffff' }, 'material-owner']]) {
    const result = engine.registerMaterial(entry, 'owner-b');
    assert.equal(result.ok, false);
    assert.equal(result.error.code, code);
  }
  assert.deepEqual(engine.list('material'), ['publicwood']);
  assert.equal(engine.unregister('material', 'publicwood', 'owner-b').ok, false);
  assert.deepEqual(engine.list('material'), ['publicwood']);
});

test('texture registration has one result shape for success, duplicates, invalid data, and layered textures', () => {
  const engine = createEngine();
  const texture = { id: 'sample.texture', generate() {} };
  const ok = engine.registerTexture(texture, 'author');
  assert.equal(ok.ok, true);
  assert.equal(ok.id, texture.id);
  assert.equal(engine.registerTexture(texture, 'author').ok, false);
  assert.equal(engine.registerTexture({ id: 'bad.texture' }, 'author').ok, false);
  assert.deepEqual(engine.list('texture'), engine.list('layeredTexture'));
  assert.equal(engine.unregister('texture', texture.id, 'wrong-owner').ok, false);
  assert.equal(engine.unregister('texture', texture.id, 'author').ok, true);
});

test('layered texture family metadata is retained and compatible families are enforced', () => {
  const engine = createEngine();
  const base = (id, family) => ({ id, family, params: {}, paint() {} });
  assert.equal(engine.registerMaterialBase(base('stone.base', 'stone'), 'author').ok, true);
  assert.equal(engine.registerMaterialBase(base('wood.base', 'wood'), 'author').ok, true);
  assert.equal(engine.registerMaterialFinish({ id: 'stone.finish', family: 'stone', families: ['stone'], params: {}, paint() {} }, 'author').ok, true);
  assert.equal(engine.registerLayeredTexture({ id: 'stone.layered', base: 'stone.base', finish: 'stone.finish' }, 'author').ok, true);
  assert.equal(engine.registerLayeredTexture({ id: 'stone.nofinish', base: 'stone.base' }, 'author').ok, true);
  assert.equal(engine.registerLayeredTexture({ id: 'stone.anyfinish', base: 'stone.base', finish: 'stone.finish' }, 'author').ok, true);
  assert.equal(engine.registerLayeredTexture({ id: 'wood.bad-finish', base: 'wood.base', finish: 'stone.finish' }, 'author').ok, false);
  assert.equal(engine.registerLayeredTexture({ id: 'missing.base', base: 'unknown.base' }, 'author').ok, false);
  assert.equal(engine.list('layeredTexture').includes('stone.layered'), true);
});

test('build results and errors use caller-realm plain containers and preserve Three.js instances', () => {
  const engine = createEngine();
  engine.registerMaterial({ id: 'realmwood', color: '#123456' });
  const built = engine.buildRecipe(recipe({ type: 'BoxGeometry', material: 'realmwood', parameters: { width: 1, height: 1, depth: 1 } }));
  assert.equal(built.ok, true);
  assert.equal(Object.getPrototypeOf(built), Object.prototype);
  assert.equal(Object.getPrototypeOf(built.meshes), Array.prototype);
  assert.equal(Object.getPrototypeOf(built.meshes[0]), Object.prototype);
  assert.ok(built.meshes[0].geometry instanceof THREE.BufferGeometry);
  assert.ok(built.meshes[0].material instanceof THREE.Material);
  assert.deepEqual(built.stats, structuredClone(built.stats));
  assert.deepEqual(built.validation, structuredClone(built.validation));
  const failed = engine.buildRecipe(recipe({ type: 'NoSuchGeometry' }));
  assert.equal(failed.ok, false);
  assert.equal(Object.getPrototypeOf(failed.errors), Array.prototype);
  assert.equal(Object.getPrototypeOf(failed.errors[0]), Object.prototype);
  assert.deepEqual(failed.errors, structuredClone(failed.errors));
});

test('scene validation collects a single prepare error and rejects malformed operator lists first', () => {
  const engine = createEngine();
  const missingRoot = sceneOf({ id: 'missing-root', recipe: {} });
  const invalidOperators = sceneOf({ id: 'bad-operators', recipe: recipe({ type: 'BoxGeometry' }), valueOperators: 42 });
  const missingOperator = sceneOf({ id: 'missing-operator', recipe: recipe({ type: 'BoxGeometry' }), valueOperators: ['missing.step'] });
  for (const spec of [missingRoot, invalidOperators, missingOperator]) {
    const result = engine.validateScene(spec);
    assert.equal(result.ok, false);
    assert.ok(result.errors.length > 0);
    assert.equal(engine.assemble(spec).ok, false);
    assert.equal(createSceneGraph(engine, spec).ok, false);
  }
  assert.ok(engine.validateScene(invalidOperators).errors.some(error => error.path === 'objects[0].valueOperators'));
  assert.ok(engine.validateScene(missingOperator).errors.some(error => error.code === 'value-operator-missing'));
});

test('browser runtime follows the same public material and realm contracts', () => {
  const engine = browser.createEngine();
  assert.equal(engine.registerMaterial({ id: 'browserwood', color: '#abcdef' }).ok, true);
  const result = engine.buildRecipe(recipe({ type: 'BoxGeometry', material: 'browserwood', parameters: { width: 1, height: 1, depth: 1 } }));
  assert.equal(result.ok, true);
  assert.equal(Object.getPrototypeOf(result.meshes[0]), Object.prototype);
  assert.ok(result.meshes[0].geometry instanceof browser.THREE.BufferGeometry);
});

test('两份配方内核的诊断均不引用旧产品目录', () => {
  for (const file of ['recipe-kernel.cjs', 'recipe-kernel.browser.js']) {
    const source = readFileSync(new URL('../src/vendor/' + file, import.meta.url), 'utf8');
    const paths = source.match(/\bpublic[\\/][\w./\\-]+/gi) ?? [];
    assert.deepEqual(paths, [], file + ' 含旧产品路径');
  }
});
