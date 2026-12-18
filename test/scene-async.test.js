import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, createSceneGraphAsync, THREE } from '../src/index.js';

const recipe = id => ({ format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 1,
  budget: { nodes: 8, depth: 3, triangles: 100 }, root: { type: 'BoxGeometry', material: 'async-test', parameters: { width: 1, height: 1, depth: 1 } } });
const spec = ids => ({ format: 'data-engine-scene', version: 1, objects: ids.map(id => ({ id, recipe: recipe(id) })) });

test('async scene graph yields by batch and builds visible objects first', async () => {
  const engine = createEngine();
  engine.registerMaterial({ id: 'async-test', color: '#777777' });
  const batches = [];
  const graph = await createSceneGraphAsync(engine, spec(['far-a', 'near', 'far-b']), {
    visibleIds: ['near'], objectsPerFrame: 1,
    yieldFrame: async () => {},
    onBatch: async batch => batches.push({ ids: batch.ids, completed: batch.completed, total: batch.total }),
  });
  assert.equal(graph.ok, true);
  assert.deepEqual([...graph.objects.keys()], ['near', 'far-a', 'far-b']);
  assert.deepEqual(batches, [
    { ids: ['near'], completed: 1, total: 3 },
    { ids: ['far-a'], completed: 2, total: 3 },
    { ids: ['far-b'], completed: 3, total: 3 },
  ]);
  graph.scene.traverse(object => { object.geometry?.dispose(); object.material?.dispose(); });
});

test('async scene graph cancellation returns a stable failure and disposes completed batches', async () => {
  const engine = createEngine();
  engine.registerMaterial({ id: 'async-test', color: '#777777' });
  const controller = new AbortController();
  let yields = 0;
  let disposed = 0;
  const originalDispose = THREE.BufferGeometry.prototype.dispose;
  THREE.BufferGeometry.prototype.dispose = function () { disposed++; return originalDispose.call(this); };
  let graph;
  try {
    graph = await createSceneGraphAsync(engine, spec(['one', 'two', 'three']), {
      objectsPerFrame: 1,
      yieldFrame: async () => { yields++; controller.abort(); },
      signal: controller.signal,
    });
  } finally { THREE.BufferGeometry.prototype.dispose = originalDispose; }
  assert.equal(yields, 1);
  assert.ok(disposed > 0);
  assert.equal(graph.ok, false);
  assert.equal(graph.errors[0].code, 'scene-build-cancelled');
});
