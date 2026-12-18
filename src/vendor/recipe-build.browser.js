import { scope } from './browser-scope.js';
const globalThis = scope;
const window = undefined;
{

(function (root, factory) {
  var API = factory(root);
  if (root) root.DataEngineRecipeBuilder = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';

  var VERSION = '1.0.0';

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function str(v) { return typeof v === 'string' ? v : ''; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function K() { return root.DataEngineRecipeKernel || null; }
  function MAT() { return root.DataEngineMaterialRegistry || null; }
  function GEOM() { return root.DataEngineGeometryUtils || null; }
  function OPS() { return root.DataEngineGeometryOps || null; }
  function THREEof(opts) { return (opts && opts.THREE) || root.THREE || null; }
  function opsCan(type) {
    var o = OPS();
    try { return !!(o && typeof o.canHandle === 'function' && o.canHandle(type)); } catch (e) { return false; }
  }
  function opsReady() {
    var o = OPS();
    if (!o || typeof o.ready !== 'function') return null;
    try { var p = o.ready(); return (p && typeof p.then === 'function') ? p : null; } catch (e) { return null; }
  }

  function FX() { return null; }
  function tierOfBuild(opts) {
    return 'default';
  }


  function xmur3(text) {
    var h = 1779033703 ^ String(text).length;
    for (var i = 0; i < String(text).length; i++) {
      h = Math.imul(h ^ String(text).charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return h >>> 0;
    };
  }
  function sfc32(a, b, c, d) {
    return function () {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
      var t = (a + b) | 0;
      a = b ^ (b >>> 9);
      b = (c + (c << 3)) | 0;
      c = (c << 21) | (c >>> 11);
      d = (d + 1) | 0;
      t = (t + d) | 0;
      c = (c + t) | 0;
      return (t >>> 0) / 4294967296;
    };
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashText(text) {
    var h = 2166136261;
    var s = String(text);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rngFor(seed) {
    var h = xmur3('qpet-recipe:' + String(seed));
    var f = sfc32(h(), h(), h(), h());

    for (var i = 0; i < 4; i++) f();
    return f;
  }
  function nodeSeed(recipe, node, path) {
    var base = (recipe && typeof recipe.seed === 'number') ? recipe.seed : 0;
    var own = (node && typeof node.seed === 'number') ? node.seed : 0;
    return (hashText(path) ^ base ^ own) >>> 0;
  }


  var MESH_CACHE = Object.create(null);
  var MESH_CACHE_ORDER = [];
  var MESH_CACHE_MAX = 32;
  var MESH_GLB_MAGIC = 0x46546C67;
  var MESH_CHUNK_JSON = 0x4E4F534A;
  var MESH_CHUNK_BIN = 0x004E4942;

  function uiText(key, fallback, vars) {
    var s = String(fallback == null ? '' : fallback);
    if (isObj(vars)) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  }
  function isIntNum(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; }
  function isFiniteNum(v) { return typeof v === 'number' && isFinite(v); }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function memoAssets(adapter) {
    if (!adapter) return null;
    var cache = Object.create(null);
    return {
      resolve: function (hash) {
        var k = str(hash);
        if (own(cache, k)) return cache[k];
        var r = null;
        try {
          if (typeof adapter === 'function') r = adapter(k);
          else if (typeof adapter.resolve === 'function') r = adapter.resolve(k);
          else if (typeof adapter.pick === 'function') r = adapter.pick(k);
          else r = null;
        } catch (e) { r = { ok: false, code: 'asset-lookup-threw' }; }
        cache[k] = r;
        return r;
      },
    };
  }
  function rawAssetOf(adapter, hash) {
    return rawAssetOfAdapter(adapter, hash);
  }
  function rawAssetOfAdapter(adapter, hash) {
    if (!adapter) return { ok: false, code: 'no-asset-library' };
    var r = null;
    try {
      if (typeof adapter === 'function') r = adapter(hash);
      else if (typeof adapter.resolve === 'function') r = adapter.resolve(hash);
      else if (typeof adapter.pick === 'function') r = adapter.pick(hash);
      else return { ok: false, code: 'bad-asset-adapter' };
    } catch (e) { return { ok: false, code: 'asset-lookup-threw', why: String((e && e.message) || e) }; }
    if (r && r.ok === true && r.entry) return { ok: true, entry: r.entry };
    if (r && r.ok === false) return { ok: false, code: r.code || r.error || 'not-found', kind: str(r.kind) };
    if (isObj(r) && (r.kind || r.content || r.url || r.mime || r.name)) return { ok: true, entry: r };
    return { ok: false, code: 'not-found' };
  }
  function modelEntryOf(hash, opts) {
    var adapter = (opts && opts.assets) || null;
    var got = rawAssetOf(adapter, hash);
    if (!got.ok) return got;
    if (str(got.entry.kind) !== 'model') {
      return { ok: false, code: 'not-model', kind: str(got.entry.kind) || 'unknown', entry: got.entry };
    }
    return { ok: true, entry: got.entry };
  }
  function u8Of(value) {
    if (!value) return null;
    if (typeof value === 'string') {
      var m = /^data:([^;,]*)(;base64)?,([\s\S]*)$/i.exec(value);
      if (!m || !m[2]) return null;
      var bin = null;
      try {
        if (typeof root.atob === 'function') bin = root.atob(m[3]);
        else if (typeof Buffer !== 'undefined') bin = Buffer.from(m[3], 'base64').toString('binary');
      } catch (e) { return null; }
      if (bin == null) return null;
      var out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof value.length === 'number' && typeof value.subarray === 'function') return value;
    if (value.buffer && typeof value.byteLength === 'number') return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength);
    return null;
  }
  function entryBytes(entry) {
    var e = entry || {};
    var b = u8Of(e.bytes);
    if (b) return b;
    if (typeof e.content === 'string' && e.content) return u8Of(e.content);
    return null;
  }

  function derivedBytesOf() { return { ok: false, code: 'mesh-variant-unsupported', why: 'Geometry variants must be resolved by the caller supplied asset adapter.' }; }
  function utf8Of(bytes) {
    var TD = (root && root.TextDecoder) || (typeof TextDecoder !== 'undefined' ? TextDecoder : null);
    if (TD) { try { return new TD('utf-8').decode(bytes); } catch (e) { } }
    if (typeof Buffer !== 'undefined') { try { return Buffer.from(bytes).toString('utf8'); } catch (e2) { } }
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return s;
  }
  function componentSize(ct) {
    return ct === 5120 || ct === 5121 ? 1 : (ct === 5122 || ct === 5123 ? 2 : (ct === 5125 || ct === 5126 ? 4 : 0));
  }

  function accessorReader(json, bin, decoded, index) {
    var acc = (json.accessors || [])[index];
    if (!acc) return { error: 'no-accessor' };
    if (acc.sparse) return { error: 'sparse-accessor' };
    var comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
    if (!comps) return { error: 'type:' + str(acc.type) };
    var ct = Number(acc.componentType), unit = componentSize(ct);
    if (!unit) return { error: 'component:' + ct };
    var count = Number(acc.count) || 0;
    var bv = acc.bufferView === undefined || acc.bufferView === null ? null : (json.bufferViews || [])[acc.bufferView];
    if (!bv) return { count: count, comps: comps, read: function () { return 0; }, normalized: acc.normalized === true, componentType: ct };
    var ext = bv.extensions && bv.extensions.EXT_meshopt_compression;
    var src = null, base = 0, stride = Number(bv.byteStride) || unit * comps;
    if (ext) {
      if (!decoded || !decoded[acc.bufferView]) return { error: 'compressed-not-decoded' };
      src = decoded[acc.bufferView];
      stride = Number(bv.byteStride) || Number(ext.byteStride) || stride;
      base = Number(acc.byteOffset) || 0;
    } else {
      if (!bin) return { error: 'no-bin' };
      src = bin;
      base = (Number(bv.byteOffset) || 0) + (Number(acc.byteOffset) || 0);
    }
    var dv = null;
    try { dv = new DataView(src.buffer, src.byteOffset, src.byteLength); } catch (e) { return { error: 'view-failed' }; }
    function read(i, c) {
      var at = base + i * stride + (c || 0) * unit;
      if (at < 0 || at + unit > src.byteLength) return NaN;
      var v;
      switch (ct) {
        case 5126: v = dv.getFloat32(at, true); break;
        case 5125: v = dv.getUint32(at, true); break;
        case 5123: v = dv.getUint16(at, true); break;
        case 5121: v = dv.getUint8(at); break;
        case 5122: v = dv.getInt16(at, true); break;
        case 5120: v = dv.getInt8(at); break;
        default: v = NaN;
      }
      if (acc.normalized === true && isFinite(v)) {
        if (ct === 5120) v = Math.max(v / 127, -1);
        else if (ct === 5122) v = Math.max(v / 32767, -1);
        else if (ct === 5121) v = v / 255;
        else if (ct === 5123) v = v / 65535;
      }
      return v;
    }
    return { count: count, comps: comps, read: read, normalized: acc.normalized === true, componentType: ct };
  }

  function decodeMeshoptViews(json, bin) {
    var decoded = Object.create(null);
    var bvs = json.bufferViews || [];
    for (var i = 0; i < bvs.length; i++) {
      var ext = bvs[i] && bvs[i].extensions && bvs[i].extensions.EXT_meshopt_compression;
      if (!ext) continue;
      var dec = (root && root.MeshoptDecoder) || null;
      if (!dec || typeof dec.decodeGltfBuffer !== 'function') {
        return { ok: false, code: 'mesh-asset-compressed', why: '这份 GLB 用了 EXT_meshopt_compression，但 MeshoptDecoder 没加载（也不拿未解压的字节冒充）' };
      }
      if (Number(ext.buffer) !== 0) return { ok: false, code: 'mesh-asset-unsupported', why: '压缩视图指向的不是 GLB 的 0 号 buffer' };
      if (!bin) return { ok: false, code: 'mesh-asset-unreadable', why: '压缩视图没有 BIN 块' };
      var count = Number(ext.count) || 0, stride = Number(ext.byteStride) || 0;
      if (!count || !stride) return { ok: false, code: 'mesh-asset-unsupported', why: '压缩视图缺 count / byteStride' };
      var srcAt = Number(ext.byteOffset) || 0, srcLen = Number(ext.byteLength) || 0;
      if (srcAt + srcLen > bin.byteLength) return { ok: false, code: 'mesh-asset-unreadable', why: '压缩视图越界' };
      var src = new Uint8Array(bin.buffer, bin.byteOffset + srcAt, srcLen);
      var target = new Uint8Array(count * stride);
      try { dec.decodeGltfBuffer(target, count, stride, src, ext.mode, ext.filter || 'NONE'); }
      catch (e) {
        return { ok: false, code: 'mesh-asset-decode', why: 'meshopt 解码失败：' + String((e && e.message) || e) + '（wasm 还没就绪时也会走到这里）' };
      }
      decoded[i] = target;
    }
    return { ok: true, decoded: decoded };
  }

  function parseGlbGeometry(THREE, input) {
    if (!THREE || typeof THREE.BufferGeometry !== 'function') return { ok: false, code: 'three-unavailable', why: 'three 没加载' };
    var bytes = u8Of(input);
    if (!bytes || bytes.length < 20) return { ok: false, code: 'mesh-asset-unreadable', why: '没有可读的 GLB 字节' };
    var dv = null;
    try { dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); } catch (e) { return { ok: false, code: 'mesh-asset-unreadable', why: 'DataView 建不起来' }; }
    if (dv.getUint32(0, true) !== MESH_GLB_MAGIC) return { ok: false, code: 'mesh-asset-unreadable', why: '不是 GLB（magic 不是 glTF）' };
    if (dv.getUint32(4, true) !== 2) return { ok: false, code: 'mesh-asset-unreadable', why: '只认 glTF 2.0 的二进制 GLB' };
    if (dv.getUint32(8, true) !== bytes.length) return { ok: false, code: 'mesh-asset-unreadable', why: 'GLB 头里的长度与字节数不一致' };
    var json = null, bin = null, off = 12;
    while (off + 8 <= bytes.length) {
      var len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      if (off + 8 + len > bytes.length) return { ok: false, code: 'mesh-asset-unreadable', why: 'chunk 长度越界' };
      var body = off + 8;
      if (type === MESH_CHUNK_JSON) {
        try { json = JSON.parse(utf8Of(bytes.subarray(body, body + len))); }
        catch (e2) { return { ok: false, code: 'mesh-asset-unreadable', why: 'JSON chunk 解析失败' }; }
      } else if (type === MESH_CHUNK_BIN) {
        bin = bytes.subarray(body, body + len);
      }
      off = body + len;
    }
    if (!json) return { ok: false, code: 'mesh-asset-unreadable', why: 'GLB 里没有 JSON chunk' };
    var req = (json.extensionsRequired || []).concat(json.extensionsUsed || []);
    if (req.indexOf('KHR_draco_mesh_compression') >= 0) return { ok: false, code: 'mesh-asset-unsupported', why: 'Draco 压缩的 GLB 这条读取器不解（不拿未解压的字节冒充）' };
    var dec = decodeMeshoptViews(json, bin);
    if (!dec.ok) return dec;
    var decoded = dec.decoded;

    var T = THREE;
    var nodes = json.nodes || [];
    var scenes = json.scenes || [];
    var scene = scenes[json.scene || 0] || scenes[0] || null;
    var roots = scene && Array.isArray(scene.nodes) ? scene.nodes : nodes.map(function (_, i) { return i; });
    var jobs = [], skipped = [], visited = 0;
    function localMatrix(node) {
      var m = new T.Matrix4();
      if (Array.isArray(node.matrix) && node.matrix.length === 16) m.fromArray(node.matrix);
      else {
        var t = Array.isArray(node.translation) ? node.translation : [0, 0, 0];
        var r = Array.isArray(node.rotation) ? node.rotation : [0, 0, 0, 1];
        var s = Array.isArray(node.scale) ? node.scale : [1, 1, 1];
        m.compose(new T.Vector3(Number(t[0]) || 0, Number(t[1]) || 0, Number(t[2]) || 0),
          new T.Quaternion(Number(r[0]) || 0, Number(r[1]) || 0, Number(r[2]) || 0, r[3] === undefined ? 1 : Number(r[3])),
          new T.Vector3(Number(s[0]) || 1, Number(s[1]) || 1, Number(s[2]) || 1));
      }
      return m;
    }
    function visit(index, parentWorld, depth) {
      if (depth > 64 || visited > 4096) return;
      var node = nodes[index];
      if (!node) return;
      visited++;
      var world = parentWorld ? new T.Matrix4().multiplyMatrices(parentWorld, localMatrix(node)) : localMatrix(node);
      if (node.mesh !== undefined && node.mesh !== null) {
        var mesh = (json.meshes || [])[node.mesh];
        var prims = mesh && Array.isArray(mesh.primitives) ? mesh.primitives : [];
        prims.forEach(function (pr, pi) {
          if (!pr || !pr.attributes || pr.attributes.POSITION === undefined) { skipped.push({ node: index, primitive: pi, why: 'no-position' }); return; }
          var mode = pr.mode === undefined ? 4 : Number(pr.mode);
          if (mode !== 4) { skipped.push({ node: index, primitive: pi, why: 'mode:' + mode }); return; }
          jobs.push({ prim: pr, world: world, node: index, primitive: pi });
        });
      }
      (node.children || []).forEach(function (c) { visit(c, world, depth + 1); });
    }
    roots.forEach(function (i) { visit(i, null, 0); });
    if (!jobs.length) return { ok: false, code: 'mesh-asset-empty', why: 'GLB 里没有三角形几何（只有点/线或空场景）' };
    var totalTriangles = 0, jobsInfo = [];
    for (var j = 0; j < jobs.length; j++) {
      var pr = jobs[j].prim;
      var posR = accessorReader(json, bin, decoded, pr.attributes.POSITION);
      if (posR.error) return { ok: false, code: 'mesh-asset-unsupported', why: 'POSITION 读不了（' + posR.error + '）' };
      var idxR = pr.indices === undefined || pr.indices === null ? null : accessorReader(json, bin, decoded, pr.indices);
      if (idxR && idxR.error) return { ok: false, code: 'mesh-asset-unsupported', why: '索引读不了（' + idxR.error + '）' };
      var nR = pr.attributes.NORMAL === undefined ? null : accessorReader(json, bin, decoded, pr.attributes.NORMAL);
      if (nR && nR.error) nR = null;
      var count = idxR ? idxR.count : posR.count;
      var tri = Math.floor(count / 3);
      if (tri <= 0) continue;
      totalTriangles += tri;
      jobsInfo.push({ posR: posR, idxR: idxR, nR: nR, count: count, tri: tri, world: jobs[j].world });
    }
    if (!totalTriangles) return { ok: false, code: 'mesh-asset-empty', why: 'GLB 里的三角形数为 0' };
    var hardTri = 300000;
    try { var Kk = K(); if (Kk && Kk.HARD_LIMITS && Kk.HARD_LIMITS.triangles) hardTri = Kk.HARD_LIMITS.triangles; } catch (e) { }
    if (totalTriangles > hardTri) {
      return { ok: false, code: 'mesh-asset-too-heavy', why: '外部模型有 ' + totalTriangles + ' 面，超过配方硬上限 ' + hardTri + ' 面（先减面再进配方）', triangles: totalTriangles };
    }
    var pos = new Float32Array(totalTriangles * 9);
    var nor = new Float32Array(totalTriangles * 9);
    var normalsComplete = true, at = 0;
    var vTmp = new T.Vector3(), nTmp = new T.Vector3(), nMat = new T.Matrix3();
    for (var q = 0; q < jobsInfo.length; q++) {
      var job = jobsInfo[q], r = job.posR, ir = job.idxR, nr = job.nR, w = job.world;
      nMat.getNormalMatrix(w);
      if (!nr) normalsComplete = false;
      var n = Math.floor(job.count / 3) * 3;
      for (var k = 0; k < n; k++) {
        var vi = ir ? ir.read(k) : k;
        var x = r.read(vi, 0), y = r.read(vi, 1), z = r.read(vi, 2);
        if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return { ok: false, code: 'mesh-asset-unsupported', why: 'POSITION 里有非数字（NaN/Infinity）' };
        vTmp.set(x, y, z).applyMatrix4(w);
        pos[at] = vTmp.x; pos[at + 1] = vTmp.y; pos[at + 2] = vTmp.z;
        if (nr) {
          var nx = nr.read(vi, 0), ny = nr.read(vi, 1), nz = nr.read(vi, 2);
          nTmp.set(nx, ny, nz).applyMatrix3(nMat);
          var len = nTmp.length();
          if (len > 1e-8) nTmp.multiplyScalar(1 / len); else nTmp.set(0, 1, 0);
        } else nTmp.set(0, 1, 0);
        nor[at] = nTmp.x; nor[at + 1] = nTmp.y; nor[at + 2] = nTmp.z;
        at += 3;
      }
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (normalsComplete) g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    else g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return { ok: true, geometry: g, triangles: totalTriangles, primitives: jobsInfo.length,
      nodes: nodes.length, skipped: skipped.slice(0, 8) };
  }

  function meshGeometryOf(hash, lod, THREE, opts, path) {
    var h = str(hash).toLowerCase(), lv = isIntNum(lod) ? Math.max(0, Math.min(2, lod)) : 0;
    var key = h + '#' + lv;
    if (MESH_CACHE[key]) {
      var hit = MESH_CACHE[key];
      return { ok: true, geometry: hit.geometry, triangles: hit.triangles, source: hit.source, cached: true };
    }
    if (!h) return { error: 'mesh-hash', path: path, message: uiText('ui.recipeMesh.hashRequired', 'mesh 叶子必须写 `parameters.hash`（16–128 位十六进制，资产库里模型的内容哈希）') };
    var got = modelEntryOf(h, opts);
    if (!got.ok) {
      var msg = got.code === 'not-model'
        ? uiText('ui.recipeMesh.notModel', '资产库里 hash={hash} 的那件不是模型（kind={kind}）—— mesh 叶子只引用资产库里的模型（kind:"model" 的 GLB）。', { hash: h, kind: got.kind || 'unknown' })
        : uiText('ui.recipeMesh.missing', 'mesh 叶子引用的模型在资产库里找不到（hash={hash}）—— 不渲染灰盒，也不把字节内联进配方；先把 GLB 导入资产库，或换一个真哈希。', { hash: h });
      return { error: 'mesh-asset-missing', path: path, message: msg };
    }
    var entry = got.entry;
    var bytes = null;
    if (lv > 0) {
      var der = derivedBytesOf(h, lv);
      if (!der.ok) {
        return { error: 'mesh-lod-missing', path: path, message: uiText('ui.recipeMesh.lodMissing',
          'hash={hash} 没有第 {lod} 档派生件（geometry variant 的 LOD 派生件不在册）—— 不拿原件冒充降档。', { hash: h, lod: lv }) };
      }
      bytes = der.bytes;
    } else {
      bytes = entryBytes(entry);
      if (!bytes) {
        var why = entry && entry.url ? 'only-url' : 'no-bytes';
        return { error: 'mesh-asset-unreadable', path: path, message: uiText('ui.recipeMesh.unreadable',
          '资产库里 hash={hash} 这件模型只有地址、没有可读字节（{why}）—— 配方生成不联网，先把它导入成本机资产。',
          { hash: h, why: why === 'only-url' ? '只有 URL' : '没有内联字节' }) };
      }
    }
    var parsed = parseGlbGeometry(THREE, bytes);
    if (!parsed.ok) {
      return { error: parsed.code || 'mesh-asset-unsupported', path: path, message: parsed.why || uiText('ui.recipeMesh.decodeFailed', '解析 GLB 几何失败（{why}）', { why: parsed.code || 'unknown' }) };
    }
    var source = { hash: h, lod: lv, name: str(entry.name), author: str(entry.author), license: (entry.license === undefined ? null : entry.license) };
    parsed.geometry.userData = parsed.geometry.userData || {};
    parsed.geometry.userData.jzMeshAsset = source;
    var rec = { geometry: parsed.geometry, triangles: parsed.triangles, source: source };
    MESH_CACHE[key] = rec;
    MESH_CACHE_ORDER.push(key);
    while (MESH_CACHE_ORDER.length > MESH_CACHE_MAX) { var old = MESH_CACHE_ORDER.shift(); delete MESH_CACHE[old]; }
    return { ok: true, geometry: rec.geometry, triangles: rec.triangles, source: source, cached: false };
  }
  function addSource(ctx, source, path) {
    if (!ctx || !source || !source.hash) return;
    var key = source.hash + '#' + (source.lod || 0);
    if (!ctx.sourceByKey) ctx.sourceByKey = Object.create(null);
    if (ctx.sourceByKey[key]) { ctx.sourceByKey[key].paths.push(path); return; }
    var row = { hash: source.hash, lod: source.lod || 0, name: str(source.name), author: str(source.author), license: (source.license === undefined ? null : source.license), paths: [path] };
    ctx.sourceByKey[key] = row;
    ctx.sources.push(row);
  }

  function usesRegisteredToken(recipe) {
    var Mm = MAT();
    if (!Mm || typeof Mm.isExtra !== 'function') return false;
    var local = isObj(recipe && recipe.materials) ? recipe.materials : {};
    var found = false;
    function visit(node, depth) {
      if (found || !isObj(node) || depth > 64) return;
      if (typeof node.material === 'string' && !Object.prototype.hasOwnProperty.call(local, node.material) && Mm.isExtra(node.material)) { found = true; return; }
      if (node.child !== undefined) visit(node.child, depth + 1);
      if (Array.isArray(node.children)) node.children.forEach(function (c) { visit(c, depth + 1); });
    }
    visit(recipe && recipe.root, 0);
    return found;
  }
  function hasMeshLeaf(recipe) {
    var Kk = K();
    if (Kk && typeof Kk.meshRefs === 'function') { try { return Kk.meshRefs(recipe).length > 0; } catch (e) { } }
    var found = false;
    function visit(node, depth) {
      if (found || !isObj(node) || depth > 64) return;
      if (node.type === 'mesh') { found = true; return; }
      if (node.child !== undefined) visit(node.child, depth + 1);
      if (Array.isArray(node.children)) node.children.forEach(function (c) { visit(c, depth + 1); });
    }
    visit(recipe && recipe.root, 0);
    return found;
  }





  function roleOfNode(node) {
    if (!node || typeof node.role !== 'string') return '';
    var Kk = K();
    return Kk && typeof Kk.roleBehavior === 'function' ? Kk.roleBehavior(node.role) : node.role;
  }

  function attrsReadOf(Mt, token, materials, cache) {
    if (cache && cache[token]) return cache[token];
    var d = Mt && typeof Mt.describe === 'function' ? Mt.describe(token, materials) : null;
    var r = Mt && typeof Mt.attrsRead === 'function' && d ? Mt.attrsRead(d) : [];
    if (cache) cache[token] = r;
    return r;
  }
  function attrsOfGroup(group) {
    var list = Object.keys(group.attrSet || {}).map(function (k) { return group.attrSet[k]; }).filter(function (a) { return a && Object.keys(a).length; });
    return { list: list, one: list.length === 1 ? list[0] : (list.length ? list[0] : null) };
  }
  function attrMixMaterial(THREE, Mt, material, descriptor, attrs, water) {
    var Kk = K();
    if (!Mt || typeof Mt.applyAttrMix !== 'function' || !descriptor || !Array.isArray(descriptor.attrMix) || !descriptor.attrMix.length) return { material: material, applied: [] };
    return Mt.applyAttrMix(material, descriptor, attrs || {}, THREE, Kk && typeof Kk.attrNorm === 'function' ? Kk.attrNorm : null, { water: water === true });
  }

  var OCC_NEAR = 0.08, OCC_MAX = 24;
  function translucentOccluders(THREE, Mt, parts, materials) {
    var out = {};
    if (!Mt || typeof Mt.translucentOf !== 'function') return out;
    var isT = {}, boxOf = function (p) { if (!p.geometry.boundingBox) p.geometry.computeBoundingBox(); return p.geometry.boundingBox; };
    parts.forEach(function (p) { if (isT[p.token] === undefined) { var d = Mt.resolve(p.token, materials); isT[p.token] = !!(d && Mt.translucentOf(d)); } });
    Object.keys(isT).forEach(function (tok) {
      if (!isT[tok]) return;
      var tb = new THREE.Box3(); parts.forEach(function (p) { if (p.token === tok) tb.union(boxOf(p)); });
      if (tb.isEmpty()) return;
      var near = tb.clone().expandByScalar(OCC_NEAR), c = tb.getCenter(new THREE.Vector3()), list = [];
      parts.forEach(function (p) { if (isT[p.token]) return; var b = boxOf(p); if (!b.intersectsBox(near)) return; list.push({ b: b, d: b.distanceToPoint(c) }); });
      list.sort(function (a, b) { return a.d - b.d; });
      out[tok] = list.slice(0, OCC_MAX).map(function (o) { return [+o.b.min.x.toFixed(4), +o.b.min.y.toFixed(4), +o.b.min.z.toFixed(4), +o.b.max.x.toFixed(4), +o.b.max.y.toFixed(4), +o.b.max.z.toFixed(4)]; });
    });
    return out;
  }
  function applyTranslucency(THREE, Mt, meshes, materials) {
    if (!Mt || typeof Mt.applyTranslucent !== 'function') return 0;
    var want = meshes.filter(function (m) { var d = Mt.resolve(m.token, materials); return !!(d && Mt.translucentOf(d)); });
    if (!want.length) return 0;
    var box = new THREE.Box3();
    meshes.forEach(function (m) { try { m.geometry.computeBoundingBox(); if (m.geometry.boundingBox) box.union(m.geometry.boundingBox); } catch (e) { } });
    var c = box.isEmpty() ? null : box.getCenter(new THREE.Vector3()).toArray();

    want.forEach(function (m) {
      var cc = c;
      var ref = 0;
      try { var bb = m.geometry.boundingBox, e = bb.getSize(new THREE.Vector3()).toArray(), mx = Math.max(e[0], e[1], e[2]); if (mx > 0 && Math.min(e[0], e[1], e[2]) >= 0.1 * mx) cc = bb.getCenter(new THREE.Vector3()).toArray(); } catch (eB) { }

      try { if (cc) { var pa = m.geometry.getAttribute('position'), best = Infinity; for (var vi = 0; vi < pa.count; vi++) { var dx = pa.getX(vi) - cc[0], dy = pa.getY(vi) - cc[1], dz = pa.getZ(vi) - cc[2], dd = dx * dx + dy * dy + dz * dz; if (dd < best) best = dd; } ref = Math.sqrt(best); } } catch (eR) { ref = 0; }
      Mt.applyTranslucent(m.material, Mt.resolve(m.token, materials), THREE, cc, ref, m.geometry.userData && m.geometry.userData.jzOcc);
    });
    return want.length;
  }
  function withRole(part, innerRole, node) {
    var own = roleOfNode(node);
    part.role = innerRole || own || '';
    return part;
  }
  function v3(THREE, a) { return new THREE.Vector3(a[0], a[1], a[2]); }
  function matrixOf(THREE, t) {
    var m = new THREE.Matrix4();
    if (!isObj(t)) return m;
    var p = Array.isArray(t.position) ? t.position : [0, 0, 0];
    var r = Array.isArray(t.rotation) ? t.rotation : [0, 0, 0];
    var s = Array.isArray(t.scale) ? t.scale : [1, 1, 1];
    var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], r[1], r[2]));
    m.compose(v3(THREE, p), q, v3(THREE, s));
    return m;
  }

  function leafGeometry(THREE, node, p) {
    var Kk = K();
    var e = Kk && typeof Kk.primitiveOf === 'function' ? Kk.primitiveOf(node.type) : null;
    if (!e) return { error: 'unsupported-leaf', message: '不支持的叶子节点 ' + node.type };
    if (typeof e.build !== 'function') return { error: 'unsupported-leaf', message: '叶子节点 ' + node.type + ' 只登记了校验与面数，没有造几何的实现（例如走资产库的 mesh）' };
    var out = e.build({ THREE: THREE, G: GEOM(), p: p,
      edgeProfile: function (id) { return Kk && typeof Kk.edgeProfile === 'function' ? Kk.edgeProfile(id) : null; } });
    return out;
  }

  function extrudeLinear(THREE, node) {
    var shape = new THREE.Shape();
    var profile = node.profile;
    shape.moveTo(profile[0][0], profile[0][1]);
    for (var i = 1; i < profile.length; i++) shape.lineTo(profile[i][0], profile[i][1]);
    shape.closePath();
    var depth = node.depth === undefined ? 1 : node.depth;
    var steps = node.steps === undefined ? 1 : node.steps;
    var bevel = node.bevel === true;
    return new THREE.ExtrudeGeometry(shape, { depth: depth, steps: steps, bevelEnabled: bevel, bevelSize: bevel ? Math.min(0.05, depth / 8) : 0, bevelThickness: bevel ? Math.min(0.05, depth / 8) : 0, bevelSegments: bevel ? 1 : 0, curveSegments: 4 });
  }
  function latheOf(THREE, node) {
    var pts = (node.profile || node.points || []).map(function (pt) { return new THREE.Vector2(pt[0], pt[1]); });
    var segments = node.segments === undefined ? 12 : node.segments;
    var phiStart = node.phiStart === undefined ? 0 : node.phiStart;
    var phiLength = node.phiLength === undefined ? Math.PI * 2 : node.phiLength;
    return new THREE.LatheGeometry(pts, segments, phiStart, phiLength);
  }


  function chipOpGeometry(THREE, g, node, capOf) {
    var Kc = K(), cp = Kc && typeof Kc.chipParamsOf === 'function' ? Kc.chipParamsOf(node) : null;
    if (!cp || typeof Kc.chipMesh !== 'function') return g;
    return Kc.chipMesh(THREE, g, cp.depth, cp.density, cp.seed, capOf(Kc, cp)).geometry;
  }

  function normalized(THREE, g) {
    var src = g.index ? g.toNonIndexed() : g.clone();
    var pos = src.getAttribute('position');
    var nor = src.getAttribute('normal');
    if (!nor) { src.computeVertexNormals(); nor = src.getAttribute('normal'); }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos.array), 3));
    out.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor.array), 3));
    var uvA = g.userData && g.userData.jzMetricUv ? src.getAttribute('uv') : null;
    if (uvA) { out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvA.array), 2)); out.userData.jzMetricUv = true; }
    return out;
  }

  var CURVED_UV = { CylinderGeometry: 1, ConeGeometry: 1, SphereGeometry: 1, TorusGeometry: 1, TorusKnotGeometry: 1, CapsuleGeometry: 1, LatheGeometry: 1, lathe: 1 };
  function metricUv(THREE, g) {
    var uv = g.getAttribute('uv'), pos = g.getAttribute('position');
    if (!uv || !pos) return false;
    var idx = g.index, n = idx ? idx.count : pos.count;
    var vi = function (k) { return idx ? idx.getX(k) : k; };

    var groups = (g.groups && g.groups.length) ? g.groups : [{ start: 0, count: n }];
    var arr = new Float32Array(uv.count * 2), done = new Uint8Array(uv.count), scales = [];
    for (var k0 = 0; k0 < uv.count; k0++) { arr[k0 * 2] = uv.getX(k0); arr[k0 * 2 + 1] = uv.getY(k0); }
    groups.forEach(function (gr) {
      var a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0, from = gr.start, to = Math.min(n, gr.start + gr.count);
      for (var t = from; t + 2 < to; t += 3) {
        for (var e = 0; e < 3; e++) {
          var i = vi(t + e), j = vi(t + (e + 1) % 3);
          var du = uv.getX(j) - uv.getX(i), dv = uv.getY(j) - uv.getY(i);
          if (Math.abs(du) > 0.95) continue;
          var dx = pos.getX(j) - pos.getX(i), dy = pos.getY(j) - pos.getY(i), dz = pos.getZ(j) - pos.getZ(i);
          var L2 = dx * dx + dy * dy + dz * dz, u2 = du * du, v2 = dv * dv;
          a11 += u2 * u2; a12 += u2 * v2; a22 += v2 * v2; b1 += u2 * L2; b2 += v2 * L2;
        }
      }
      var det = a11 * a22 - a12 * a12, su2, sv2;
      if (Math.abs(det) > 1e-12) { su2 = (b1 * a22 - b2 * a12) / det; sv2 = (a11 * b2 - a12 * b1) / det; }
      else { su2 = a11 > 0 ? b1 / a11 : 0; sv2 = a22 > 0 ? b2 / a22 : su2; }
      var su = Math.sqrt(Math.max(1e-8, su2)), sv = Math.sqrt(Math.max(1e-8, sv2 > 0 ? sv2 : su2));
      for (var t2 = from; t2 < to; t2++) {
        var v = vi(t2);
        if (done[v]) continue;
        done[v] = 1; arr[v * 2] = uv.getX(v) * su; arr[v * 2 + 1] = uv.getY(v) * sv;
      }
      scales.push([+su.toFixed(4), +sv.toFixed(4)]);
    });
    g.setAttribute('uv', new THREE.BufferAttribute(arr, 2));
    g.userData = g.userData || {}; g.userData.jzMetricUv = true; g.userData.jzUvScale = scales;
    return true;
  }
  function manualMerge(THREE, list) {
    var total = 0;
    list.forEach(function (g) { total += g.getAttribute('position').count * 3; });
    var pos = new Float32Array(total), nor = new Float32Array(total), at = 0;
    var withUv = list.every(function (g) { return !!g.getAttribute('uv'); }), uvs = withUv ? new Float32Array(total / 3 * 2) : null, ua = 0;
    var withPart = list.every(function (g) { return !!g.getAttribute('jzPart'); }), parts = withPart ? new Float32Array(total / 3 * 4) : null, pa = 0;
    var withGround = list.every(function (g) { return !!g.getAttribute('jzGround'); }), grounds = withGround ? new Float32Array(total / 3 * 2) : null, ga = 0;
    var withWear = list.every(function (g) { return !!g.getAttribute('jzWear'); }), wears = withWear ? new Float32Array(total) : null, wa = 0;
    var withCol = list.every(function (g) { return !!g.getAttribute('color'); }), cols = withCol ? new Float32Array(total) : null, ca = 0;
    var withNrw = list.every(function (g) { return !!g.getAttribute('jzNrw'); }), nrws = withNrw ? new Float32Array(total / 3 * 4) : null, na = 0;
    var withSide = list.every(function (g) { return !!g.getAttribute('jzSide'); }), sides = withSide ? new Float32Array(total / 3 * 4) : null, sa = 0;
    list.forEach(function (g) {
      var p = g.getAttribute('position').array, n = g.getAttribute('normal').array;
      pos.set(p, at); nor.set(n, at); at += p.length;
      if (uvs) { var u = g.getAttribute('uv').array; uvs.set(u, ua); ua += u.length; }
      if (parts) { var q = g.getAttribute('jzPart').array; parts.set(q, pa); pa += q.length; }
      if (grounds) { var qg = g.getAttribute('jzGround').array; grounds.set(qg, ga); ga += qg.length; }
      if (wears) { var qw = g.getAttribute('jzWear').array; wears.set(qw, wa); wa += qw.length; }
      if (cols) { var qc = g.getAttribute('color').array; cols.set(qc, ca); ca += qc.length; }
      if (nrws) { var qn = g.getAttribute('jzNrw').array; nrws.set(qn, na); na += qn.length; }
      if (sides) { var qs = g.getAttribute('jzSide').array; sides.set(qs, sa); sa += qs.length; }
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (uvs) { out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); out.userData.jzMetricUv = true; }
    if (parts) out.setAttribute('jzPart', new THREE.BufferAttribute(parts, 4));
    if (grounds) out.setAttribute('jzGround', new THREE.BufferAttribute(grounds, 2));
    if (wears) out.setAttribute('jzWear', new THREE.BufferAttribute(wears, 3));
    if (cols) out.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    if (list.every(function (g) { return g.userData && g.userData.jzVary; })) out.userData.jzVary = VARY_VERSION;
    if (nrws) out.setAttribute('jzNrw', new THREE.BufferAttribute(nrws, 4));
    if (sides) out.setAttribute('jzSide', new THREE.BufferAttribute(sides, 4));
    return out;
  }


  function spanY(list, withSide) {
    var lo = Infinity, hi = -Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    list.forEach(function (g) { var p = g && g.getAttribute && g.getAttribute('position'); if (!p) return; for (var i = 0; i < p.count; i++) { var y = p.getY(i); if (y < lo) lo = y; if (y > hi) hi = y; if (withSide) { var x = p.getX(i), z = p.getZ(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } } });
    var out = lo <= hi ? [lo, hi] : [0, 0];
    if (withSide && x0 <= x1) { out.hx = [x0, x1]; out.hz = [z0, z1]; }
    return out;
  }

  var SIDE_FAR = 99;
  function sideDist(nx, nz, px, pz, hx, hz) {
    var L = Math.sqrt(nx * nx + nz * nz);
    if (!(L >= 0.5)) return [SIDE_FAR, SIDE_FAR];
    var tx = -nz / L, tz = nx / L, lo = Infinity, hi = -Infinity;
    for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) { var q = hx[a] * tx + hz[b] * tz; if (q < lo) lo = q; if (q > hi) hi = q; }
    var pp = px * tx + pz * tz;
    return [Math.max(0, pp - lo), Math.max(0, hi - pp)];
  }
  function writePartSpace(THREE, g, span, obj) {
    var p = g.getAttribute('position'), o = obj || span, a = new Float32Array(p.count * 4);
    for (var i = 0; i < p.count; i++) { var y = p.getY(i); a[i * 4] = Math.max(0, y - span[0]); a[i * 4 + 1] = Math.max(0, span[1] - y); a[i * 4 + 2] = Math.max(0, y - o[0]); a[i * 4 + 3] = Math.max(0, o[1] - y); }
    g.setAttribute('jzPart', new THREE.BufferAttribute(a, 4));
    var nrm = g.getAttribute('normal');
    if (span.hx && span.ohx && nrm) {
      var sd = new Float32Array(p.count * 4);
      for (var j = 0; j < p.count; j++) {
        var nx = nrm.getX(j), nz = nrm.getZ(j), px = p.getX(j), pz = p.getZ(j), d1 = sideDist(nx, nz, px, pz, span.hx, span.hz), d2 = sideDist(nx, nz, px, pz, span.ohx, span.ohz);
        sd[j * 4] = d1[0]; sd[j * 4 + 1] = d1[1]; sd[j * 4 + 2] = d2[0]; sd[j * 4 + 3] = d2[1];
      }
      g.setAttribute('jzSide', new THREE.BufferAttribute(sd, 4));
    }
    return g;
  }

  function alignLongUv(THREE, g) {
    var pos = g.getAttribute('position');
    if (!pos || g.index) return false;
    var curved = !!(g.userData && g.userData.jzMetricUv && g.getAttribute('uv'));
    if (!curved && !boxProjectUv(THREE, g)) return false;
    var a = g.getAttribute('uv').array, p = pos.array, n = pos.count, i, t;
    function rot(k) { var u = a[k * 2]; a[k * 2] = a[k * 2 + 1]; a[k * 2 + 1] = -u; }
    if (curved) {
      var u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (i = 0; i < n; i++) { var uu = a[i * 2], vv = a[i * 2 + 1]; if (uu < u0) u0 = uu; if (uu > u1) u1 = uu; if (vv < v0) v0 = vv; if (vv > v1) v1 = vv; }
      if (u1 - u0 > v1 - v0) for (i = 0; i < n; i++) rot(i);
    } else if (n % 3 === 0) {
      var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (i = 0; i < n; i++) for (var c = 0; c < 3; c++) { var q = p[i * 3 + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q; }
      var ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], A = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : (ext[1] >= ext[2] ? 1 : 2);
      for (t = 0; t < n; t += 3) {
        var e1x = p[t * 3 + 3] - p[t * 3], e1y = p[t * 3 + 4] - p[t * 3 + 1], e1z = p[t * 3 + 5] - p[t * 3 + 2];
        var e2x = p[t * 3 + 6] - p[t * 3], e2y = p[t * 3 + 7] - p[t * 3 + 1], e2z = p[t * 3 + 8] - p[t * 3 + 2];
        var nx = Math.abs(e1y * e2z - e1z * e2y), ny = Math.abs(e1z * e2x - e1x * e2z), nz = Math.abs(e1x * e2y - e1y * e2x);
        var axis = (ny >= nx && ny >= nz) ? 1 : (nx >= nz ? 0 : 2), uAxis = axis === 0 ? 2 : 0;
        if (uAxis === A) { rot(t); rot(t + 1); rot(t + 2); }
      }
    }
    g.getAttribute('uv').needsUpdate = true;
    g.userData = g.userData || {}; g.userData.jzMetricUv = true; g.userData.jzUvAlign = 'long';
    return true;
  }
  function alignLongOf(token, materials) { var d = materials && own(materials, token) ? materials[token] : null; return !!(d && d.texture && d.texture.align === 'long'); }


  function writeGroundSpace(THREE, g, standY, kind) {
    var p = g.getAttribute('position'), a = new Float32Array(p.count * 2), kd = kind === 2 ? 2 : 1;
    for (var i = 0; i < p.count; i++) { a[i * 2] = p.getY(i) - standY; a[i * 2 + 1] = kd; }
    g.setAttribute('jzGround', new THREE.BufferAttribute(a, 2));
    return g;
  }

  var GROUND_SAMPLE = { reach: 1.0, ring: 8, eps: 0.02, steep: 1.0, face: 0.05 };
  function gsNow() { try { return root.performance.now(); } catch (e) { return Date.now(); } }
  function gsNum(v, d) { return isFiniteNum(v) ? v : d; }
  function groundSampleCfg() { return { reach: GROUND_SAMPLE.reach, ring: GROUND_SAMPLE.ring, eps: GROUND_SAMPLE.eps, steep: GROUND_SAMPLE.steep, face: GROUND_SAMPLE.face }; }
  function groundStamp(geometry, matrix, surfaceAt, o) {
    var t0 = gsNow(), cfg = Object.assign(groundSampleCfg(), isObj(o) ? o : {});
    var p = geometry && typeof geometry.getAttribute === 'function' ? geometry.getAttribute('position') : null;
    if (!p || typeof surfaceAt !== 'function') return { ok: false, why: p ? 'no-surface' : 'no-position' };
    var e = matrix && matrix.length === 16 ? matrix : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    var n = p.count, a = new Float32Array(n * 2), cache = new Map(), samples = 0, counts = [0, 0, 0], hr = [null, [Infinity, -Infinity], [Infinity, -Infinity]];
    var R = gsNum(cfg.reach, 1), K2 = Math.max(0, Math.floor(gsNum(cfg.ring, 8))), eps = gsNum(cfg.eps, 0.02), steep = gsNum(cfg.steep, 1), FP = gsNum(cfg.face, 0.05);
    function at(x, z) {
      var key = Math.round(x * 1000) + ',' + Math.round(z * 1000);
      if (cache.has(key)) return cache.get(key);
      var r = null; samples++;
      try { r = surfaceAt(x, z); } catch (eS) { r = null; }
      var gy = r && isFiniteNum(r.groundY) ? r.groundY : null, wy = r && isFiniteNum(r.waterY) ? r.waterY : null;
      var v = gy === null && wy === null ? null : { g: gy, w: (wy !== null && (gy === null || wy > gy)) ? wy : null, sh: r && isFiniteNum(r.shoreY) };
      cache.set(key, v); return v;
    }
    for (var i = 0; i < n; i++) {
      var lx = p.getX(i), ly = p.getY(i), lz = p.getZ(i);
      var x = e[0] * lx + e[4] * ly + e[8] * lz + e[12], y = e[1] * lx + e[5] * ly + e[9] * lz + e[13], z = e[2] * lx + e[6] * ly + e[10] * lz + e[14];
      var s0 = at(x, z), stand = 0, kind = 0;
      if (!s0) { a[i * 2] = 0; a[i * 2 + 1] = 0; counts[0]++; continue; }
      if (s0.w !== null) {
        stand = s0.w; kind = 2;
        if (y > s0.w && R > 0 && K2 > 0) {
          var best = null;
          for (var ri = 1; ri <= 2; ri++) for (var k = 0; k < K2; k++) {
            var ang = (k + (ri === 1 ? 0.5 : 0)) / K2 * Math.PI * 2, rr = R * ri / 2;
            var s = at(x + Math.cos(ang) * rr, z + Math.sin(ang) * rr);
            if (s && s.w === null && s.g !== null && s.g <= y + eps && s.g > s0.w && (best === null || s.g > best)) best = s.g;
          }
          if (best !== null) { stand = best; kind = 1; }
        }
      } else {
        stand = s0.g; kind = 1;
        if (s0.sh && y > s0.g + eps && FP > 0 && K2 > 0 && steep > 0) {
          var top = null, wall = false;
          for (var rj = 0; rj <= (R > 0 ? 2 : 0) && (rj === 0 || wall); rj++) for (var kj = 0; kj < K2; kj++) {
            var aj = (kj + (rj === 1 ? 0.5 : 0)) / K2 * Math.PI * 2, rj2 = rj === 0 ? FP : R * rj / 2;
            var sj = at(x + Math.cos(aj) * rj2, z + Math.sin(aj) * rj2);
            if (!sj || sj.w !== null || sj.g === null) continue;
            if (rj === 0 && sj.g - s0.g > FP * steep) wall = true;
            if (sj.g <= y + eps && sj.g > s0.g && (top === null || sj.g > top)) top = sj.g;
          }
          if (wall && top !== null) stand = top;
        }
      }
      a[i * 2] = y - stand; a[i * 2 + 1] = kind; counts[kind]++;
      if (y - stand < hr[kind][0]) hr[kind][0] = y - stand;
      if (y - stand > hr[kind][1]) hr[kind][1] = y - stand;
    }

    return { ok: true, array: a, counts: { none: counts[0], land: counts[1], water: counts[2] }, range: { land: counts[1] ? hr[1] : null, water: counts[2] ? hr[2] : null }, samples: samples, vertices: n, ms: Math.round((gsNow() - t0) * 100) / 100 };
  }

  function narrowOf(list) {
    var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    list.forEach(function (g) { var p = g.getAttribute('position'); if (!p) return; for (var i = 0; i < p.count; i++) for (var c = 0; c < 3; c++) { var q = p.getZ ? [p.getX(i), p.getY(i), p.getZ(i)][c] : p.array[i * 3 + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q; } });
    var ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], A = ext[0] >= ext[1] && ext[0] >= ext[2] ? 0 : (ext[1] >= ext[2] ? 1 : 2);
    var other = [0, 1, 2].filter(function (c) { return c !== A; });
    return { A: A, mid: [(hi[0] + lo[0]) / 2, (hi[1] + lo[1]) / 2, (hi[2] + lo[2]) / 2], half: [ext[0] / 2, ext[1] / 2, ext[2] / 2] };
  }
  function writeNarrowSpace(THREE, g, nw) {

    var p = g.getAttribute('position'), nor = g.getAttribute('normal'), a = new Float32Array(p.count * 4), m = nw.mid, half = nw.half, LA = nw.A, P = [0, 0, 0];
    for (var i = 0; i < p.count; i++) {
      P[0] = p.getX(i); P[1] = p.getY(i); P[2] = p.getZ(i);
      var n = nor ? [Math.abs(nor.getX(i)), Math.abs(nor.getY(i)), Math.abs(nor.getZ(i))] : [0, 1, 0];
      var nA = n[0] >= n[1] && n[0] >= n[2] ? 0 : (n[1] >= n[2] ? 1 : 2), pick = [], k;
      for (k = 0; k < 3; k++) if (k !== nA) pick.push(k);
      var k1 = pick[0], k2 = pick[1];

      a[i * 4] = (k1 === LA ? -half[k1] : half[k1]); a[i * 4 + 1] = P[k1] - m[k1]; a[i * 4 + 2] = (k2 === LA ? -half[k2] : half[k2]); a[i * 4 + 3] = P[k2] - m[k2];
    }
    g.setAttribute('jzNrw', new THREE.BufferAttribute(a, 4));
    return g;
  }
  function mergeList(THREE, list) {
    if (!list.length) return null;

    if (list.some(function (g) { return g.userData && g.userData.jzMetricUv; })) {
      list.forEach(function (g) { if (!g.getAttribute('uv')) { boxProjectUv(THREE, g); } g.userData = g.userData || {}; g.userData.jzMetricUv = true; });
    }
    if (list.length === 1) return list[0];
    var G = GEOM();
    var merged = null;
    if (G && G.BufferGeometryUtils && typeof G.BufferGeometryUtils.mergeGeometries === 'function') {
      try { merged = G.BufferGeometryUtils.mergeGeometries(list, false); } catch (e) { merged = null; }
    }
    var outM = merged || manualMerge(THREE, list);
    if (outM && outM.getAttribute('uv') && list.every(function (g) { return g.userData && g.userData.jzMetricUv; })) { outM.userData = outM.userData || {}; outM.userData.jzMetricUv = true; }
    return outM;
  }




  var WEAR = { sampleRatio: 1 / 3, maxSamples: 1200000, rounds: 12, stepRatio: 0.4, maxCells: 4096, version: 2,
    contactUp: 0.25, contactOut: 0.55, contactFloor: 0.2, contactCell: 0.05, mergeCos: 0.9986, contactR: 0.45, bandRatio: 0.7, refineVol: 0.06 };
  function triCountOf(g) { var p = g.getAttribute('position'); return Math.floor((g.index ? g.index.count : (p ? p.count : 0)) / 3); }
  function forTris(g, fn) {
    var p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count, a = p.array;
    for (var t = 0; t + 2 < n; t += 3) {
      var i0 = ix ? ix.getX(t) : t, i1 = ix ? ix.getX(t + 1) : t + 1, i2 = ix ? ix.getX(t + 2) : t + 2;
      fn(a[i0 * 3], a[i0 * 3 + 1], a[i0 * 3 + 2], a[i1 * 3], a[i1 * 3 + 1], a[i1 * 3 + 2], a[i2 * 3], a[i2 * 3 + 1], a[i2 * 3 + 2]);
    }
  }

  function seamNoise(x, y, z) {
    var G = WEAR.contactCell, fx = x / G, fy = y / G, fz = z / G, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    function h(i, j, k) { var q = Math.imul(i + 31, 374761393) ^ Math.imul(j + 17, 668265263) ^ Math.imul(k + 7, 2246822519); q = Math.imul(q ^ (q >>> 13), 1274126177); return ((q ^ (q >>> 16)) >>> 0) / 4294967296; }
    var tx = fx - ix, ty = fy - iy, tz = fz - iz;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty); tz = tz * tz * (3 - 2 * tz);
    var a00 = h(ix, iy, iz) + (h(ix + 1, iy, iz) - h(ix, iy, iz)) * tx, a10 = h(ix, iy + 1, iz) + (h(ix + 1, iy + 1, iz) - h(ix, iy + 1, iz)) * tx;
    var a01 = h(ix, iy, iz + 1) + (h(ix + 1, iy, iz + 1) - h(ix, iy, iz + 1)) * tx, a11 = h(ix, iy + 1, iz + 1) + (h(ix + 1, iy + 1, iz + 1) - h(ix, iy, iz + 1)) * tx;
    var a0 = a00 + (a10 - a00) * ty, a1 = a01 + (a11 - a01) * ty, v = a0 + (a1 - a0) * tz;
    v = Math.max(0, Math.min(1, v * 0.75 + (h(iz, ix, iy + 3) * (1 - Math.abs(2 * tx - 1)) + h(ix + 5, iy, iz) * (1 - Math.abs(2 * tz - 1))) * 0.125));
    return WEAR.contactFloor + (1 - WEAR.contactFloor) * v * v;
  }


  var CSR_SPARSE_N = 2097152;
  function csrGrid(xs, ys, zs, n, G, dense) {
    var lo0 = Infinity, lo1 = Infinity, lo2 = Infinity, hi0 = -Infinity, hi1 = -Infinity, hi2 = -Infinity, i;
    for (i = 0; i < n; i++) {
      if (xs[i] < lo0) lo0 = xs[i]; if (xs[i] > hi0) hi0 = xs[i];
      if (ys[i] < lo1) lo1 = ys[i]; if (ys[i] > hi1) hi1 = ys[i];
      if (zs[i] < lo2) lo2 = zs[i]; if (zs[i] > hi2) hi2 = zs[i];
    }
    if (!(n > 0)) return { nx: 1, ny: 1, nz: 1, lo0: 0, lo1: 0, lo2: 0, G: G, start: new Int32Array(2), order: new Int32Array(0), xs: xs, ys: ys, zs: zs };
    var nx = Math.max(1, Math.floor((hi0 - lo0) / G) + 1), ny = Math.max(1, Math.floor((hi1 - lo1) / G) + 1), nz = Math.max(1, Math.floor((hi2 - lo2) / G) + 1), nc = nx * ny * nz;
    if (!dense && nc > 4 * n + 4096 && n < CSR_SPARSE_N && nc < 2147483647) {
      var key = new Float64Array(n);
      for (i = 0; i < n; i++) {
        var sa0 = Math.min(nx - 1, Math.max(0, Math.floor((xs[i] - lo0) / G))), sb0 = Math.min(ny - 1, Math.max(0, Math.floor((ys[i] - lo1) / G))), sd0 = Math.min(nz - 1, Math.max(0, Math.floor((zs[i] - lo2) / G)));
        key[i] = (sa0 + nx * (sb0 + ny * sd0)) * CSR_SPARSE_N + i;
      }
      key.sort();
      var sOrder = new Int32Array(n), cells = [], cstart = [], prev = -1;
      for (i = 0; i < n; i++) {
        var cc1 = Math.floor(key[i] / CSR_SPARSE_N); sOrder[i] = key[i] - cc1 * CSR_SPARSE_N;
        if (cc1 !== prev) { cells.push(cc1); cstart.push(i); prev = cc1; }
      }
      cstart.push(n);
      var map = new Map();
      for (i = 0; i < cells.length; i++) map.set(cells[i], i);
      return { nx: nx, ny: ny, nz: nz, lo0: lo0, lo1: lo1, lo2: lo2, G: G, sparse: true, map: map, cs: Int32Array.from(cstart), start: null, order: sOrder, xs: xs, ys: ys, zs: zs };
    }
    var start = new Int32Array(nc + 1), cid = new Int32Array(n), c;
    for (i = 0; i < n; i++) {
      var a = Math.min(nx - 1, Math.max(0, Math.floor((xs[i] - lo0) / G))), b = Math.min(ny - 1, Math.max(0, Math.floor((ys[i] - lo1) / G))), d = Math.min(nz - 1, Math.max(0, Math.floor((zs[i] - lo2) / G)));
      c = a + nx * (b + ny * d); cid[i] = c; start[c + 1]++;
    }
    for (c = 0; c < nc; c++) start[c + 1] += start[c];
    var fill = new Int32Array(start), order = new Int32Array(n);
    for (i = 0; i < n; i++) order[fill[cid[i]]++] = i;
    return { nx: nx, ny: ny, nz: nz, lo0: lo0, lo1: lo1, lo2: lo2, G: G, start: start, order: order, xs: xs, ys: ys, zs: zs };
  }

  function eachNear(S, x, y, z, fn) {
    var nx = S.nx, ny = S.ny, nz = S.nz, G = S.G;
    var cx = Math.floor((x - S.lo0) / G), cy = Math.floor((y - S.lo1) / G), cz = Math.floor((z - S.lo2) / G);
    var x0 = cx > 0 ? cx - 1 : 0, x1 = cx + 1 < nx ? cx + 1 : nx - 1, y0 = cy > 0 ? cy - 1 : 0, y1 = cy + 1 < ny ? cy + 1 : ny - 1, z0 = cz > 0 ? cz - 1 : 0, z1 = cz + 1 < nz ? cz + 1 : nz - 1;
    for (var iz = z0; iz <= z1; iz++) for (var iy = y0; iy <= y1; iy++) {
      var base = nx * (iy + ny * iz);
      for (var ix = x0; ix <= x1; ix++) {
        var c = base + ix, k, e;
        if (S.sparse) { var si = S.map.get(c); if (si === undefined) continue; k = S.cs[si]; e = S.cs[si + 1]; } else { k = S.start[c]; e = S.start[c + 1]; }
        for (; k < e; k++) if (fn(S.order[k])) return true;
      }
    }
    return false;
  }
  function wearContext(THREE, parts, wearTok, room) {
    var R = 0, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], targets = 0, t0 = Date.now();
    parts.forEach(function (pt) {
      var r = wearTok[pt.token] || 0;
      if (!(r > 0)) return;
      targets++; R = Math.max(R, r);
      pt.geometry.computeBoundingBox(); var bb = pt.geometry.boundingBox;
      if (bb.min.x < lo[0]) lo[0] = bb.min.x; if (bb.max.x > hi[0]) hi[0] = bb.max.x;
      if (bb.min.y < lo[1]) lo[1] = bb.min.y; if (bb.max.y > hi[1]) hi[1] = bb.max.y;
      if (bb.min.z < lo[2]) lo[2] = bb.min.z; if (bb.max.z > hi[2]) hi[2] = bb.max.z;
    });
    if (!targets) return null;
    for (var k = 0; k < 3; k++) { lo[k] -= R; hi[k] += R; }
    function triIn(ax, ay, az, bx, by, bz, cx, cy, cz) {
      return !(Math.max(ax, bx, cx) < lo[0] || Math.min(ax, bx, cx) > hi[0] || Math.max(ay, by, cy) < lo[1] || Math.min(ay, by, cy) > hi[1] || Math.max(az, bz, cz) < lo[2] || Math.min(az, bz, cz) > hi[2]);
    }
    function kOf(ax, ay, az, bx, by, bz, cx, cy, cz, s) {
      var m = Math.max(Math.hypot(bx - ax, by - ay, bz - az), Math.hypot(cx - bx, cy - by, cz - bz), Math.hypot(ax - cx, ay - cy, az - cz));
      return Math.max(1, Math.ceil(m / s));
    }
    var s = R * WEAR.sampleRatio, total = 0;
    for (var pass = 0; pass < 4; pass++) {
      total = 0;
      parts.forEach(function (pt) { forTris(pt.geometry, function (ax, ay, az, bx, by, bz, cx, cy, cz) { if (triIn(ax, ay, az, bx, by, bz, cx, cy, cz)) { var kk = kOf(ax, ay, az, bx, by, bz, cx, cy, cz, s); total += kk * kk; } }); });
      if (total <= WEAR.maxSamples) break;
      s *= Math.sqrt(total / WEAR.maxSamples) * 1.05;
    }
    var SP = new Float32Array(total * 3), SN = new Float32Array(total * 3), SW = new Float32Array(total), SO = new Int32Array(total), n = 0;
    var mergeCos = WEAR.mergeCos, mergeLat2 = (0.15 * s) * (0.15 * s), mcell = new Map();
    function mkey(x, y, z) { return (Math.floor(x / s) * 73856093) ^ (Math.floor(y / s) * 19349663) ^ (Math.floor(z / s) * 83492791); }
    parts.forEach(function (pt, pi) {
      forTris(pt.geometry, function (ax, ay, az, bx, by, bz, cx, cy, cz) {
        if (!triIn(ax, ay, az, bx, by, bz, cx, cy, cz)) return;
        var e1x = bx - ax, e1y = by - ay, e1z = bz - az, e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
        var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, L = Math.hypot(nx, ny, nz);
        if (!(L > 0)) return;
        nx /= L; ny /= L; nz /= L;
        var kk = kOf(ax, ay, az, bx, by, bz, cx, cy, cz, s), w = L / 2 / (kk * kk);

        if (kk > 1) mcell.clear();

        for (var i = 0; i < kk; i++) for (var j = 0; j < kk - i; j++) {
          for (var up = 0; up < (j < kk - i - 1 ? 2 : 1); up++) {
            var u = up ? (i + 2 / 3) / kk : (i + 1 / 3) / kk, v = up ? (j + 2 / 3) / kk : (j + 1 / 3) / kk;
            if (n >= total) return;

            var qx = ax + e1x * u + e2x * v, qy = ay + e1y * u + e2y * v, qz = az + e1z * u + e2z * v, mk = mkey(qx, qy, qz), lst = kk > 1 ? mcell.get(mk) : null, dup = -1;
            if (lst) for (var z2 = 0; z2 < lst.length; z2++) {
              var j2 = lst[z2];
              if (SO[j2] !== pi || nx * SN[j2 * 3] + ny * SN[j2 * 3 + 1] + nz * SN[j2 * 3 + 2] < mergeCos) continue;
              var rx2 = SP[j2 * 3] - qx, ry2 = SP[j2 * 3 + 1] - qy, rz2 = SP[j2 * 3 + 2] - qz;
              if (rx2 * rx2 + ry2 * ry2 + rz2 * rz2 < mergeLat2) { dup = j2; break; }
            }
            if (dup >= 0) { SW[dup] += w; continue; }
            SP[n * 3] = qx; SP[n * 3 + 1] = qy; SP[n * 3 + 2] = qz;
            SN[n * 3] = nx; SN[n * 3 + 1] = ny; SN[n * 3 + 2] = nz; SW[n] = w; SO[n] = pi;
            if (kk > 1) { if (lst) lst.push(n); else mcell.set(mk, [n]); }
            n++;
          }
        }
      });
    });
    mcell = null;
    var gx = new Float32Array(n), gy = new Float32Array(n), gz = new Float32Array(n);
    for (var i2 = 0; i2 < n; i2++) { gx[i2] = SP[i2 * 3]; gy[i2] = SP[i2 * 3 + 1]; gz[i2] = SP[i2 * 3 + 2]; }


    var SG = csrGrid(gx, gy, gz, n, R / 2), SF = csrGrid(gx, gy, gz, n, Math.max(1.5 * s, R / 2), true);


    var contact = new Uint8Array(n), cMask = new Float32Array(n), feat = new Uint8Array(n), cEps = Math.max(0.002, 0.15 * s), lat2 = (1.5 * s) * (1.5 * s), R2 = R * R, crease2 = 2.25 * s * s;
    var cosUp = Math.cos(Math.PI / 2 - WEAR.contactUp), cosOut = Math.cos(WEAR.contactOut);

    var bands = [], partBands = parts.map(function () { return []; }), pbb = parts.map(function (pt) {
      pt.geometry.computeBoundingBox(); var bb = pt.geometry.boundingBox;
      return { lo: [bb.min.x - R, bb.min.y - R, bb.min.z - R], hi: [bb.max.x + R, bb.max.y + R, bb.max.z + R] };
    });
    for (var pa = 0; pa < pbb.length; pa++) for (var pb = pa + 1; pb < pbb.length; pb++) {
      var A0 = pbb[pa], B0 = pbb[pb], okB = true, bl = [], bh = [];
      for (var kk = 0; kk < 3; kk++) {
        bl.push(Math.max(A0.lo[kk], B0.lo[kk])); bh.push(Math.min(A0.hi[kk], B0.hi[kk]));
        if (bl[kk] > bh[kk]) okB = false;
      }
      if (!okB) continue;
      var bd0 = { lo: bl, hi: bh, a: pa, b: pb };
      bands.push(bd0); partBands[pa].push(bd0); partBands[pb].push(bd0);
    }

    function inBand(x, y, z, part) {
      var lst = partBands[part];
      for (var q0 = 0; q0 < lst.length; q0++) {
        var bd = lst[q0];
        if (x >= bd.lo[0] && x <= bd.hi[0] && y >= bd.lo[1] && y <= bd.hi[1] && z >= bd.lo[2] && z <= bd.hi[2]) return true;
      }
      return false;
    }
    var bandMemo = new Int8Array(n);
    function inBandAt(a0, x, y, z, part) { var m0 = bandMemo[a0]; if (m0 === 0) { m0 = inBand(x, y, z, part) ? 1 : 2; bandMemo[a0] = m0; } return m0 === 1; }
    var S1 = SF.start, S2 = SF.order, nxg = SF.nx, nyg = SF.ny, nzg = SF.nz, kg = 1 / SF.G;
    var lox = SF.lo0, loy = SF.lo1, loz = SF.lo2;

    var ncell = nxg * nyg * nzg, CN = new Float32Array(ncell * 4), CONE_M = 1e-4;
    for (var cc0 = 0; cc0 < ncell; cc0++) {
      var k0 = S1[cc0], k1 = S1[cc0 + 1];
      if (k1 <= k0) { CN[cc0 * 4 + 3] = -2; continue; }
      var mx = 0, my = 0, mz = 0, q;
      for (q = k0; q < k1; q++) { var bq = S2[q]; mx += SN[bq * 3]; my += SN[bq * 3 + 1]; mz += SN[bq * 3 + 2]; }
      var ml = Math.hypot(mx, my, mz);
      if (!(ml > 1e-6)) { CN[cc0 * 4 + 3] = -1; continue; }
      mx /= ml; my /= ml; mz /= ml;
      var cmin = 1;
      for (q = k0; q < k1; q++) { var bq2 = S2[q], dq = mx * SN[bq2 * 3] + my * SN[bq2 * 3 + 1] + mz * SN[bq2 * 3 + 2]; if (dq < cmin) cmin = dq; }
      CN[cc0 * 4] = mx; CN[cc0 * 4 + 1] = my; CN[cc0 * 4 + 2] = mz; CN[cc0 * 4 + 3] = cmin;
    }
    for (var a = 0; a < n; a++) {
      var px = SP[a * 3], py = SP[a * 3 + 1], pz = SP[a * 3 + 2], ax0 = SN[a * 3], ay0 = SN[a * 3 + 1], az0 = SN[a * 3 + 2], sa = SO[a];
      var al = Math.hypot(ax0, ay0, az0) || 1, canContact = inBandAt(a, px, py, pz, sa), done = false;
      var cx = Math.floor((px - lox) * kg), cy = Math.floor((py - loy) * kg), cz = Math.floor((pz - loz) * kg);
      var x0 = cx > 0 ? cx - 1 : 0, x1 = cx + 1 < nxg ? cx + 1 : nxg - 1, y0 = cy > 0 ? cy - 1 : 0, y1 = cy + 1 < nyg ? cy + 1 : nyg - 1, z0 = cz > 0 ? cz - 1 : 0, z1 = cz + 1 < nzg ? cz + 1 : nzg - 1;
      for (var iz = z0; iz <= z1; iz++) for (var iy = y0; iy <= y1; iy++) {
        var base = nxg * (iy + nyg * iz);
        for (var ix = x0; ix <= x1 && !done; ix++) {
          var cidx = base + ix, cw = CN[cidx * 4 + 3];
          if (cw < -1.5) continue;
          if (cw > -1) {
            var ca = (ax0 * CN[cidx * 4] + ay0 * CN[cidx * 4 + 1] + az0 * CN[cidx * 4 + 2]) / al, cb = cw > 1 ? 1 : cw;
            ca = ca > 1 ? 1 : (ca < -1 ? -1 : ca);
            var lb = cb >= -ca ? ca * cb - Math.sqrt(1 - ca * ca) * Math.sqrt(1 - cb * cb) : -1;
            if (lb > 0.95 + CONE_M) continue;
            if (feat[a] && lb > -0.9 + CONE_M) continue;
          }
          for (var k = S1[cidx], e = S1[cidx + 1]; k < e; k++) {
            var b = S2[k];
            if (b === a) continue;
            var rx = SP[b * 3] - px, ry = SP[b * 3 + 1] - py, rz = SP[b * 3 + 2] - pz, d2 = rx * rx + ry * ry + rz * rz;
            if (d2 > crease2 * 1.2) continue;
            var c = ax0 * SN[b * 3] + ay0 * SN[b * 3 + 1] + az0 * SN[b * 3 + 2];
            if (c < 0.95 && d2 < crease2) feat[a] = 1;
            if (feat[a] && (contact[a] || !canContact)) { done = true; break; }
            if (c >= -0.9) continue;
            if (SO[b] === sa || !canContact) continue;
            var hh = ax0 * rx + ay0 * ry + az0 * rz;
            if (Math.abs(hh) >= cEps || d2 - hh * hh >= lat2) continue;
            var up = ay0 < -cosUp || SN[b * 3 + 1] < -cosUp, side = Math.abs(ay0) < cosOut && Math.abs(SN[b * 3 + 1]) < cosOut;
            if (up || side) { contact[a] = 1; cMask[a] = seamNoise(px, py, pz); }
          }
        }
        if (done) break;
      }
    }

    var nFeat = 0, nContact = 0, fx = [], fy = [], fz = [];
    for (var f2 = 0; f2 < n; f2++) {
      if (contact[f2]) nContact++;
      if (!feat[f2]) continue;
      nFeat++; fx.push(SP[f2 * 3]); fy.push(SP[f2 * 3 + 1]); fz.push(SP[f2 * 3 + 2]);
    }

    var FS = csrGrid(fx, fy, fz, nFeat, R);
    return { t0: t0, R: R, s: s, n: n, SP: SP, SN: SN, SW: SW, SO: SO, contact: contact, cMask: cMask, SG: SG, FS: FS, G: R, room: Math.max(0, room | 0),
      report: { radius: R, spacing: +s.toFixed(5), samples: n, contactSamples: nContact, featureSamples: nFeat, parts: targets, trisAdded: 0, capped: false, ms: Date.now() - t0, version: WEAR.version } };
  }

  function wearAt(W, x, y, z, nx, ny, nz, self) {
    var R = W.R, conv = 0, cav = 0, tot = 0, SP = W.SP, SN = W.SN, SW = W.SW, SO = W.SO, CT = W.contact, CM = W.cMask, R2 = R * R;
    var ln = Math.hypot(nx, ny, nz) || 1; nx /= ln; ny /= ln; nz /= ln;
    eachNear(W.SG, x, y, z, function (j) {
      var rx = SP[j * 3] - x, ry = SP[j * 3 + 1] - y, rz = SP[j * 3 + 2] - z, d2 = rx * rx + ry * ry + rz * rz;
      if (d2 > R2) return false;
      var d = Math.sqrt(d2);
      if (d < 1e-9) { if (SO[j] === self) tot += SW[j]; return false; }
      var w = (1 - d / R) * (1 - d / R) * SW[j], h = (nx * rx + ny * ry + nz * rz) / d;
      if (CT[j]) { var rc = R * WEAR.contactR; if (d < rc) { var wc = (1 - d / rc) * (1 - d / rc) * SW[j]; cav += wc * CM[j] / (WEAR.contactR * WEAR.contactR); tot += w; } return false; }
      var mn = SN[j * 3] * nx + SN[j * 3 + 1] * ny + SN[j * 3 + 2] * nz;
      if (SO[j] === self) {
        if (mn < -0.85) return false;
        tot += w; if (h < 0) conv -= w * h; else cav += w * h;
        return false;
      }
      if (-(SN[j * 3] * rx + SN[j * 3 + 1] * ry + SN[j * 3 + 2] * rz) < -1e-6 * d || h < -0.05) return false;
      tot += w; if (h > 0) cav += w * h;
      return false;
    });
    if (!(tot > 0)) return [0, 0];
    return [Math.min(1, conv / tot * Math.PI), Math.min(1, cav / tot * Math.PI)];
  }

  function wearApply(THREE, g, self, W) {
    var Kk = K(), pos = g.getAttribute('position'), nor = g.getAttribute('normal'), uvA = g.getAttribute('uv'), hasUv = !!(uvA && g.userData && g.userData.jzMetricUv);
    var cnt = pos.count - pos.count % 3, dims = hasUv ? 5 : 3, X = [], T = [], CA = [], vmap = new Map(), Q = 1e5;
    for (var i = 0; i < cnt; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), key = Math.round(x * Q) + ',' + Math.round(y * Q) + ',' + Math.round(z * Q), id = vmap.get(key);
      if (id === undefined) { id = X.length / 3; X.push(x, y, z); vmap.set(key, id); }
      T.push(id); CA.push(nor.getX(i), nor.getY(i), nor.getZ(i)); if (hasUv) CA.push(uvA.getX(i), uvA.getY(i));
    }
    var before = T.length / 3, R = W.R, band2 = R * R, FS = W.FS;
    if (Kk && typeof Kk.meshRefine === 'function' && W.room > 0) {

      var nearCache = new Uint8Array(Math.max(16, X.length / 3 + 1024));
      var nearV = function (v) {
        var c0 = nearCache[v];
        if (c0) return c0 === 2;
        var r0 = eachNear(FS, X[v * 3], X[v * 3 + 1], X[v * 3 + 2], function (q) {
          var qx = FS.xs[q] - X[v * 3], qy = FS.ys[q] - X[v * 3 + 1], qz = FS.zs[q] - X[v * 3 + 2];
          return qx * qx + qy * qy + qz * qz < band2;
        });
        nearCache[v] = r0 ? 2 : 1;
        return r0;
      };
      var pred = function (a, b) {
        var ax = X[a * 3], ay = X[a * 3 + 1], az = X[a * 3 + 2], bx = X[b * 3], by = X[b * 3 + 1], bz = X[b * 3 + 2];
        var dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dy * dy + dz * dz;
        function hit(q) {
          var qx = FS.xs[q] - ax, qy = FS.ys[q] - ay, qz = FS.zs[q] - az, t = L2 > 0 ? Math.max(0, Math.min(1, (qx * dx + qy * dy + qz * dz) / L2)) : 0;
          var ex = qx - dx * t, ey = qy - dy * t, ez = qz - dz * t;
          return ex * ex + ey * ey + ez * ez < band2;
        }

        if (nearV(a) || nearV(b)) return true;
        return eachNear(FS, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, hit);
      };

      var step0 = R * WEAR.stepRatio * (W.refineScale || 1);
      var rf = Kk.meshRefine(X, T, CA, dims, pred, step0, before + W.room, WEAR.rounds);
      T = rf.T; CA = rf.CA;
      if (rf.capped) W.report.capped = true;
      var added = T.length / 3 - before;
      W.room -= added; W.report.trisAdded += added;
    } else if (!(W.room > 0)) W.report.capped = true;
    var nOut = T.length, P = new Float32Array(nOut * 3), N = new Float32Array(nOut * 3), U = hasUv ? new Float32Array(nOut * 2) : null, WA = new Float32Array(nOut * 3), memo = new Map();

    var FSx = FS.start;
    var Fnx=FS.nx,Fny=FS.ny,Fnz=FS.nz,FG=FS.G,Fk=1/FG,Flo0=FS.lo0,Flo1=FS.lo1,Flo2=FS.lo2;
    function anyNear(x, y, z) {
      var cx = Math.floor((x - Flo0) * Fk), cy = Math.floor((y - Flo1) * Fk), cz = Math.floor((z - Flo2) * Fk);
      var x0 = cx > 0 ? cx - 1 : 0, x1 = cx + 1 < Fnx ? cx + 1 : Fnx - 1, y0 = cy > 0 ? cy - 1 : 0, y1 = cy + 1 < Fny ? cy + 1 : Fny - 1, z0 = cz > 0 ? cz - 1 : 0, z1 = cz + 1 < Fnz ? cz + 1 : Fnz - 1;
      for (var iz = z0; iz <= z1; iz++) for (var iy = y0; iy <= y1; iy++) {
        var base = Fnx * (iy + Fny * iz);
        for (var ix = x0; ix <= x1; ix++) if (FS.sparse ? FS.map.has(base + ix) : FSx[base + ix + 1] > FSx[base + ix]) return true;
      }
      return false;
    }
    for (var o = 0; o < nOut; o++) {
      var v = T[o], c = o * dims, px = X[v * 3], py = X[v * 3 + 1], pz = X[v * 3 + 2];
      P[o * 3] = px; P[o * 3 + 1] = py; P[o * 3 + 2] = pz;
      N[o * 3] = CA[c]; N[o * 3 + 1] = CA[c + 1]; N[o * 3 + 2] = CA[c + 2];
      if (U) { U[o * 2] = CA[c + 3]; U[o * 2 + 1] = CA[c + 4]; }
      var mk = v + '|' + Math.round(CA[c] * 100) + ',' + Math.round(CA[c + 1] * 100) + ',' + Math.round(CA[c + 2] * 100), wv = memo.get(mk);
      if (!wv) {

        wv = anyNear(px, py, pz) ? wearAt(W, px, py, pz, CA[c], CA[c + 1], CA[c + 2], self) : [0, 0];
        memo.set(mk, wv);
      }
      WA[o * 3] = wv[0]; WA[o * 3 + 1] = wv[1]; WA[o * 3 + 2] = 1;
    }
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(P, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    if (U) { out.setAttribute('uv', new THREE.BufferAttribute(U, 2)); out.userData.jzMetricUv = true; }
    out.setAttribute('jzWear', new THREE.BufferAttribute(WA, 3));
    return out;
  }


  var VARY_VERSION = 1;
  function varyOf(materials, token) {
    var def = textureDefOf(materials, token);
    if (!def || !isObj(def.vary)) return null;
    var v = def.vary, o = { offset: isFiniteNum(v.offset) ? v.offset : 0, rotate: isFiniteNum(v.rotate) ? v.rotate : 0, tint: isFiniteNum(v.tint) ? v.tint : 0, seed: isIntNum(v.seed) ? v.seed : 0, repeat: texRepeatOf(def.repeat) };
    return (o.offset > 0 || o.rotate > 0 || o.tint > 0) ? o : null;
  }
  function applyVary(THREE, g, V) {
    if (!(g.getAttribute('uv') && g.userData && g.userData.jzMetricUv)) { boxProjectUv(THREE, g); g.userData = g.userData || {}; g.userData.jzMetricUv = true; }
    g.computeBoundingBox();
    var bb = g.boundingBox, cx = Math.round((bb.min.x + bb.max.x) * 500), cy = Math.round((bb.min.y + bb.max.y) * 500), cz = Math.round((bb.min.z + bb.max.z) * 500);
    var rnd = rngFor('vary:' + V.seed + ':' + cx + ',' + cy + ',' + cz), r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(), r5 = rnd();
    var uv = g.getAttribute('uv'), n = uv.count, a = uv.array, mu = 0, mv = 0, i;
    for (i = 0; i < n; i++) { mu += a[i * 2]; mv += a[i * 2 + 1]; }
    mu /= Math.max(1, n); mv /= Math.max(1, n);
    var th = (r3 * 2 - 1) * V.rotate * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
    var du = r1 * V.offset / V.repeat[0], dv = r2 * V.offset / V.repeat[1];
    for (i = 0; i < n; i++) { var u = a[i * 2] - mu, w = a[i * 2 + 1] - mv; a[i * 2] = mu + u * cs - w * sn + du; a[i * 2 + 1] = mv + u * sn + w * cs + dv; }
    uv.needsUpdate = true;
    if (V.tint > 0) {
      var L = 1 + V.tint * (r4 * 2 - 1), wm = V.tint * 0.3 * (r5 * 2 - 1), col = new Float32Array(g.getAttribute('position').count * 3);
      for (i = 0; i < col.length; i += 3) { col[i] = L * (1 + wm); col[i + 1] = L; col[i + 2] = L * (1 - wm); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    g.userData.jzVary = VARY_VERSION;
    return g;
  }

  function applyNoise(THREE, part, node, recipe, path) {
    var G = GEOM();
    if (!G || (typeof G.ImprovedNoise !== 'function' && typeof G.SimplexNoise !== 'function')) {
      return { error: 'lib-unavailable', message: 'noise 节点要 a geometry library with ImprovedNoise or SimplexNoise' };
    }
    var useImproved = typeof G.ImprovedNoise === 'function';
    var noise = useImproved ? new G.ImprovedNoise() : new G.SimplexNoise();
    function sample(x, y, z) {
      if (useImproved) return noise.noise(x, y, z);
      if (typeof noise.noise3d === 'function') return noise.noise3d(x, y, z);
      return noise.noise3D(x, y, z);
    }
    var amp = node.amplitude === undefined ? 0.08 : node.amplitude;
    var freq = node.frequency === undefined ? 1.5 : node.frequency;
    var octaves = node.octaves === undefined ? 2 : node.octaves;
    var seed = nodeSeed(recipe, node, path) % 100000;
    var g = normalized(THREE, part.geometry);
    var pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var n = 0, f = freq, a = 1, norm = 0;
      for (var o = 0; o < octaves; o++) {
        n += (a * sample(x * f + seed * 0.013, y * f + seed * 0.017, z * f + seed * 0.019));
        norm += a; f *= 2; a *= 0.5;
      }
      n = norm ? n / norm : 0;
      var d = amp * n;
      pos.setXYZ(i, x + nor.getX(i) * d, y + nor.getY(i) * d, z + nor.getZ(i) * d);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return { geometry: g };
  }



  function materialLightNodes(THREE, recipe, token, g) {
    var Mt = MAT(), d = null;
    try { d = Mt && typeof Mt.resolve === 'function' ? Mt.resolve(token, recipe && recipe.materials) : null; } catch (e) { d = null; }
    var lt = d && isObj(d.light) ? d.light : null;
    if (!lt) return [];
    var KL = K(), RL = (KL && KL.RECIPE_LIGHT) || { defIntensity: 1.2, defRange: 4, defColor: '#ffd395' };
    var c = new THREE.Vector3();
    try { g.computeBoundingBox(); if (g.boundingBox && !g.boundingBox.isEmpty()) g.boundingBox.getCenter(c); } catch (eB) { }
    return [{ kind: 'light', id: 'light', params: { color: str(lt.color) || str(d.emissive) || RL.defColor, intensity: isFiniteNum(lt.intensity) ? lt.intensity : RL.defIntensity,
      range: isFiniteNum(lt.range) ? lt.range : RL.defRange, at: [+c.x.toFixed(4), +c.y.toFixed(4), +c.z.toFixed(4)], source: 'material:' + token } }];
  }
  function movedNodes(THREE, nodes, matrix) {
    return (nodes || []).map(function (n) {
      if (!n || n.kind !== 'light' || !isObj(n.params) || !Array.isArray(n.params.at)) return n;
      var v = new THREE.Vector3(n.params.at[0], n.params.at[1], n.params.at[2]).applyMatrix4(matrix);
      var p2 = clone(n.params); p2.at = [+v.x.toFixed(4), +v.y.toFixed(4), +v.z.toFixed(4)];
      return { kind: n.kind, id: n.id, params: p2 };
    });
  }

  var ATTR_CUR = null;
  function walkNode(THREE, recipe, node, path, opts, ctx) {
    var prev = ATTR_CUR;
    var Kk = K();
    if (node && isObj(node.attrs)) ATTR_CUR = Kk && typeof Kk.mergeAttrs === 'function' ? Kk.mergeAttrs(prev, node.attrs) : Object.assign({}, prev || {}, node.attrs);
    var r;
    try { r = walkNodeInner(THREE, recipe, node, path, opts, ctx); }
    finally { var eff = ATTR_CUR; ATTR_CUR = prev; }
    if (r && Array.isArray(r.parts)) r.parts.forEach(function (pt) { if (pt && pt.attrs === undefined) pt.attrs = eff ? clone(eff) : null; });
    return r;
  }
  function walkNodeInner(THREE, recipe, node, path, opts, ctx) {
    var type = node.type;
    var Kk = K(), Mt = MAT();

    if (type === 'mesh') {
      var mp = leafParams('mesh', node.parameters);
      var mg = meshGeometryOf(mp.hash, mp.lod, THREE, opts, path);
      if (mg.error) return { error: mg.error, path: path + '.parameters.hash', message: mg.message };
      if (ctx) {
        ctx.meshLeaves = (ctx.meshLeaves || 0) + 1;
        ctx.meshTriangles = (ctx.meshTriangles || 0) + (mg.triangles || 0);
        addSource(ctx, mg.source, path);
      }
      var mgeo = mg.geometry.clone();
      if (node.transform) mgeo.applyMatrix4(matrixOf(THREE, node.transform));
      return { parts: [{ geometry: mgeo, token: str(node.material) || 'wood', role: roleOfNode(node) }] };
    }

    if (Kk && typeof Kk.primitiveOf === 'function' && Kk.primitiveOf(type)) {
      var spec = null;

      var params = leafParams(type, node.parameters);
      var g = leafGeometry(THREE, node, params);
      if (g && g.error) return g;
      var token = str(node.material) || 'wood';
      if (node.transform) g.applyMatrix4(matrixOf(THREE, node.transform));
      if (CURVED_UV[type]) metricUv(THREE, g);
      return { parts: [{ geometry: g, token: token, effects: [], role: roleOfNode(node), nodes: materialLightNodes(THREE, recipe, token, g) }] };
    }
    if (type === 'transform') {
      var inner = walkNode(THREE, recipe, node.child, path + '.child', opts, ctx);
      if (inner.error) return inner;
      var mat = matrixOf(THREE, node.transform);
      var tokenOverride = str(node.material);
      return {
        parts: inner.parts.map(function (part) {
          var c = part.geometry.clone();
          c.applyMatrix4(mat);
          return withRole({ geometry: c, token: tokenOverride || part.token, effects: (part.effects || []).slice(), nodes: movedNodes(THREE, part.nodes, mat), attrs: part.attrs }, part.role, node);
        }),
      };
    }

    if (type === 'effect') {
      var innerFx = walkNode(THREE, recipe, node.child, path + '.child', opts, ctx);
      if (innerFx.error) return innerFx;
      var ref = isObj(node.effect) ? node.effect : {};
      var fxId = str(ref.id);
      var fxParams = isObj(ref.params) ? clone(ref.params) : {};
      return {
        parts: innerFx.parts.map(function (part) {
          var list = (part.effects || []).slice();
          list.push({ id: fxId, params: fxParams });
          return withRole({ geometry: part.geometry, token: part.token, effects: list, nodes: (part.nodes || []).slice(), attrs: part.attrs }, part.role, node);
        }),
      };
    }



    if (type === 'split') {
      var KS = K(), lay = KS && typeof KS.splitLayout === 'function' ? KS.splitLayout(node) : null;
      if (!lay || !lay.ok) return { error: 'split-layout', message: lay && lay.errors && lay.errors[0] ? lay.errors[0].message : 'split 布局算不出来' };
      var axI = lay.axis === 'x' ? 0 : lay.axis === 'y' ? 1 : 2, sparts = [];
      for (var ci = 0; ci < lay.cells.length; ci++) {
        var cell = lay.cells[ci], seg = node.parts[cell.part];
        var built = walkNode(THREE, recipe, seg.child, path + '.parts[' + cell.part + '].child', opts, ctx);
        if (built.error) return built;
        var scl = 1;
        if (seg.fit === true) {
          var bx = new THREE.Box3();
          built.parts.forEach(function (pt) { try { pt.geometry.computeBoundingBox(); if (pt.geometry.boundingBox) bx.union(pt.geometry.boundingBox); } catch (eB) { } });
          var ext = bx.isEmpty() ? 0 : (axI === 0 ? bx.max.x - bx.min.x : axI === 1 ? bx.max.y - bx.min.y : bx.max.z - bx.min.z);
          if (ext > 1e-6) scl = cell.size / ext;
        }
        var mS = new THREE.Matrix4();
        var tv = [0, 0, 0]; tv[axI] = cell.center;
        var sv = [1, 1, 1]; sv[axI] = scl;
        mS.compose(new THREE.Vector3(tv[0], tv[1], tv[2]), new THREE.Quaternion(), new THREE.Vector3(sv[0], sv[1], sv[2]));
        built.parts.forEach(function (pt) {
          var g2 = pt.geometry.clone(); g2.applyMatrix4(mS);
          sparts.push(withRole({ geometry: g2, token: str(node.material) || pt.token, effects: (pt.effects || []).slice(), nodes: movedNodes(THREE, pt.nodes, mS), attrs: pt.attrs }, pt.role, node));
        });
      }
      return { parts: sparts };
    }
    if (type === 'light') {
      var innerL = walkNode(THREE, recipe, node.child, path + '.child', opts, ctx);
      if (innerL.error) return innerL;
      var KL = K(), RL = (KL && KL.RECIPE_LIGHT) || { defIntensity: 1.2, defRange: 4, defColor: '#ffd395' };
      var lsrc = isObj(node.light) ? node.light : {};
      var lbox = new THREE.Box3(), any = false;
      innerL.parts.forEach(function (part) {
        var gg = part.geometry; if (!gg) return;
        try { gg.computeBoundingBox(); if (gg.boundingBox && !gg.boundingBox.isEmpty()) { lbox.union(gg.boundingBox); any = true; } } catch (eB) { }
      });
      var lc = any ? lbox.getCenter(new THREE.Vector3()) : new THREE.Vector3();
      var lparams = { color: str(lsrc.color) || RL.defColor, intensity: isFiniteNum(lsrc.intensity) ? lsrc.intensity : RL.defIntensity,
        range: isFiniteNum(lsrc.range) ? lsrc.range : RL.defRange, at: [+lc.x.toFixed(4), +lc.y.toFixed(4), +lc.z.toFixed(4)] };
      return {
        parts: innerL.parts.map(function (part, pi) {
          var ll = (part.nodes || []).slice();
          if (pi === 0) ll.push({ kind: 'light', id: 'light', params: lparams });
          return withRole({ geometry: part.geometry, token: part.token, effects: (part.effects || []).slice(), nodes: ll, attrs: part.attrs }, part.role, node);
        }),
      };
    }

    if (type === 'primitive') {
      var innerPr = walkNode(THREE, recipe, node.child, path + '.child', opts, ctx);
      if (innerPr.error) return innerPr;
      var pref = isObj(node.primitive) ? node.primitive : {};
      var pk = str(pref.kind), pid = str(pref.id), pparams = isObj(pref.params) ? clone(pref.params) : {};
      return {
        parts: innerPr.parts.map(function (part) {
          var plist = (part.nodes || []).slice();
          plist.push({ kind: pk, id: pid, params: pparams });
          return withRole({ geometry: part.geometry, token: part.token, effects: (part.effects || []).slice(), nodes: plist, attrs: part.attrs }, part.role, node);
        }),
      };
    }
    if (type === 'particle' || type === 'anim') {
      var innerN = walkNode(THREE, recipe, node.child, path + '.child', opts);
      if (innerN.error) return innerN;
      var nref = isObj(node[type]) ? node[type] : {};
      var nid = str(nref.id);
      var nparams = isObj(nref.params) ? clone(nref.params) : {};
      return {
        parts: innerN.parts.map(function (part) {
          var nlist = (part.nodes || []).slice();
          nlist.push({ kind: type, id: nid, params: nparams });
          return withRole({ geometry: part.geometry, token: part.token, effects: (part.effects || []).slice(), nodes: nlist, attrs: part.attrs }, part.role, node);
        }),
      };
    }
    if (type === 'merge') {
      var parts = [];
      for (var i = 0; i < node.children.length; i++) {
        var r = walkNode(THREE, recipe, node.children[i], path + '.children[' + i + ']', opts, ctx);
        if (r.error) return r;
        parts = parts.concat(r.parts);
      }

      if (node.role !== undefined) parts = parts.map(function (pt) { return withRole(pt, pt.role, node); });
      return { parts: parts };
    }
    if (type === 'array' || type === 'scatter') {
      var seed = nodeSeed(recipe, node, path);
      var rand = rngFor(seed);
      var childParts;
      var count, positions = [];
      if (type === 'array') {
        var step = Array.isArray(node.step) ? node.step : [1, 0, 0];
        if (node.rows !== undefined) {
          var rows = node.rows, cols = node.columns;
          var spacing = Array.isArray(node.spacing) ? node.spacing : [1, 1];
          count = rows * cols;
          for (var rr = 0; rr < rows; rr++) for (var cc = 0; cc < cols; cc++) positions.push([(cc - (cols - 1) / 2) * spacing[0], 0, (rr - (rows - 1) / 2) * spacing[1]]);
        } else {
          count = node.count;
          for (var n = 0; n < count; n++) positions.push([step[0] * n, step[1] * n, step[2] * n]);
        }
      } else {
        count = node.count;
        var area = Array.isArray(node.area) ? node.area : [4, 4];
        var scaleRange = Array.isArray(node.scale) ? node.scale : [1, 1];
        for (var s = 0; s < count; s++) {
          var x = (rand() - 0.5) * area[0];
          var z = (rand() - 0.5) * area[1];
          var yaw = node.rotation === true ? rand() * Math.PI * 2 : 0;
          var sc = scaleRange[0] + rand() * (scaleRange[1] - scaleRange[0]);
          positions.push([x, 0, z, yaw, sc]);
        }
      }
      var first = walkNode(THREE, recipe, node.child, path + '.child', opts, ctx);
      if (first.error) return first;
      var outParts = [];
      for (var p = 0; p < positions.length; p++) {
        var at = positions[p];
        var m = new THREE.Matrix4();
        var q = new THREE.Quaternion();
        if (type === 'scatter' && at[3]) q.setFromEuler(new THREE.Euler(0, at[3], 0));
        var scv = type === 'scatter' ? (at[4] || 1) : 1;
        m.compose(new THREE.Vector3(at[0], at[1], at[2]), q, new THREE.Vector3(scv, scv, scv));
        for (var k = 0; k < first.parts.length; k++) {
          var cg = first.parts[k].geometry.clone();
          cg.applyMatrix4(m);
          outParts.push(withRole({ geometry: cg, token: first.parts[k].token, effects: (first.parts[k].effects || []).slice(), nodes: movedNodes(THREE, first.parts[k].nodes, m), attrs: first.parts[k].attrs }, first.parts[k].role, node));
        }
      }
      return { parts: outParts };
    }
    if (type === 'noise') {
      var base = walkNode(THREE, recipe, node.child, path + '.child', opts, ctx);
      if (base.error) return base;
      var out = [];
      for (var b = 0; b < base.parts.length; b++) {
        var rn = applyNoise(THREE, base.parts[b], node, recipe, path);
        if (rn.error) return rn;
        out.push(withRole({ geometry: rn.geometry, token: base.parts[b].token, effects: (base.parts[b].effects || []).slice(), nodes: (base.parts[b].nodes || []).slice(), attrs: base.parts[b].attrs }, base.parts[b].role, node));
      }
      return { parts: out };
    }
    if (type === 'extrudeLinear') {
      var eg = chipOpGeometry(THREE, extrudeLinear(THREE, node), node, function (Kc, cp) {
        var stepsE = node.steps === undefined ? 1 : node.steps, nPr = node.profile.length, dE = node.depth === undefined ? 1 : node.depth;
        return Kc.chipMeshTriCap(Math.max(4, nPr * 2 * stepsE + nPr * 2), Kc.chipFeatureLenExtrude([node.profile], dE), cp.depth);
      });
      if (node.transform) eg.applyMatrix4(matrixOf(THREE, node.transform));
      return { parts: [{ geometry: eg, token: str(node.material) || 'wood', effects: [], role: roleOfNode(node) }] };
    }
    if (type === 'extrudeRotate' || type === 'lathe') {
      var lg = chipOpGeometry(THREE, latheOf(THREE, node), node, function (Kc, cp) {
        var lpts = node.profile || node.points || [], lsegs = node.segments === undefined ? 12 : node.segments;
        return Kc.chipMeshTriCap(2 * lsegs * Math.max(1, lpts.length - 1), Kc.chipFeatureLenLathe(lpts, isFiniteNum(node.phiLength) ? node.phiLength : Math.PI * 2), cp.depth);
      });
      if (node.transform) lg.applyMatrix4(matrixOf(THREE, node.transform));
      return { parts: [{ geometry: lg, token: str(node.material) || 'wood', effects: [], role: roleOfNode(node) }] };
    }

    if (Kk && Array.isArray(Kk.RESERVED_OPS) && Kk.RESERVED_OPS.indexOf(type) >= 0) {
      if (!opsCan(type)) {
        var uv = Kk.unavailable(type, path);
        return { error: 'op-unavailable', path: path, message: (uv && uv.errors && uv.errors[0] && uv.errors[0].message) || ('节点 `' + type + '` 需要 geometry extension 的几何库') };
      }
      var opsRes;
      try {
        opsRes = OPS().apply(type, node, {
          THREE: THREE, recipe: recipe, path: path,
          buildChild: function (child, childPath) { return walkNode(THREE, recipe, child, childPath, opts, ctx); },
        });
      } catch (e) {
        return { error: 'op-failed', path: path, message: '节点 `' + type + '` 执行出错：' + String((e && e.message) || e) };
      }
      if (!opsRes) return { error: 'op-failed', path: path, message: '节点 `' + type + '` 没有返回结果' };
      if (opsRes.error) return { error: opsRes.code || opsRes.error, path: opsRes.path || path, message: opsRes.message || opsRes.error };
      return opsRes;
    }
    return { error: 'unknown-node-type', message: '解释器不认节点 ' + type };
  }


  var PARAM_DEFAULTS = {
    BoxGeometry: { width: 1, height: 1, depth: 1, widthSegments: 1, heightSegments: 1, depthSegments: 1 },
    SphereGeometry: { radius: 1, widthSegments: 24, heightSegments: 16, phiStart: 0, phiLength: Math.PI * 2, thetaStart: 0, thetaLength: Math.PI },
    CylinderGeometry: { radiusTop: 1, radiusBottom: 1, height: 2, radialSegments: 16, heightSegments: 1, openEnded: false, thetaStart: 0, thetaLength: Math.PI * 2 },
    ConeGeometry: { radius: 1, height: 2, radialSegments: 16, heightSegments: 1, openEnded: false, thetaStart: 0, thetaLength: Math.PI * 2 },
    PlaneGeometry: { width: 1, height: 1, widthSegments: 1, heightSegments: 1 },
    CircleGeometry: { radius: 1, segments: 24, thetaStart: 0, thetaLength: Math.PI * 2 },
    RingGeometry: { innerRadius: 0.4, outerRadius: 1, thetaSegments: 24, phiSegments: 1, thetaStart: 0, thetaLength: Math.PI * 2 },
    TorusGeometry: { radius: 1, tube: 0.35, radialSegments: 12, tubularSegments: 48, arc: Math.PI * 2 },
    TorusKnotGeometry: { radius: 1, tube: 0.35, tubularSegments: 64, radialSegments: 8, p: 2, q: 3 },
    CapsuleGeometry: { radius: 0.5, length: 1, capSegments: 8, radialSegments: 12 },
    IcosahedronGeometry: { radius: 1, detail: 0 },
    OctahedronGeometry: { radius: 1, detail: 0 },
    DodecahedronGeometry: { radius: 1, detail: 0 },
    TetrahedronGeometry: { radius: 1, detail: 0 },
    LatheGeometry: { points: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]], segments: 12, phiStart: 0, phiLength: Math.PI * 2 },
    RoundedBoxGeometry: { width: 1, height: 1, depth: 1, segments: 2, radius: 0.1 },
    mesh: { hash: '', lod: 0 },
  };
  function leafParams(type, given) {
    var Kk = K();
    if (Kk && typeof Kk.leafDefaults === 'function') return Kk.leafDefaults(type, given);
    var out = clone(PARAM_DEFAULTS[type] || {});
    if (isObj(given)) Object.keys(given).forEach(function (k) { if (out[k] !== undefined) out[k] = given[k]; });
    return out;
  }
  function floatsOf(text) {
    var bytes = b64decode(text);
    var copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    return new Float32Array(copy.buffer);
  }


  var TEX_CACHE = Object.create(null);
  var TEX_CACHE_ORDER = [];

  var TEX_CACHE_MAX = 1024;
  function texLimits() {
    var Kk = K();
    return (Kk && Kk.TEXTURE_LIMITS) || { perRecipe: 8, size: 512, defaultSize: 256, pixels: 1572864, repeat: 64, repeatMin: 0.01, assetDim: 1024, assetBytes: 4194304 };
  }
  function inWorkerScope() { return typeof root.importScripts === 'function' && typeof root.document === 'undefined'; }
  function texturesWanted(opts) { return !(opts && opts.textures === false) && !inWorkerScope(); }
  function textureDefOf(materials, token) {
    var Mt = MAT();
    var d = Mt && typeof Mt.resolve === 'function' ? Mt.resolve(token, materials) : null;
    if (!d || !isObj(d.texture)) return null;
    if (d.texture.bundled !== undefined) return null;
    return d.texture;
  }
  function texRepeatOf(v) {
    var L = texLimits(), r = [1, 1];
    if (isFiniteNum(v)) r = [v, v];
    else if (Array.isArray(v) && v.length === 2 && isFiniteNum(v[0]) && isFiniteNum(v[1])) r = [v[0], v[1]];
    return r.map(function (x) { return Math.min(L.repeat, Math.max(L.repeatMin, x)); });
  }
  function texCachePut(key, tex) {
    if (own(TEX_CACHE, key)) return;
    TEX_CACHE[key] = tex;
    TEX_CACHE_ORDER.push(key);
    while (TEX_CACHE_ORDER.length > TEX_CACHE_MAX) {
      var old = TEX_CACHE_ORDER.shift(), t = TEX_CACHE[old];
      delete TEX_CACHE[old];

      void t;
    }
  }

  function texRotOf(def) { var r = def && isFiniteNum(def.rotate) ? def.rotate : 0; return Math.max(-360, Math.min(360, r)); }
  function applyTexRot(tex, rot) {
    if (!rot) return;
    if (tex.center && typeof tex.center.set === 'function') tex.center.set(0.5, 0.5);
    tex.rotation = rot * Math.PI / 180;
  }
  function configureTexture(THREE, tex, repeat) {
    if (THREE.RepeatWrapping !== undefined) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; }
    if (tex.repeat && typeof tex.repeat.set === 'function') tex.repeat.set(repeat[0], repeat[1]);
    if (THREE.SRGBColorSpace !== undefined) tex.colorSpace = THREE.SRGBColorSpace;
    if (THREE.LinearFilter !== undefined) tex.magFilter = THREE.LinearFilter;
    if (THREE.LinearMipmapLinearFilter !== undefined) tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
  }

  function boxProjectUv(THREE, geom) {
    var pos = geom.getAttribute('position');
    if (!pos) return false;
    var n = pos.count, uv = new Float32Array(n * 2), p = pos.array;
    function put(i, axis) {
      var x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      if (axis === 0) { uv[i * 2] = z; uv[i * 2 + 1] = y; }
      else if (axis === 1) { uv[i * 2] = x; uv[i * 2 + 1] = z; }
      else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
    }
    function axisOf(nx, ny, nz) {
      var ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      return (ay >= ax && ay >= az) ? 1 : (ax >= az ? 0 : 2);
    }
    if (!geom.index && n % 3 === 0) {
      for (var t = 0; t < n; t += 3) {
        var ax = p[t * 3], ay = p[t * 3 + 1], az = p[t * 3 + 2];
        var e1x = p[t * 3 + 3] - ax, e1y = p[t * 3 + 4] - ay, e1z = p[t * 3 + 5] - az;
        var e2x = p[t * 3 + 6] - ax, e2y = p[t * 3 + 7] - ay, e2z = p[t * 3 + 8] - az;
        var axis = axisOf(e1y * e2z - e1z * e2y, e1z * e2x - e1x * e2z, e1x * e2y - e1y * e2x);
        put(t, axis); put(t + 1, axis); put(t + 2, axis);
      }
    } else {
      var nor = geom.getAttribute('normal');
      for (var i = 0; i < n; i++) put(i, nor ? axisOf(nor.array[i * 3], nor.array[i * 3 + 1], nor.array[i * 3 + 2]) : 1);
    }
    geom.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return true;
  }

  var TEX_STORE_DB = 'qpet-recipe-tex', TEX_STORE_BYTES = 160 * 1024 * 1024;

  var TEX_STORE_CAP = TEX_STORE_BYTES;
  try { if (root.navigator && root.navigator.storage && typeof root.navigator.storage.estimate === 'function') root.navigator.storage.estimate().then(function (e) { var q = e && isFiniteNum(e.quota) ? e.quota : 0; if (q > 0) TEX_STORE_CAP = Math.max(TEX_STORE_BYTES, Math.min(1024 * 1024 * 1024, Math.floor(q * 0.05))); }, function () { }); } catch (eQ) { }
  var TEX_JOBS = { pending: 0, listeners: [], log: [] };
  var TEX_STORE = null;
  function texAbs() { try { return (root.performance.timeOrigin || 0) + root.performance.now(); } catch (e) { return Date.now(); } }
  function texNow() { try { return root.performance && root.performance.now ? root.performance.now() : Date.now(); } catch (e) { return Date.now(); } }

  function idbTextureStore() {
    if (!root.indexedDB || typeof root.indexedDB.open !== 'function') return null;
    var dbp = null;
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (res, rej) {
        var req = root.indexedDB.open(TEX_STORE_DB, 1);
        req.onupgradeneeded = function () {
          var d = req.result;
          if (!d.objectStoreNames.contains('tex')) d.createObjectStore('tex');
          if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
        };
        req.onsuccess = function () { res(req.result); };
        req.onerror = function () { rej(req.error); };
      });
      return dbp;
    }
    function tx(stores, mode, fn) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction(stores, mode), out = fn(t);
          t.oncomplete = function () { res(out && out.result !== undefined ? out.result : null); };
          t.onerror = function () { rej(t.error); };
          t.onabort = function () { rej(t.error); };
        });
      });
    }
    return {
      kind: 'indexeddb:' + TEX_STORE_DB, spec: { kind: 'idb' },
      get: function (key) { return tx(['tex'], 'readonly', function (t) { return t.objectStore('tex').get(key); }).then(function (r) { return r || null; }); },
      put: function (key, rec) {
        var bytes = ['data', 'normal', 'roughness', 'ao', 'trans'].reduce(function (n, k) { return n + (rec[k] ? rec[k].byteLength : 0); }, 0);
        return tx(['tex', 'meta'], 'readwrite', function (t) {
          t.objectStore('tex').put(rec, key);
          t.objectStore('meta').put({ at: Date.now(), bytes: bytes }, key);
        }).then(function () {

          return tx(['tex', 'meta'], 'readwrite', function (t) {
            var meta = t.objectStore('meta'), all = meta.getAll(), keys = meta.getAllKeys();
            keys.onsuccess = function () {
              all.onsuccess = function () {
                var list = (all.result || []).map(function (r, i) { return { at: (r && r.at) || 0, bytes: (r && r.bytes) || 0, key: keys.result[i] }; }).sort(function (x, y) { return x.at - y.at; });
                var total = list.reduce(function (n, x) { return n + x.bytes; }, 0);
                for (var i = 0; i < list.length && total > TEX_STORE_CAP; i++) { meta.delete(list[i].key); t.objectStore('tex').delete(list[i].key); total -= list[i].bytes; }
              };
            };
          });
        });
      },
    };
  }

  var TEX_PARTS = ['data', 'normal', 'roughness', 'ao', 'trans'];
  function textureRecordEncode(rec) {
    var parts = [], total = 0;
    TEX_PARTS.forEach(function (k) { if (rec && rec[k]) { var n = rec[k].byteLength; parts.push([k, n]); total += n; } });
    var head = JSON.stringify({ w: rec.w, h: rec.h, version: rec.version, owner: rec.owner, parts: parts });
    var hb = typeof TextEncoder === 'function' ? new TextEncoder().encode(head) : new Uint8Array(Buffer.from(head, 'utf8'));
    var out = new Uint8Array(4 + hb.length + total), off = 4 + hb.length;
    new DataView(out.buffer).setUint32(0, hb.length, true); out.set(hb, 4);
    parts.forEach(function (p) { out.set(new Uint8Array(rec[p[0]]), off); off += p[1]; });
    return out.buffer;
  }
  function textureRecordDecode(buf) {
    var u = new Uint8Array(buf); if (u.length < 4) return null;
    var hl = new DataView(u.buffer, u.byteOffset, u.byteLength).getUint32(0, true); if (4 + hl > u.length) return null;
    var hs = u.subarray(4, 4 + hl), head;
    try { head = JSON.parse(typeof TextDecoder === 'function' ? new TextDecoder().decode(hs) : Buffer.from(hs).toString('utf8')); } catch (e) { return null; }
    var rec = { w: head.w, h: head.h, version: head.version, owner: head.owner, data: null, normal: null, roughness: null, ao: null, trans: null }, off = 4 + hl;
    var hp = Array.isArray(head.parts) ? head.parts : [];
    for (var i = 0; i < hp.length; i++) {
      var p = hp[i]; if (!Array.isArray(p) || TEX_PARTS.indexOf(p[0]) < 0 || off + p[1] > u.length) return null;
      rec[p[0]] = u.slice(off, off + p[1]).buffer; off += p[1];
    }
    return off === u.length ? rec : null;
  }
  function httpTextureStore(url) {
    if (typeof root.fetch !== 'function') return null;
    function at(key) { return url + (url.indexOf('?') < 0 ? '?' : '&') + 'k=' + encodeURIComponent(key); }
    return {
      kind: 'http:' + url, spec: { kind: 'http', url: url },
      get: function (key) {
        return root.fetch(at(key)).then(function (r) { return r.ok ? r.arrayBuffer().then(textureRecordDecode) : null; }, function () { return null; });
      },
      put: function (key, rec) { return root.fetch(at(key), { method: 'PUT', body: textureRecordEncode(rec) }).then(function () { }, function () { }); },
    };
  }
  function textureStore() {
    if (TEX_STORE === null) {
      try { TEX_STORE = idbTextureStore() || false; } catch (e) { TEX_STORE = false; }
    }
    return TEX_STORE || null;
  }

  function num0(v) { return isFiniteNum(v) ? v : 0; }
  function textureStoreOpen(spec) {
    var k = spec && str(spec.kind);
    if (k === 'idb') return idbTextureStore();
    if (k === 'http' && str(spec.url)) return httpTextureStore(str(spec.url));
    return null;
  }

  function setTextureStore(adapter) { TEX_STORE = adapter === false ? false : (adapter && typeof adapter.get === 'function' && typeof adapter.put === 'function' ? adapter : null); }

  var TEX_WORKERS = [], TEX_WORKER_SEQ = 0, TEX_WORKER_WAIT = Object.create(null), TEX_Q = [], TEX_Q_SEQ = 0;
  var TEX_PIX = Object.create(null), TEX_PIX_ORDER = [], TEX_PIX_BYTES = 0, TEX_PIX_MAX_BYTES = 192 * 1024 * 1024;
  var TEX_STATS = null;
  function texStatsReset() { TEX_STATS = { requests: 0, memHits: 0, stuck: 0, requeued: 0, joined: 0, pixReuse: 0, jobs: 0, via: {}, genMs: 0, queueMaxMs: 0, timeouts: 0, syncFallbacks: 0, firstAt: 0, lastAt: 0, workers: 0, mode: '' }; }
  texStatsReset();

  function texPoolSize(opts) {
    var o = opts || {};
    if (isFiniteNum(o.textureWorkers) && o.textureWorkers >= 1) return Math.min(8, Math.floor(o.textureWorkers));
    var hc = 0;
    try { hc = root.navigator && isFiniteNum(root.navigator.hardwareConcurrency) ? root.navigator.hardwareConcurrency : 0; } catch (e) { hc = 0; }
    var n = Math.max(1, Math.min(6, Math.floor((hc || 2) / 2)));

    return n;
  }
  function texWorkerNew(opts) {
    var W = (opts && opts.textureWorkerFactory) || (typeof root.Worker === 'function' ? function () { return new root.Worker(str(opts && opts.workerUrl) || 'worker script'); } : null);
    if (!W) return null;
    var w;
    try { w = W(); } catch (e) { return null; }
    var slot = { w: w, n: 0, reg: Object.create(null), ids: Object.create(null), heard: texNow(), watch: null, dead: false };
    w.onmessage = function (ev) {
      slot.heard = texNow();
      var m = ev && ev.data; if (!m || !m.requestId || !TEX_WORKER_WAIT[m.requestId]) return;
      var cb = TEX_WORKER_WAIT[m.requestId]; delete TEX_WORKER_WAIT[m.requestId]; if (slot.ids[m.requestId]) { delete slot.ids[m.requestId]; slot.n = Math.max(0, slot.n - 1); } cb(m);
    };
    w.onerror = function (e) { texSlotKill(slot, 'worker-error', String((e && e.message) || 'worker error')); };
    w.onmessageerror = function () { texSlotKill(slot, 'worker-message-error', 'Worker 消息解码失败'); };
    return slot;
  }

  function texSlotKill(slot, code, why) {
    if (slot.dead) return; slot.dead = true;
    TEX_WORKERS = TEX_WORKERS.filter(function (x) { return x !== slot; });
    if (slot.watch) { clearTimeout(slot.watch); slot.watch = null; }
    try { if (slot.w && slot.w.terminate) slot.w.terminate(); } catch (e) { }
    var ids = Object.keys(slot.ids); slot.ids = Object.create(null); slot.n = 0;
    ids.forEach(function (k) { var cb = TEX_WORKER_WAIT[k]; delete TEX_WORKER_WAIT[k]; if (cb) cb({ ok: false, code: code, error: why || code }); });
  }

  function texSlotWatch(slot, lim) {
    if (slot.watch || slot.dead) return;
    var step = Math.min(2000, Math.max(20, lim / 4)), due = texNow() + step;
    slot.watch = setTimeout(function tick() {
      slot.watch = null;
      if (slot.dead) return;
      var now = texNow(), late = now - due;
      if (late > Math.max(250, step)) slot.heard += late;
      if (!slot.n) return;
      if (now - slot.heard > lim) { TEX_STATS.stuck++; texSlotKill(slot, 'worker-timeout', 'Worker ' + Math.round(now - slot.heard) + ' 毫秒没有回信'); return; }
      due = now + step; slot.watch = setTimeout(tick, step);
    }, step);
  }

  function texSlotCall(slot, msg, transfer, ms) {
    return new Promise(function (resolve) {
      if (slot.dead) { resolve({ ok: false, code: 'worker-unavailable' }); return; }
      var id = 't' + (++TEX_WORKER_SEQ);
      TEX_WORKER_WAIT[id] = resolve;
      if (!slot.n) slot.heard = texNow();
      slot.ids[id] = 1; slot.n++;
      texSlotWatch(slot, ms || 30000);
      try { slot.w.postMessage(Object.assign({ requestId: id }, msg), transfer || []); }
      catch (e) { delete TEX_WORKER_WAIT[id]; delete slot.ids[id]; slot.n = Math.max(0, slot.n - 1); resolve({ ok: false, code: 'worker-post-failed' }); }
    });
  }

  function texSlotEnsure(slot, id, opts) {
    var Kk = K(), e = Kk && typeof Kk.textureWorkerEntry === 'function' ? Kk.textureWorkerEntry(id) : null;
    if (!e) return Promise.resolve({ ok: false, code: 'unknown-texture' });
    if (e.worker === 'builtin') return Promise.resolve({ ok: true });
    if (e.worker !== 'source' || !e.source) return Promise.resolve({ ok: false, code: 'generator-main-only', why: '插件生成器没声明 worker:true（generate 可能引用了外层变量），在主线程画' });
    var tag = e.id + '#' + e.fingerprint;
    if (slot.reg[tag]) return slot.reg[tag];
    var Blob = root.Blob, URLx = root.URL;
    if (typeof Blob !== 'function' || !URLx || typeof URLx.createObjectURL !== 'function') return Promise.resolve({ ok: false, code: 'blob-unavailable' });
    var code = 'self.DataEngineRecipeKernel.registerTexture({id:' + JSON.stringify(e.id) + ',version:' + JSON.stringify(e.version) + ',desc:' + JSON.stringify(e.desc || '')
      + ',params:' + JSON.stringify(e.params) + ',generate:(' + e.source + ')},' + JSON.stringify(e.owner) + ');';
    var url = URLx.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    slot.reg[tag] = texSlotCall(slot, { type: 'texture-register', id: e.id, fingerprint: e.fingerprint, url: url }, null, texTimeoutMs(opts)).then(function (m) {
      try { URLx.revokeObjectURL(url); } catch (eR) { }
      if (!m || !m.ok) delete slot.reg[tag];
      return m || { ok: false, code: 'worker-register-failed' };
    });
    return slot.reg[tag];
  }

  function texTimeoutMs(opts) { var v = opts && opts.textureWorkerTimeoutMs; return isFiniteNum(v) && v > 0 ? v : 30000; }

  var TEX_Q_FLUSH = null;
  function texQPush(task) {
    task.seq = ++TEX_Q_SEQ; TEX_Q.push(task);
    if (!TEX_Q_FLUSH) { TEX_Q_FLUSH = true; Promise.resolve().then(texQPump); }
  }
  function texQPump() {
    TEX_Q_FLUSH = null;
    if (!TEX_Q.length) return;
    var list = TEX_Q; TEX_Q = [];
    list.sort(function (a, b) { return a.prio - b.prio || a.seq - b.seq; });
    list.forEach(function (t) {
      var size = texPoolSize(t.opts), best = null;
      var load = function (s) { return s.n + (s.pend || 0); };
      TEX_WORKERS.forEach(function (s) { if (!best || load(s) < load(best)) best = s; });
      if ((!best || load(best) > 0) && TEX_WORKERS.length < size) {
        var s2 = texWorkerNew(t.opts);
        if (s2) { TEX_WORKERS.push(s2); TEX_STATS.workers = Math.max(TEX_STATS.workers, TEX_WORKERS.length); best = s2; }
      }
      if (best) best.pend = (best.pend || 0) + 1;
      t.run(best || null);
    });
  }

  function texAsyncWanted(opts) {
    var o = opts || {};
    if (o.textureAsync === false) return false;
    if (o.textureAsync === 'force') return true;
    if (inWorkerScope() || typeof root.document === 'undefined') return false;
    return typeof root.Worker === 'function';
  }
  function texReady(info) {
    TEX_JOBS.log.push(info); if (TEX_JOBS.log.length > 64) TEX_JOBS.log.shift();
    TEX_JOBS.pending = Math.max(0, TEX_JOBS.pending - 1);
    var S = TEX_STATS; S.lastAt = texAbs();
    S.via[info.via] = (S.via[info.via] || 0) + 1;
    if (isFiniteNum(info.genMs)) S.genMs += info.genMs;
    if (isFiniteNum(info.queueMs)) S.queueMaxMs = Math.max(S.queueMaxMs, info.queueMs);
    if (/worker-timeout/.test(str(info.why))) S.timeouts++;
    if (info.via === 'main' && info.why && info.why !== 'generator-main-only') S.syncFallbacks++;
    TEX_JOBS.listeners.slice().forEach(function (fn) { try { fn(info); } catch (e) { } });
  }
  function onTextureReady(fn) {
    if (typeof fn !== 'function') return function () { };
    TEX_JOBS.listeners.push(fn);
    return function () { TEX_JOBS.listeners = TEX_JOBS.listeners.filter(function (x) { return x !== fn; }); };
  }
  function texturePending() { return TEX_JOBS.pending; }
  function textureJobs() { return TEX_JOBS.log.slice(); }

  function textureStats() {
    var S = TEX_STATS, o = {};
    Object.keys(S).forEach(function (k) { o[k] = k === 'via' ? Object.assign({}, S.via) : S[k]; });
    o.genMs = Math.round(S.genMs); o.queueMaxMs = Math.round(S.queueMaxMs);
    o.wallMs = S.firstAt && S.lastAt ? Math.round(S.lastAt - S.firstAt) : 0;
    o.dedupe = S.requests ? +((S.joined + S.pixReuse) / S.requests).toFixed(4) : 0;
    o.pending = TEX_JOBS.pending; o.queued = TEX_Q.length; o.pool = TEX_WORKERS.length; o.poolMax = texPoolSize(null);
    o.mode = 'pool';
    return o;
  }

  function texPixPut(key, rec) {
    if (own(TEX_PIX, key)) { TEX_PIX[key] = rec; return; }
    TEX_PIX[key] = rec; TEX_PIX_ORDER.push(key);
  }
  function texPixDone(key, g) {
    var rec = TEX_PIX[key]; if (!rec) return;
    if (!(g && g.ok !== false && g.data)) { delete TEX_PIX[key]; TEX_PIX_ORDER = TEX_PIX_ORDER.filter(function (k) { return k !== key; }); return; }
    rec.state = 'ready'; rec.g = g; rec.packs = [];
    rec.bytes = ['data', 'normal', 'roughness', 'ao', 'trans'].reduce(function (n, k) { return n + (g[k] ? g[k].byteLength : 0); }, 0);
    TEX_PIX_BYTES += rec.bytes;
    while (TEX_PIX_BYTES > TEX_PIX_MAX_BYTES && TEX_PIX_ORDER.length) {
      var old = TEX_PIX_ORDER.shift(), r = TEX_PIX[old];
      if (r && r.state !== 'ready') { TEX_PIX_ORDER.push(old); if (TEX_PIX_ORDER.every(function (k) { return TEX_PIX[k] && TEX_PIX[k].state !== 'ready'; })) break; continue; }
      if (r) TEX_PIX_BYTES -= r.bytes || 0;
      delete TEX_PIX[old];
    }
  }

  function texFill(pack, g) {
    function put(tex, buf) { if (!tex || !buf) return; var arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf); tex.image.data = arr; tex.needsUpdate = true; }
    put(pack.map, g.data); put(pack.normalMap, g.normal); put(pack.roughnessMap, g.roughness); put(pack.aoMap, g.ao); put(pack.transMap, g.trans);
    pack.state = 'ready';
  }
  function texRecordOf(g) {

    function cp(a) { return a ? a.slice().buffer : null; }
    return { w: g.width, h: g.height, version: g.version, owner: g.owner, data: cp(g.data), normal: cp(g.normal), roughness: cp(g.roughness), ao: cp(g.ao), trans: cp(g.trans) };
  }
  function texFromRecord(r) { function u(b) { return b ? new Uint8Array(b) : null; } return { width: r.w, height: r.h, version: r.version, owner: r.owner, data: u(r.data), normal: u(r.normal), roughness: u(r.roughness), ao: u(r.ao), trans: u(r.trans) }; }

  function texJob(key, ref, genOpts, pack, opts, size) {
    TEX_JOBS.pending++; TEX_STATS.jobs++;
    if (!TEX_STATS.firstAt) TEX_STATS.firstAt = texAbs();
    var pix = { state: 'pending', packs: [pack], g: null };
    texPixPut(key, pix);
    var t0 = texNow(), store = textureStore(), info = { key: key, id: str(ref.id), size: ref.size, via: '', why: '', ms: 0 };
    var prio = isFiniteNum(opts && opts.texturePriority) ? opts.texturePriority : 0, retried = false;
    function done(g, via, why, extra) {
      var tf = texNow(), ok = g && g.ok !== false && g.data;
      pix.packs.forEach(function (p) { if (ok) texFill(p, g); else p.state = 'failed'; });
      if (!ok) info.error = (g && (g.error || g.code)) || 'unknown';
      texPixDone(key, ok ? g : null);
      info.fillMs = +(texNow() - tf).toFixed(2);
      info.via = via; info.why = why || ''; info.ms = +(texNow() - t0).toFixed(2);
      if (extra) Object.keys(extra).forEach(function (k) { info[k] = extra[k]; });
      texReady(info);
    }
    function sync(why) {
      var ts = texNow(), Kk = K(), g = Kk.generateTexture(ref, genOpts);
      if (g.ok && store) { try { store.put(key, texRecordOf(g)).catch(function () { }); } catch (e) { } }
      done(g, 'main', why, { genMs: +(texNow() - ts).toFixed(2) });
    }
    function onSlot(slot, postAbs) {
      if (!slot && inWorkerStore) {
        inWorkerStore = false;
        store.get(key).then(function (rec) { if (rec && rec.data && rec.w === size) done(texFromRecord(rec), 'store', 'store-hit', { store: store.kind }); else sync('worker-unavailable'); }, function () { sync('worker-unavailable'); });
        return null;
      }
      if (!slot) { sync('worker-unavailable'); return null; }
      return texSlotEnsure(slot, ref.id, opts).then(function (reg) {
        if (slot.pend) slot.pend--;
        if (!reg.ok) { sync(reg.code || 'worker-register-failed'); return; }
        var tw = texNow(), sentAbs = texAbs();
        var msgT = { type: 'texture', ref: ref, options: genOpts };
        if (inWorkerStore) { msgT.store = store.spec; msgT.key = key; msgT.size = size; }
        return texSlotCall(slot, msgT, null, texTimeoutMs(opts)).then(function (m) {
          var rt = +(texNow() - tw).toFixed(2), recvAbs = texAbs();

          if ((!m || !m.ok) && !retried && /^worker-(timeout|error)$/.test(str(m && m.code))) { retried = true; TEX_STATS.requeued++; texQPush({ prio: prio, opts: opts, run: function (s2) { return onSlot(s2, postAbs); } }); return; }
          if (!m || !m.ok) { sync('worker-' + ((m && m.code) || 'failed')); return; }
          var g = { ok: true, width: m.width, height: m.height, version: m.version, owner: m.owner, data: m.data && new Uint8Array(m.data), normal: m.normal && new Uint8Array(m.normal), roughness: m.roughness && new Uint8Array(m.roughness), ao: m.ao && new Uint8Array(m.ao), trans: m.trans && new Uint8Array(m.trans) };
          if (m.via === 'store') { done(g, 'store', 'store-hit', { store: (store && store.kind) || 'custom', inWorker: true, storeMs: m.storeMs, genMs: num0(m.genMs) }); return; }
          if (store && (!inWorkerStore || m.storeSkipped)) { try { store.put(key, texRecordOf(g)).catch(function () { }); } catch (e) { } }

          done(g, 'worker', 'worker', { genMs: m.genMs, roundTripMs: rt, queueMs: m.startAbs ? +(m.startAbs - postAbs).toFixed(2) : null, sentWaitMs: +(sentAbs - postAbs).toFixed(2), transferMs: m.endAbs ? +(recvAbs - m.endAbs).toFixed(2) : null, storeMs: info.storeMs });
        });
      });
    }
    function viaWorker() {
      var postAbs = texAbs();
      texQPush({ prio: prio, opts: opts, run: function (slot) { return onSlot(slot, postAbs); } });
      return null;
    }

    var inWorkerStore = !!(store && store.spec) && texAsyncWanted(opts) && !(opts && opts.textureStoreInWorker === false);
    if (inWorkerStore) { viaWorker(); return; }
    var tsg = texNow();
    var first = store ? store.get(key).then(function (r) { info.storeMs = +(texNow() - tsg).toFixed(2); return r; }, function () { info.storeMs = +(texNow() - tsg).toFixed(2); return null; }) : Promise.resolve(null);
    first.then(function (rec) {
      if (rec && rec.data && rec.w === size) { done(texFromRecord(rec), 'store', 'store-hit', { store: store.kind || 'custom' }); return; }
      return viaWorker();
    }).catch(function (e) { if (pix.state !== 'ready' && pack.state !== 'ready') sync('job-error:' + String((e && e.message) || e)); });
  }
  function generatedTexture(THREE, def, baseColor, seed, state, opts) {
    var Kk = K(), L = texLimits();
    if (!Kk || typeof Kk.generateTexture !== 'function') return { ok: false, code: 'texture-kernel-unavailable', why: 'recipe-kernel.js 没有贴图生成口，这块回退纯色' };
    if (typeof THREE.DataTexture !== 'function') return { ok: false, code: 'texture-three-unavailable', why: '这套环境没有 THREE.DataTexture，这块回退纯色' };
    var size = def.size === undefined ? L.defaultSize : def.size;
    var wantNormal = Kk.texChannelOn ? Kk.texChannelOn(def.normal !== undefined ? def.normal : def.bump, false) : false;
    var wantRough = Kk.texChannelOn ? Kk.texChannelOn(def.rough, false) : false;
    var wantAO = Kk.texChannelOn ? Kk.texChannelOn(def.ao, false) : false;
    var wantTrans = Kk.texChannelOn ? Kk.texChannelOn(def.trans, false) : false;
    var sheets = 1 + (wantNormal ? 1 : 0) + (wantRough ? 1 : 0) + (wantAO ? 1 : 0) + (wantTrans ? 1 : 0);

    var cst = typeof Kk.textureCost === 'function' ? Kk.textureCost(def, baseColor) : { key: '', pixels: isFiniteNum(size) ? size * size * sheets : 0 };
    var seenT = state.seen || (state.seen = Object.create(null)), addPx = cst.key && seenT[cst.key] ? 0 : cst.pixels;
    if (isFiniteNum(size) && state.pixels + addPx > L.pixels) {
      return { ok: false, code: 'texture-pixels', why: '现画的贴图合计（三通道按颜色 + 法线 + 粗糙度三张算）超过 ' + L.pixels + ' 像素的上限，这块回退纯色' };
    }
    var repeat = texRepeatOf(def.repeat);
    var ref = { id: def.id, params: def.params, size: def.size, seed: def.seed, normal: def.normal, bump: def.bump, rough: def.rough, ao: def.ao, trans: def.trans };
    var genOpts = { seed: seed, color: baseColor };
    var pixKey = typeof Kk.textureCacheKey === 'function' ? Kk.textureCacheKey(ref, genOpts) : null;
    if (!pixKey) {
      var bad = Kk.generateTexture(ref, genOpts);
      return { ok: false, code: bad.code || 'texture-generate-failed', why: (bad.error || '纹理生成失败') + ' —— 这块回退纯色' };
    }

    var key = pixKey + '|rep' + repeat.join(',') + '|rot' + texRotOf(def);
    if (own(TEX_CACHE, key)) {
      var packHit = TEX_CACHE[key];
      TEX_STATS.memHits++;
      state.pixels += addPx; if (cst.key) seenT[cst.key] = 1;
      return { ok: true, cached: true, size: size, repeat: repeat, sheets: sheets, texture: packHit.map, maps: packHit,
        normalMap: !!packHit.normalMap, roughnessMap: !!packHit.roughnessMap, pending: packHit.state === 'pending' };
    }
    var asyncMode = texAsyncWanted(opts);
    var g = null, pixHit = null, pixJoin = null;
    TEX_STATS.requests++;

    if (asyncMode && own(TEX_PIX, pixKey)) {
      if (TEX_PIX[pixKey].state === 'ready') { pixHit = TEX_PIX[pixKey].g; TEX_STATS.pixReuse++; }
      else { pixJoin = TEX_PIX[pixKey]; TEX_STATS.joined++; }
    }
    if (pixHit) { g = pixHit; asyncMode = false; }
    else if (asyncMode) {

      var n2 = size * size, bc = (Kk.rgbOf ? Kk.rgbOf(baseColor) : [154, 154, 154]);
      var ph = { ok: true, width: size, height: size, data: new Uint8Array(n2 * 4) };
      for (var pi = 0; pi < n2; pi++) { ph.data[pi * 4] = bc[0]; ph.data[pi * 4 + 1] = bc[1]; ph.data[pi * 4 + 2] = bc[2]; ph.data[pi * 4 + 3] = 255; }
      var flat = function (r, gg, b) { var a = new Uint8Array(n2 * 4); for (var q = 0; q < n2; q++) { a[q * 4] = r; a[q * 4 + 1] = gg; a[q * 4 + 2] = b; a[q * 4 + 3] = 255; } return a; };
      if (wantNormal) ph.normal = flat(128, 128, 255);
      if (wantRough) ph.roughness = flat(217, 217, 217);
      if (wantAO) ph.ao = flat(255, 255, 255);
      if (wantTrans) { ph.trans = flat(128, 0, 0); for (var tq = 3; tq < ph.trans.length; tq += 4) ph.trans[tq] = 0; }
      g = ph;
    } else {
      g = Kk.generateTexture(ref, genOpts);
      if (!g.ok) return { ok: false, code: g.code || 'texture-generate-failed', why: (g.error || '纹理生成失败') + ' —— 这块回退纯色' };
    }
    var pack = { state: asyncMode ? 'pending' : 'ready', key: pixKey };
    var gid = str(def.id);
    try {
      var map = new THREE.DataTexture(g.data, g.width, g.height, THREE.RGBAFormat);
      configureTexture(THREE, map, repeat); applyTexRot(map, texRotOf(def));
      map.needsUpdate = true; map.name = 'recipe-tex:' + gid;
      pack.map = map;
      if (g.normal) {
        var nm = new THREE.DataTexture(g.normal, g.width, g.height, THREE.RGBAFormat);
        configureDataTexture(THREE, nm, repeat); applyTexRot(nm, texRotOf(def));
        nm.needsUpdate = true; nm.name = 'recipe-tex:' + gid + ':normal';
        pack.normalMap = nm;
      }
      if (g.roughness) {
        var rm = new THREE.DataTexture(g.roughness, g.width, g.height, THREE.RGBAFormat);
        configureDataTexture(THREE, rm, repeat); applyTexRot(rm, texRotOf(def));
        rm.needsUpdate = true; rm.name = 'recipe-tex:' + gid + ':rough';
        pack.roughnessMap = rm;
      }
      if (g.ao) {
        var am = new THREE.DataTexture(g.ao, g.width, g.height, THREE.RGBAFormat);
        configureDataTexture(THREE, am, repeat); applyTexRot(am, texRotOf(def)); am.channel = 0;
        am.needsUpdate = true; am.name = 'recipe-tex:' + gid + ':ao';
        pack.aoMap = am;
      }
      if (g.trans) {
        var trm = new THREE.DataTexture(g.trans, g.width, g.height, THREE.RGBAFormat);
        configureDataTexture(THREE, trm, repeat); applyTexRot(trm, texRotOf(def));
        trm.needsUpdate = true; trm.name = 'recipe-tex:' + gid + ':trans';
        pack.transMap = trm;
      }
    } catch (e) { return { ok: false, code: 'texture-build-failed', why: '贴图建不出来：' + String((e && e.message) || e) + ' —— 这块回退纯色' }; }
    state.pixels += addPx; if (cst.key) seenT[cst.key] = 1;
    texCachePut(key, pack);
    if (asyncMode && pixJoin) pixJoin.packs.push(pack);
    else if (asyncMode) texJob(pixKey, ref, genOpts, pack, opts, size);
    return { ok: true, cached: false, size: size, repeat: repeat, version: g.version, owner: g.owner, sheets: sheets, pending: asyncMode,
      normalMap: !!pack.normalMap, roughnessMap: !!pack.roughnessMap, texture: pack.map, maps: pack };
  }

  function configureDataTexture(THREE, tex, repeat) {
    if (THREE.RepeatWrapping !== undefined) { tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping; }
    if (tex.repeat && typeof tex.repeat.set === 'function') tex.repeat.set(repeat[0], repeat[1]);
    if (THREE.LinearFilter !== undefined) tex.magFilter = THREE.LinearFilter;
    if (THREE.LinearMipmapLinearFilter !== undefined) tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
  }
  function assetImageSrc(entry) {
    var c = entry ? entry.content : null, u = entry ? entry.url : null;
    var s = typeof c === 'string' && c ? c : (typeof u === 'string' ? u : '');
    if (!s) return '';
    if (/^data:image\//i.test(s) || /^blob:/i.test(s)) return s;

    if (!/^[a-z][a-z0-9+.-]*:/i.test(s) && s.slice(0, 2) !== '//') return s;
    return '';
  }

  function reMixColor(mat) {
    var plan = mat && mat.userData && mat.userData.jzAttrMix, T = root.THREE;
    if (!Array.isArray(plan) || !mat.color || !T || typeof T.Color !== 'function') return;
    plan.forEach(function (e) { if (e && e.color && e.t > 0 && !e.field) mat.color.lerp(new T.Color(e.color), e.t); });
  }
  function bindWhenReady(tex, mat, tint) {
    var ud = tex.userData || (tex.userData = {});
    function bind() {
      try {
        mat.map = tex;
        if (mat.color && typeof mat.color.set === 'function') { mat.color.set(tint); reMixColor(mat); }
        mat.needsUpdate = true;
        if (mat.userData && mat.userData.jzTexture) mat.userData.jzTexture.state = 'ready';
      } catch (e) { }
    }
    if (ud.jzState === 'ready') { bind(); return; }
    if (ud.jzState === 'failed') { if (mat.userData && mat.userData.jzTexture) { mat.userData.jzTexture.state = 'failed'; mat.userData.jzTexture.why = ud.jzWhy || ''; } return; }
    (ud.jzWaiting || (ud.jzWaiting = [])).push({ bind: bind, mat: mat });
  }

  function assetTexture(THREE, def, opts, field) {
    var Kk = K(), L = texLimits();
    var fld = field || 'asset', isData = fld !== 'asset';
    var hash = str(def[fld]).toLowerCase();
    var re = Kk && Kk.MESH_HASH_SOURCE ? new RegExp(Kk.MESH_HASH_SOURCE, 'i') : /^[0-9a-f]{16,128}$/i;
    if (!re.test(hash)) return { ok: false, code: 'texture-asset-hash', why: '贴图的 `asset` 不是合法的内容哈希，这块回退纯色' };
    var got = rawAssetOf((opts && opts.assets) || null, hash);
    if (!got.ok) return { ok: false, code: 'texture-asset-missing', why: '贴图引用的图在这台机器的资产库里找不到（hash=' + hash + '），这块回退纯色' };
    var isImg = Kk && typeof Kk.isImageEntry === 'function' ? Kk.isImageEntry(got.entry) : /^image/i.test(str(got.entry.kind) || str(got.entry.mime));
    if (!isImg) return { ok: false, code: 'texture-asset-kind', why: '资产库里 hash=' + hash + ' 的那件不是图片（kind=' + (str(got.entry.kind) || 'unknown') + '），这块回退纯色' };
    var src = assetImageSrc(got.entry);
    if (!src) return { ok: false, code: 'texture-asset-unreadable', why: '资产库里那张图没有本机可读的内容（只认 data: / blob: / 同源地址），这块回退纯色' };
    if (/^data:/i.test(src) && src.length > L.assetBytes * 1.4) return { ok: false, code: 'texture-asset-too-large', why: '那张图超过 ' + Math.round(L.assetBytes / 1048576) + ' MB 的贴图上限，这块回退纯色' };
    var repeat = texRepeatOf(def.repeat);
    var key = 'asset|' + hash + '|' + repeat.join(',') + (isData ? '|data' : '') + '|rot' + texRotOf(def);
    var info = { name: str(got.entry.name), author: str(got.entry.author), license: (got.entry.license === undefined ? null : got.entry.license) };
    if (own(TEX_CACHE, key)) return { ok: true, texture: TEX_CACHE[key], cached: true, repeat: repeat, async: true, info: info };
    if (typeof root.Image !== 'function' || typeof root.document === 'undefined' || typeof THREE.Texture !== 'function') {
      return { ok: false, code: 'texture-no-dom', why: '这个环境没有浏览器的图片解码（Node / Worker），资产贴图挂不了，这块回退纯色' };
    }
    var tex = new THREE.Texture();
    configureTexture(THREE, tex, repeat); applyTexRot(tex, texRotOf(def));
    if (isData && THREE.NoColorSpace !== undefined) tex.colorSpace = THREE.NoColorSpace;
    tex.name = 'recipe-tex:asset:' + hash.slice(0, 12) + (isData ? ':' + fld : '');
    var resolveReady;
    tex.userData = { jzState: 'loading', jzWaiting: [], jzReady: new Promise(function (resolve) { resolveReady = resolve; }) };
    var img = new root.Image();
    img.onload = function () {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, image = img;
      if (!(w > 0 && h > 0)) { img.onerror(); return; }
      if (Math.max(w, h) > L.assetDim) {
        try {
          var k = L.assetDim / Math.max(w, h), cv = root.document.createElement('canvas');
          cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          image = cv;
          tex.userData.jzScaledFrom = [w, h];
        } catch (eS) {
          tex.userData.jzState = 'failed'; tex.userData.jzWhy = '图超过 ' + L.assetDim + ' 像素且缩不了：' + String((eS && eS.message) || eS);
          (tex.userData.jzWaiting || []).forEach(function (wt) { if (wt.mat.userData && wt.mat.userData.jzTexture) { wt.mat.userData.jzTexture.state = 'failed'; wt.mat.userData.jzTexture.why = tex.userData.jzWhy; } });
          tex.userData.jzWaiting = [];
          resolveReady({ ok: false, code: 'texture-asset-decode', why: tex.userData.jzWhy });
          return;
        }
      }
      tex.image = image;
      tex.needsUpdate = true;
      tex.userData.jzState = 'ready';
      var waiting = tex.userData.jzWaiting || [];
      tex.userData.jzWaiting = [];
      waiting.forEach(function (wt) { wt.bind(); });
      resolveReady({ ok: true });
    };
    img.onerror = function () {
      tex.userData.jzState = 'failed'; tex.userData.jzWhy = '图片解码失败（hash=' + hash + '）';
      (tex.userData.jzWaiting || []).forEach(function (wt) { if (wt.mat.userData && wt.mat.userData.jzTexture) { wt.mat.userData.jzTexture.state = 'failed'; wt.mat.userData.jzTexture.why = tex.userData.jzWhy; } });
      tex.userData.jzWaiting = [];
      resolveReady({ ok: false, code: 'texture-asset-decode', why: tex.userData.jzWhy });
      try { if (root.console && root.console.warn) root.console.warn('[recipe-texture] ' + tex.userData.jzWhy + ' —— 保持纯色'); } catch (eW) { }
    };
    img.src = src;
    texCachePut(key, tex);
    return { ok: true, texture: tex, cached: false, repeat: repeat, async: true, info: info };
  }


  function detileOn(material, def, Mt, THREE, report) {
    var spec = def && Mt && typeof Mt.detileSpec === 'function' ? Mt.detileSpec(def.detile) : null;
    if (!spec || typeof Mt.applyDetileShader !== 'function' || (material.userData && material.userData.jzDetile)) return;
    Mt.applyDetileShader(material, spec, THREE); report.detile = spec;
  }
  function applyTexture(THREE, material, geometry, token, materials, opts, seed, state) {
    var def = textureDefOf(materials, token);
    if (!def) return null;
    var L = texLimits(), Mt = MAT();
    var isAsset = def.asset !== undefined;
    var report = { token: token, source: isAsset ? 'asset' : 'generated', applied: false, fallback: false, code: '', why: '' };
    if (isAsset) report.hash = str(def.asset).toLowerCase(); else report.id = str(def.id);
    function fail(code, why) { report.fallback = true; report.code = code; report.why = why; return report; }
    if (!material) return fail('texture-no-material', '没有可挂的材质，这块回退纯色');
    if (!own(state.tokens, token)) {
      if (state.count >= L.perRecipe) return fail('texture-limit', '一份配方最多 ' + L.perRecipe + ' 张贴图，多出来的回退纯色');
      state.count++; state.tokens[token] = true;
    }
    var desc = Mt && typeof Mt.resolve === 'function' ? Mt.resolve(token, materials) : { color: '#9a9a9a' };

    var counted = own(state.sized, token);
    var res = isAsset ? assetTexture(THREE, def, opts) : generatedTexture(THREE, def, str(desc.color) || '#9a9a9a', seed, counted ? { pixels: 0 } : state, opts);
    if (res.ok && !isAsset) state.sized[token] = true;
    if (!res.ok) return fail(res.code, res.why);
    var keepUv = !!(geometry && geometry.userData && geometry.userData.jzMetricUv && geometry.getAttribute('uv'));
    if (!keepUv && !boxProjectUv(THREE, geometry)) return fail('texture-no-uv', '这块几何没有顶点位置，算不出贴图坐标，回退纯色');
    report.uv = keepUv ? 'metric' : 'box';
    material.userData = material.userData || {};
    report.repeat = res.repeat;
    if (res.size) report.size = res.size;
    if (isAsset) {

      var explicit = isObj(materials) && isObj(materials[token]) && typeof materials[token].color === 'string';

      var tint = typeof def.tint === 'string' && /^#[0-9a-f]{6}$/i.test(def.tint) ? def.tint : (explicit ? materials[token].color : '#ffffff');
      material.userData.jzTexture = { source: 'asset', hash: report.hash, state: 'loading', tint: tint, ready: res.texture.userData.jzReady };
      bindWhenReady(res.texture, material, tint);
      detileOn(material, def, Mt, THREE, report);
      report.applied = true; report.pending = material.userData.jzTexture.state !== 'ready';
      var textureReady = [res.texture.userData.jzReady.then(function (result) { return result.ok ? result : { ...result, channel: 'map' }; })];
      if (res.info) { report.name = res.info.name; report.author = res.info.author; report.license = res.info.license; }

      var AUX = [['normalAsset', 'normalMap'], ['roughAsset', 'roughnessMap'], ['aoAsset', 'aoMap']];
      var chs = { map: true };
      material.userData.jzTexture.channels = chs;
      AUX.forEach(function (pair) {
        if (def[pair[0]] === undefined) return;
        var got = assetTexture(THREE, def, opts, pair[0]);
        if (!got.ok) {
          chs[pair[1]] = 'failed:' + got.code;
          textureReady.push(Promise.resolve({ ok: false, code: got.code, why: got.why, channel: pair[1] }));
          return;
        }
        var t = got.texture, prop = pair[1], channel = pair[1];
        textureReady.push(t.userData.jzReady.then(function (result) { return result.ok ? result : { ...result, channel: channel }; }));

        var recState = 'loading', rec = {};
        Object.defineProperty(rec, 'state', { enumerable: true, get: function () { return recState; }, set: function (v) { recState = v; if (v === 'failed' && chs[prop] === 'loading') chs[prop] = 'failed:' + ((t.userData && t.userData.jzWhy) || 'decode'); } });
        chs[prop] = 'loading';
        var bindAux = function () {
          try {
            if (prop === 'aoMap' && t.channel === undefined) t.channel = 0;
            material[prop] = t; material.needsUpdate = true; chs[prop] = true;
          } catch (eA) { chs[prop] = 'failed:bind'; }
        };
        var ud2 = t.userData || (t.userData = {});
        if (ud2.jzState === 'ready') bindAux();
        else if (ud2.jzState === 'failed') chs[prop] = 'failed:' + (ud2.jzWhy || 'decode');
        else (ud2.jzWaiting || (ud2.jzWaiting = [])).push({ bind: bindAux, mat: { userData: { jzTexture: rec } } });
      });
      report.channels = chs;
      material.userData.jzTexture.ready = Promise.all(textureReady).then(function (results) {
        return results.find(function (result) { return !result.ok; }) || { ok: true };
      });
      return report;
    }

    material.map = res.texture;
    var packMaps = res.maps || {};

    var KC = K(), chIds = KC && typeof KC.textureChannelIds === 'function'
      ? KC.textureChannelIds() : ['map', 'normalMap', 'roughnessMap', 'aoMap'];
    var appliedCh = { map: !!res.texture };
    chIds.forEach(function (cid) {
      if (cid === 'map') return;
      var tex = packMaps[cid];
      if (!tex) return;
      var ch = KC && typeof KC.textureChannel === 'function' ? KC.textureChannel(cid) : null;
      var prop = ch && ch.prop ? ch.prop : cid;
      if (prop === 'aoMap' && tex.channel === undefined) tex.channel = 0;
      material[prop] = tex;
      appliedCh[prop] = true;
    });
    if (material.color && typeof material.color.set === 'function') { material.color.set('#ffffff'); reMixColor(material); }
    material.needsUpdate = true;

    material.userData.jzTexture = { source: 'generated', id: report.id, size: res.size, state: 'ready', pending: !!res.pending, channels: appliedCh };

    var KM = K(), micro = KM && typeof KM.materialMicro === 'function' ? KM.materialMicro(def.id, def.params) : null;
    if (micro && Mt && typeof Mt.applyMicroShader === 'function' && !(material.userData && material.userData.jzMicro)) { Mt.applyMicroShader(material, micro, THREE); report.micro = micro; }
    detileOn(material, def, Mt, THREE, report);
    if (res.pending) report.pending = true;
    report.applied = true;
    report.normalMap = !!res.normalMap; report.roughnessMap = !!res.roughnessMap; report.sheets = res.sheets || 1;
    report.channels = appliedCh;
    return report;
  }
  function newTextureState() { return { count: 0, pixels: 0, tokens: Object.create(null), sized: Object.create(null) }; }

  function withRecipeOpts(opts, recipe) {
    var o = isObj(opts) ? opts : {};
    if (o.materials !== undefined && o.seed !== undefined) return o;
    var out = Object.assign({}, o);
    if (out.materials === undefined) out.materials = recipe && recipe.materials;
    if (out.seed === undefined) out.seed = recipe && recipe.seed;
    return out;
  }


  function lodLib() { return null; }
  function build(recipe, options) {
    var opts = isObj(options) ? options : {};
    var Kk = K();
    if (!Kk) return { ok: false, code: 'kernel-unavailable', error: 'Recipe kernel capability is unavailable' };
    var Mt = MAT();
    if (!Mt) return { ok: false, code: 'materials-unavailable', error: 'Material registry capability is unavailable' };
    var THREE = THREEof(opts);
    if (!THREE) return { ok: false, code: 'three-unavailable', error: 'Three.js capability is unavailable' };

    var assets = memoAssets(opts.assets || null);

    if (typeof Kk.expandMacros === 'function') {
      var mx = Kk.expandMacros(recipe);
      if (!mx.ok) return { ok: false, code: 'invalid-recipe', errors: mx.errors };
      recipe = mx.recipe;
    }

    var v = Kk.validate(recipe, { expectedGenerator: Kk.GENERATOR, assets: assets, textureFallback: true });
    if (!v.ok) return { ok: false, code: 'invalid-recipe', errors: v.errors, stats: v.stats };
    if (v.stats.unavailable && v.stats.unavailable.length) {

      var blocked = v.stats.unavailable.filter(function (u) { return !opsCan(u.type); });
      if (blocked.length) {
        var first = blocked[0];
        var ou = (Kk && typeof Kk.unavailable === 'function') ? Kk.unavailable(first.type, first.path) : null;
        return {
          ok: false, code: 'op-unavailable',
          errors: [{
            code: 'op-unavailable', path: first.path, nodePath: first.path,
            message: (ou && ou.errors && ou.errors[0] && ou.errors[0].message) || ('节点 `' + first.type + '` 需要 geometry extension 的几何库；本条如实报不可用，不假装生成。'),
            op: first.type, need: 'geometry extension',
          }],
          unavailable: blocked.slice(),
          stats: v.stats,
        };
      }
    }
    var walked;
    var ctx = { sources: [], sourceByKey: Object.create(null), meshLeaves: 0, meshTriangles: 0 };
    var walkOpts = Object.assign({}, opts, { assets: assets });
    try { walked = walkNode(THREE, recipe, recipe.root, 'root', walkOpts, ctx); }
    catch (e) { return { ok: false, code: 'build-failed', errors: [{ code: 'build-failed', path: 'root', message: '生成时出错：' + String((e && e.message) || e) }] }; }
    if (walked.error) {
      var ep = walked.path || 'root';
      return { ok: false, code: walked.error, errors: [{ code: walked.error, path: ep, nodePath: ep, message: walked.message || walked.error }] };
    }

    var wallParts = walked.parts.filter(function (p) { return p.role === 'wall'; });
    if (wallParts.length) {
      var wx0 = Infinity, wz0 = Infinity, wx1 = -Infinity, wz1 = -Infinity;
      wallParts.forEach(function (p) {
        if (!p.geometry.boundingBox) p.geometry.computeBoundingBox();
        var bb = p.geometry.boundingBox;
        p._cx = (bb.min.x + bb.max.x) / 2; p._cz = (bb.min.z + bb.max.z) / 2;
        if (p._cx < wx0) wx0 = p._cx; if (p._cx > wx1) wx1 = p._cx;
        if (p._cz < wz0) wz0 = p._cz; if (p._cz > wz1) wz1 = p._cz;
      });
      var wcx = (wx0 + wx1) / 2, wcz = (wz0 + wz1) / 2;
      wallParts.forEach(function (p) {
        var dx = p._cx - wcx, dz = p._cz - wcz;
        p.side = (Math.abs(dx) >= Math.abs(dz)) ? (dx >= 0 ? 'e' : 'w') : (dz >= 0 ? 's' : 'n');
      });
    }

    var buckets = Object.create(null), readCache = {};

    var sideTok = Object.create(null), needSide = false, spaceTok = Object.create(null), needSpace = false, groundTok = Object.create(null), needGround = false, narrowTok = Object.create(null), wearTok = Object.create(null), needWear = false;
    walked.parts.forEach(function (part) {
      if (spaceTok[part.token] !== undefined) return;
      var d = Mt && typeof Mt.resolve === 'function' ? Mt.resolve(part.token, recipe.materials) : null;
      spaceTok[part.token] = !!(d && typeof Mt.needsPartSpace === 'function' && Mt.needsPartSpace(d));
      if (spaceTok[part.token]) needSpace = true;
      narrowTok[part.token] = !!(d && typeof Mt.needsNarrowSpace === 'function' && Mt.needsNarrowSpace(d));
      sideTok[part.token] = !!(d && typeof Mt.needsSideSpace === 'function' && Mt.needsSideSpace(d));
      if (sideTok[part.token]) needSide = true;
      groundTok[part.token] = !!(d && typeof Mt.needsGroundSpace === 'function' && Mt.needsGroundSpace(d));
      if (groundTok[part.token]) needGround = true;

      wearTok[part.token] = d && typeof Mt.needsWear === 'function' ? Mt.needsWear(d) : 0;
      if (wearTok[part.token] > 0) needWear = true;
    });
    var wearCtx = null;
    if (needWear) {
      var wBudget = Math.min(recipe.budget && isFiniteNum(recipe.budget.triangles) ? recipe.budget.triangles : Infinity, Kk.HARD_LIMITS && isFiniteNum(Kk.HARD_LIMITS.triangles) ? Kk.HARD_LIMITS.triangles : Infinity), wHave = 0;
      walked.parts.forEach(function (p) { wHave += triCountOf(p.geometry); });
      wearCtx = wearContext(THREE, walked.parts, wearTok, isFinite(wBudget) ? wBudget - wHave : 200000);
    }

    var stand = needGround && typeof Kk.standOf === 'function' ? Kk.standOf(recipe) : null;

    var waterOn = opts.water === true || !!(stand && stand.from === 'waterY');
    var objSpan = needSpace ? spanY(walked.parts.map(function (p) { return p.geometry; })) : null;

    var tokSide = Object.create(null);
    if (needSide) Object.keys(sideTok).forEach(function (t) { if (sideTok[t]) tokSide[t] = spanY(walked.parts.filter(function (p) { return p.token === t; }).map(function (p) { return p.geometry; }), true); });

    var occOf = translucentOccluders(THREE, Mt, walked.parts, recipe.materials);
    walked.parts.forEach(function (part, partIndex) {
      var fxKey = (part.effects && part.effects.length)
        ? '|fx:' + JSON.stringify(part.effects.map(function (f) { return [str(f.id), f.params || {}]; }))
        : '';

      var nodeKey = (part.nodes && part.nodes.length)
        ? '|nd:' + JSON.stringify(part.nodes.map(function (n) { return [str(n.kind), str(n.id), n.params || {}]; }))
        : '';

      var roleKey = part.role ? '|role:' + part.role + (part.side ? ':' + part.side : '') : '';

      var readAttrs = attrsReadOf(Mt, part.token, recipe.materials, readCache);
      var attrKey = readAttrs.length ? '|at:' + JSON.stringify(readAttrs.map(function (a) { return part.attrs && part.attrs[a] !== undefined ? part.attrs[a] : null; })) : '';
      var key = part.token + fxKey + nodeKey + roleKey + attrKey;
      var b = buckets[key] || (buckets[key] = { token: part.token, effects: (part.effects || []).slice(),
        nodes: (part.nodes || []).slice(), role: part.role || '', side: part.side || '', geoms: [], attrSet: {} });
      b.geoms.push(part.geometry); (b.pidx || (b.pidx = [])).push(partIndex);
      if (spaceTok[part.token]) { var spn = (b.spans || (b.spans = []))[b.geoms.length - 1] = spanY([part.geometry], sideTok[part.token]); if (tokSide[part.token] && tokSide[part.token].hx) { spn.ohx = tokSide[part.token].hx; spn.ohz = tokSide[part.token].hz; } }
      b.attrSet[JSON.stringify(part.attrs || null)] = part.attrs || null;
    });
    var keys = Object.keys(buckets).sort();
    var meshes = [], totalTri = 0, totalVerts = 0, effectLog = [], effectErrors = [];
    var textureLog = [], textureErrors = [], texState = newTextureState(), wantTex = texturesWanted(opts);
    var texSeed = isIntNum(recipe.seed) ? recipe.seed : 0;
    var L = FX(), tier = tierOfBuild(opts);
    for (var i = 0; i < keys.length; i++) {
      var group = buckets[keys[i]];
      var token = group.token;
      var varyTok = wantTex ? varyOf(recipe.materials, token) : null, alignOn = alignLongOf(token, recipe.materials);
      var nwNeed = !!narrowTok[token];
      var list = group.geoms.map(function (g, gi) {
        var ng = normalized(THREE, g);
        if (wearCtx && wearTok[token] > 0) ng = wearApply(THREE, ng, group.pidx[gi], wearCtx);

        if (alignOn) alignLongUv(THREE, ng);
        if (varyTok) applyVary(THREE, ng, varyTok);
        if (nwNeed) writeNarrowSpace(THREE, ng, narrowOf([g]));
        if (group.spans && group.spans[gi]) writePartSpace(THREE, ng, group.spans[gi], objSpan);
        if (stand && groundTok[token]) writeGroundSpace(THREE, ng, stand.y, stand.from === 'waterY' ? 2 : 1);
        return ng;
      });
      var merged = mergeList(THREE, list);
      if (!merged) continue;
      var mat = Mt.material(token, THREE, recipe.materials);
      if (!mat.ok) return { ok: false, code: mat.code, errors: [{ code: mat.code, path: 'root', message: '材质令牌 `' + token + '` 建不出来' }] };
      var curMat = mat.material;
      var gAttrs = attrsOfGroup(group);
      var mixed = attrMixMaterial(THREE, Mt, curMat, mat.descriptor, gAttrs.one, waterOn);
      curMat = mixed.material;
      if (merged.getAttribute('color')) curMat.vertexColors = true;
      if (varyTok) { merged.userData = merged.userData || {}; merged.userData.jzVary = VARY_VERSION; }
      var reports = [];
      for (var fi = 0; fi < group.effects.length; fi++) {
        var fx = group.effects[fi];
        if (!L) {
          var miss = { id: str(fx.id), applied: false, fallback: true, code: 'effect-lib-unavailable',
            why: 'Effect capability is unavailable, so the default material is used' };
          reports.push(miss); effectErrors.push(miss);
          continue;
        }
        var rep = null;
        try { rep = L.applyToMaterial(curMat, { id: fx.id, params: fx.params }, { tier: tier, THREE: THREE, gl: opts.gl }); }
        catch (eFx) { rep = { ok: false, applied: false, fallback: true, code: 'effect-apply-threw', why: '挂效果时出错：' + String((eFx && eFx.message) || eFx) }; }
        var slim = {
          id: str((rep && rep.id) || fx.id), applied: !!(rep && rep.ok), fallback: !!(rep && rep.fallback),
          code: (rep && rep.code) || '', why: (rep && rep.why) || '',
          owner: (rep && rep.owner) || '', version: (rep && rep.version) || 0,
          params: (rep && rep.params) || fx.params || {},
          usage: (rep && rep.usage) || null, limits: (rep && rep.limits) || null,
          compiled: (rep && rep.compiled) || 'unchecked',
        };
        reports.push(slim);
        if (rep && rep.ok && rep.material) curMat = rep.material;
        else effectErrors.push(slim);
      }
      group.effects.forEach(function (fx, idx) {
        var r = reports[idx] || null;
        if (r) effectLog.push(r);
      });
      var count = merged.getAttribute('position').count;
      var tri = Math.floor(count / 3);
      totalTri += tri; totalVerts += count;

      if (group.nodes && group.nodes.length) {
        merged.userData = merged.userData || {};
        merged.userData.jzNodes = clone(group.nodes);
      }

      if (group.role) {
        merged.userData = merged.userData || {};
        merged.userData.jzRole = group.role;
        if (group.side) merged.userData.jzSide = group.side;
      }

      if (occOf[token]) { merged.userData = merged.userData || {}; merged.userData.jzOcc = occOf[token]; }
      if (gAttrs.list.length) { merged.userData = merged.userData || {}; merged.userData.jzAttrs = gAttrs.list.length === 1 ? clone(gAttrs.list[0]) : clone(gAttrs.list); }

      var texRep = wantTex ? applyTexture(THREE, curMat, merged, token, recipe.materials, walkOpts, texSeed, texState) : null;
      if (texRep) { textureLog.push(texRep); if (!texRep.applied) textureErrors.push(texRep); }
      meshes.push({ token: token, geometry: merged, material: curMat, triangles: tri, vertices: count,
        effects: group.effects, nodes: group.nodes, role: group.role || '', side: group.side || '', effectReports: reports, textureReport: texRep,
        attrs: gAttrs.list.length === 1 ? clone(gAttrs.list[0]) : gAttrs.list.length ? clone(gAttrs.list) : null, attrMix: mixed.applied });
    }
    if (!meshes.length) return { ok: false, code: 'empty-output', errors: [{ code: 'empty-output', path: 'root', message: '配方没有生成任何网格（检查节点是否为空）' }] };
    applyTranslucency(THREE, Mt, meshes, recipe.materials);

    if (ctx.meshLeaves > 0) {
      var wantTri = (recipe.budget && isFiniteNum(recipe.budget.triangles)) ? recipe.budget.triangles : (Kk.HARD_LIMITS ? Kk.HARD_LIMITS.triangles : totalTri);
      var hardTri = (Kk.HARD_LIMITS && isFiniteNum(Kk.HARD_LIMITS.triangles)) ? Kk.HARD_LIMITS.triangles : wantTri;
      var limitTri = Math.min(wantTri, hardTri);
      if (totalTri > limitTri) {
        return {
          ok: false, code: 'triangles-limit',
          errors: [{
            code: 'triangles-limit', path: 'root', nodePath: 'root',
            message: uiText('ui.recipeMesh.budget', 'mesh 叶子生成后共 {triangles} 面，超过配方预算 {budget} 面（外部模型的面数在生成时才知道）。',
              { triangles: totalTri, budget: limitTri }),
            triangles: totalTri, budget: limitTri,
          }],
        };
      }
    }
    meshes.forEach(function (m) { m.geometry.computeBoundingBox(); });
    var out = {
      ok: true, generator: recipe.generator, meshes: meshes,
      stats: { triangles: totalTri, vertices: totalVerts, groups: meshes.length, leaves: v.stats.leaves, tokens: tokensOf(meshes) },
      effects: effectLog,
      effectErrors: effectErrors,
      textures: textureLog,
      textureErrors: textureErrors,
      warnings: (v.warnings || []).concat(effectErrors.map(function (e) {
        return { code: e.code || 'effect-fallback', message: e.why || '' };
      })).concat(textureErrors.filter(function (e) {

        return !(v.warnings || []).some(function (w) { return w.code === e.code && str(w.path).indexOf('materials.' + e.token + '.') === 0; });
      }).map(function (e) {
        return { code: e.code || 'texture-fallback', token: e.token, message: e.why || '' };
      })),
      tier: tier,
    };
    if (ctx.meshLeaves > 0) {
      out.stats.meshLeaves = ctx.meshLeaves;
      out.stats.meshTriangles = ctx.meshTriangles;
    }

    if (ctx.sources.length) out.sources = ctx.sources.slice();

    if (wearCtx) { wearCtx.report.ms = Date.now() - wearCtx.t0; out.wear = wearCtx.report; }
    if (needGround) out.stand = stand ? { declared: true, y: stand.y, from: stand.from } : { declared: false, y: 0, from: 'world' };
    if (waterOn) out.water = true;
    return out;
  }
  function tokensOf(meshes) {
    var out = [];
    meshes.forEach(function (m) { if (out.indexOf(m.token) < 0) out.push(m.token); });
    return out.sort();
  }

  function b64encode(bytes) {
    if (typeof root.btoa === 'function') {
      var s = '';
      for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
      return root.btoa(s);
    }
    if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
    throw new Error('no-base64');
  }
  function b64decode(text) {
    if (typeof root.atob === 'function') {
      var bin = root.atob(text), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(text, 'base64'));
    throw new Error('no-base64');
  }
  function bytesOf(attr) {
    var a = attr.array;
    return new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  }


  function serializeBuilt(built) {
    var groups = built.meshes.map(function (m) {
      return {
        token: m.token,
        position: b64encode(bytesOf(m.geometry.getAttribute('position'))),
        normal: b64encode(bytesOf(m.geometry.getAttribute('normal'))),
        uv: (m.geometry.userData && m.geometry.userData.jzMetricUv && m.geometry.getAttribute('uv')) ? b64encode(bytesOf(m.geometry.getAttribute('uv'))) : undefined,
        part: m.geometry.getAttribute('jzPart') ? b64encode(bytesOf(m.geometry.getAttribute('jzPart'))) : undefined,
        ground: m.geometry.getAttribute('jzGround') ? b64encode(bytesOf(m.geometry.getAttribute('jzGround'))) : undefined,
        occ: m.geometry.userData && Array.isArray(m.geometry.userData.jzOcc) ? m.geometry.userData.jzOcc.slice() : undefined,
        wear: m.geometry.getAttribute('jzWear') ? b64encode(bytesOf(m.geometry.getAttribute('jzWear'))) : undefined,
        wearV: m.geometry.getAttribute('jzWear') ? WEAR.version : undefined,
        color: m.geometry.getAttribute('color') ? b64encode(bytesOf(m.geometry.getAttribute('color'))) : undefined,
        varyV: m.geometry.userData && m.geometry.userData.jzVary ? m.geometry.userData.jzVary : undefined,
        nrw: m.geometry.getAttribute('jzNrw') ? b64encode(bytesOf(m.geometry.getAttribute('jzNrw'))) : undefined,
        sdist: m.geometry.getAttribute('jzSide') ? b64encode(bytesOf(m.geometry.getAttribute('jzSide'))) : undefined,
        count: m.geometry.getAttribute('position').count,
        triangles: m.triangles,
        vertices: m.vertices,
        effects: (m.effects || []).map(function (f) { return { id: str(f && f.id), params: clone((f && f.params) || {}) }; }),

        nodes: (m.nodes || []).map(function (n) {
          return { kind: str(n && n.kind), id: str(n && n.id), params: clone((n && n.params) || {}) };
        }),

        role: str(m.role) || undefined,
        side: str(m.side) || undefined,
        attrs: m.attrs ? clone(m.attrs) : undefined,
      };
    });
    return { format: 'qpet-recipe-geom', generator: built.generator, groups: groups, stats: clone(built.stats),

      effects: clone(built.effects || []), tier: str(built.tier) || 'high',
      sources: Array.isArray(built.sources) ? clone(built.sources) : undefined,
      stand: built.stand ? clone(built.stand) : undefined, wear: built.wear ? clone(built.wear) : undefined, water: built.water === true ? true : undefined };
  }

  function deserializeBuilt(data, options) {
    var opts = isObj(options) ? options : {};
    var THREE = THREEof(opts);
    var Mt = MAT();
    if (!THREE) return { ok: false, code: 'three-unavailable', error: 'Three.js capability is unavailable' };
    if (!data || !Array.isArray(data.groups)) return { ok: false, code: 'bad-payload', error: 'Cached or worker result does not match the geometry payload format' };
    var meshes = [], effectLog = [], effectErrors = [], stalePart = false;
    var textureLog = [], textureErrors = [], texState = newTextureState(), wantTex = texturesWanted(opts);
    var texSeed = isIntNum(opts.seed) ? opts.seed : 0;
    var L = FX(), tier = tierOfBuild(opts);
    try {
      data.groups.forEach(function (g) {
        var pos = floatsOf(g.position);
        var nor = floatsOf(g.normal);
        var geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geom.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        if (g.uv) { geom.setAttribute('uv', new THREE.BufferAttribute(floatsOf(g.uv), 2)); geom.userData.jzMetricUv = true; }
        if (g.part) geom.setAttribute('jzPart', new THREE.BufferAttribute(floatsOf(g.part), 4));
        if (g.ground) geom.setAttribute('jzGround', new THREE.BufferAttribute(floatsOf(g.ground), 2));
        if (Array.isArray(g.occ)) { geom.userData = geom.userData || {}; geom.userData.jzOcc = g.occ.slice(); }
        if (g.wear) geom.setAttribute('jzWear', new THREE.BufferAttribute(floatsOf(g.wear), 3));
        if (g.color) geom.setAttribute('color', new THREE.BufferAttribute(floatsOf(g.color), 3));
        if (g.varyV) geom.userData.jzVary = g.varyV;

        if (wantTex && varyOf(opts.materials, g.token) && g.varyV !== VARY_VERSION) stalePart = true;
        if (g.nrw) geom.setAttribute('jzNrw', new THREE.BufferAttribute(floatsOf(g.nrw), 4));
        if (g.sdist) geom.setAttribute('jzSide', new THREE.BufferAttribute(floatsOf(g.sdist), 4));
        var mat = Mt ? Mt.material(g.token, THREE, opts.materials) : { ok: false, code: 'materials-unavailable' };

        if (mat.ok && !g.part && Mt && typeof Mt.needsPartSpace === 'function' && Mt.needsPartSpace(mat.descriptor)) stalePart = true;
        if (mat.ok && !g.nrw && Mt && typeof Mt.needsNarrowSpace === 'function' && Mt.needsNarrowSpace(mat.descriptor)) stalePart = true;

        if (mat.ok && !g.sdist && Mt && typeof Mt.needsSideSpace === 'function' && Mt.needsSideSpace(mat.descriptor)) stalePart = true;

        if (mat.ok && !g.ground && data.stand && data.stand.declared && Mt && typeof Mt.needsGroundSpace === 'function' && Mt.needsGroundSpace(mat.descriptor)) stalePart = true;

        if (mat.ok && Mt && typeof Mt.needsWear === 'function' && Mt.needsWear(mat.descriptor) > 0 && (!g.wear || g.wearV !== WEAR.version)) stalePart = true;
        var curMat = mat.ok ? mat.material : null;
        var gA = Array.isArray(g.attrs) ? null : (isObj(g.attrs) ? g.attrs : null);
        var mixedD = curMat ? attrMixMaterial(THREE, Mt, curMat, mat.descriptor, gA, opts.water === true || data.water === true || !!(data.stand && data.stand.from === 'waterY')) : { material: curMat, applied: [] };
        curMat = mixedD.material;
        if (curMat && g.color) curMat.vertexColors = true;
        var reports = [];
        var fxList = Array.isArray(g.effects) ? g.effects : [];
        for (var fi = 0; fi < fxList.length; fi++) {
          var fx = fxList[fi] || {};
          if (!L || !curMat) {
            var miss = { id: str(fx.id), applied: false, fallback: true,
              code: L ? 'effect-no-material' : 'effect-lib-unavailable',
              why: L ? '没有可挂的材质（回退默认材质）' : 'Effect capability is unavailable, so the default material is used' };
            reports.push(miss); effectErrors.push(miss); continue;
          }
          var rep = null;
          try { rep = L.applyToMaterial(curMat, { id: fx.id, params: fx.params }, { tier: tier, THREE: THREE }); }
          catch (eFx) { rep = { ok: false, fallback: true, code: 'effect-apply-threw', why: String((eFx && eFx.message) || eFx) }; }
          var slim = { id: str((rep && rep.id) || fx.id), applied: !!(rep && rep.ok), fallback: !!(rep && rep.fallback),
            code: (rep && rep.code) || '', why: (rep && rep.why) || '', owner: (rep && rep.owner) || '',
            version: (rep && rep.version) || 0, params: (rep && rep.params) || fx.params || {},
            usage: (rep && rep.usage) || null, limits: (rep && rep.limits) || null, compiled: (rep && rep.compiled) || 'unchecked' };
          reports.push(slim);
          if (rep && rep.ok && rep.material) curMat = rep.material;
          else effectErrors.push(slim);
        }
        reports.forEach(function (r) { effectLog.push(r); });
        var nodeList = (Array.isArray(g.nodes) ? g.nodes : []).map(function (n) {
          return { kind: str(n && n.kind), id: str(n && n.id), params: clone((n && n.params) || {}) };
        });
        if (nodeList.length) {
          geom.userData = geom.userData || {};
          geom.userData.jzNodes = clone(nodeList);
        }
        var gRole = str(g.role), gSide = str(g.side);
        if (gRole) { geom.userData = geom.userData || {}; geom.userData.jzRole = gRole; if (gSide) geom.userData.jzSide = gSide; }
        if (g.attrs) { geom.userData = geom.userData || {}; geom.userData.jzAttrs = clone(g.attrs); }
        var texRep = (wantTex && curMat) ? applyTexture(THREE, curMat, geom, g.token, opts.materials, opts, texSeed, texState) : null;
        if (texRep) { textureLog.push(texRep); if (!texRep.applied) textureErrors.push(texRep); }
        meshes.push({ token: g.token, geometry: geom, material: curMat, triangles: g.triangles, vertices: g.vertices,
          effects: fxList, nodes: nodeList, role: gRole, side: gSide, effectReports: reports, textureReport: texRep, attrs: g.attrs ? clone(g.attrs) : null, attrMix: mixedD.applied });
      });
    } catch (e) {
      return { ok: false, code: 'bad-payload', error: String((e && e.message) || e) };
    }
    try { applyTranslucency(THREE, Mt, meshes, opts.materials); } catch (eT) { }
    return { ok: true, generator: data.generator, meshes: meshes, stats: data.stats, payload: data, stalePart: stalePart, stand: data.stand || undefined, water: data.water === true ? true : undefined,
      effects: effectLog, effectErrors: effectErrors, tier: tier,
      textures: textureLog, textureErrors: textureErrors,
      warnings: textureErrors.map(function (e) { return { code: e.code || 'texture-fallback', token: e.token, message: e.why || '' }; }),
      sources: Array.isArray(data.sources) ? clone(data.sources) : undefined };
  }

  function withVia(result, via, why) {
    result.via = via;
    if (why) result.why = why;
    return result;
  }


  function buildAsync(recipe, options) {
    var opts = isObj(options) ? options : {};

    var p = opsReady();
    if (p) return p.then(function () { return buildAsyncNow(recipe, opts); }, function () { return buildAsyncNow(recipe, opts); });
    return buildAsyncNow(recipe, opts);
  }

  function buildAsyncNow(recipe, optsIn) {

    var Kx = K();
    if (Kx && typeof Kx.expandMacros === 'function') { var mx0 = Kx.expandMacros(recipe); if (mx0.ok) recipe = mx0.recipe; }

    var opts = withRecipeOpts(optsIn, recipe);

    if (hasMeshLeaf(recipe) && opts.meshOnMain !== false) {
      return Promise.resolve(withVia(build(recipe, opts), 'main', 'mesh-assets-main'));
    }
    if (usesRegisteredToken(recipe)) return Promise.resolve(withVia(build(recipe, opts), 'main', 'registered-material-main'));
    if (opts.workerAdapter && typeof opts.workerAdapter.build === 'function') {
      return Promise.resolve().then(function () { return opts.workerAdapter.build(recipe); }).then(function (res) {
        var data = res && res.payload ? res.payload : res;
        if (data && data.format === 'qpet-recipe-geom') {
          var back = deserializeBuilt(data, opts);
          if (back.ok) return withVia(back, 'worker', 'worker-adapter');
          return withVia(build(recipe, opts), 'main', 'worker-payload-invalid');
        }
        if (res && res.ok === false) return withVia(res, 'worker');
        if (res && res.meshes) return withVia(res, 'worker', 'worker-adapter');
        return withVia(build(recipe, opts), 'main', 'worker-adapter-empty');
      }).catch(function () { return withVia(build(recipe, opts), 'main', 'worker-adapter-error'); });
    }
    if (opts.worker === false) return Promise.resolve(withVia(build(recipe, opts), 'main', 'worker-disabled'));
    if (typeof root.Worker !== 'function') return Promise.resolve(withVia(build(recipe, opts), 'main', 'worker-unavailable'));
    var url = str(opts.workerUrl) || 'worker script';
    var timeout = typeof opts.timeoutMs === 'number' ? opts.timeoutMs : 20000;
    return new Promise(function (resolve) {
      var worker = null, done = false, timer = null;
      function finish(result, via, why) {
        if (done) return; done = true;
        if (timer) clearTimeout(timer);
        try { if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null; } catch (e) { }
        try { if (worker && worker.terminate) worker.terminate(); } catch (e) { }
        resolve(withVia(result, via, why));
      }
      function fallback(why) {
        if (done) return;
        try { finish(build(recipe, opts), 'main', why); }
        catch (error) { finish({ ok: false, code: 'build-failed', error: String(error) }, 'main', why); }
      }
      try {
        worker = new root.Worker(url);
      } catch (e) {
        fallback('worker-spawn-failed');
        return;
      }
      var requestId = 'r' + (++WORKER_SEQ);
      try {
        worker.onmessage = function (ev) {
          if (done) return;
          var msg = ev && ev.data ? ev.data : null;
          if (!msg) return;
          if (msg.type === 'init-error') { fallback('worker-init-failed'); return; }
          if (msg.requestId !== requestId) return;
          if (msg.ok && msg.payload && msg.payload.format === 'qpet-recipe-geom') {
            var back = deserializeBuilt(msg.payload, opts);
            if (back.ok) { finish(back, 'worker', 'worker'); return; }
            fallback('worker-payload-invalid');
            return;
          }

          if (msg.ok === false && msg.code === 'op-unavailable') { fallback('worker-op-unavailable'); return; }
          finish({ ok: false, code: (msg && msg.code) || 'worker-failed', errors: (msg && msg.errors) || [] }, 'worker', 'worker-failed');
        };
        worker.onerror = function () { fallback('worker-error'); };
        worker.onmessageerror = function () { fallback('worker-message-error'); };
        worker.postMessage({ type: 'build', requestId: requestId, recipe: recipe });
      } catch (e) {
        fallback('worker-post-failed');
        return;
      }
      if (!done) timer = setTimeout(function () { fallback('worker-timeout'); }, timeout);
    });
  }
  var WORKER_SEQ = 0;


  function stageAsset(registry, opts) {
    if (!registry || typeof registry.stage !== 'function' || typeof registry.commit !== 'function') return { ok: false, code: 'registry-unavailable' };
    var staged = registry.stage({ content: opts.content, meta: { name: opts.name, kind: opts.kind, mime: opts.mime, note: opts.note } });
    if (!staged.ok) return staged;
    var committed = registry.commit({ stagingId: staged.stagingId, idempotencyKey: opts.idempotencyKey });
    return committed;
  }

  function readCache(registry, key, opts) {
    if (!registry || typeof registry.findByIdempotencyKey !== 'function') return null;
    var found = registry.findByIdempotencyKey('recipe-geom:' + key);
    if (!found || !found.ok) return null;
    var got = registry.get(found.assetId);
    if (!got || !got.ok) return null;
    var data;
    try { data = JSON.parse(got.asset.content); } catch (e) { return null; }
    if (!data || data.format !== 'qpet-recipe-geom') return null;
    if (data.generator === undefined) return null;
    var back = deserializeBuilt(data, opts);
    return back.ok && !back.stalePart ? back : null;
  }

  async function buildCached(recipe, options) {
    var opts = isObj(options) ? options : {};
    var Kk = K();
    if (!Kk) return { ok: false, code: 'kernel-unavailable', error: 'Recipe kernel capability is unavailable' };

    if (opts.water === true) return buildAsync(recipe, opts);
    var keyRes = await Kk.cacheKey(recipe);
    if (!keyRes.ok) return keyRes;
    var registry = opts.registry || null;
    var hit = readCache(registry, keyRes.key, withRecipeOpts(opts, recipe));
    if (hit) { hit.cacheKey = keyRes.key; hit.cached = true; hit.via = 'cache'; hit.why = 'cache-hit'; return hit; }
    var built = await buildAsync(recipe, opts);
    built.cacheKey = keyRes.key;
    built.cached = false;
    if (!built.ok || !registry) return built;
    try {
      var payload = serializeBuilt(built);
      var recipeStore = stageAsset(registry, {
        content: Kk.canonical(recipe), name: 'recipe:' + keyRes.key.slice(0, 12),
        kind: 'recipe', mime: 'application/json', note: '程序化配方本体（recipe engine）',
        idempotencyKey: 'recipe:' + keyRes.key,
      });
      var geomStore = stageAsset(registry, {
        content: JSON.stringify(payload), name: 'recipe-geom:' + keyRes.key.slice(0, 12),
        kind: 'mesh', mime: 'application/x-recipe-geometry', note: '程序化几何缓存（键含生成器版本；recipe engine）',
        idempotencyKey: 'recipe-geom:' + keyRes.key,
      });
      built.stored = !!(recipeStore && recipeStore.ok && geomStore && geomStore.ok);
      if (!built.stored) built.storeError = { recipe: recipeStore && (recipeStore.code || recipeStore.error), geometry: geomStore && (geomStore.code || geomStore.error) };
      built.recipeAssetId = recipeStore && recipeStore.assetId;
      built.geometryAssetId = geomStore && geomStore.assetId;
    } catch (e) {
      built.stored = false;
      built.storeError = String((e && e.message) || e);
    }
    return built;
  }

  return {
    VERSION: VERSION,
    rngFor: rngFor, mulberry32: mulberry32, sfc32: sfc32, hashText: hashText,
    build: build,
    groundStamp: groundStamp, groundSampleCfg: groundSampleCfg,
    serializeBuilt: serializeBuilt,
    deserializeBuilt: deserializeBuilt,
    buildAsync: buildAsync,
    buildCached: buildCached,
    readCache: readCache,
    leafParams: leafParams,
    PARAM_DEFAULTS: clone(PARAM_DEFAULTS),

    parseGlbGeometry: parseGlbGeometry,
    meshGeometryOf: meshGeometryOf,
    hasMeshLeaf: hasMeshLeaf,


    applyTexture: applyTexture, boxProjectUv: boxProjectUv, newTextureState: newTextureState,

    texturePending: texturePending, onTextureReady: onTextureReady, textureJobs: textureJobs, setTextureStore: setTextureStore, textureRecordEncode: textureRecordEncode, textureRecordDecode: textureRecordDecode,
    textureCacheClear: function () { TEX_CACHE = Object.create(null); TEX_CACHE_ORDER = []; TEX_PIX = Object.create(null); TEX_PIX_ORDER = []; TEX_PIX_BYTES = 0; },
    textureWorkerReset: function () { TEX_WORKERS.forEach(function (s) { s.dead = true; if (s.watch) clearTimeout(s.watch); try { if (s.w && s.w.terminate) s.w.terminate(); } catch (e) { } }); TEX_WORKERS = []; TEX_Q_FLUSH = null; TEX_WORKER_WAIT = Object.create(null); TEX_Q = []; TEX_PIX = Object.create(null); TEX_PIX_ORDER = []; TEX_PIX_BYTES = 0; texStatsReset(); },
    textureStats: textureStats, textureStoreOpen: textureStoreOpen,
  };
});







}
