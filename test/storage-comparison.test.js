import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createEngine } from '../src/index.js';

const tool = fileURLToPath(new URL('../tools/compare-storage.js', import.meta.url));
const run = () => execFileSync(process.execPath, [tool], { encoding: 'utf8', windowsHide: true });
const report = run();
const [environment, plane, pattern] = report.trim().split(/\r?\n/).map(line => JSON.parse(line));

test('相同环境下两次命令行报告完全一致', () => {
  assert.equal(run(), report);
  assert.equal(environment.gzipLevel, 9);
});

test('打印的配方可用同一材料重建，逐项复算字节和整段 gzip', () => {
  const engine = createEngine();
  assert.ok(engine.registerMaterial(environment.material).ok);
  for (const sample of [plane, pattern]) {
    const { recipe, json, geometry, triangles } = sample;
    const payload = Buffer.from(JSON.stringify(recipe));
    assert.equal(json.bytes, payload.length);
    assert.equal(json.gzip, gzipSync(payload, { level: 9 }).length);
    const built = engine.buildRecipe(recipe);
    assert.ok(built.ok);
    assert.equal(built.meshes.length, 1);
    const mesh = built.meshes[0].geometry;
    assert.equal(triangles, (mesh.index?.count ?? mesh.attributes.position.count) / 3);
    const buffers = ['position', 'normal', 'uv', 'index'].map(name => {
      const array = (name === 'index' ? mesh.index : mesh.getAttribute(name))?.array;
      assert.equal(geometry[name], array?.byteLength ?? 0);
      return array ? Buffer.copyBytesFrom(array) : Buffer.alloc(0);
    });
    const raw = Buffer.concat(buffers);
    assert.equal(geometry.bytes, raw.length);
    assert.equal(geometry.gzip, gzipSync(raw, { level: 9 }).length);
  }
});

test('小平面保留反例，重复图案只计一份索引原型和所有平移', () => {
  assert.equal(plane.triangles, 2);
  assert.equal(plane.indexedReuse.translations, 0);
  assert.equal(plane.indexedReuse.bytes, 108);
  assert.ok(plane.json.bytes > plane.geometry.bytes);
  assert.ok(plane.json.gzip > plane.geometry.gzip);
  assert.equal(pattern.triangles, 92160);
  assert.equal(pattern.instances, 120);
  const ref = pattern.indexedReuse;
  assert.equal(ref.index, 3 * 2 * pattern.triangles / pattern.instances);
  assert.equal(ref.translations, pattern.instances * 3 * 4);
  assert.equal(ref.bytes, ref.position + ref.normal + ref.uv + ref.index + ref.translations);
  assert.ok(ref.bytes < pattern.geometry.bytes);
  assert.ok(ref.gzip > 0 && ref.gzip < pattern.geometry.gzip);
});
