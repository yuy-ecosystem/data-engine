import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { buildB003, buildB003Part } from '../examples/b003/model.js';

function signature(group) {
  const hash = createHash('sha256');
  for (const mesh of group.children) {
    hash.update(mesh.name).update(mesh.geometry.attributes.position.array);
  }
  return hash.digest('hex');
}

test('原件的装配、倒角及实际纹理通道', async () => {
  const first = await buildB003Part(THREE, 'G58', { shelves: 6 });
  assert.equal(first.root.children.length, 2);
  const { root } = await buildB003(THREE);
  assert.equal(root.children.length, 45);
  let triangles = 0;
  let textured = 0;
  const maps = new Set();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const { geometry, material } = mesh;
    triangles += (geometry.index ?? geometry.attributes.position).count / 3;
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
    if (!material.map) return;
    textured++;
    assert.ok(geometry.attributes.uv.array.every(Number.isFinite));
    for (const map of [material.map, material.normalMap, material.roughnessMap]) {
      assert.ok(map.isDataTexture);
      maps.add(map);
    }
  });
  for (const { image } of maps) {
    assert.ok(image.data.some((v, i) => v !== image.data[i % 4]));
  }
  assert.equal(textured, 86);
  assert.equal(triangles, 457824);
  const variant = await buildB003(THREE, { variant: true });
  const changed = root.children.filter(group =>
    signature(group) !== signature(variant.root.getObjectByName(group.name)));
  assert.deepEqual(changed.map(group => group.name), ['sash', 'sash-e', 'sash-3']);
});

test('独立选件的参数改变真实几何', async () => {
  for (const [id, args] of Object.entries({
    G02: { w: 0.8, style: 'straight' }, G52: { arms: 1 }, G58: { shelves: 4 },
    G101: { chip: 1, seal: 3 }, G105: { rodL: 0.72 },
  })) {
    const before = await buildB003Part(THREE, id);
    const after = await buildB003Part(THREE, id, args);
    assert.notEqual(signature(before.root), signature(after.root), id);
    assert.ok(after.root.children.some(mesh => mesh.material.map));
  }
});

test('拒绝未知构件、拼错的键和无效参数', async () => {
  for (const [id, args] of [['X', {}], ['G52', { arm: 2 }], ['G101', { seal: 1.5 }], ['G02', { style: 'x' }]]) {
    await assert.rejects(buildB003Part(THREE, id, args), RangeError);
  }
});
