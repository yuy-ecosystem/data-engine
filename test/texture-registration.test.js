import test from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../src/index.js';
import { createEngine as createBrowserEngine } from '../src/browser.js';

for (const [entry, create] of [['Node', createEngine], ['浏览器模块', createBrowserEngine]]) {
  test(`${entry} 用登记的纹理生成贴图并复用缓存`, t => {
    const engine = create();
    const texture = { id: 'sample.grain', size: 32, repeat: [2, 3], normal: true, rough: true };
    let calls = 0;
    assert.equal(engine.registerTexture({
      id: texture.id,
      generate(ctx) {
        calls++;
        ctx.set(0, 0, 12, 34, 56);
        ctx.setHeight(0, 0, 1);
        ctx.setRough(0, 0, 0.25);
      },
    }).ok, true);
    t.after(() => engine.unregister('texture', texture.id));
    const recipe = {
      format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed: 7,
      budget: { nodes: 16, depth: 4, triangles: 1000 },
      materials: { tile: { color: '#abcdef', texture } },
      root: { type: 'BoxGeometry', material: 'tile', parameters: { width: 1, height: 1, depth: 1 } },
    };
    const build = (materials, options) => {
      const result = engine.buildRecipe({ ...recipe, materials }, options);
      assert.equal(result.ok, true);
      assert.deepEqual(result.textureErrors, []);
      const { material, geometry } = result.meshes[0];
      t.after(() => { geometry.dispose(); material.dispose(); });
      return material;
    };

    const first = build(recipe.materials);
    assert.ok(first.map instanceof engine.THREE.DataTexture);
    assert.deepEqual([first.map.image.width, first.map.image.height], [32, 32]);
    assert.deepEqual(Array.from(first.map.image.data.slice(0, 8)), [12, 34, 56, 255, 171, 205, 239, 255]);
    assert.deepEqual(first.map.repeat.toArray(), [2, 3]);
    assert.ok(first.normalMap.isDataTexture && first.roughnessMap.isDataTexture);
    assert.equal(build(recipe.materials).map, first.map);
    assert.equal(build(recipe.materials, { textures: false }).map, null);
    assert.equal(calls, 1);

    assert.equal(build(recipe.materials).map, first.map);
    const tinted = build({ tile: { color: '#102030', texture } });
    assert.deepEqual(Array.from(tinted.map.image.data.slice(4, 8)), [16, 32, 48, 255]);
    const local = build({ tile: { color: '#abcdef', texture: { ...texture, size: 64 } } });
    assert.equal(local.map.image.width, 64);
    assert.equal(build(recipe.materials).map, first.map);
    assert.equal(calls, 3);

    const registeredToken = 'registered-tile';
    assert.equal(engine.registerMaterial({ id: registeredToken, color: '#abcdef', texture }, 'texture-test').ok, true);
    t.after(() => engine.unregister('material', registeredToken, 'texture-test'));
    const registeredRecipe = {
      ...recipe,
      root: { ...recipe.root, material: registeredToken },
    };
    const registered = engine.buildRecipe(registeredRecipe);
    assert.equal(registered.ok, true, JSON.stringify(registered.errors));
    assert.deepEqual(registered.textureErrors, []);
    assert.ok(registered.meshes[0].material.map instanceof engine.THREE.DataTexture);
    assert.equal(registered.meshes[0].textureReport.applied, true);
    t.after(() => {
      for (const mesh of registered.meshes) { mesh.geometry.dispose(); mesh.material.dispose(); }
    });
  });
}
