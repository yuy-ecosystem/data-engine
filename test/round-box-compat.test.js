import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createEngine as createNodeEngine } from '../src/index.js';
import { createEngine as createBrowserEngine } from '../src/browser.js';
import { scope } from '../src/vendor/browser-scope.js';

function build(engine, type, parameters, triangles = 5000) {
  return engine.buildRecipe({
    format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
    seed: 7, materials: { wood: {} }, budget: { triangles, nodes: 64, depth: 8 },
    root: { type, parameters },
  });
}

function geometryOf(t, result, count) {
  assert.ok(result.ok, JSON.stringify(result.errors));
  const { geometry, material } = result.meshes[0];
  t.after(() => { geometry.dispose(); material.dispose(); });
  assert.equal(result.validation.stats.triangles, count);
  assert.equal((geometry.index ?? geometry.attributes.position).count / 3, count);
  return geometry;
}

// 包围盒正确也可能只有三张重叠的切片。检查闭合性、逐面朝向和到内盒的距离。
function checkSurface(g, dimensions, radius) {
  const { finite, open, nonManifold, conflicts, volume, degenerate, min, max } =
    scope.DataEngineRecipeKernel.meshTopology(g);
  assert.ok(finite && volume > 0);
  assert.deepEqual([open, nonManifold, conflicts, degenerate], [0, 0, 0, 0]);
  const half = dimensions.map(d => d / 2);
  for (let k = 0; k < 3; k++) {
    assert.ok(Math.abs(max[k] - half[k]) < 1e-6 && Math.abs(min[k] + half[k]) < 1e-6);
  }
  const { position, normal, uv } = g.attributes;
  assert.ok(uv.array.every(Number.isFinite));
  const point = i => new Vector3().fromBufferAttribute(position, i);
  const inner = new Vector3(...half.map(h => h - radius));
  const lower = inner.clone().negate();
  for (let i = 0; i < position.count; i++) {
    const p = point(i);
    const n = new Vector3().fromBufferAttribute(normal, i);
    assert.ok(Math.abs(n.length() - 1) < 1e-6);
    const delta = p.sub(p.clone().clamp(lower, inner));
    assert.ok(delta.distanceTo(n.multiplyScalar(radius)) < 1e-6);
  }
  checkWinding(g);
}

function checkWinding(g) {
  const position = g.attributes.position;
  const vertex = i => new Vector3().fromBufferAttribute(position, g.index ? g.index.getX(i) : i);
  for (let i = 0; i < (g.index ?? position).count; i += 3) {
    const a = vertex(i), b = vertex(i + 1), c = vertex(i + 2);
    assert.ok(b.sub(a).cross(c.sub(a)).dot(a) > 0, '退化或朝内的三角面 ' + i / 3);
  }
}

for (const [name, create] of [['Node', createNodeEngine], ['浏览器模块', createBrowserEngine]]) {
  test(name + ' 显式圆角闭合，半径为零或达到上限时保持尺寸与预算', t => {
    const engine = create();
    for (const [width, height, depth, segments, radius] of [
      [2, 1, 0.5, 2, 0.1], [1, 1, 1, 1, 0.5], [1.6, 0.4, 0.4, 8, 0.2],
      [1, 1, 0.15, 2, 0.075], [0.7, 0.9, 1, 1, 0], [3, 1, 0.06, 3, 0.002],
    ]) {
      const params = { width, height, depth, segments, radius };
      const count = 12 * (segments * 2 + 1) ** 2;
      const result = build(engine, 'RoundedBoxGeometry', params, count);
      checkSurface(geometryOf(t, result, count), [width, height, depth], radius);
      assert.deepEqual(result.warnings, []);
    }
  });

  test(name + ' 极小半径在 Float32 网格中仍有非退化的朝外三角面', t => {
    const params = { width: 0.3, height: 0.066, depth: 0.3, radius: 3.3e-8, segments: 4 };
    const result = build(create(), 'RoundedBoxGeometry', params);
    const g = geometryOf(t, result, 12 * 9 ** 2);
    checkWinding(g);
    assert.ok(g.attributes.normal.array.some(v => Math.abs(v) > 0.5 && Math.abs(v) < 0.9));
  });

  test(name + ' 直边和旧 chamfer 保留分段，兼容警告说明如何切换到实体圆角', t => {
    const engine = create();
    const params = { widthSegments: 2, heightSegments: 3, depthSegments: 4 };
    const plain = build(engine, 'BoxGeometry', { ...params, edge: 'sharp' });
    const legacy = build(engine, 'BoxGeometry', { ...params, edge: 'chamfer', edgeSize: 0.03 });
    const expected = geometryOf(t, plain, 104);
    const actual = geometryOf(t, legacy, 104);
    assert.deepEqual(actual.attributes.position.array, expected.attributes.position.array);
    assert.deepEqual(plain.warnings, []);
    for (const warnings of [legacy.warnings, legacy.validation.warnings]) {
      assert.equal(warnings.length, 1);
      assert.equal(warnings[0].code, 'legacy-box-chamfer');
      assert.equal(warnings[0].path, 'root.parameters.edge');
      assert.match(warnings[0].message, /RoundedBoxGeometry/);
    }
    const round = build(engine, 'BoxGeometry', { ...params, edge: 'round', edgeSize: 0.03 });
    assert.deepEqual(round.warnings, []);
    checkSurface(geometryOf(t, round, 300), [1, 1, 1], 0.03);
    const thin = build(engine, 'BoxGeometry', { height: 0.04, edge: 'round', edgeSize: 0.1 });
    checkSurface(geometryOf(t, thin, 300), [1, 0.04, 1], 0.018);
  });

  test(name + ' 非法圆角参数及不足的三角面预算会被拒绝', () => {
    const engine = create();
    for (const [key, value] of [['radius', -0.01], ['radius', 0.501], ['segments', 0], ['segments', 9]]) {
      const result = build(engine, 'RoundedBoxGeometry', { [key]: value });
      assert.equal(result.ok, false);
      assert.ok(result.errors.some(e => e.code === 'parameter-range' && e.path === 'root.parameters.' + key));
    }
    for (const [type, p] of [['RoundedBoxGeometry', {}], ['BoxGeometry', { edge: 'round' }]]) {
      const result = build(engine, type, p, 299);
      assert.equal(result.ok, false);
      assert.ok(result.errors.some(e => e.code === 'triangles-limit'), JSON.stringify(result.errors));
    }
  });
}
