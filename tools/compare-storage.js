import assert from 'node:assert/strict';
import { isFloat32Array } from 'node:util/types';
import { gzipSync } from 'node:zlib';
import { createEngine, THREE } from '../src/index.js';

const engine = createEngine();
const material = { id: 'clay', color: '#b76542' };
const registration = engine.registerMaterial(material);
assert.ok(registration.ok, JSON.stringify(registration.error));

const plane = { type: 'PlaneGeometry', material: material.id, parameters: { width: 1, height: 1 } };
const pattern = {
  type: 'array', rows: 10, columns: 12, spacing: [1, 1],
  child: {
    type: 'TorusKnotGeometry', material: material.id,
    parameters: { radius: 0.25, tube: 0.055, radialSegments: 8, tubularSegments: 48, p: 2, q: 3 },
  },
};

function build(recipe) {
  const result = engine.buildRecipe(recipe);
  assert.ok(result.ok, JSON.stringify(result.errors ?? result.error));
  assert.equal(result.meshes.length, 1);
  const { geometry } = result.meshes[0];
  // 限定这两个样例的布局，避免新增属性时静默漏算。
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    assert.ok(['position', 'normal', 'uv'].includes(name));
    assert.ok(isFloat32Array(attribute.array) && !attribute.isInterleavedBufferAttribute);
  }
  return geometry;
}

function measure(buffer) {
  return { bytes: buffer.length, gzip: gzipSync(buffer, { level: 9 }).length };
}

function bytes(array) {
  return array ? Buffer.from(array.buffer, array.byteOffset, array.byteLength) : Buffer.alloc(0);
}

function measureGeometry(geometry, translations) {
  const { position, normal, uv } = geometry.attributes;
  const chunks = {
    position: bytes(position.array), normal: bytes(normal.array), uv: bytes(uv?.array),
    index: bytes(geometry.index?.array), translations: bytes(translations),
  };
  const sizes = Object.fromEntries(Object.entries(chunks).map(([key, value]) => [key, value.length]));
  return { ...sizes, ...measure(Buffer.concat(Object.values(chunks))) };
}

// 只合并所有属性逐位相同的顶点，保留法线、纹理接缝和原始三角形顺序。
function indexPrototype(source) {
  const geometry = new THREE.BufferGeometry();
  const attributes = Object.entries(source.attributes);
  const unique = new Map();
  const vertices = [];
  const indices = [];
  for (let i = 0; i < source.attributes.position.count; i++) {
    const key = attributes.map(([, attr]) => {
      const start = i * attr.itemSize;
      return bytes(attr.array.subarray(start, start + attr.itemSize)).toString('hex');
    }).join('');
    if (!unique.has(key)) {
      unique.set(key, vertices.length);
      vertices.push(i);
    }
    indices.push(unique.get(key));
  }
  geometry.setIndex(indices);
  for (const [name, attr] of attributes) {
    const compact = new THREE.BufferAttribute(new Float32Array(vertices.length * attr.itemSize), attr.itemSize);
    vertices.forEach((vertex, i) => compact.copyAt(i, attr, vertex));
    geometry.setAttribute(name, compact);
  }
  return geometry;
}

function gridOffsets({ rows, columns, spacing }) {
  const offsets = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      offsets.push((col - (columns - 1) / 2) * spacing[0], 0, (row - (rows - 1) / 2) * spacing[1]);
    }
  }
  return new Float32Array(offsets);
}

function verifyReuse(indexed, offsets, output) {
  const unit = indexed.toNonIndexed();
  const target = output.index ? output.toNonIndexed() : output;
  assert.deepEqual(Object.keys(unit.attributes).sort(), Object.keys(target.attributes).sort());
  const instances = offsets ? offsets.length / 3 : 1;
  for (const [name, { array }] of Object.entries(unit.attributes)) {
    const expected = target.attributes[name].array;
    assert.equal(expected.length, array.length * instances);
    for (let i = 0; i < instances; i++) {
      const actual = name === 'position' && offsets
        ? array.map((value, j) => value + offsets[3 * i + j % 3])
        : array;
      const slice = expected.subarray(i * array.length, (i + 1) * array.length);
      assert.ok(bytes(actual).equals(bytes(slice)), `实例 ${i} 的 ${name} 无法逐字节复原`);
    }
  }
}

function compare(root) {
  const recipe = {
    format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
    seed: 1, budget: { nodes: 512, depth: 8, triangles: 100000 }, root,
  };
  const json = JSON.stringify(recipe);
  const output = build(JSON.parse(json));
  const triangles = (output.index ?? output.attributes.position).count / 3;
  // 原型也经过 array 的变换流程，保证法线的浮点舍入与整阵列一致。
  const offsets = root.type === 'array' ? gridOffsets(root) : undefined;
  const unit = offsets ? build({ ...recipe, root: { ...root, rows: 1, columns: 1 } }) : output;
  const indexed = indexPrototype(unit.index ? unit.toNonIndexed() : unit);
  verifyReuse(indexed, offsets, output);
  return {
    recipe, triangles, instances: offsets ? offsets.length / 3 : 1,
    json: measure(Buffer.from(json)), geometry: measureGeometry(output),
    indexedReuse: measureGeometry(indexed, offsets),
  };
}

console.log(JSON.stringify({ node: process.version, zlib: process.versions.zlib, gzipLevel: 9, material }));
for (const root of [plane, pattern]) console.log(JSON.stringify(compare(root)));
