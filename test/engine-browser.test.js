import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph } from '../src/browser.js';

test('browser ESM entry builds a Three scene without exporting product globals', () => {
  const engine = createEngine();
  assert.equal(engine.registerMaterial({ id: 'browser-entry-wood', color: '#775533' }, 'browser-test').ok, true);
  const recipe = {
    format: 'qpet-recipe', recipeVersion: 1,
    generator: 'qpet-recipe-build@1.0.0', seed: 2,
    budget: { nodes: 16, depth: 4, triangles: 1000 },
    root: { type: 'BoxGeometry', material: 'browser-entry-wood', parameters: { width: 1, height: 1, depth: 0.2 } },
  };
  const graph = createSceneGraph(engine, { format: 'data-engine-scene', version: 1, objects: [{ id: 'browser-object', recipe }] });
  assert.equal(graph.ok, true);
  const mesh = graph.objects.get('browser-object').children[0];
  assert.ok(mesh.material instanceof graph.THREE.Material);
  assert.equal(mesh.material.color.getHexString(), '775533');
  assert.equal(globalThis.QPetRecipe, undefined);
  assert.equal(globalThis.QPetRecipeBuild, undefined);
});
