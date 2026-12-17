import { scope } from './browser-scope.js';
const globalThis = scope;
const window = undefined;
{

(function (root, factory) {
  var API = factory(root);
  if (root) root.DataEngineRecipeKernel = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null), function (root) {
  'use strict';
  var RECIPE_TYPE = Object.freeze({
    ROUNDED: 'rounded', CHIPPED: 'chipped', POLYLINE: 'polyline', CATMULL: 'catmull',
    BEZIER: 'bezier', ARC: 'arc', CATENARY: 'catenary', NONE: 'none',
    AXIS: 'axis', BASE: 'base', EDGEMASK: 'edgeMask', POINTS: 'points',
    STRING: 'string', POINTS3: 'points3', PATH: 'path', LOOPS: 'loops',
    NUMBER: 'number'
  });

  var FORMAT = 'qpet-recipe';
  var RECIPE_VERSION = 1;
  var GENERATOR_ID = 'qpet-recipe-build';
  var GENERATOR_VERSION = '1.0.0';
  var GENERATOR = GENERATOR_ID + '@' + GENERATOR_VERSION;


  var HARD_LIMITS = { nodes: 512, depth: 16, array: 4096, scatter: 4096, triangles: 300000 };
  var MAX_POINTS = 64;
  var MAX_CHILDREN = 128;
  var MAX_MATERIALS = 32;

  var RATIONALE_MAX = 600;

  var PI2 = Math.PI * 2;


  var MESH_HASH_RE = /^[0-9a-f]{16,128}$/i;
  var MESH_LOD_MAX = 2;


  var LEAF_SPECS = {
    BoxGeometry: {
      params: {
        width: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        height: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        depth: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        widthSegments: { kind: 'number', def: 1, min: 1, max: 64, int: true },
        heightSegments: { kind: 'number', def: 1, min: 1, max: 64, int: true },
        depthSegments: { kind: 'number', def: 1, min: 1, max: 64, int: true },
        edge: { kind: 'string', def: 'sharp', max: 32 },
        edgeSize: { kind: 'number', def: 0, min: 0, max: 0.25 },

        edgeDensity: { kind: 'number', def: -1, min: -1, max: 1 },
        edgeSeed: { kind: 'number', def: 0, min: 0, max: 65535, int: true },

        edgeMask: { kind: 'number', def: 4095, min: 0, max: 4095, int: true },
      },
      triangles: function (p) {
        var mk = chippedMaskPlan(p);
        if (mk) return mk.tris;
        var cs = chippedSegs(p);
        if (cs) return 4 * (cs[0] * cs[1] + cs[1] * cs[2] + cs[0] * cs[2]);

        var eid = str(p.edge), ep = EDGES[eid];
        if (ep && ep.kind === RECIPE_TYPE.ROUNDED && !legacyChamfer(ep, root.DataEngineGeometryUtils)) {
          return LEAF_SPECS.RoundedBoxGeometry.triangles({ segments: 2 });
        }
        if (!eid) return 44;
        return 4 * (p.widthSegments * p.heightSegments + p.heightSegments * p.depthSegments + p.widthSegments * p.depthSegments);
      },
    },
    SphereGeometry: {
      params: {
        radius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        widthSegments: { kind: 'number', def: 24, min: 3, max: 128, int: true },
        heightSegments: { kind: 'number', def: 16, min: 2, max: 128, int: true },
        phiStart: { kind: 'number', def: 0, min: -PI2, max: PI2 },
        phiLength: { kind: 'number', def: PI2, min: 0.001, max: PI2 },
        thetaStart: { kind: 'number', def: 0, min: 0, max: Math.PI },
        thetaLength: { kind: 'number', def: Math.PI, min: 0.001, max: Math.PI },
      },
      triangles: function (p) { return 2 * p.widthSegments * p.heightSegments; },
    },
    CylinderGeometry: {
      params: {
        radiusTop: { kind: 'number', def: 1, min: 0, max: 1000 },
        radiusBottom: { kind: 'number', def: 1, min: 0, max: 1000 },
        height: { kind: 'number', def: 2, min: 0.001, max: 1000 },
        radialSegments: { kind: 'number', def: 16, min: 3, max: 128, int: true },
        heightSegments: { kind: 'number', def: 1, min: 1, max: 64, int: true },
        openEnded: { kind: 'boolean', def: false },
        thetaStart: { kind: 'number', def: 0, min: -PI2, max: PI2 },
        thetaLength: { kind: 'number', def: PI2, min: 0.001, max: PI2 },
      },
      triangles: function (p) { return 2 * p.radialSegments * p.heightSegments + (p.openEnded ? 0 : 2 * p.radialSegments); },
    },
    ConeGeometry: {
      params: {
        radius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        height: { kind: 'number', def: 2, min: 0.001, max: 1000 },
        radialSegments: { kind: 'number', def: 16, min: 3, max: 128, int: true },
        heightSegments: { kind: 'number', def: 1, min: 1, max: 64, int: true },
        openEnded: { kind: 'boolean', def: false },
        thetaStart: { kind: 'number', def: 0, min: -PI2, max: PI2 },
        thetaLength: { kind: 'number', def: PI2, min: 0.001, max: PI2 },
      },
      triangles: function (p) { return 2 * p.radialSegments * p.heightSegments + (p.openEnded ? 0 : p.radialSegments); },
    },
    PlaneGeometry: {
      open: true,
      params: {
        width: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        height: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        widthSegments: { kind: 'number', def: 1, min: 1, max: 128, int: true },
        heightSegments: { kind: 'number', def: 1, min: 1, max: 128, int: true },
      },
      triangles: function (p) { return 2 * p.widthSegments * p.heightSegments; },
    },
    CircleGeometry: {
      open: true,
      params: {
        radius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        segments: { kind: 'number', def: 24, min: 3, max: 256, int: true },
        thetaStart: { kind: 'number', def: 0, min: -PI2, max: PI2 },
        thetaLength: { kind: 'number', def: PI2, min: 0.001, max: PI2 },
      },
      triangles: function (p) { return p.segments; },
    },
    RingGeometry: {
      open: true,
      params: {
        innerRadius: { kind: 'number', def: 0.4, min: 0, max: 1000 },
        outerRadius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        thetaSegments: { kind: 'number', def: 24, min: 3, max: 256, int: true },
        phiSegments: { kind: 'number', def: 1, min: 1, max: 64, int: true },
        thetaStart: { kind: 'number', def: 0, min: -PI2, max: PI2 },
        thetaLength: { kind: 'number', def: PI2, min: 0.001, max: PI2 },
      },
      triangles: function (p) { return 2 * p.thetaSegments * p.phiSegments; },
    },
    TorusGeometry: {
      params: {
        radius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        tube: { kind: 'number', def: 0.35, min: 0.001, max: 1000 },
        radialSegments: { kind: 'number', def: 12, min: 3, max: 128, int: true },
        tubularSegments: { kind: 'number', def: 48, min: 3, max: 256, int: true },
        arc: { kind: 'number', def: PI2, min: 0.001, max: PI2 },
      },
      triangles: function (p) { return 2 * p.radialSegments * p.tubularSegments; },
    },
    TorusKnotGeometry: {
      params: {
        radius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        tube: { kind: 'number', def: 0.35, min: 0.001, max: 1000 },
        tubularSegments: { kind: 'number', def: 64, min: 3, max: 256, int: true },
        radialSegments: { kind: 'number', def: 8, min: 3, max: 64, int: true },
        p: { kind: 'number', def: 2, min: 1, max: 32, int: true },
        q: { kind: 'number', def: 3, min: 1, max: 32, int: true },
      },
      triangles: function (p) { return 2 * p.radialSegments * p.tubularSegments; },
    },
    CapsuleGeometry: {
      params: {
        radius: { kind: 'number', def: 0.5, min: 0.001, max: 1000 },
        length: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        capSegments: { kind: 'number', def: 8, min: 1, max: 64, int: true },
        radialSegments: { kind: 'number', def: 12, min: 3, max: 128, int: true },
      },

      triangles: function (p) { return 2 * p.radialSegments * (4 * p.capSegments + 1); },
    },
    IcosahedronGeometry: polySpec(20),
    OctahedronGeometry: polySpec(8),
    DodecahedronGeometry: polySpec(36),
    TetrahedronGeometry: polySpec(4),
    LatheGeometry: {
      params: {
        points: { kind: 'points', def: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]], min: 2, max: MAX_POINTS },
        segments: { kind: 'number', def: 12, min: 3, max: 128, int: true },
        phiStart: { kind: 'number', def: 0, min: -PI2, max: PI2 },
        phiLength: { kind: 'number', def: PI2, min: 0.001, max: PI2 },

        edge: { kind: 'string', def: 'sharp', max: 32 },
        edgeSize: { kind: 'number', def: 0, min: 0, max: 0.25 },
        edgeDensity: { kind: 'number', def: -1, min: -1, max: 1 },
        edgeSeed: { kind: 'number', def: 0, min: 0, max: 65535, int: true },
        edgeMask: { kind: 'edgeMask', def: -1 },
      },
      triangles: function (p) {
        var base = 2 * p.segments * Math.max(1, p.points.length - 1), cp = chipParamsOf(p);
        var ep = EDGES[str(p.edge)], points = p.points;
        if (ep && ep.kind === RECIPE_TYPE.ROUNDED) points = roundedLoop(p, points, 'parameters', [], false);
        base = 2 * p.segments * Math.max(1, points.length - 1);
        return cp ? chipMeshTriCap(base, chipFeatureLenLathe(p.points, p.phiLength), cp.depth) : base;
      },
    },
    RoundedBoxGeometry: {
      params: {
        width: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        height: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        depth: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        segments: { kind: 'number', def: 2, min: 1, max: 8, int: true },
        radius: { kind: 'number', def: 0.1, min: 0, max: 10 },
      },

      triangles: function (p) { var s = 2 * p.segments + 1; return 12 * s * s; },
    },

    mesh: {
      params: {
        hash: { kind: 'hash', def: '', min: 16, max: 128 },
        lod: { kind: 'number', def: 0, min: 0, max: MESH_LOD_MAX, int: true },
      },
      external: true,
      triangles: function () { return 0; },
    },
  };


  function chippedSegs(p) {
    var ep = EDGES[str(p && p.edge)];
    if (!ep || ep.kind !== RECIPE_TYPE.CHIPPED) return null;
    var d = typeof p.edgeSize === 'number' && p.edgeSize > 0 ? p.edgeSize : ep.defaultSize;
    if (!(d > 0)) return null;
    var step = Math.max(d, 1e-4);
    return [p.width, p.height, p.depth].map(function (L) { return Math.max(2, Math.min(64, Math.ceil(Math.abs(L) / step))); });
  }

  function chipProfile(depth, density, seed) {
    var dens = Math.max(0, Math.min(1, isFiniteNum(density) ? density : 0.5)), S = (seed | 0) * 7919 + 17;
    function hh(a, b, c2) {
      var x = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c2 + S, 2246822519);
      x = Math.imul(x ^ (x >>> 13), 1274126177);
      return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
    }
    function n1(e, t, cell) { var x = t / cell, i = Math.floor(x), f = x - i, s2 = f * f * (3 - 2 * f), a = hh(e, i, 91), b = hh(e, i + 1, 91); return a + (b - a) * s2; }
    var CELL = 0.025;

    return function chipAt(e, t, Lr, closed) {
      var c = depth * 0.15 * (0.6 + 0.8 * n1(e, t, 0.01));
      var ci = Math.floor(t / CELL);
      for (var k = ci - 2; k <= ci + 2; k++) {
        var cc = (k + 0.5) * CELL, dEnd = closed ? Infinity : Math.min(cc, Lr - cc), corner = CHIP_CORNER * (1 - Math.min(1, Math.max(0, dEnd / 0.04)));
        if (hh(e, k, 11) >= Math.min(0.95, dens * (chipClusterWeight(n1(e, cc, 0.09)) + corner))) continue;
        var big = hh(e, k, 23) < CHIP_CLUSTER.big;
        var ctr = (k + hh(e, k, 13)) * CELL, len = CELL * (0.35 + 0.9 * hh(e, k, 17)) * (big ? CHIP_CLUSTER.bigScale : 1), dd = depth * (big ? 0.85 + 0.35 * hh(e, k, 19) : 0.35 + 0.65 * hh(e, k, 19));
        var q = Math.abs(t - ctr) / (len / 2);
        if (q >= 1) continue;
        var v = dd * Math.sqrt(1 - q * q) * (0.75 + 0.5 * n1(e, t, 0.004));
        if (v > c) c = v;
      }
      return c;
    };
  }

  var CREASE_DEG = 60;
  function creaseNormals(THREE, g, deg) {
    var pos = g.getAttribute('position'), n = pos.count - pos.count % 3, a = pos.array, Q = 1e5, cosT = Math.cos((deg || CREASE_DEG) * Math.PI / 180);
    var vid = new Int32Array(n), map = new Map(), nv = 0, i, t;
    var FN = new Float32Array(n * 3);
    for (t = 0; t < n; t += 3) {
      var bx = a[t * 3], by = a[t * 3 + 1], bz = a[t * 3 + 2];
      var f1x = a[t * 3 + 3] - bx, f1y = a[t * 3 + 4] - by, f1z = a[t * 3 + 5] - bz, f2x = a[t * 3 + 6] - bx, f2y = a[t * 3 + 7] - by, f2z = a[t * 3 + 8] - bz;
      FN[t] = f1y * f2z - f1z * f2y; FN[t + 1] = f1z * f2x - f1x * f2z; FN[t + 2] = f1x * f2y - f1y * f2x;
    }
    var lists = [];
    for (i = 0; i < n; i++) {
      var key = Math.round(a[i * 3] * Q) + ',' + Math.round(a[i * 3 + 1] * Q) + ',' + Math.round(a[i * 3 + 2] * Q), id = map.get(key);
      if (id === undefined) { id = nv++; map.set(key, id); lists.push([]); }
      vid[i] = id; lists[id].push(i - i % 3);
    }

    var out = new Float32Array(n * 3), FL = new Float32Array(n / 3);
    for (t = 0; t < n; t += 3) FL[t / 3] = Math.hypot(FN[t], FN[t + 1], FN[t + 2]) || 1;
    var cornerOf = function (f, v) { for (var c = 0; c < 3; c++) if (vid[f + c] === v) return f + c; return -1; };
    for (var v = 0; v < nv; v++) {
      var L = lists[v], m = L.length, par = new Int32Array(m);
      for (var q = 0; q < m; q++) par[q] = q;
      var find = function (x) { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
      for (var p1 = 0; p1 < m; p1++) for (var p2 = p1 + 1; p2 < m; p2++) {
        var fa = L[p1], fb = L[p2], share = 0;
        for (var c1 = 0; c1 < 3 && !share; c1++) { var w1 = vid[fa + c1]; if (w1 === v) continue; for (var c2 = 0; c2 < 3; c2++) if (vid[fb + c2] === w1) { share = 1; break; } }
        if (!share) continue;
        var cs = (FN[fa] * FN[fb] + FN[fa + 1] * FN[fb + 1] + FN[fa + 2] * FN[fb + 2]) / (FL[fa / 3] * FL[fb / 3]);
        if (cs >= cosT) { var r1 = find(p1), r2 = find(p2); if (r1 !== r2) par[r1] = r2; }
      }
      var acc = {};
      for (q = 0; q < m; q++) { var r = find(q), A = acc[r] || (acc[r] = [0, 0, 0]), f = L[q]; A[0] += FN[f]; A[1] += FN[f + 1]; A[2] += FN[f + 2]; }
      for (q = 0; q < m; q++) {
        var B = acc[find(q)], bl = Math.hypot(B[0], B[1], B[2]) || 1, ci = cornerOf(L[q], v);
        if (ci < 0) continue;
        out[ci * 3] = B[0] / bl; out[ci * 3 + 1] = B[1] / bl; out[ci * 3 + 2] = B[2] / bl;
      }
    }
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    return g;
  }

  function chippedMaskAxes(p) {
    var mask = isFiniteNum(p.edgeMask) ? p.edgeMask | 0 : 4095;
    if (mask === 4095) return null;
    var ep = EDGES[str(p && p.edge)];
    if (!ep || ep.kind !== RECIPE_TYPE.CHIPPED) return null;
    var d = typeof p.edgeSize === 'number' && p.edgeSize > 0 ? p.edgeSize : ep.defaultSize;
    if (!(d > 0)) return null;
    var h = [Math.abs(p.width) / 2, Math.abs(p.height) / 2, Math.abs(p.depth) / 2], sets = [{}, {}, {}], step = Math.max(d, 1e-4);
    var add = function (k, v) { v = Math.max(-h[k], Math.min(h[k], v)); sets[k][Math.round(v * 1e6)] = v; };
    for (var k = 0; k < 3; k++) { add(k, -h[k]); add(k, h[k]); }
    for (var e = 0; e < 12; e++) {
      if (!(mask & (1 << e))) continue;
      var A = Math.floor(e / 4), B = (A + 1) % 3, C = (A + 2) % 3, sB = (e & 2) ? 1 : -1, sC = (e & 1) ? 1 : -1;
      var n = Math.max(2, Math.min(256, Math.ceil(2 * h[A] / step)));
      for (var i = 0; i <= n; i++) add(A, -h[A] + 2 * h[A] * i / n);
      for (var j = 1; j <= 3; j++) { add(B, sB * (h[B] - j * step * 0.5)); add(C, sC * (h[C] - j * step * 0.5)); }
    }
    var ax = sets.map(function (o) { return Object.keys(o).map(function (q) { return o[q]; }).sort(function (a, b) { return a - b; }); });
    return { mask: mask, depth: d, h: h, ax: ax };
  }
  function chippedMaskPlan(p) {
    var m = chippedMaskAxes(p);
    if (!m) return null;
    var n0 = m.ax[0].length - 1, n1 = m.ax[1].length - 1, n2 = m.ax[2].length - 1;
    return { tris: 4 * (n0 * n1 + n1 * n2 + n0 * n2), axes: m };
  }
  function chippedBoxMasked(THREE, p, m, density, seed) {
    var h = m.h, ax = m.ax, depth = m.depth, pos = [], uvs = [], faceOf = [];

    for (var N = 0; N < 3; N++) for (var sg = -1; sg <= 1; sg += 2) {
      var U = (N + 1) % 3, V = (N + 2) % 3, au = ax[U], av = ax[V];
      for (var i = 0; i + 1 < au.length; i++) for (var j = 0; j + 1 < av.length; j++) {
        var q = [[au[i], av[j]], [au[i + 1], av[j]], [au[i + 1], av[j + 1]], [au[i], av[j + 1]]].map(function (uv) { var P = [0, 0, 0]; P[N] = sg * h[N]; P[U] = uv[0]; P[V] = uv[1]; return P; });
        var tri = sg > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
        for (var t = 0; t < 6; t++) { pos.push(q[tri[t]][0], q[tri[t]][1], q[tri[t]][2]); faceOf.push(N); }
      }
    }
    var chipAt = chipProfile(depth, density, seed), P3 = [0, 0, 0];
    for (var v = 0; v < pos.length; v += 3) {
      P3[0] = pos[v]; P3[1] = pos[v + 1]; P3[2] = pos[v + 2];
      for (var A = 0; A < 3; A++) {
        var B = (A + 1) % 3, C = (A + 2) % 3, a = h[B] - Math.abs(P3[B]), b = h[C] - Math.abs(P3[C]);
        if (a > depth * 1.5 || b > depth * 1.5) continue;
        var e = A * 4 + (P3[B] > 0 ? 2 : 0) + (P3[C] > 0 ? 1 : 0);
        if (!(m.mask & (1 << e))) continue;
        var c = chipAt(e, P3[A] + h[A], 2 * h[A]);
        if (c <= a + b) continue;
        var sh = (c - a - b) / 2;
        P3[B] -= (P3[B] > 0 ? 1 : -1) * sh; P3[C] -= (P3[C] > 0 ? 1 : -1) * sh;
      }
      pos[v] = P3[0]; pos[v + 1] = P3[1]; pos[v + 2] = P3[2];
    }

    for (var w = 0; w < pos.length / 3; w++) {
      var f = faceOf[w], X = pos[w * 3], Y = pos[w * 3 + 1], Z = pos[w * 3 + 2];
      if (f === 0) uvs.push(Z, Y); else if (f === 1) uvs.push(X, Z); else uvs.push(X, Y);
    }
    var g2 = new THREE.BufferGeometry();
    g2.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g2.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    g2.userData = { jzMetricUv: true };
    return creaseNormals(THREE, g2, CREASE_DEG);
  }
  function chippedBox(THREE, p, depth, density, seed) {
    var mk = chippedMaskAxes(p);
    if (mk) return chippedBoxMasked(THREE, p, mk, density, seed);
    var segs = chippedSegs(p) || [2, 2, 2];
    var g = new THREE.BoxGeometry(p.width, p.height, p.depth, segs[0], segs[1], segs[2]);
    var pos = g.attributes.position, h = [Math.abs(p.width) / 2, Math.abs(p.height) / 2, Math.abs(p.depth) / 2];
    var chipAt = chipProfile(depth, density, seed);
    var P = [0, 0, 0];
    for (var i = 0; i < pos.count; i++) {
      P[0] = pos.getX(i); P[1] = pos.getY(i); P[2] = pos.getZ(i);
      for (var A = 0; A < 3; A++) {
        var B = (A + 1) % 3, C = (A + 2) % 3, a = h[B] - Math.abs(P[B]), b = h[C] - Math.abs(P[C]);
        if (a > depth * 1.5 || b > depth * 1.5) continue;
        var e = A * 4 + (P[B] > 0 ? 2 : 0) + (P[C] > 0 ? 1 : 0), c = chipAt(e, P[A] + h[A], 2 * h[A]);
        if (a + b >= c) continue;
        var sh = (c - a - b) / 2;
        P[B] -= (P[B] > 0 ? 1 : -1) * sh; P[C] -= (P[C] > 0 ? 1 : -1) * sh;
      }
      pos.setXYZ(i, P[0], P[1], P[2]);
    }
    var out = g.toNonIndexed();

    var po = out.getAttribute('position'), no = out.getAttribute('normal'), uvm = new Float32Array(po.count * 2);
    for (var u = 0; u < po.count; u++) {
      var anx = Math.abs(no.getX(u)), any = Math.abs(no.getY(u)), anz = Math.abs(no.getZ(u)), ax2 = (any >= anx && any >= anz) ? 1 : (anx >= anz ? 0 : 2);
      if (ax2 === 0) { uvm[u * 2] = po.getZ(u); uvm[u * 2 + 1] = po.getY(u); }
      else if (ax2 === 1) { uvm[u * 2] = po.getX(u); uvm[u * 2 + 1] = po.getZ(u); }
      else { uvm[u * 2] = po.getX(u); uvm[u * 2 + 1] = po.getY(u); }
    }
    out.setAttribute('uv', new THREE.BufferAttribute(uvm, 2));
    out.userData = out.userData || {}; out.userData.jzMetricUv = true;
    return creaseNormals(THREE, out, CREASE_DEG);
  }

  var CHIP_MESH = { featureDeg: 55, chainDeg: 40, perStep: 36, rounds: 16, weld: 1e5 };
  function chipParamsOf(p) {
    var ep = EDGES[str(p && p.edge)];
    if (!ep || ep.kind !== RECIPE_TYPE.CHIPPED) return null;
    var d = typeof p.edgeSize === 'number' && p.edgeSize > 0 ? p.edgeSize : ep.defaultSize;
    if (!(d > 0)) return null;
    return { depth: d, density: typeof p.edgeDensity === 'number' && p.edgeDensity >= 0 ? p.edgeDensity : ep.defaultDensity, seed: (p.edgeSeed | 0) };
  }
  function chipMeshTriCap(baseTris, featureLen, depth) { return baseTris + Math.ceil(Math.max(0, featureLen) / Math.max(depth, 1e-4)) * CHIP_MESH.perStep; }
  function polyLen(pts, closed) { var L = 0; for (var i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (closed && pts.length > 2) L += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]); return L; }

  function chipFeatureLenExtrude(loops, depth) { var L = 0; loops.forEach(function (lp) { L += 2 * polyLen(lp, true) + lp.length * Math.abs(depth); }); return L; }
  function chipFeatureLenLathe(pts, phiLength) { var L = 0, ph = Math.min(PI2, Math.abs(phiLength)); pts.forEach(function (pt) { L += Math.abs(pt[0]) * ph; }); if (ph < PI2 - 1e-6) L += 2 * polyLen(pts, false); return L; }
  function chipMesh(THREE, geom, depth, density, seed, triCap) {
    var src = geom.index ? geom.toNonIndexed() : geom;
    var PA = src.getAttribute('position'), UA = src.getAttribute('uv') || null, nC = PA.count - PA.count % 3;
    var X = [], vmap = new Map(), Q = CHIP_MESH.weld;
    function vid(x, y, z) { var k = Math.round(x * Q) + ',' + Math.round(y * Q) + ',' + Math.round(z * Q), id = vmap.get(k); if (id === undefined) { id = X.length / 3; X.push(x, y, z); vmap.set(k, id); } return id; }
    var T = [], TU = UA ? [] : null;
    for (var i = 0; i < nC; i += 3) {
      var c0 = vid(PA.getX(i), PA.getY(i), PA.getZ(i)), c1 = vid(PA.getX(i + 1), PA.getY(i + 1), PA.getZ(i + 1)), c2 = vid(PA.getX(i + 2), PA.getY(i + 2), PA.getZ(i + 2));
      if (c0 === c1 || c1 === c2 || c0 === c2) continue;
      T.push(c0, c1, c2);
      if (TU) for (var u0 = 0; u0 < 3; u0++) TU.push(UA.getX(i + u0), UA.getY(i + u0));
    }
    function sub(a, b) { return [X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]]; }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function faceN(t) {
      var e1 = sub(T[t * 3 + 1], T[t * 3]), e2 = sub(T[t * 3 + 2], T[t * 3]);
      var n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(n[0], n[1], n[2]);
      return l > 0 ? [n[0] / l, n[1] / l, n[2] / l] : null;
    }

    var em = new Map(), nT = T.length / 3, t, e;
    for (t = 0; t < nT; t++) for (e = 0; e < 3; e++) {
      var a0 = T[t * 3 + e], b0 = T[t * 3 + (e + 1) % 3], ek = a0 < b0 ? a0 + ',' + b0 : b0 + ',' + a0, lst = em.get(ek);
      if (lst) lst.push(t); else em.set(ek, [t]);
    }
    var cosF = Math.cos(CHIP_MESH.featureDeg * Math.PI / 180), FE = [];
    em.forEach(function (lst, ek) {
      if (lst.length !== 2) return;
      var n1 = faceN(lst[0]), n2 = faceN(lst[1]);
      if (!n1 || !n2 || dot(n1, n2) > cosF) return;
      var ab = ek.split(','), a = +ab[0], b = +ab[1], t2 = lst[1], o2 = T[t2 * 3] + T[t2 * 3 + 1] + T[t2 * 3 + 2] - a - b;
      if (dot(n1, sub(o2, a)) >= -1e-9) return;
      var d = sub(b, a), L = Math.hypot(d[0], d[1], d[2]);
      if (!(L > 0)) return;
      FE.push({ a: a, b: b, n1: n1, n2: n2, len: L, dir: [d[0] / L, d[1] / L, d[2] / L], chain: -1, from: a, s0: 0 });
    });
    if (!FE.length) return { geometry: geom, features: 0, chains: 0, capped: false };

    var inc = {}, cosC = Math.cos(CHIP_MESH.chainDeg * Math.PI / 180), chains = [];
    FE.forEach(function (f, fi) { (inc[f.a] || (inc[f.a] = [])).push(fi); (inc[f.b] || (inc[f.b] = [])).push(fi); });
    function nextAt(v, fi) { var l = inc[v]; if (!l || l.length !== 2) return -1; var fj = l[0] === fi ? l[1] : l[0]; return Math.abs(dot(FE[fi].dir, FE[fj].dir)) < cosC ? -1 : fj; }
    for (var fi0 = 0; fi0 < FE.length; fi0++) {
      if (FE[fi0].chain >= 0) continue;
      var start = fi0, sv = FE[fi0].a, closed = false, guard = 0;
      while (guard++ <= FE.length) {
        var pj = nextAt(sv, start);
        if (pj < 0) break;
        if (pj === fi0) { closed = true; start = fi0; sv = FE[fi0].a; break; }
        sv = FE[pj].a === sv ? FE[pj].b : FE[pj].a; start = pj;
      }
      var cid = chains.length, s = 0, cur = start, v0 = sv;
      while (cur >= 0 && FE[cur].chain < 0) {
        var f0 = FE[cur]; f0.chain = cid; f0.from = v0; f0.s0 = s; s += f0.len;
        var v1 = f0.a === v0 ? f0.b : f0.a; v0 = v1; cur = nextAt(v1, cur);
      }
      chains.push({ len: s, closed: closed });
    }

    var rb = 1.5 * depth, step = Math.max(depth, 1e-4), G = Math.max(4 * rb, 1e-3), grid = new Map();
    function gk(ix, iy, iz) { return ix + ',' + iy + ',' + iz; }
    FE.forEach(function (f, fi) {
      var lo = [], hi = [];
      for (var k = 0; k < 3; k++) { lo.push(Math.floor((Math.min(X[f.a * 3 + k], X[f.b * 3 + k]) - rb) / G)); hi.push(Math.floor((Math.max(X[f.a * 3 + k], X[f.b * 3 + k]) + rb) / G)); }
      for (var ix = lo[0]; ix <= hi[0]; ix++) for (var iy = lo[1]; iy <= hi[1]; iy++) for (var iz = lo[2]; iz <= hi[2]; iz++) { var key = gk(ix, iy, iz), l2 = grid.get(key); if (l2) l2.push(fi); else grid.set(key, [fi]); }
    });
    function segSegD2(p1, q1, p2, q2) {
      var d1 = [q1[0] - p1[0], q1[1] - p1[1], q1[2] - p1[2]], d2 = [q2[0] - p2[0], q2[1] - p2[1], q2[2] - p2[2]], r = [p1[0] - p2[0], p1[1] - p2[1], p1[2] - p2[2]];
      var A = dot(d1, d1), E = dot(d2, d2), F = dot(d2, r), sN, tN;
      if (A <= 1e-18 && E <= 1e-18) return dot(r, r);
      if (A <= 1e-18) { sN = 0; tN = Math.max(0, Math.min(1, F / E)); }
      else {
        var C = dot(d1, r);
        if (E <= 1e-18) { tN = 0; sN = Math.max(0, Math.min(1, -C / A)); }
        else {
          var B = dot(d1, d2), den = A * E - B * B;
          sN = den > 1e-18 ? Math.max(0, Math.min(1, (B * F - C * E) / den)) : 0;
          tN = (B * sN + F) / E;
          if (tN < 0) { tN = 0; sN = Math.max(0, Math.min(1, -C / A)); } else if (tN > 1) { tN = 1; sN = Math.max(0, Math.min(1, (B - C) / A)); }
        }
      }
      var dx = r[0] + d1[0] * sN - d2[0] * tN, dy = r[1] + d1[1] * sN - d2[1] * tN, dz = r[2] + d1[2] * sN - d2[2] * tN;
      return dx * dx + dy * dy + dz * dz;
    }
    function px(v) { return [X[v * 3], X[v * 3 + 1], X[v * 3 + 2]]; }
    function nearFeature(a, b) {
      var pa = px(a), pb = px(b), lo = [], hi = [], cells = 1, k;
      for (k = 0; k < 3; k++) { lo.push(Math.floor((Math.min(pa[k], pb[k]) - rb) / G)); hi.push(Math.floor((Math.max(pa[k], pb[k]) + rb) / G)); cells *= hi[k] - lo[k] + 1; }
      var cand = null;
      if (cells > FE.length) cand = FE.map(function (_, j) { return j; });
      else { var seen = {}; cand = []; for (var ix = lo[0]; ix <= hi[0]; ix++) for (var iy = lo[1]; iy <= hi[1]; iy++) for (var iz = lo[2]; iz <= hi[2]; iz++) { var l3 = grid.get(gk(ix, iy, iz)); if (l3) l3.forEach(function (j) { if (!seen[j]) { seen[j] = 1; cand.push(j); } }); } }
      for (var c = 0; c < cand.length; c++) { var f = FE[cand[c]]; if (segSegD2(pa, pb, px(f.a), px(f.b)) < rb * rb) return true; }
      return false;
    }

    var rf = meshRefine(X, T, TU, 2, function (a1, b1) { return nearFeature(a1, b1); }, step, triCap, CHIP_MESH.rounds);
    T = rf.T; TU = rf.CA; var capped = rf.capped;

    var chipAt = chipProfile(depth, density, seed), nV = X.length / 3, Y = X.slice();
    for (var v = 0; v < nV; v++) {
      var P = [X[v * 3], X[v * 3 + 1], X[v * 3 + 2]], cl = grid.get(gk(Math.floor(P[0] / G), Math.floor(P[1] / G), Math.floor(P[2] / G)));
      if (!cl) continue;
      var best = {};
      for (var ci = 0; ci < cl.length; ci++) {
        var f = FE[cl[ci]], A0 = px(f.a), rel = [P[0] - A0[0], P[1] - A0[1], P[2] - A0[2]], uu = dot(rel, f.dir);
        if (uu < -1e-6 || uu > f.len + 1e-6) continue;
        var aa = -dot(f.n1, rel), bb = -dot(f.n2, rel);
        if (aa < -1e-6 || bb < -1e-6 || aa > rb || bb > rb) continue;
        var bc = best[f.chain];
        if (!bc || aa + bb < bc.s) best[f.chain] = { s: aa + bb, f: cl[ci] };
      }
      var keys = Object.keys(best).map(Number).sort(function (x, y) { return x - y; });
      for (var kk = 0; kk < keys.length; kk++) {
        var ff = FE[best[keys[kk]].f], An = px(ff.a), rl = [P[0] - An[0], P[1] - An[1], P[2] - An[2]];
        var ua = ff.from === ff.a ? dot(rl, ff.dir) : ff.len - dot(rl, ff.dir), a3 = -dot(ff.n1, rl), b3 = -dot(ff.n2, rl), ch = chains[ff.chain];
        var cc = chipAt(100 + ff.chain, ff.s0 + Math.max(0, Math.min(ff.len, ua)), ch.len, ch.closed);
        if (a3 + b3 >= cc) continue;
        var shv = (cc - a3 - b3) / 2;
        for (var q = 0; q < 3; q++) P[q] -= (ff.n1[q] + ff.n2[q]) * shv;
      }
      Y[v * 3] = P[0]; Y[v * 3 + 1] = P[1]; Y[v * 3 + 2] = P[2];
    }
    var nOut = T.length, posA = new Float32Array(nOut * 3), uvA = TU ? new Float32Array(nOut * 2) : null;
    for (var o = 0; o < nOut; o++) { var w = T[o]; posA[o * 3] = Y[w * 3]; posA[o * 3 + 1] = Y[w * 3 + 1]; posA[o * 3 + 2] = Y[w * 3 + 2]; if (uvA) { uvA[o * 2] = TU[o * 2]; uvA[o * 2 + 1] = TU[o * 2 + 1]; } }
    var og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.BufferAttribute(posA, 3));
    if (uvA) og.setAttribute('uv', new THREE.BufferAttribute(uvA, 2));
    creaseNormals(THREE, og, CREASE_DEG);
    return { geometry: og, features: FE.length, chains: chains.length, capped: capped };
  }

  function meshRefine(X, T, CA, dims, pred, step, cap, rounds) {
    var lim = isFiniteNum(cap) && cap > 0 ? cap : Infinity, capped = false;
    function len(a, b) { return Math.hypot(X[b * 3] - X[a * 3], X[b * 3 + 1] - X[a * 3 + 1], X[b * 3 + 2] - X[a * 3 + 2]); }
    for (var round = 0; round < rounds; round++) {
      var want = [], seen = new Map(), nt = T.length / 3, t, e;
      for (t = 0; t < nt; t++) for (e = 0; e < 3; e++) {
        var a = T[t * 3 + e], b = T[t * 3 + (e + 1) % 3], k = a < b ? a + ',' + b : b + ',' + a;
        if (seen.has(k)) continue;
        var ok = len(a, b) > step && pred(a, b);
        seen.set(k, ok ? 1 : 0); if (ok) want.push(k);
      }
      if (!want.length) break;
      var room = Math.floor((lim - nt) / 2);
      if (room <= 0) { capped = true; break; }
      if (want.length > room) { capped = true; want = want.slice(0, room); }
      var mid = new Map();
      want.forEach(function (k2) { var ab = k2.split(','), a2 = +ab[0], b2 = +ab[1], id = X.length / 3; X.push((X[a2 * 3] + X[b2 * 3]) / 2, (X[a2 * 3 + 1] + X[b2 * 3 + 1]) / 2, (X[a2 * 3 + 2] + X[b2 * 3 + 2]) / 2); mid.set(k2, id); });
      var T2 = [], C2 = CA ? [] : null;
      for (t = 0; t < nt; t++) {
        var V = [T[t * 3], T[t * 3 + 1], T[t * 3 + 2]], U = null, M = [], MU = [], ns = 0;
        if (CA) { U = []; for (var c = 0; c < 3; c++) U.push(CA.slice((t * 3 + c) * dims, (t * 3 + c + 1) * dims)); }
        for (e = 0; e < 3; e++) {
          var va = V[e], vb = V[(e + 1) % 3], km = va < vb ? va + ',' + vb : vb + ',' + va, m = mid.get(km);
          M.push(m === undefined ? -1 : m); if (m !== undefined) ns++;
          MU.push(U ? U[e].map(function (x, j) { return (x + U[(e + 1) % 3][j]) / 2; }) : null);
        }
        emitSplit(V, U, M, MU, ns, T2, C2);
      }
      T = T2; CA = C2;
      if (capped) break;
    }
    return { T: T, CA: CA, capped: capped };
  }

  function emitSplit(V, U, M, MU, ns, T2, C2) {
    function C(j) { return [V[j], U ? U[j] : null]; }
    function Mi(j) { return [M[j], MU[j]]; }
    var out = [];
    if (ns === 0) out.push([C(0), C(1), C(2)]);
    else if (ns === 3) out.push([C(0), Mi(0), Mi(2)], [Mi(0), C(1), Mi(1)], [Mi(2), Mi(1), C(2)], [Mi(0), Mi(1), Mi(2)]);
    else {
      var r0 = 0;
      if (ns === 1) { while (M[r0] < 0) r0++; }
      else { while (M[(r0 + 2) % 3] >= 0) r0++; }
      var Cr = function (j) { return C((j + r0) % 3); }, Mr = function (j) { return Mi((j + r0) % 3); };
      if (ns === 1) out.push([Cr(0), Mr(0), Cr(2)], [Mr(0), Cr(1), Cr(2)]);
      else out.push([Mr(0), Cr(1), Mr(1)], [Cr(0), Mr(0), Mr(1)], [Cr(0), Mr(1), Cr(2)]);
    }
    out.forEach(function (tri) { tri.forEach(function (cn) { T2.push(cn[0]); if (C2) for (var j = 0; j < cn[1].length; j++) C2.push(cn[1][j]); }); });
  }


  function chamferBox(THREE, p, c) {
    var h = [Math.abs(num0(p.width)) / 2, Math.abs(num0(p.height)) / 2, Math.abs(num0(p.depth)) / 2];
    var k = Math.min(Math.abs(c), Math.min(h[0], Math.min(h[1], h[2])) * 0.45);
    if (!(k > 0)) return null;
    var pos = [], uvs = [];
    function num0(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
    function axisOf(n) {
      var a = Math.abs(n[0]), b = Math.abs(n[1]), d = Math.abs(n[2]);
      return (a >= b && a >= d) ? 0 : (b >= d ? 1 : 2);
    }
    function push(P, n) {
      pos.push(P[0], P[1], P[2]);
      var ax = axisOf(n);
      if (ax === 0) uvs.push(P[2], P[1]); else if (ax === 1) uvs.push(P[0], P[2]); else uvs.push(P[0], P[1]);
    }
    function tri(A, B, C, n) {
      var ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2];
      var vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      var cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (cx * n[0] + cy * n[1] + cz * n[2] < 0) { var t = B; B = C; C = t; }
      push(A, n); push(B, n); push(C, n);
    }
    function quad(A, B, C, D, n) { tri(A, B, C, n); tri(A, C, D, n); }
    var N, U, V, sg, N3, P0, P1, P2, P3;

    for (N = 0; N < 3; N++) {
      U = (N + 1) % 3; V = (N + 2) % 3;
      for (sg = -1; sg <= 1; sg += 2) {
        N3 = [0, 0, 0]; N3[N] = sg;
        var a = h[U] - k, b = h[V] - k;
        var mk = function (u, v) { var q = [0, 0, 0]; q[N] = sg * h[N]; q[U] = u; q[V] = v; return q; };
        quad(mk(-a, -b), mk(a, -b), mk(a, b), mk(-a, b), N3);
      }
    }

    for (N = 0; N < 3; N++) for (var M = N + 1; M < 3; M++) {
      var L = 3 - N - M;
      for (var sN = -1; sN <= 1; sN += 2) for (var sM = -1; sM <= 1; sM += 2) {
        var nn = [0, 0, 0]; nn[N] = sN; nn[M] = sM;
        var e = h[L] - k;
        var q1 = [0, 0, 0], q2 = [0, 0, 0], q3 = [0, 0, 0], q4 = [0, 0, 0];
        q1[L] = -e; q1[N] = sN * h[N]; q1[M] = sM * (h[M] - k);
        q2[L] = e; q2[N] = sN * h[N]; q2[M] = sM * (h[M] - k);
        q3[L] = e; q3[N] = sN * (h[N] - k); q3[M] = sM * h[M];
        q4[L] = -e; q4[N] = sN * (h[N] - k); q4[M] = sM * h[M];
        quad(q1, q2, q3, q4, nn);
      }
    }

    for (var sx = -1; sx <= 1; sx += 2) for (var sy = -1; sy <= 1; sy += 2) for (var sz = -1; sz <= 1; sz += 2) {
      var cn = [sx, sy, sz];
      P0 = [sx * h[0], sy * (h[1] - k), sz * (h[2] - k)];
      P1 = [sx * (h[0] - k), sy * h[1], sz * (h[2] - k)];
      P2 = [sx * (h[0] - k), sy * (h[1] - k), sz * h[2]];
      tri(P0, P1, P2, cn);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    g.userData = { jzMetricUv: true };
    return creaseNormals(THREE, g, CREASE_DEG);
  }
  var DEFAULT_EDGE_ID = 'chamfer', DEFAULT_EDGE_SIZE = 0.002;
  // v1 的内置 chamfer 依赖可选几何库。缺库时保留原网格，并在校验结果中说明。
  function legacyChamfer(ep, G) {
    return ep.id === 'chamfer' && ep.owner === 'builtin' && !(G && typeof G.RoundedBoxGeometry === 'function');
  }
  function roundedBoxGeometry(THREE, p, G) {
    if (G && typeof G.RoundedBoxGeometry === 'function') return new G.RoundedBoxGeometry(p.width, p.height, p.depth, p.segments, p.radius);
    var half = [p.width / 2, p.height / 2, p.depth / 2];
    var radius = Math.max(0, Math.min(p.radius, half[0], half[1], half[2]));
    var core = half.map(function (value) { return Math.max(0, value - radius); });
    var segments = Math.max(1, Math.round(p.segments));
    var steps = segments * 2 + 1;
    var positions = [], normals = [], uvs = [], indices = [];
    // 两侧各分 segments 段，中间跨过平面。所有相邻面共用相同的切点。
    function sample(axis, i) {
      var h = half[axis], c = core[axis];
      if (i === 0) return -h;
      if (i === steps) return h;
      if (radius === 0) return h * (2 * i / steps - 1);
      // 半径达到半边长时两个切点重合，保留中点，将多出的一段分到正半轴。
      if (c <= h * 1e-6) return h * (i - segments) / (i <= segments ? segments : segments + 1);
      // 投影后仍要能用 Float32 区分相邻点。只拉开采样间距，投影半径不变。
      var step = Math.max(radius / segments, h * 1e-6);
      return i <= segments ? -h + step * i : h - step * (steps - i);
    }
    function vertex(point, axis, sign, uAxis, vAxis) {
      var clamped = point.map(function (value, index) { return Math.max(-core[index], Math.min(core[index], value)); });
      var delta = point.map(function (value, index) { return value - clamped[index]; });
      var length = Math.hypot(delta[0], delta[1], delta[2]);
      var normal = length > 1e-12 ? delta.map(function (value) { return value / length; }) : [0, 0, 0];
      if (length > 1e-12) point = clamped.map(function (value, index) { return value + normal[index] * radius; });
      else normal[axis] = sign;
      positions.push(point[0], point[1], point[2]);
      normals.push(normal[0], normal[1], normal[2]);
      uvs.push(sign * point[uAxis], point[vAxis]);
    }
    for (var axis = 0; axis < 3; axis++) for (var side = -1; side <= 1; side += 2) {
      var uAxis = (axis + 1) % 3, vAxis = (axis + 2) % 3, start = positions.length / 3;
      for (var y = 0; y <= steps; y++) for (var x = 0; x <= steps; x++) {
        var point = [0, 0, 0];
        point[axis] = side * half[axis];
        point[uAxis] = sample(uAxis, x);
        point[vAxis] = sample(vAxis, y);
        vertex(point, axis, side, uAxis, vAxis);
      }
      for (var row = 0; row < steps; row++) for (var col = 0; col < steps; col++) {
        var a = start + row * (steps + 1) + col;
        var b = a + 1, d = a + steps + 1, c = d + 1;
        if (side > 0) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      }
    }
    var geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.userData = { jzMetricUv: true };
    return geometry;
  }
  var PRIM_BUILD = {
    BoxGeometry: function (c) {

      var THREE = c.THREE, p = c.p, G = c.G;
      if (!p.edge) {
        var lim0 = Math.min(Math.abs(p.width), Math.abs(p.height), Math.abs(p.depth)) / 2;
        var esz0 = typeof p.edgeSize === 'number' && p.edgeSize > 0 ? p.edgeSize : DEFAULT_EDGE_SIZE;
        var rad0 = Math.min(esz0, lim0 * 0.45);
        if (rad0 > 0) { var cn = chamferBox(THREE, p, rad0); if (cn) return cn; }
      }
      var ep = c.edgeProfile ? c.edgeProfile(p.edge || DEFAULT_EDGE_ID) : null;
      var esz = typeof p.edgeSize === 'number' && p.edgeSize > 0 ? p.edgeSize : (ep && ep.defaultSize || 0);
      if (ep && ep.kind === RECIPE_TYPE.ROUNDED && esz > 0 && !legacyChamfer(ep, G)) {
        var lim = Math.min(Math.abs(p.width), Math.abs(p.height), Math.abs(p.depth)) / 2;
        var rad = Math.min(esz, lim * 0.9);
        if (rad > 0) return roundedBoxGeometry(THREE, { width: p.width, height: p.height, depth: p.depth, segments: 2, radius: rad }, G);
      }
      if (ep && ep.kind === RECIPE_TYPE.CHIPPED && esz > 0) return chippedBox(THREE, p, esz, p.edgeDensity >= 0 ? p.edgeDensity : ep.defaultDensity, p.edgeSeed | 0);
      return new THREE.BoxGeometry(p.width, p.height, p.depth, p.widthSegments, p.heightSegments, p.depthSegments);
    },
    SphereGeometry: function (c) { var T = c.THREE, p = c.p; return new T.SphereGeometry(p.radius, p.widthSegments, p.heightSegments, p.phiStart, p.phiLength, p.thetaStart, p.thetaLength); },
    CylinderGeometry: function (c) { var T = c.THREE, p = c.p; return new T.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, p.radialSegments, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength); },
    ConeGeometry: function (c) { var T = c.THREE, p = c.p; return new T.ConeGeometry(p.radius, p.height, p.radialSegments, p.heightSegments, p.openEnded, p.thetaStart, p.thetaLength); },
    PlaneGeometry: function (c) { var T = c.THREE, p = c.p; return new T.PlaneGeometry(p.width, p.height, p.widthSegments, p.heightSegments); },
    CircleGeometry: function (c) { var T = c.THREE, p = c.p; return new T.CircleGeometry(p.radius, p.segments, p.thetaStart, p.thetaLength); },
    RingGeometry: function (c) { var T = c.THREE, p = c.p; return new T.RingGeometry(p.innerRadius, p.outerRadius, p.thetaSegments, p.phiSegments, p.thetaStart, p.thetaLength); },
    TorusGeometry: function (c) { var T = c.THREE, p = c.p; return new T.TorusGeometry(p.radius, p.tube, p.radialSegments, p.tubularSegments, p.arc); },
    TorusKnotGeometry: function (c) { var T = c.THREE, p = c.p; return new T.TorusKnotGeometry(p.radius, p.tube, p.tubularSegments, p.radialSegments, p.p, p.q); },
    CapsuleGeometry: function (c) { var T = c.THREE, p = c.p; return new T.CapsuleGeometry(p.radius, p.length, p.capSegments, p.radialSegments); },
    IcosahedronGeometry: function (c) { var T = c.THREE, p = c.p; return new T.IcosahedronGeometry(p.radius, p.detail); },
    OctahedronGeometry: function (c) { var T = c.THREE, p = c.p; return new T.OctahedronGeometry(p.radius, p.detail); },
    DodecahedronGeometry: function (c) { var T = c.THREE, p = c.p; return new T.DodecahedronGeometry(p.radius, p.detail); },
    TetrahedronGeometry: function (c) { var T = c.THREE, p = c.p; return new T.TetrahedronGeometry(p.radius, p.detail); },
    LatheGeometry: function (c) {
      var T = c.THREE, p = c.p;
      var ep = EDGES[str(p.edge)], points = ep && ep.kind === RECIPE_TYPE.ROUNDED ? roundedLoop(p, p.points, 'parameters', [], false) : p.points;
      var g = new T.LatheGeometry(points.map(function (pt) { return new T.Vector2(pt[0], pt[1]); }), p.segments, p.phiStart, p.phiLength);
      var cp = chipParamsOf(p);
      return cp ? chipMesh(T, g, cp.depth, cp.density, cp.seed, LEAF_SPECS.LatheGeometry.triangles(p)).geometry : g;
    },
    RoundedBoxGeometry: function (c) {
      return roundedBoxGeometry(c.THREE, c.p, c.G);
    },
  };
  function normPrim(entry) {
    var e = isPlain(entry) ? entry : null;
    if (!e) return null;
    var id = str(e.id);

    if (!/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(id)) return null;
    if (!isPlain(e.params)) return null;
    if (typeof e.triangles !== 'function') return null;
    if (e.build !== undefined && e.build !== null && typeof e.build !== 'function') return null;
    return {
      id: id,
      label: str(e.label),
      params: e.params,
      triangles: e.triangles,
      external: e.external === true,
      build: typeof e.build === 'function' ? e.build : null,

      size: typeof e.size === 'function' ? e.size : null,
      open: e.open === true,
    };
  }

  function meshTopology(g) {
    var P = g && g.getAttribute && g.getAttribute('position');
    if (!P) return null;
    var ix = g.index ? g.index.array : null, T = Math.floor((ix ? ix.length : P.count) / 3), n = P.count;
    var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], finite = true, i, k;
    for (i = 0; i < n; i++) for (k = 0; k < 3; k++) { var x = P.getComponent(i, k); if (!isFinite(x)) finite = false; else { if (x < lo[k]) lo[k] = x; if (x > hi[k]) hi[k] = x; } }
    if (!finite || !n) return { tris: T, finite: finite, open: 0, nonManifold: 0, conflicts: 0, volume: 0, degenerate: 0, edges: new Map(), min: lo, max: hi };
    var dg = Math.sqrt((hi[0] - lo[0]) * (hi[0] - lo[0]) + (hi[1] - lo[1]) * (hi[1] - lo[1]) + (hi[2] - lo[2]) * (hi[2] - lo[2])) || 1, q = dg * 1e-6;
    var weldMap = new Map(), weld = new Int32Array(n), nw = 0;
    for (i = 0; i < n; i++) {
      var key = Math.round(P.getX(i) / q) + ',' + Math.round(P.getY(i) / q) + ',' + Math.round(P.getZ(i) / q);
      var w = weldMap.get(key); if (w === undefined) { w = nw++; weldMap.set(key, w); } weld[i] = w;
    }
    var edges = new Map(), vol = 0, degenerate = 0;
    function use(u, v, t) {
      var ek = u < v ? u * nw + v : v * nw + u, rec = edges.get(ek);
      if (!rec) { rec = { a: Math.min(u, v), b: Math.max(u, v), uses: [] }; edges.set(ek, rec); }
      rec.uses.push(t, u < v ? 1 : -1);
    }
    for (var t = 0; t < T; t++) {
      var i0 = ix ? ix[3 * t] : 3 * t, i1 = ix ? ix[3 * t + 1] : 3 * t + 1, i2 = ix ? ix[3 * t + 2] : 3 * t + 2;
      var ax = P.getX(i0), ay = P.getY(i0), az = P.getZ(i0), bx = P.getX(i1), by = P.getY(i1), bz = P.getZ(i1), cx = P.getX(i2), cy = P.getY(i2), cz = P.getZ(i2);
      vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      var w0 = weld[i0], w1 = weld[i1], w2 = weld[i2];
      if (w0 === w1 || w1 === w2 || w0 === w2) { degenerate++; continue; }
      use(w0, w1, t); use(w1, w2, t); use(w2, w0, t);
    }
    var open = 0, nonManifold = 0, conflicts = 0;
    edges.forEach(function (r) {
      var c = r.uses.length / 2;
      if (c === 1) open++;
      else if (c > 2) nonManifold++;
      else if (r.uses[1] === r.uses[3]) conflicts++;
    });
    return { tris: T, finite: true, open: open, nonManifold: nonManifold, conflicts: conflicts, volume: vol, degenerate: degenerate, edges: edges, weld: weld, min: lo, max: hi };
  }
  function orientGeometry(g) {
    var topo = meshTopology(g);
    if (!topo || !topo.finite || !topo.tris) return { flipped: 0, topo: topo };
    if (!topo.conflicts && !(topo.volume < 0 && !topo.open && !topo.nonManifold)) return { flipped: 0, topo: topo };
    var T = topo.tris, sign = new Int8Array(T), comp = new Int32Array(T), adj = [], t;
    for (t = 0; t < T; t++) { adj.push([]); comp[t] = -1; }
    var openTri = new Uint8Array(T);
    topo.edges.forEach(function (r) {
      if (r.uses.length === 4) { adj[r.uses[0]].push(r.uses[2], r.uses[1], r.uses[3]); adj[r.uses[2]].push(r.uses[0], r.uses[3], r.uses[1]); }
      else for (var u = 0; u < r.uses.length; u += 2) openTri[r.uses[u]] = 1;
    });
    var comps = [];
    for (t = 0; t < T; t++) {
      if (comp[t] >= 0) continue;
      var id = comps.length, members = [t], head = 0; comp[t] = id; sign[t] = 1;
      while (head < members.length) {
        var cur = members[head++], L = adj[cur];

        for (var j = 0; j < L.length; j += 3) {
          var nb = L[j];
          if (comp[nb] < 0) { comp[nb] = id; sign[nb] = -L[j + 1] * sign[cur] * L[j + 2]; members.push(nb); }
        }
      }
      comps.push(members);
    }
    var P = g.getAttribute('position'), ix0 = g.index ? g.index.array : null;
    function vi(tt, c) { return ix0 ? ix0[3 * tt + c] : 3 * tt + c; }

    comps.forEach(function (m) {
      var closed = true, vol = 0, keep = 0;
      m.forEach(function (tt) {
        if (openTri[tt]) closed = false;
        if (sign[tt] > 0) keep++;
        var i0 = vi(tt, 0), i1 = vi(tt, 1), i2 = vi(tt, 2);
        vol += sign[tt] * (P.getX(i0) * (P.getY(i1) * P.getZ(i2) - P.getZ(i1) * P.getY(i2)) - P.getY(i0) * (P.getX(i1) * P.getZ(i2) - P.getZ(i1) * P.getX(i2)) + P.getZ(i0) * (P.getX(i1) * P.getY(i2) - P.getY(i1) * P.getX(i2))) / 6;
      });
      if (closed ? vol < 0 : keep * 2 < m.length) m.forEach(function (tt) { sign[tt] = -sign[tt]; });
    });
    var flippedTris = [];
    for (t = 0; t < T; t++) if (sign[t] < 0) flippedTris.push(t);
    if (!flippedTris.length) return { flipped: 0, topo: topo };
    if (!g.index) { var idn = []; for (t = 0; t < P.count; t++) idn.push(t); g.setIndex(idn); }
    var ix = g.index.array;
    flippedTris.forEach(function (tt) { var tmp = ix[3 * tt + 1]; ix[3 * tt + 1] = ix[3 * tt + 2]; ix[3 * tt + 2] = tmp; });
    g.index.needsUpdate = true;
    if (typeof g.computeVertexNormals === 'function') g.computeVertexNormals();
    g.userData = g.userData || {};
    g.userData.primOrient = { flipped: flippedTris.length, tris: T, flippedTris: flippedTris.slice(0, 4096) };
    return { flipped: flippedTris.length, topo: topo, flippedTris: flippedTris };
  }
  function autoOriented(build) {
    return function (c) {
      var g = build(c);
      if (g && g.isBufferGeometry) { try { orientGeometry(g); } catch (e) {  } }
      return g;
    };
  }
  function registerPrimitive(entry, owner) {
    var e = normPrim(entry);
    if (!e) return { ok: false, errors: [{ code: 'primitive-invalid', message: '图元要 {id, params, triangles(p), build?({THREE,G,p})}，id 是 three 构造器那种写法' }] };
    var cur = LEAF_SPECS[e.id];

    if (cur && cur.owner && cur.owner !== 'builtin' && str(owner) !== cur.owner) return { ok: false, errors: [{ code: 'primitive-taken', message: '图元「' + e.id + '」已被占用' }] };
    if (cur && cur.builtin) return { ok: false, errors: [{ code: 'primitive-builtin', message: '图元「' + e.id + '」是随包的基础图元，不能覆盖' }] };
    e.owner = str(owner) || 'user';
    if (e.owner === 'builtin') e.builtin = true;

    else if (e.build) { e.rawBuild = e.build; e.build = autoOriented(e.build); }
    LEAF_SPECS[e.id] = e;
    return { ok: true, id: e.id };
  }
  function unregisterPrimitive(id, owner) {
    var e = LEAF_SPECS[str(id)];
    if (!e || e.builtin || e.owner === 'builtin' || (owner && str(owner) !== e.owner)) return false;
    delete LEAF_SPECS[str(id)];
    return true;
  }
  function primitiveIds() { return Object.keys(LEAF_SPECS).sort(); }
  function primitiveOf(id) { return LEAF_SPECS[str(id)] || null; }

  Object.keys(LEAF_SPECS).forEach(function (id) {
    var raw = LEAF_SPECS[id];
    registerPrimitive({ id: id, params: raw.params, triangles: raw.triangles, external: raw.external === true, open: raw.open === true, build: PRIM_BUILD[id] || null }, 'builtin');
  });

  function rockRng(seed) { var x = (seed >>> 0) || 1; return function () { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
  function rockNoise3(rnd) {

    var P = [], i; for (i = 0; i < 256; i++) P.push(rnd());
    var h = function (x, y, z) { return P[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 255]; };
    var sm = function (t) { return t * t * (3 - 2 * t); };
    return function (x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = sm(x - xi), yf = sm(y - yi), zf = sm(z - zi);
      var l = function (a, b, t) { return a + (b - a) * t; };
      return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), xf), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
        l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf), zf) * 2 - 1;
    };
  }
  function buildRock(c) {
    var T = c.THREE, p = c.p;
    var g = new T.IcosahedronGeometry(1, Math.max(1, Math.min(4, p.detail | 0)));

    var BGU = (c.G && c.G.BufferGeometryUtils) || T.BufferGeometryUtils;
    if (BGU && typeof BGU.mergeVertices === 'function') { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = BGU.mergeVertices(g); }
    else {
      var src = g.getAttribute('position'), map = {}, verts = [], index = [];
      for (var q = 0; q < src.count; q++) { var key = src.getX(q).toFixed(5) + ',' + src.getY(q).toFixed(5) + ',' + src.getZ(q).toFixed(5); if (map[key] === undefined) { map[key] = verts.length / 3; verts.push(src.getX(q), src.getY(q), src.getZ(q)); } index.push(map[key]); }
      g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(verts), 3)); g.setIndex(index);
    }
    var pos = g.getAttribute('position'), n = pos.count, rnd = rockRng(p.seed), noise = rockNoise3(rnd), k, i;

    for (i = 0; i < n; i++) {
      var x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      var d = 1 + p.bump * (noise(x * 1.7 + 11, y * 1.7 + 23, z * 1.7 + 37) * 0.7 + noise(x * 4.1, y * 4.1, z * 4.1) * 0.3);
      pos.setXYZ(i, x * d, y * d, z * d);
    }

    var cuts = Math.round(p.angular * 14);
    for (k = 0; k < cuts; k++) {
      var th = rnd() * Math.PI * 2, ph = Math.acos(2 * rnd() - 1), nx = Math.sin(ph) * Math.cos(th), ny = Math.cos(ph), nz = Math.sin(ph) * Math.sin(th);
      var dist = 0.72 + rnd() * 0.22;
      for (i = 0; i < n; i++) {
        var px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i), dd = px * nx + py * ny + pz * nz - dist;
        if (dd > 0) pos.setXYZ(i, px - nx * dd, py - ny * dd, pz - nz * dd);
      }
    }

    var idx = g.index, iters = Math.round(p.weather * 4);
    if (idx && iters > 0) {
      var nb = []; for (i = 0; i < n; i++) nb.push({});
      for (k = 0; k < idx.count; k += 3) { var a0 = idx.getX(k), a1 = idx.getX(k + 1), a2 = idx.getX(k + 2); nb[a0][a1] = nb[a0][a2] = nb[a1][a0] = nb[a1][a2] = nb[a2][a0] = nb[a2][a1] = 1; }
      for (var it = 0; it < iters; it++) {
        var next = new Float32Array(n * 3);
        for (i = 0; i < n; i++) {
          var keys = Object.keys(nb[i]), sx = 0, sy = 0, sz = 0;
          keys.forEach(function (q) { q = +q; sx += pos.getX(q); sy += pos.getY(q); sz += pos.getZ(q); });
          var m = keys.length || 1;
          next[i * 3] = pos.getX(i) * 0.5 + sx / m * 0.5; next[i * 3 + 1] = pos.getY(i) * 0.5 + sy / m * 0.5; next[i * 3 + 2] = pos.getZ(i) * 0.5 + sz / m * 0.5;
        }
        for (i = 0; i < n; i++) pos.setXYZ(i, next[i * 3], next[i * 3 + 1], next[i * 3 + 2]);
      }
    }

    var minY = Infinity, box = new T.Box3();
    for (i = 0; i < n; i++) { var yy = pos.getY(i); if (yy < -0.55) pos.setY(i, -0.55); }
    pos.needsUpdate = true; g.computeBoundingBox(); box.copy(g.boundingBox);
    var sx2 = p.width / Math.max(1e-6, box.max.x - box.min.x), sy2 = p.height / Math.max(1e-6, box.max.y - box.min.y), sz2 = p.depth / Math.max(1e-6, box.max.z - box.min.z);
    g.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
    g.scale(sx2, sy2, sz2);
    g.computeVertexNormals();
    return g;
  }
  registerPrimitive({
    id: 'RockGeometry', label: '石头',
    params: {
      width: { kind: 'number', def: 1, min: 0.02, max: 50 }, height: { kind: 'number', def: 0.7, min: 0.02, max: 50 }, depth: { kind: 'number', def: 0.8, min: 0.02, max: 50 },
      angular: { kind: 'number', def: 0.5, min: 0, max: 1 }, weather: { kind: 'number', def: 0.3, min: 0, max: 1 }, bump: { kind: 'number', def: 0.18, min: 0, max: 0.5 },
      detail: { kind: 'number', def: 2, min: 1, max: 4, int: true }, seed: { kind: 'number', def: 1, min: 0, max: 2147483647, int: true },
    },
    triangles: function (p) { return 20 * Math.pow(4, Math.max(1, Math.min(4, p.detail | 0))); },
    build: buildRock,
  }, 'builtin');


  var SHAPE_MAX_POINTS = 1024, SHAPE_MAX_HOLES = 64;
  registerPrimitive({
    id: 'ShapeExtrudeGeometry', label: '轮廓挤出',
    params: {
      outer: { kind: 'points', def: [[0, 0], [1, 0], [1, 1], [0, 1]], min: 3, max: SHAPE_MAX_POINTS },
      holes: { kind: 'loops', def: [], max: SHAPE_MAX_HOLES, points: SHAPE_MAX_POINTS },
      depth: { kind: 'number', def: 0.1, min: 0.0001, max: 1000 },

      edge: { kind: 'string', def: 'sharp', max: 32 },
      edgeSize: { kind: 'number', def: 0, min: 0, max: 0.25 },
      edgeDensity: { kind: 'number', def: -1, min: -1, max: 1 },
      edgeSeed: { kind: 'number', def: 0, min: 0, max: 65535, int: true },
    },
    triangles: function (p) {
      var n = (p.outer ? p.outer.length : 4);
      (p.holes || []).forEach(function (h) { n += h.length; });
      var cp = chipParamsOf(p);
      return cp ? chipMeshTriCap(4 * n, chipFeatureLenExtrude([p.outer || []].concat(p.holes || []), p.depth), cp.depth) : 4 * n;
    },
    build: function (c) {
      var T = c.THREE, p = c.p;
      var toV = function (pt) { return new T.Vector2(pt[0], pt[1]); };

      var outerV = p.outer.map(toV), cw = T.ShapeUtils.isClockWise(outerV);
      var shape = new T.Shape(outerV);
      (p.holes || []).forEach(function (h) { var hv = h.map(toV); if (T.ShapeUtils.isClockWise(hv) === cw) hv.reverse(); shape.holes.push(new T.Path(hv)); });
      var g = new T.ExtrudeGeometry(shape, { depth: p.depth, steps: 1, bevelEnabled: false, curveSegments: 1 });
      var cp = chipParamsOf(p);
      if (!cp) return g;
      var nP = p.outer.length; (p.holes || []).forEach(function (h) { nP += h.length; });
      return chipMesh(T, g, cp.depth, cp.density, cp.seed, chipMeshTriCap(4 * nP, chipFeatureLenExtrude([p.outer].concat(p.holes || []), p.depth), cp.depth)).geometry;
    },
  }, 'builtin');


  var CURVE = { maxCtl: 256, maxStations: 512, tolDef: 0.003, tolMin: 0.0005, depth: 10, filletSegMax: 8, sectionsMax: 16, profileMax: 256 };
  var PATH_KINDS = ['polyline', 'catmull', 'bezier', 'arc', 'catenary'];
  function cv3ok(p) { return Array.isArray(p) && p.length === 3 && isFiniteNum(p[0]) && isFiniteNum(p[1]) && isFiniteNum(p[2]) && Math.abs(p[0]) <= 10000 && Math.abs(p[1]) <= 10000 && Math.abs(p[2]) <= 10000; }
  function normPath(v) {
    if (!isPlain(v)) return { ok: false, why: '路径要是对象 {kind, …}；kind 可选 ' + PATH_KINDS.join(' / ') };
    var kind = str(v.kind);
    if (PATH_KINDS.indexOf(kind) < 0) return { ok: false, why: '路径 kind 要是 ' + PATH_KINDS.join(' / ') + '（收到 ' + JSON.stringify(v.kind) + '）' };
    var allow = { polyline: ['points', 'closed'], catmull: ['points', 'closed', 'alpha'], bezier: ['points', 'order'], arc: ['radius', 'start', 'end', 'center', 'plane'], catenary: ['span', 'sag'] }[kind].concat(['kind', 'tol', 'up']);
    var bad = Object.keys(v).filter(function (k) { return allow.indexOf(k) < 0; });
    if (bad.length) return { ok: false, why: kind + ' 路径不认字段 ' + bad.join(' / ') + '；只认 ' + allow.join(' / ') };
    var out = { kind: kind };
    if (v.tol !== undefined) { if (!(isFiniteNum(v.tol) && v.tol >= CURVE.tolMin && v.tol <= 1)) return { ok: false, why: 'tol 是弦高误差（米），' + CURVE.tolMin + '..1' }; out.tol = v.tol; }
    if (v.up !== undefined) { if (!cv3ok(v.up) || Math.hypot(v.up[0], v.up[1], v.up[2]) < 1e-9) return { ok: false, why: 'up 要是非零的 [x,y,z]' }; out.up = v.up.slice(); }
    if (kind === RECIPE_TYPE.POLYLINE || kind === RECIPE_TYPE.CATMULL || kind === RECIPE_TYPE.BEZIER) {
      var pts = v.points;
      if (!Array.isArray(pts) || pts.length < 2 || pts.length > CURVE.maxCtl) return { ok: false, why: kind + ' 要 2..' + CURVE.maxCtl + ' 个 [x,y,z] 点' };
      for (var i = 0; i < pts.length; i++) if (!cv3ok(pts[i])) return { ok: false, why: 'points[' + i + '] 要是 [x,y,z] 三个数字（绝对值 ≤ 10000）' };
      out.points = pts.map(function (p) { return [p[0], p[1], p[2]]; });
      if (v.closed !== undefined) { if (typeof v.closed !== 'boolean') return { ok: false, why: 'closed 要是 true/false' }; if (v.closed) out.closed = true; }
      if (out.closed && out.points.length < 3) return { ok: false, why: '闭合路径至少 3 个点' };
      if (kind === RECIPE_TYPE.CATMULL && v.alpha !== undefined) { if (!(isFiniteNum(v.alpha) && v.alpha >= 0 && v.alpha <= 1)) return { ok: false, why: 'alpha 0..1（0 均匀 / 0.5 向心 / 1 弦长）' }; out.alpha = v.alpha; }
      if (kind === RECIPE_TYPE.BEZIER) {
        var ord = v.order === undefined ? 3 : v.order;
        if (ord !== 2 && ord !== 3) return { ok: false, why: 'bezier 的 order 是 2（二次）或 3（三次）' };
        if ((out.points.length - 1) % ord !== 0 || out.points.length < ord + 1) return { ok: false, why: order3Msg(ord, out.points.length) };
        out.order = ord;
      }
    } else if (kind === RECIPE_TYPE.ARC) {
      if (!(isFiniteNum(v.radius) && v.radius > 0 && v.radius <= 1000)) return { ok: false, why: 'arc 的 radius 要在 (0, 1000]' };
      if (!isFiniteNum(v.start) || !isFiniteNum(v.end) || Math.abs(v.end - v.start) < 1e-6 || Math.abs(v.end - v.start) > PI2 + 1e-9) return { ok: false, why: 'arc 的 start / end 是弧度，跨度 (0, 2π]' };
      out.radius = v.radius; out.start = v.start; out.end = v.end;
      if (v.center !== undefined) { if (!cv3ok(v.center)) return { ok: false, why: 'center 要是 [x,y,z]' }; out.center = v.center.slice(); }
      if (v.plane !== undefined) { if (['xy', 'xz', 'yz'].indexOf(v.plane) < 0) return { ok: false, why: 'plane 是 xy / xz / yz' }; out.plane = v.plane; }
    } else {
      if (!(isFiniteNum(v.span) && v.span > 0 && v.span <= 1000)) return { ok: false, why: 'catenary 的 span（跨距，米）要在 (0, 1000]' };
      if (!(isFiniteNum(v.sag) && v.sag > 0 && v.sag <= 10 * v.span)) return { ok: false, why: 'catenary 的 sag（中点垂度，米）要 > 0 且不超过 10 倍跨距' };
      out.span = v.span; out.sag = v.sag;
    }
    return { ok: true, path: out };
  }
  function order3Msg(ord, n) { return 'bezier order=' + ord + ' 的点数要是 ' + ord + '·k + 1（首点 + 每段 ' + ord + ' 个；收到 ' + n + ' 个）'; }

  function catenaryA(span, sag) {
    var h = span / 2, lo = Math.log(1e-6 * h + 1e-12), hi = Math.log(1e6 * h + 1);
    var f = function (a) { var x = h / a; return x > 700 ? Infinity : a * (Math.cosh(x) - 1); };
    for (var i = 0; i < 80; i++) { var mid = (lo + hi) / 2; if (f(Math.exp(mid)) > sag) lo = mid; else hi = mid; }
    return Math.exp((lo + hi) / 2);
  }
  function pathTol(P) { return P.tol !== undefined ? P.tol : CURVE.tolDef; }

  function pathEval(P) {
    if (P.kind === RECIPE_TYPE.CATENARY) {
      var a = catenaryA(P.span, P.sag), h = P.span / 2, c0 = a * Math.cosh(h / a);
      return { pieces: 2, at: function (k, t) { var x = -h + (k + t) / 2 * P.span; return [x, a * Math.cosh(x / a) - c0, 0]; } };
    }
    var pts = P.points, n = pts.length;
    if (P.kind === RECIPE_TYPE.BEZIER) {
      var o = P.order;
      return { pieces: (n - 1) / o, at: function (k, t) {
        var b = pts.slice(k * o, k * o + o + 1), u = 1 - t, w = o === 2 ? [u * u, 2 * u * t, t * t] : [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        return [0, 1, 2].map(function (c) { var s = 0; for (var j = 0; j < w.length; j++) s += w[j] * b[j][c]; return s; });
      } };
    }

    var closed = !!P.closed, alpha = P.alpha === undefined ? 0.5 : P.alpha;
    var get = function (i) {
      if (closed) return pts[((i % n) + n) % n];
      if (i < 0) return [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1], 2 * pts[0][2] - pts[1][2]];
      if (i > n - 1) return [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1], 2 * pts[n - 1][2] - pts[n - 2][2]];
      return pts[i];
    };
    var dt = function (p, q) { var d = Math.pow(Math.pow(q[0] - p[0], 2) + Math.pow(q[1] - p[1], 2) + Math.pow(q[2] - p[2], 2), alpha / 2); return d < 1e-4 ? 1 : d; };
    return { pieces: closed ? n : n - 1, at: function (k, t) {
      var p0 = get(k - 1), p1 = get(k), p2 = get(k + 1), p3 = get(k + 2);
      var d0 = dt(p0, p1), d1 = dt(p1, p2), d2 = dt(p2, p3);
      if (d1 < 1e-4) d1 = 1; if (d0 < 1e-4) d0 = d1; if (d2 < 1e-4) d2 = d1;
      return [0, 1, 2].map(function (c) {
        var t1 = ((p1[c] - p0[c]) / d0 - (p2[c] - p0[c]) / (d0 + d1) + (p2[c] - p1[c]) / d1) * d1;
        var t2 = ((p2[c] - p1[c]) / d1 - (p3[c] - p1[c]) / (d1 + d2) + (p3[c] - p2[c]) / d2) * d1;
        var c0 = p1[c], c1 = t1, c2 = -3 * p1[c] + 3 * p2[c] - 2 * t1 - t2, c3 = 2 * p1[c] - 2 * p2[c] + t1 + t2;
        return c0 + t * (c1 + t * (c2 + t * c3));
      });
    } };
  }
  function segDist(p, a, b) {
    var ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    var t = L2 > 1e-18 ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2)) : 0;
    return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
  }

  function flattenPath(raw) {
    var np = normPath(raw);
    if (!np.ok) return { ok: false, why: np.why };
    var P = np.path, tol = pathTol(P), pts;
    if (P.kind === RECIPE_TYPE.POLYLINE) pts = P.points.map(function (p) { return p.slice(); });
    for (var guard = 0; !pts && guard < 12; guard++, tol *= 2) {
      var out = [];
      if (P.kind === RECIPE_TYPE.ARC) {
        var sw = P.end - P.start, r = P.radius, c = P.center || [0, 0, 0], pl = P.plane || 'xy';
        var stepA = 2 * Math.acos(Math.max(-1, 1 - Math.min(tol, r) / r)), n = Math.max(1, Math.ceil(Math.abs(sw) / stepA - 1e-9));
        for (var i = 0; i <= n; i++) {
          var a = P.start + sw * i / n, ca = r * Math.cos(a), sa = r * Math.sin(a);
          out.push(pl === 'xy' ? [c[0] + ca, c[1] + sa, c[2]] : pl === 'xz' ? [c[0] + ca, c[1], c[2] + sa] : [c[0], c[1] + ca, c[2] + sa]);
        }
      } else {
        var E = pathEval(P);
        out.push(E.at(0, 0));
        var rec = function (k, t0, t1, p0, p1, d) {
          var tm = (t0 + t1) / 2, pm = E.at(k, tm), q1 = E.at(k, t0 + (t1 - t0) / 4), q3 = E.at(k, t0 + 3 * (t1 - t0) / 4);
          var err = Math.max(segDist(pm, p0, p1), segDist(q1, p0, p1), segDist(q3, p0, p1));
          if (err > tol && d < CURVE.depth) { rec(k, t0, tm, p0, pm, d + 1); rec(k, tm, t1, pm, p1, d + 1); } else out.push(p1);
        };
        for (var k = 0; k < E.pieces; k++) { var pa = E.at(k, 0), pb = E.at(k, 0.5), pc = E.at(k, 1); rec(k, 0, 0.5, pa, pb, 1); rec(k, 0.5, 1, pb, pc, 1); }
        if (P.closed) out.pop();
      }
      if (out.length <= CURVE.maxStations) pts = out;
    }
    if (!pts) return { ok: false, why: '路径展平后点数超过 ' + CURVE.maxStations };

    var clean = [pts[0]];
    for (var q = 1; q < pts.length; q++) { var lp = clean[clean.length - 1]; if (Math.hypot(pts[q][0] - lp[0], pts[q][1] - lp[1], pts[q][2] - lp[2]) > 1e-7) clean.push(pts[q]); }
    var closed = !!P.closed && clean.length >= 3;
    if (closed) { var f0 = clean[0], fl = clean[clean.length - 1]; if (Math.hypot(f0[0] - fl[0], f0[1] - fl[1], f0[2] - fl[2]) <= 1e-7) clean.pop(); }
    if (clean.length < 2) return { ok: false, why: '路径长度为 0' };
    var L = 0; for (var s = 1; s < clean.length; s++) L += Math.hypot(clean[s][0] - clean[s - 1][0], clean[s][1] - clean[s - 1][1], clean[s][2] - clean[s - 1][2]);
    if (closed) L += Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1], clean[0][2] - clean[clean.length - 1][2]);
    return { ok: true, points: clean, closed: closed, length: L, tol: tol, up: P.up || [0, 1, 0], smooth: P.kind !== RECIPE_TYPE.POLYLINE };
  }
  function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function vcross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function vnorm(a) { var l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; }
  function vaxpy(a, s, b) { return [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]]; }

  function pathFrames(F) {
    var P = F.points, n = P.length, closed = F.closed, segs = closed ? n : n - 1, i;
    var dir = [];
    for (i = 0; i < segs; i++) dir.push(vnorm(vsub(P[(i + 1) % n], P[i])));
    var T = [], miter = [];
    for (i = 0; i < n; i++) {
      var din = closed ? dir[(i - 1 + segs) % segs] : (i > 0 ? dir[i - 1] : null), dout = closed ? dir[i % segs] : (i < segs ? dir[i] : null);
      if (din && dout) {
        var bis = vnorm([din[0] + dout[0], din[1] + dout[1], din[2] + dout[2]]);
        if (vdot(bis, bis) < 0.5) bis = dout;
        T.push(bis);
        var ch = Math.max(0.25, vdot(bis, dout)), bend = vsub(dout, din), bperp = vnorm(vaxpy(bend, -vdot(bend, bis), bis));
        miter.push(ch < 1 - 1e-9 && vdot(bperp, bperp) > 0.5 ? { f: 1 / ch, b: bperp } : null);
      } else { T.push(din || dout); miter.push(null); }
    }

    if (!closed && F.smooth && n >= 3) {
      var r0 = vdot(dir[0], T[1]), rn = vdot(dir[segs - 1], T[n - 2]);
      T[0] = vnorm(vaxpy([-T[1][0], -T[1][1], -T[1][2]], 2 * r0, dir[0]));
      T[n - 1] = vnorm(vaxpy([-T[n - 2][0], -T[n - 2][1], -T[n - 2][2]], 2 * rn, dir[segs - 1]));
    }
    var up = vnorm(F.up), U0 = vaxpy(up, -vdot(up, T[0]), T[0]);
    if (Math.hypot(U0[0], U0[1], U0[2]) < 1e-6) { U0 = vaxpy([1, 0, 0], -T[0][0], T[0]); if (Math.hypot(U0[0], U0[1], U0[2]) < 1e-6) U0 = vaxpy([0, 0, 1], -T[0][2], T[0]); }
    U0 = vnorm(U0);
    var U = [U0];
    var steps = closed ? n : n - 1;
    for (i = 0; i < steps; i++) {
      var j = (i + 1) % n, Tj = T[j], r;
      var v1 = vsub(P[j], P[i]), c1 = vdot(v1, v1);
      if (c1 < 1e-18) { U.push(U[i]); continue; }
      var rL = vaxpy(U[i], -2 / c1 * vdot(v1, U[i]), v1), tL = vaxpy(T[i], -2 / c1 * vdot(v1, T[i]), v1);
      var v2 = vsub(Tj, tL), c2 = vdot(v2, v2);
      r = c2 < 1e-18 ? rL : vaxpy(rL, -2 / c2 * vdot(v2, rL), v2);
      r = vnorm(vaxpy(r, -vdot(r, Tj), Tj));
      U.push(r);
    }
    var s = [0];
    for (i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
    var Ltot = F.length;
    if (closed) {

      var Ue = U[n], ang = Math.atan2(vdot(vcross(U[0], Ue), T[0]), vdot(U[0], Ue));
      for (i = 0; i < n; i++) {
        var th = -ang * s[i] / Ltot, Si = vcross(T[i], U[i]);
        U[i] = vnorm(vaxpy([U[i][0] * Math.cos(th), U[i][1] * Math.cos(th), U[i][2] * Math.cos(th)], Math.sin(th), Si));
      }
    }
    var out = [];
    for (i = 0; i < n; i++) out.push({ p: P[i], T: T[i], U: U[i], S: vcross(T[i], U[i]), s: s[i], miter: miter[i] });
    return out;
  }

  function area2(lp) { var a = 0; for (var i = 0; i < lp.length; i++) { var p = lp[i], q = lp[(i + 1) % lp.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function orient(lp, ccw) { var c = lp.map(function (p) { return [p[0], p[1]]; }); if ((area2(c) > 0) !== ccw) c.reverse(); return c; }

  function filletLoop(lp, r, tol, edgeMask, closed) {
    if (!(r > 0)) return lp;
    var n = lp.length, out = [], first = closed === false ? 1 : 0, end = closed === false ? n - 1 : n;
    for (var i = 0; i < n; i++) {
      var selected = edgeMaskHas(edgeMask, i);
      if (!selected || i < first || i >= end) { out.push(lp[i]); continue; }
      var A = lp[(i - 1 + n) % n], C = lp[i], B = lp[(i + 1) % n];
      var li = Math.hypot(C[0] - A[0], C[1] - A[1]), lo = Math.hypot(B[0] - C[0], B[1] - C[1]);
      if (li < 1e-9 || lo < 1e-9) { out.push(C); continue; }
      var din = [(C[0] - A[0]) / li, (C[1] - A[1]) / li], dout = [(B[0] - C[0]) / lo, (B[1] - C[1]) / lo];
      var cr = din[0] * dout[1] - din[1] * dout[0], th = Math.acos(Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1])));
      if (th < 1e-3) { out.push(C); continue; }
      var d = r * Math.tan(th / 2), rr = r;
      var P0 = [C[0] - din[0] * d, C[1] - din[1] * d], sg = cr > 0 ? 1 : -1, nrm = [-din[1] * sg, din[0] * sg], O = [P0[0] + nrm[0] * rr, P0[1] + nrm[1] * rr];
      var seg = Math.max(1, Math.min(CURVE.filletSegMax, Math.ceil(th / (2 * Math.acos(Math.max(-1, 1 - Math.min(tol, rr) / rr))))));
      var v0 = [P0[0] - O[0], P0[1] - O[1]];
      for (var k = 0; k <= seg; k++) { var a = sg * th * k / seg, ca = Math.cos(a), sa = Math.sin(a); out.push([O[0] + v0[0] * ca - v0[1] * sa, O[1] + v0[0] * sa + v0[1] * ca]); }
    }
    return out;
  }
  function roundedLoopLimit(lp, edgeMask, closed) {
    var n = lp.length, factor = [], first = closed === false ? 1 : 0, end = closed === false ? n - 1 : n, maxRadius = Infinity;
    for (var i = 0; i < n; i++) {
      factor[i] = 0;
      if (i < first || i >= end || !edgeMaskHas(edgeMask, i)) continue;
      var A = lp[(i - 1 + n) % n], C = lp[i], B = lp[(i + 1) % n];
      var li = Math.hypot(C[0] - A[0], C[1] - A[1]), lo = Math.hypot(B[0] - C[0], B[1] - C[1]);
      if (li < 1e-9 || lo < 1e-9) continue;
      var dot = ((C[0] - A[0]) * (B[0] - C[0]) + (C[1] - A[1]) * (B[1] - C[1])) / (li * lo);
      var turn = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (turn >= 1e-3) factor[i] = Math.tan(turn / 2);
    }
    for (var e = closed === false ? 0 : 0; e < (closed === false ? n - 1 : n); e++) {
      var j = (e + 1) % n, len = Math.hypot(lp[j][0] - lp[e][0], lp[j][1] - lp[e][1]), sum = factor[e] + factor[j];
      if (sum > 0) maxRadius = Math.min(maxRadius, len * 0.9 / sum);
    }
    var segs = closed === false ? n - 1 : n;
    for (var si = 0; si < segs; si++) for (var sj = si + 1; sj < segs; sj++) {
      var si2 = (si + 1) % n, sj2 = (sj + 1) % n;
      if (si === sj || si2 === sj || sj2 === si) continue;
      var A = lp[si], B = lp[si2], C = lp[sj], D = lp[sj2];
      var dist = Math.min(pointSegmentDistance(A, C, D), pointSegmentDistance(B, C, D), pointSegmentDistance(C, A, B), pointSegmentDistance(D, A, B));
      if (dist > 1e-9) maxRadius = Math.min(maxRadius, dist * 0.45);
    }
    return maxRadius;
  }
  function pointSegmentDistance(p, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], d2 = dx * dx + dy * dy;
    var t = d2 > 1e-18 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / d2)) : 0;
    return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
  }
  function edgeMaskHas(mask, index) {
    if (mask === undefined || mask === -1) return true;
    if (Array.isArray(mask)) return mask.indexOf(index) >= 0;
    return (mask & (1 << index)) !== 0;
  }
  function reverseEdgeMask(mask, count) {
    if (mask === undefined || mask === -1) return mask;
    if (Array.isArray(mask)) return mask.map(function (index) { return count - 1 - index; });
    if (count > 31) {
      var indices = [];
      for (var x = 0; x < 31; x++) if (mask & (1 << x)) indices.push(count - 1 - x);
      return indices;
    }
    var reversed = 0;
    for (var i = 0; i < count; i++) if (mask & (1 << i)) reversed |= 1 << (count - 1 - i);
    return reversed;
  }
  function roundedLoop(p, lp, path, errors, closed, tol) {
    var edge = EDGES[str(p.edge)], size = p.edgeSize > 0 ? p.edgeSize : (edge ? edge.defaultSize : 0), mask = p.edgeMask;
    if (!edge || edge.kind !== RECIPE_TYPE.ROUNDED || !(size > 0)) return lp;
    var n = lp.length, invalidMask = false;
    if (Array.isArray(mask)) {
      var seen = Object.create(null);
      for (var mi = 0; mi < mask.length; mi++) {
        if (!isInt(mask[mi]) || mask[mi] < 0 || mask[mi] >= n || seen[mask[mi]]) { invalidMask = true; break; }
        seen[mask[mi]] = true;
      }
    } else if (mask !== undefined && mask !== -1) {
      var limit = n >= 31 ? 2147483647 : (1 << n) - 1;
      invalidMask = !isInt(mask) || mask < 0 || mask > limit;
    }
    if (invalidMask) {
      errors.push(error('edge-mask', path + '.edgeMask', 'edgeMask 必须是当前轮廓角点索引数组，或有效位掩码（-1 表示全部）'));
      return lp;
    }
    var maxRadius = roundedLoopLimit(lp, mask, closed);
    if (size > maxRadius + 1e-9) {
      errors.push(error('edge-size', path + '.edgeSize', '倒角宽度 ' + size + ' 超过构件最小厚度约束 ' + (isFinite(maxRadius) ? maxRadius : 0) + '，请减小 edgeSize'));
      return lp;
    }
    return filletLoop(lp, size, tol || CURVE.tolDef, mask, closed);
  }
  function edgeMode(p) {
    var ep = EDGES[str(p.edge)];
    if (!ep || ep.kind === RECIPE_TYPE.NONE) return { kind: 'none' };
    if (ep.kind === RECIPE_TYPE.ROUNDED) return { kind: 'rounded', size: p.edgeSize > 0 ? p.edgeSize : ep.defaultSize };
    return { kind: 'chipped' };
  }
  function prepLoops(outer, holes, p, tol, errors, path) {
    var em = edgeMode(p), raw = [outer].concat(holes || []), loops = raw.map(function (lp, i) {
      var ccw = i === 0, reversed = (area2(lp) > 0) !== ccw, normalized = orient(lp, ccw);
      if (em.kind !== RECIPE_TYPE.ROUNDED) return normalized;
      var local = p;
      if (reversed && p.edgeMask !== undefined && p.edgeMask !== -1) { local = Object.assign({}, p, { edgeMask: reverseEdgeMask(p.edgeMask, lp.length) }); }
      return roundedLoop(local, normalized, path || 'parameters', errors || [], true, tol);
    });
    return loops;
  }
  function loopsVH(loops) { var V = 0; loops.forEach(function (l) { V += l.length; }); return { V: V, H: loops.length - 1 }; }

  function sweepTriCount(F, vh, caps) {
    var segs = F.closed ? F.points.length : F.points.length - 1;
    return 2 * segs * vh.V + (caps && !F.closed ? 2 * Math.max(0, vh.V + 2 * vh.H - 2) : 0);
  }

  function sweepBuild(THREE, F, frames, loopsAt, scaleAt, twistAt, caps) {
    var n = frames.length, closed = F.closed, segs = closed ? n : n - 1;
    var rings = [], i, j, k;
    for (i = 0; i < n; i++) {
      var fr = frames[i], sc = scaleAt(fr.s), tw = twistAt(fr.s), ct = Math.cos(tw), st = Math.sin(tw), L = loopsAt(i);
      rings.push(L.map(function (lp) {
        return lp.map(function (q) {
          var x = (q[0] * ct - q[1] * st) * sc, y = (q[0] * st + q[1] * ct) * sc;
          var o = [fr.S[0] * x + fr.U[0] * y, fr.S[1] * x + fr.U[1] * y, fr.S[2] * x + fr.U[2] * y];
          if (fr.miter) o = vaxpy(o, vdot(o, fr.miter.b) * (fr.miter.f - 1), fr.miter.b);
          return [fr.p[0] + o[0], fr.p[1] + o[1], fr.p[2] + o[2]];
        });
      }));
    }
    var pos = [], uv = [];
    var nl = rings[0].length;
    for (j = 0; j < nl; j++) {
      var m = rings[0][j].length;

      var U = [], V = [];
      for (i = 0; i < n; i++) { var lp = loopsAt(i)[j], sc2 = scaleAt(frames[i].s), acc = 0, row = [0]; for (k = 0; k < m; k++) { var a0 = lp[k], a1 = lp[(k + 1) % m]; acc += Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) * sc2; row.push(acc); } U.push(row); }
      for (i = 0; i <= segs; i++) { var sv = i < n ? frames[i].s : F.length, vrow = []; for (k = 0; k < m; k++) vrow.push(sv); V.push(vrow); }
      for (i = 0; i < segs; i++) {
        var R0 = rings[i][j], R1 = rings[(i + 1) % n][j], u0 = U[i], u1 = U[(i + 1) % n], v0r = V[i], v1r = V[i + 1];
        for (k = 0; k < m; k++) {
          var k1 = (k + 1) % m;
          var A = R0[k], B = R1[k], C = R0[k1], D = R1[k1];
          pos.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], C[0], C[1], C[2], B[0], B[1], B[2], D[0], D[1], D[2]);
          uv.push(u0[k], v0r[k], u1[k], v1r[k], u0[k + 1], v0r[k1], u0[k + 1], v0r[k1], u1[k], v1r[k], u1[k + 1], v1r[k1]);
        }
      }
    }
    if (caps && !closed) {
      [0, n - 1].forEach(function (ci) {
        var L2 = loopsAt(ci), sc3 = scaleAt(frames[ci].s), want = ci === 0 ? frames[0].T.map(function (x) { return -x; }) : frames[n - 1].T;
        var contour = L2[0].map(function (q) { return new THREE.Vector2(q[0], q[1]); }), hv = L2.slice(1).map(function (h) { return h.map(function (q) { return new THREE.Vector2(q[0], q[1]); }); });
        var flat = L2.reduce(function (acc2, l) { return acc2.concat(l); }, []), ring = rings[ci].reduce(function (acc2, l) { return acc2.concat(l); }, []);
        var faces = THREE.ShapeUtils.triangulateShape(contour, hv);
        faces.forEach(function (f) {
          var P0 = ring[f[0]], P1 = ring[f[1]], P2 = ring[f[2]], nn = vcross(vsub(P1, P0), vsub(P2, P0)), ord = vdot(nn, want) >= 0 ? [0, 1, 2] : [0, 2, 1];
          ord.forEach(function (o) { var w = ring[f[o]], q = flat[f[o]]; pos.push(w[0], w[1], w[2]); uv.push(q[0] * sc3, q[1] * sc3); });
        });
      });
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    creaseNormals(THREE, g, 40);
    return g;
  }
  function finishCurveGeom(T, g, p, triEst, featureLen) {
    var cp = chipParamsOf(p);
    if (cp) g = chipMesh(T, g, cp.depth, cp.density, cp.seed, chipMeshTriCap(triEst, featureLen, cp.depth)).geometry;
    g.userData = g.userData || {}; g.userData.jzMetricUv = true;
    return g;
  }
  var PATH_DEF_SWEEP = { kind: 'catmull', points: [[0, 0, 0], [0.5, 0.15, 0], [1, 0, 0]] };
  function scaleFn(p, L) { var a = p.scaleStart, b = p.scaleEnd; return function (s) { return a + (b - a) * (L > 0 ? s / L : 0); }; }
  function twistFn(p, L) { return function (s) { return p.twist * (L > 0 ? s / L : 0); }; }
  function sweepPlan(p, errors, path) {
    var F = flattenPath(p.path);
    if (!F.ok) return null;
    var loops = prepLoops(p.profile, p.holes, p, F.tol, errors, path);
    var vh = loopsVH(loops);
    var per = 0; loops.forEach(function (l) { per += polyLen(l, true); });
    return { F: F, loops: loops, tris: sweepTriCount(F, vh, p.caps), feature: 2 * per + vh.V * F.length };
  }
  registerPrimitive({
    id: 'SweepGeometry', label: '沿路径扫掠',
    params: {
      path: { kind: 'path', def: PATH_DEF_SWEEP },
      profile: { kind: 'points', def: [[-0.03, -0.03], [0.03, -0.03], [0.03, 0.03], [-0.03, 0.03]], min: 3, max: CURVE.profileMax },
      holes: { kind: 'loops', def: [], max: 8, points: CURVE.profileMax },
      caps: { kind: 'boolean', def: true },
      scaleStart: { kind: 'number', def: 1, min: 0.01, max: 100 },
      scaleEnd: { kind: 'number', def: 1, min: 0.01, max: 100 },
      twist: { kind: 'number', def: 0, min: -8 * Math.PI, max: 8 * Math.PI },
      edge: { kind: 'string', def: 'sharp', max: 32 },
      edgeSize: { kind: 'number', def: 0, min: 0, max: 0.25 },
      edgeMask: { kind: 'edgeMask', def: -1 },
      edgeDensity: { kind: 'number', def: -1, min: -1, max: 1 },
      edgeSeed: { kind: 'number', def: 0, min: 0, max: 65535, int: true },
    },
    triangles: function (p) {
      var pl = sweepPlan(p);
      if (!pl) return 0;
      var cp = chipParamsOf(p);
      return cp ? chipMeshTriCap(pl.tris, pl.feature, cp.depth) : pl.tris;
    },
    build: function (c) {
      var T = c.THREE, p = c.p, pl = sweepPlan(p);
      if (!pl) return { error: 'path-invalid', message: '路径不合法：' + (flattenPath(p.path).why || '') };
      var fr = pathFrames(pl.F);
      var g = sweepBuild(T, pl.F, fr, function () { return pl.loops; }, scaleFn(p, pl.F.length), twistFn(p, pl.F.length), p.caps);
      return finishCurveGeom(T, g, p, pl.tris, pl.feature);
    },
  }, 'builtin');

  function padLoop(lp, m) {
    var c = lp.map(function (q) { return q.slice(); });
    while (c.length < m) {
      var bi = 0, bl = -1;
      for (var i = 0; i < c.length; i++) { var a = c[i], b = c[(i + 1) % c.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl + 1e-12) { bl = l; bi = i; } }
      var A = c[bi], B = c[(bi + 1) % c.length];
      c.splice(bi + 1, 0, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]);
    }
    var cx = 0, cy = 0; c.forEach(function (q) { cx += q[0]; cy += q[1]; }); cx /= c.length; cy /= c.length;
    var best = 0, bang = Infinity;
    c.forEach(function (q, i) { var an = Math.abs(Math.atan2(q[1] - cy, q[0] - cx)); if (an < bang - 1e-9) { bang = an; best = i; } });
    return c.slice(best).concat(c.slice(0, best));
  }
  function loftPlan(p, errors, path) {
    var F = flattenPath(p.path);
    if (!F.ok || !Array.isArray(p.sections) || p.sections.length < 2) return null;
    var secs = p.sections.map(function (s) { return prepLoops(s, [], p, F.tol, errors, path)[0]; });
    var m = 0; secs.forEach(function (s) { m = Math.max(m, s.length); });
    secs = secs.map(function (s) { return padLoop(s, m); });
    var per = 0; secs.forEach(function (l) { per = Math.max(per, polyLen(l, true)); });
    return { F: F, secs: secs, m: m, tris: sweepTriCount(F, { V: m, H: 0 }, p.caps), feature: 2 * per + m * F.length };
  }
  registerPrimitive({
    id: 'LoftGeometry', label: '截面放样',
    params: {
      path: { kind: 'path', def: { kind: 'polyline', points: [[0, 0, 0], [0, 1, 0]] } },
      sections: { kind: 'loops', def: [[[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]], [[-0.1, -0.1], [0.1, -0.1], [0, 0.12]]], min: 2, max: CURVE.sectionsMax, points: CURVE.profileMax },
      caps: { kind: 'boolean', def: true },
      twist: { kind: 'number', def: 0, min: -8 * Math.PI, max: 8 * Math.PI },
      edge: { kind: 'string', def: 'sharp', max: 32 },
      edgeSize: { kind: 'number', def: 0, min: 0, max: 0.25 },
      edgeMask: { kind: 'edgeMask', def: -1 },
      edgeDensity: { kind: 'number', def: -1, min: -1, max: 1 },
      edgeSeed: { kind: 'number', def: 0, min: 0, max: 65535, int: true },
    },
    triangles: function (p) {
      var pl = loftPlan(p);
      if (!pl) return 0;
      var cp = chipParamsOf(p);
      return cp ? chipMeshTriCap(pl.tris, pl.feature, cp.depth) : pl.tris;
    },
    build: function (c) {
      var T = c.THREE, p = c.p, pl = loftPlan(p);
      if (!pl) return { error: 'path-invalid', message: '路径或截面不合法' };
      var fr = pathFrames(pl.F), L = pl.F.length, ns = pl.secs.length;
      var at = fr.map(function (f) {
        var x = L > 0 ? f.s / L * (ns - 1) : 0, a = Math.min(ns - 2, Math.floor(x)), t = x - a, A = pl.secs[a], B = pl.secs[a + 1];
        return [A.map(function (q, k) { return [q[0] + (B[k][0] - q[0]) * t, q[1] + (B[k][1] - q[1]) * t]; })];
      });
      var g = sweepBuild(T, pl.F, fr, function (i) { return at[i]; }, function () { return 1; }, twistFn(p, L), p.caps);
      return finishCurveGeom(T, g, p, pl.tris, pl.feature);
    },
  }, 'builtin');

  function framesAlong(raw, opt) {
    var F = flattenPath(raw);
    if (!F.ok) return { ok: false, why: F.why };
    var fr = pathFrames(F), L = F.length, n = fr.length, o = opt || {};
    var a = isFiniteNum(o.start) ? Math.max(0, o.start) : 0, b = L - (isFiniteNum(o.end) ? Math.max(0, o.end) : 0), list = [];
    if (b < a - 1e-9) return { ok: true, items: [] };
    if (isFiniteNum(o.spacing) && o.spacing > 0) { for (var s0 = a; s0 <= b + 1e-9 && list.length <= EACH_MAX; s0 += o.spacing) list.push(Math.min(s0, b)); }
    else { var cnt = Math.max(1, Math.min(EACH_MAX, isFiniteNum(o.count) ? Math.floor(o.count) : 2)); for (var q = 0; q < cnt; q++) list.push(cnt === 1 ? (a + b) / 2 : a + (b - a) * q / (cnt - 1)); }
    if (list.length > EACH_MAX) return { ok: false, why: '沿路径最多 ' + EACH_MAX + ' 处' };
    var segS = fr.map(function (f) { return f.s; }); if (F.closed) segS.push(L);
    var items = list.map(function (s) {
      var i = 0; while (i < segS.length - 2 && segS[i + 1] < s) i++;
      var A = fr[i], B = fr[(i + 1) % n], span = segS[i + 1] - segS[i], t = span > 0 ? (s - segS[i]) / span : 0;
      var p = [A.p[0] + (B.p[0] - A.p[0]) * t, A.p[1] + (B.p[1] - A.p[1]) * t, A.p[2] + (B.p[2] - A.p[2]) * t];

      var Tt = vnorm([A.T[0] + (B.T[0] - A.T[0]) * t, A.T[1] + (B.T[1] - A.T[1]) * t, A.T[2] + (B.T[2] - A.T[2]) * t]); if (vdot(Tt, Tt) < 0.5) Tt = A.T;
      var Uu = vnorm(vaxpy(A.U, -vdot(A.U, Tt), Tt)), Ss = vcross(Tt, Uu);

      var m13 = Ss[0], ry = Math.asin(Math.max(-1, Math.min(1, m13))), rx, rz;
      if (Math.abs(m13) < 0.9999999) { rx = Math.atan2(-Ss[1], Ss[2]); rz = Math.atan2(-Uu[0], Tt[0]); } else { rx = Math.atan2(Uu[2], Uu[1]); rz = 0; }
      var r6 = function (x) { return Math.round(x * 1e6) / 1e6; };
      return { x: r6(p[0]), y: r6(p[1]), z: r6(p[2]), rx: r6(rx), ry: r6(ry), rz: r6(rz), t: r6(L > 0 ? s / L : 0), s: r6(s) };
    });
    return { ok: true, items: items, length: L };
  }


  var ATTR_RE = /^[a-z][a-zA-Z0-9_]{0,23}$/;
  var ATTR_LIMITS = { perNode: 16, registry: 64, mixPerToken: 8 };
  var ATTR_SPECS = {};

  (function registerGapPrimitives() {
    var entry, list = [];

    entry = {
      id: 'MirrorGeometry',
      label: '镜像对称件',
      params: {
        half: {
          kind: 'points',
          def: [[0, 0], [0.4, 0], [0.5, 0.3], [0.2, 0.6], [0.3, 1], [0, 1]],
          min: 3,
          max: 256
        },
        depth: { kind: 'number', def: 0.4, min: 0.01, max: 50 }
      },
      triangles: function (p) {
        var n = (p.half && p.half.length) ? p.half.length : 6;
        if (n < 3) n = 3;
        var m = 2 * n - 2;
        return 2 * m + 2 * (m - 2);
      },
      size: function (p) {
        var pts = p.half || [];
        var maxX = 0, minY = Infinity, maxY = -Infinity;
        for (var i = 0; i < pts.length; i++) {
          var x = Math.abs(pts[i][0]), y = pts[i][1];
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        if (!isFinite(minY)) { minY = 0; maxY = 0; }
        return [2 * maxX, maxY - minY, p.depth];
      },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var depth = p.depth;
        var half = p.half || [];
        var n = half.length;
        if (n < 3) n = 3;
        var R = [];
        for (var i = 0; i < n; i++) {
          var px = half[i] ? half[i][0] : 0;
          var py = half[i] ? half[i][1] : 0;
          if (!isFinite(px)) px = 0;
          if (!isFinite(py)) py = 0;
          px = Math.abs(px);
          R.push([px, py]);
        }
        var loop = [];
        for (var a = 0; a < n; a++) loop.push([R[a][0], R[a][1]]);
        for (var b = n - 2; b >= 1; b--) loop.push([-R[b][0], R[b][1]]);
        var m = loop.length;
        var minY = Infinity, maxY = -Infinity;
        for (var k = 0; k < m; k++) {
          if (loop[k][1] < minY) minY = loop[k][1];
          if (loop[k][1] > maxY) maxY = loop[k][1];
        }
        if (!isFinite(minY)) { minY = 0; maxY = 0; }
        var cy = (minY + maxY) / 2;
        var hz = depth / 2;

        var v = [], ix = [];
        function V(x, y, z) { v.push(x, y, z); return v.length / 3 - 1; }
        function tri(a, b, cc) { ix.push(a, b, cc); }
        var front = [], back = [];
        for (var q = 0; q < m; q++) {
          var lx = loop[q][0], ly = loop[q][1] - cy;
          front.push(V(lx, ly, hz));
          back.push(V(lx, ly, -hz));
        }
        for (var t = 1; t < m - 1; t++) {
          tri(front[0], front[t], front[t + 1]);       // 前盖：逆时针朝 +z
          tri(back[0], back[t + 1], back[t]);          // 后盖：反向朝 -z
        }
        for (var e = 0; e < m; e++) {
          var e2 = (e + 1) % m;
          var f0 = front[e], f1 = front[e2], b0 = back[e], b1 = back[e2];
          tri(f0, b0, b1);
          tri(f0, b1, f1);
        }

        var g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        return g;
      }
    };
    list.push(entry);

    entry = {
      id: 'PolyhedronGeometry', label: '凸多面体',
      params: {
        points: {
          kind: 'points3',
          def: [[-0.5,-0.5,-0.5],[0.5,-0.5,-0.5],[0.5,0.5,-0.5],[-0.5,0.5,-0.5],
                [-0.5,-0.5,0.5],[0.5,-0.5,0.5],[0.5,0.5,0.5],[-0.5,0.5,0.5],
                [0.8,0,0],[-0.8,0,0],[0,0.8,0],[0,-0.8,0],[0,0,0.8],[0,0,-0.8]],
          min: 4, max: 128
        }
      },
      triangles: function (p) {
        var n = (p.points && p.points.length) || 0;
        if (n < 4) n = 4;
        if (n > 128) n = 128;
        return 4 * n - 8;
      },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var raw = (p.points && p.points.length) ? p.points : entry.params.points.def;
        var pts = [];
        for (var k = 0; k < raw.length && pts.length < 128; k++) {
          var q = raw[k];
          if (!q || q.length < 3) continue;
          var x = +q[0], y = +q[1], z = +q[2];
          if (!isFinite(x) || !isFinite(y) || !isFinite(z)) continue;
          pts.push(new T.Vector3(x, y, z));
        }
        if (pts.length < 4) {
          pts = [new T.Vector3(-0.5,-0.5,-0.5), new T.Vector3(0.5,-0.5,-0.5),
                 new T.Vector3(0,0.5,-0.5), new T.Vector3(0,0,0.5)];
        }
        var minx = Infinity, miny = Infinity, minz = Infinity;
        var maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
        for (var i = 0; i < pts.length; i++) {
          var v = pts[i];
          if (v.x < minx) minx = v.x; if (v.x > maxx) maxx = v.x;
          if (v.y < miny) miny = v.y; if (v.y > maxy) maxy = v.y;
          if (v.z < minz) minz = v.z; if (v.z > maxz) maxz = v.z;
        }
        var cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, cz = (minz + maxz) / 2;
        for (var j = 0; j < pts.length; j++) pts[j].set(pts[j].x - cx, pts[j].y - cy, pts[j].z - cz);

        var g;
        var CG = c.G && c.G.ConvexGeometry;
        if (CG) {
          g = new CG(pts);
        } else {
          var sx = Math.max(maxx - minx, 1e-3), sy = Math.max(maxy - miny, 1e-3), sz = Math.max(maxz - minz, 1e-3);
          g = new T.BoxGeometry(sx, sy, sz);
        }
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        return g;
      },
      size: function (p) {
        var raw = (p.points && p.points.length) ? p.points : entry.params.points.def;
        var minx = Infinity, miny = Infinity, minz = Infinity;
        var maxx = -Infinity, maxy = -Infinity, maxz = -Infinity;
        for (var k = 0; k < raw.length; k++) {
          var q = raw[k];
          if (!q || q.length < 3) continue;
          var x = +q[0], y = +q[1], z = +q[2];
          if (!isFinite(x) || !isFinite(y) || !isFinite(z)) continue;
          if (x < minx) minx = x; if (x > maxx) maxx = x;
          if (y < miny) miny = y; if (y > maxy) maxy = y;
          if (z < minz) minz = z; if (z > maxz) maxz = z;
        }
        if (!isFinite(minx)) return [1, 1, 1];
        return [Math.max(maxx - minx, 1e-3), Math.max(maxy - miny, 1e-3), Math.max(maxz - minz, 1e-3)];
      }
    };
    list.push(entry);

    entry = {
      id: 'TextGeometry', label: '立体字',
      params: {
        text: { kind: 'string', def: 'Sample text', max: 32 },
        size: { kind: 'number', def: 0.7, min: 0.01, max: 50 },
        depth: { kind: 'number', def: 0.1, min: 0.001, max: 50 }
      },
      triangles: function (p) {
        var GLYPHS = {
          'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
          'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
          'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
          'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
          'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
          'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
          'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
          'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
          'I': ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
          'J': ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
          'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
          'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
          'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
          'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
          'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
          'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
          'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
          'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
          'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
          'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
          'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
          'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
          'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
          'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
          'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
          'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
          '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
          '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
          '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
          '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
          '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
          '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
          '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
          '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
          '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
          '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
          ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
        };
        var SOLID = ['11111', '11111', '11111', '11111', '11111', '11111', '11111'];
        var text = String(p.text == null ? '' : p.text);
        if (text.length > 32) text = text.slice(0, 32);
        var blocks = 0;
        for (var ci = 0; ci < text.length; ci++) {
          var g = GLYPHS[text.charAt(ci)] || SOLID;
          for (var row = 0; row < 7; row++) {
            var line = g[row];
            for (var col = 0; col < 5; col++) {
              if (line.charAt(col) === '1') blocks++;
            }
          }
        }
        return blocks * 12;
      },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var GLYPHS = {
          'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
          'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
          'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
          'D': ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
          'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
          'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
          'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01111'],
          'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
          'I': ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
          'J': ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
          'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
          'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
          'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
          'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
          'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
          'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
          'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
          'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
          'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
          'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
          'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
          'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
          'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
          'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
          'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
          'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
          '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
          '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
          '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'],
          '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
          '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
          '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
          '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'],
          '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
          '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
          '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
          ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
        };
        var SOLID = ['11111', '11111', '11111', '11111', '11111', '11111', '11111'];

        var text = String(p.text == null ? '' : p.text);
        if (text.length > 32) text = text.slice(0, 32);
        var size = p.size, depth = p.depth;
        if (!(size > 0)) size = 0.01;
        if (!(depth > 0)) depth = 0.001;

        var cell = size / 7;
        var half = cell * 0.45;
        var hz = depth / 2;

        var cells = [];
        var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (var ci = 0; ci < text.length; ci++) {
          var g = GLYPHS[text.charAt(ci)] || SOLID;
          for (var row = 0; row < 7; row++) {
            var line = g[row];
            for (var col = 0; col < 5; col++) {
              if (line.charAt(col) === '1') {
                var cx = (ci * 6 + col + 0.5) * cell;
                var cy = (6 - row + 0.5) * cell;
                cells.push(cx, cy);
                if (cx - half < minX) minX = cx - half;
                if (cx + half > maxX) maxX = cx + half;
                if (cy - half < minY) minY = cy - half;
                if (cy + half > maxY) maxY = cy + half;
              }
            }
          }
        }

        var ox = 0, oy = 0;
        if (cells.length > 0) {
          ox = (minX + maxX) / 2;
          oy = (minY + maxY) / 2;
        }

        var v = [], ix = [];
        function V(x, y, z) { v.push(x, y, z); return v.length / 3 - 1; }
        function quad(a, b, cc, d) { ix.push(a, b, cc, a, cc, d); }

        for (var k = 0; k < cells.length; k += 2) {
          var px = cells[k] - ox, py = cells[k + 1] - oy;
          var x0 = px - half, x1 = px + half;
          var y0 = py - half, y1 = py + half;
          var z0 = -hz, z1 = hz;
          var a0 = V(x0, y0, z0), b0 = V(x1, y0, z0), c0 = V(x1, y1, z0), d0 = V(x0, y1, z0);
          var a1 = V(x0, y0, z1), b1 = V(x1, y0, z1), c1 = V(x1, y1, z1), d1 = V(x0, y1, z1);
          quad(a1, b1, c1, d1);
          quad(b0, a0, d0, c0);
          quad(a0, b0, b1, a1);
          quad(d1, c1, c0, d0);
          quad(a0, a1, d1, d0);
          quad(b1, b0, c0, c1);
        }

        var geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
        geo.setIndex(ix);
        geo.computeVertexNormals();
        return geo;
      },
      size: function (p) {
        var text = String(p.text == null ? '' : p.text);
        if (text.length > 32) text = text.slice(0, 32);
        var size = p.size, depth = p.depth;
        if (!(size > 0)) size = 0.01;
        if (!(depth > 0)) depth = 0.001;
        var cell = size / 7;
        var w = text.length * 6 * cell;
        return [w > 0 ? w : cell, size, depth];
      }
    };
    list.push(entry);

    entry = {
      id: 'ShellGeometry', label: '空心壳',
      params: {
        width: { kind: 'number', def: 1, min: 0.01, max: 50 },
        height: { kind: 'number', def: 0.6, min: 0.01, max: 50 },
        depth: { kind: 'number', def: 0.8, min: 0.01, max: 50 },
        thickness: { kind: 'number', def: 0.05, min: 0.001, max: 25 }
      },
      triangles: function (p) { return 44; },
      size: function (p) { return [p.width, p.height, p.depth]; },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var w = p.width / 2, h = p.height / 2, d = p.depth / 2;
        var t = p.thickness;
        var tMax = Math.min(Math.min(p.width, p.depth) / 2 * 0.98, p.height * 0.98);
        if (!(t > 0)) t = 0.001;
        if (t > tMax) t = tMax;
        if (t > w) t = w; if (t > d) t = d; if (t > h) t = h;
        var iw = w - t, id = d - t;          // 内腔半宽 / 半深
        var yb = -h, yt = h;                 // 外底 / 外顶
        var yf = -h + t;                     // 腔体底面
        if (iw < 0) iw = 0; if (id < 0) id = 0;

        var v = [], ix = [];
        function V(x, y, z) { v.push(x, y, z); return v.length / 3 - 1; }
        function quad(a, b, cc, dd) { ix.push(a, b, cc, a, cc, dd); }
        var a0 = V(-w, yb, d), a1 = V(w, yb, d), a2 = V(w, yt, d), a3 = V(-w, yt, d);
        quad(a0, a1, a2, a3);
        var b0 = V(w, yb, -d), b1 = V(-w, yb, -d), b2 = V(-w, yt, -d), b3 = V(w, yt, -d);
        quad(b0, b1, b2, b3);
        var c0 = V(w, yb, d), c1 = V(w, yb, -d), c2 = V(w, yt, -d), c3 = V(w, yt, d);
        quad(c0, c1, c2, c3);
        var e0 = V(-w, yb, -d), e1 = V(-w, yb, d), e2 = V(-w, yt, d), e3 = V(-w, yt, -d);
        quad(e0, e1, e2, e3);
        var f0 = V(iw, yf, id), f1 = V(-iw, yf, id), f2 = V(-iw, yt, id), f3 = V(iw, yt, id);
        quad(f0, f1, f2, f3);
        var g0 = V(-iw, yf, -id), g1 = V(iw, yf, -id), g2 = V(iw, yt, -id), g3 = V(-iw, yt, -id);
        quad(g0, g1, g2, g3);
        var k0 = V(iw, yf, -id), k1 = V(iw, yf, id), k2 = V(iw, yt, id), k3 = V(iw, yt, -id);
        quad(k0, k1, k2, k3);
        var m0 = V(-iw, yf, id), m1 = V(-iw, yf, -id), m2 = V(-iw, yt, -id), m3 = V(-iw, yt, id);
        quad(m0, m1, m2, m3);
        var n0 = V(-w, yt, d), n1 = V(w, yt, d), n2 = V(iw, yt, id), n3 = V(-iw, yt, id);
        quad(n0, n1, n2, n3);
        var o0 = V(w, yt, -d), o1 = V(-w, yt, -d), o2 = V(-iw, yt, -id), o3 = V(iw, yt, -id);
        quad(o0, o1, o2, o3);
        var q0 = V(w, yt, d), q1 = V(w, yt, -d), q2 = V(iw, yt, -id), q3 = V(iw, yt, id);
        quad(q0, q1, q2, q3);
        var r0 = V(-w, yt, -d), r1 = V(-w, yt, d), r2 = V(-iw, yt, id), r3 = V(-iw, yt, -id);
        quad(r0, r1, r2, r3);
        var s0 = V(-w, yb, -d), s1 = V(w, yb, -d), s2 = V(w, yb, d), s3 = V(-w, yb, d);
        quad(s0, s1, s2, s3);
        var u0 = V(-iw, yf, id), u1 = V(iw, yf, id), u2 = V(iw, yf, -id), u3 = V(-iw, yf, -id);
        quad(u0, u1, u2, u3);

        var geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
        geo.setIndex(ix);
        geo.computeVertexNormals();
        return geo;
      }
    };
    list.push(entry);

    entry = {
      id: 'SubdivisionGeometry',
      label: '细分曲面',
      params: {
        size: { kind: 'number', def: 1, min: 0.01, max: 50 },
        levels: { kind: 'number', def: 2, min: 0, max: 4, int: true }
      },
      size: function (p) { return [p.size, p.size, p.size]; },
      triangles: function (p) {
        var q = 6 * Math.pow(4, p.levels);
        return q * 2;
      },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var s = p.size / 2;
        var levels = Math.round(p.levels);
        if (!(levels >= 0)) levels = 0;
        if (levels > 4) levels = 4;
        var verts = [];
        function V(x, y, z) { verts.push([x, y, z]); return verts.length - 1; }
        var v000 = V(-s, -s, -s), v100 = V(s, -s, -s), v110 = V(s, s, -s), v010 = V(-s, s, -s);
        var v001 = V(-s, -s, s), v101 = V(s, -s, s), v111 = V(s, s, s), v011 = V(-s, s, s);
        var faces = [
          [v001, v101, v111, v011], // +z
          [v100, v000, v010, v110], // -z
          [v101, v100, v110, v111], // +x
          [v000, v001, v011, v010], // -x
          [v011, v111, v110, v010], // +y
          [v000, v100, v101, v001]  // -y
        ];
        for (var it = 0; it < levels; it++) {
          var nv = verts.length;
          var facePoints = [];
          var edgeMap = {}; // key "a_b" (a<b) -> {a,b,faces:[]}
          var edgeList = [];
          var vertFaces = [];
          var vertEdges = [];
          var i, j;
          for (i = 0; i < nv; i++) { vertFaces.push([]); vertEdges.push([]); }

          for (i = 0; i < faces.length; i++) {
            var f = faces[i];
            var cx = 0, cy = 0, cz = 0;
            for (j = 0; j < f.length; j++) {
              var vp = verts[f[j]];
              cx += vp[0]; cy += vp[1]; cz += vp[2];
              vertFaces[f[j]].push(i);
            }
            var n = f.length;
            facePoints.push([cx / n, cy / n, cz / n]);
            for (j = 0; j < n; j++) {
              var a = f[j], b = f[(j + 1) % n];
              var lo = a < b ? a : b, hi = a < b ? b : a;
              var key = lo + '_' + hi;
              var e = edgeMap[key];
              if (!e) {
                e = { a: lo, b: hi, faces: [] };
                edgeMap[key] = e;
                edgeList.push(e);
                vertEdges[lo].push(e);
                vertEdges[hi].push(e);
              }
              e.faces.push(i);
            }
          }
          var edgePoints = [];
          for (i = 0; i < edgeList.length; i++) {
            var ed = edgeList[i];
            var pa = verts[ed.a], pb = verts[ed.b];
            var mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2, mz = (pa[2] + pb[2]) / 2;
            if (ed.faces.length === 2) {
              var f0 = facePoints[ed.faces[0]], f1 = facePoints[ed.faces[1]];
              mx = (pa[0] + pb[0] + f0[0] + f1[0]) / 4;
              my = (pa[1] + pb[1] + f0[1] + f1[1]) / 4;
              mz = (pa[2] + pb[2] + f0[2] + f1[2]) / 4;
            }
            edgePoints.push([mx, my, mz]);
          }
          var newVerts = [];
          for (i = 0; i < nv; i++) {
            var P = verts[i];
            var fs = vertFaces[i], es = vertEdges[i];
            var nf = fs.length, ne = es.length;
            var Fx = 0, Fy = 0, Fz = 0;
            for (j = 0; j < nf; j++) {
              var fp = facePoints[fs[j]];
              Fx += fp[0]; Fy += fp[1]; Fz += fp[2];
            }
            if (nf > 0) { Fx /= nf; Fy /= nf; Fz /= nf; }
            var Rx = 0, Ry = 0, Rz = 0;
            for (j = 0; j < ne; j++) {
              var e2 = es[j];
              var other = e2.a === i ? e2.b : e2.a;
              var op = verts[other];
              Rx += (P[0] + op[0]) / 2;
              Ry += (P[1] + op[1]) / 2;
              Rz += (P[2] + op[2]) / 2;
            }
            if (ne > 0) { Rx /= ne; Ry /= ne; Rz /= ne; }
            var n = nf;
            var nx, ny, nz;
            if (n > 0) {
              nx = (Fx + 2 * Rx + (n - 3) * P[0]) / n;
              ny = (Fy + 2 * Ry + (n - 3) * P[1]) / n;
              nz = (Fz + 2 * Rz + (n - 3) * P[2]) / n;
            } else {
              nx = P[0]; ny = P[1]; nz = P[2];
            }
            newVerts.push([nx, ny, nz]);
          }
          var edgeBase = newVerts.length;
          for (i = 0; i < edgePoints.length; i++) newVerts.push(edgePoints[i]);
          var faceBase = newVerts.length;
          for (i = 0; i < facePoints.length; i++) newVerts.push(facePoints[i]);
          var edgeIndex = {};
          for (i = 0; i < edgeList.length; i++) {
            edgeIndex[edgeList[i].a + '_' + edgeList[i].b] = edgeBase + i;
          }
          var newFaces = [];
          for (i = 0; i < faces.length; i++) {
            var ff = faces[i];
            var m = ff.length;
            var fpIdx = faceBase + i;
            for (j = 0; j < m; j++) {
              var cur = ff[j];
              var prev = ff[(j - 1 + m) % m];
              var next = ff[(j + 1) % m];
              var k1 = (cur < next ? cur + '_' + next : next + '_' + cur);
              var k2 = (prev < cur ? prev + '_' + cur : cur + '_' + prev);
              newFaces.push([cur, edgeIndex[k1], fpIdx, edgeIndex[k2]]);
            }
          }

          verts = newVerts;
          faces = newFaces;
        }
        var pos = [];
        var idx = [];
        var map = {};
        function pushVert(vi) {
          if (map[vi] === undefined) {
            var vv = verts[vi];
            map[vi] = pos.length / 3;
            pos.push(vv[0], vv[1], vv[2]);
          }
          return map[vi];
        }
        for (var fi = 0; fi < faces.length; fi++) {
          var q = faces[fi];
          var a = pushVert(q[0]), b = pushVert(q[1]), cc = pushVert(q[2]), d = pushVert(q[3]);
          idx.push(a, b, cc, a, cc, d);
        }

        var g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
      }
    };
    list.push(entry);

    entry = {
      id: 'TwistBoxGeometry',
      label: '扭转长方体',
      params: {
        width: { kind: 'number', def: 0.5, min: 0.01, max: 50 },
        height: { kind: 'number', def: 1, min: 0.01, max: 50 },
        depth: { kind: 'number', def: 0.5, min: 0.01, max: 50 },
        twist: { kind: 'number', def: 0.5, min: -3.14, max: 3.14 },
        taper: { kind: 'number', def: 1, min: 0.1, max: 2 },
        segments: { kind: 'number', def: 8, min: 1, max: 64, int: true }
      },
      triangles: function (p) {
        var n = Math.max(1, Math.round(p.segments));
        return n * 4 * 2 + 4;
      },
      size: function (p) {
        var s = Math.max(1, p.taper);
        return [p.width * s, p.height, p.depth * s];
      },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var w = p.width / 2, d = p.depth / 2, h = p.height;
        var n = Math.max(1, Math.round(p.segments));
        var twist = p.twist, taper = p.taper;

        var v = [], ix = [];
        function V(x, y, z) { v.push(x, y, z); return v.length / 3 - 1; }
        function quad(a, b, cc, dd) { ix.push(a, cc, b, a, dd, cc); }
        var base = [[-w, -d], [w, -d], [w, d], [-w, d]];
        var rings = [];
        for (var i = 0; i <= n; i++) {
          var t = i / n;
          var y = -h / 2 + h * t;
          var ang = twist * t;
          var sc = 1 + (taper - 1) * t;
          var ca = Math.cos(ang), sa = Math.sin(ang);
          var ring = [];
          for (var k = 0; k < 4; k++) {
            var bx = base[k][0] * sc, bz = base[k][1] * sc;
            var rx = bx * ca - bz * sa;
            var rz = bx * sa + bz * ca;
            ring.push(V(rx, y, rz));
          }
          rings.push(ring);
        }
        for (var i2 = 0; i2 < n; i2++) {
          var lo = rings[i2], hi = rings[i2 + 1];
          for (var k2 = 0; k2 < 4; k2++) {
            var k3 = (k2 + 1) % 4;
            quad(lo[k2], lo[k3], hi[k3], hi[k2]);
          }
        }
        var b0 = rings[0];
        quad(b0[0], b0[3], b0[2], b0[1]);
        var t0 = rings[n];
        quad(t0[0], t0[1], t0[2], t0[3]);

        var g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        return g;
      }
    };
    list.push(entry);

    entry = {
      id: 'HelixGeometry', label: '螺旋管',
      params: {
        radius: { kind: 'number', def: 0.5, min: 0.01, max: 20 },
        tube: { kind: 'number', def: 0.1, min: 0.001, max: 10 },
        pitch: { kind: 'number', def: 0.4, min: 0.01, max: 20 },
        turns: { kind: 'number', def: 3, min: 0.25, max: 50 },
        radialSegments: { kind: 'number', def: 12, min: 3, max: 64, int: true },
        tubularSegments: { kind: 'number', def: 32, min: 8, max: 256, int: true }
      },
      triangles: function (p) {
        var rs = Math.max(3, Math.round(p.radialSegments));
        var ts = Math.max(8, Math.round(p.tubularSegments));
        var n = Math.max(2, Math.ceil(ts * p.turns));
        return n * rs * 2 + rs * 2;
      },
      size: function (p) {
        var R = p.radius, t = Math.min(p.tube, R * 0.95);
        var h = p.pitch * p.turns;
        return [2 * (R + t), h + 2 * t, 2 * (R + t)];
      },
      build: function (c) {
        var T = c.THREE, p = c.p;
        var R = Math.max(0.01, p.radius);
        var t = Math.min(Math.max(0.001, p.tube), R * 0.95);
        var pitch = Math.max(0.01, p.pitch);
        var turns = Math.min(50, Math.max(0.25, p.turns));
        var rs = Math.max(3, Math.round(p.radialSegments));
        var ts = Math.max(8, Math.round(p.tubularSegments));
        var n = Math.max(2, Math.ceil(ts * turns));
        var totalH = pitch * turns;
        var y0 = -totalH / 2;

        var v = [], ix = [];
        function V(x, y, z) { v.push(x, y, z); return v.length / 3 - 1; }
        function quad(a, b, cc, d) { ix.push(a, b, cc, a, cc, d); }
        function pathPoint(i) {
          var u = i / n;
          var ang = u * turns * Math.PI * 2;
          return [R * Math.cos(ang), y0 + u * totalH, R * Math.sin(ang)];
        }
        function pathTangent(i) {
          var u = i / n;
          var ang = u * turns * Math.PI * 2;
          var dAng = turns * Math.PI * 2;
          var tx = -R * Math.sin(ang) * dAng;
          var ty = totalH;
          var tz = R * Math.cos(ang) * dAng;
          var len = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
          return [tx / len, ty / len, tz / len];
        }
        var rings = [];
        for (var i = 0; i <= n; i++) {
          var P = pathPoint(i);
          var Tg = pathTangent(i);
          var upx = 0, upy = 1, upz = 0;
          var dot = upx * Tg[0] + upy * Tg[1] + upz * Tg[2];
          var nx = upx - dot * Tg[0], ny = upy - dot * Tg[1], nz = upz - dot * Tg[2];
          var nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
          if (nl < 1e-6) {
            upx = 1; upy = 0; upz = 0;
            dot = upx * Tg[0] + upy * Tg[1] + upz * Tg[2];
            nx = upx - dot * Tg[0]; ny = upy - dot * Tg[1]; nz = upz - dot * Tg[2];
            nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
          }
          nx /= nl; ny /= nl; nz /= nl;
          var bx = Tg[1] * nz - Tg[2] * ny;
          var by = Tg[2] * nx - Tg[0] * nz;
          var bz = Tg[0] * ny - Tg[1] * nx;
          var ring = [];
          for (var j = 0; j < rs; j++) {
            var a = (j / rs) * Math.PI * 2;
            var ca = Math.cos(a), sa = Math.sin(a);
            var ox = nx * ca + bx * sa;
            var oy = ny * ca + by * sa;
            var oz = nz * ca + bz * sa;
            ring.push(V(P[0] + ox * t, P[1] + oy * t, P[2] + oz * t));
          }
          rings.push(ring);
        }
        for (var i2 = 0; i2 < n; i2++) {
          var r0 = rings[i2], r1 = rings[i2 + 1];
          for (var j2 = 0; j2 < rs; j2++) {
            var jn = (j2 + 1) % rs;
            quad(r0[j2], r0[jn], r1[jn], r1[j2]);
          }
        }
        function cap(ring, P, Tg, flip) {
          var center = V(P[0], P[1], P[2]);
          for (var j = 0; j < rs; j++) {
            var jn = (j + 1) % rs;
            if (flip) ix.push(center, ring[jn], ring[j]);
            else ix.push(center, ring[j], ring[jn]);
          }
        }
        var P0 = pathPoint(0), T0 = pathTangent(0);
        var P1 = pathPoint(n), T1 = pathTangent(n);
        cap(rings[0], P0, T0, true);
        cap(rings[n], P1, T1, false);

        var g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
        g.setIndex(ix);
        g.computeVertexNormals();
        return g;
      }
    };
    list.push(entry);
    list.forEach(function (e) { registerPrimitive(e, 'builtin'); });
  })();
  function registerAttribute(entry, owner) {
    var e = isPlain(entry) ? entry : null;
    if (!e || !ATTR_RE.test(str(e.id)) || !isFiniteNum(e.min) || !isFiniteNum(e.max) || !(e.max > e.min)) return { ok: false, errors: [{ code: 'attr-invalid', message: '属性要写 {id, min, max, def?, label?, doc?}：id 小写字母开头（≤24），max > min' }] };
    var cur = ATTR_SPECS[e.id];
    if (cur && cur.owner !== (str(owner) || 'user')) return { ok: false, errors: [{ code: 'attr-taken', message: '属性「' + e.id + '」已被占用（' + cur.owner + '）' }] };
    if (!cur && Object.keys(ATTR_SPECS).length >= ATTR_LIMITS.registry) return { ok: false, errors: [{ code: 'attr-limit', message: '属性最多登记 ' + ATTR_LIMITS.registry + ' 个' }] };
    var def = isFiniteNum(e.def) ? Math.max(e.min, Math.min(e.max, e.def)) : e.min;
    ATTR_SPECS[e.id] = { id: e.id, min: e.min, max: e.max, def: def, label: str(e.label), doc: str(e.doc), owner: str(owner) || 'user' };
    return { ok: true, id: e.id };
  }
  function unregisterAttribute(id, owner) {
    var e = ATTR_SPECS[str(id)];
    if (!e || e.owner === 'builtin' || (owner && str(owner) !== e.owner)) return false;
    delete ATTR_SPECS[str(id)];
    return true;
  }
  function attributeIds() { return Object.keys(ATTR_SPECS).sort(); }
  function attributeOf(id) { return ATTR_SPECS[str(id)] || null; }

  function attrNorm(id, v) {
    var e = ATTR_SPECS[str(id)]; if (!e) return 0;
    var x = isFiniteNum(v) ? v : e.def;
    return Math.max(0, Math.min(1, (x - e.min) / (e.max - e.min)));
  }
  function attrsIssues(attrs, path) {
    var out = [];
    if (!isPlain(attrs)) return [error('attr-shape', path, '`attrs` 要写成 {属性名: 数字}')];
    var ks = Object.keys(attrs);
    if (ks.length > ATTR_LIMITS.perNode) out.push(error('attr-limit', path, '一个节点最多写 ' + ATTR_LIMITS.perNode + ' 个属性'));
    ks.forEach(function (k) {
      var e = ATTR_SPECS[k];
      if (!e) { out.push(error('attr-unknown', path + '.' + k, '属性「' + k + '」还没登记；现有：' + attributeIds().join(' / ') + '（要新属性先 registerAttribute 登记，写清范围）')); return; }
      var v = attrs[k];
      if (!isFiniteNum(v) || v < e.min || v > e.max) out.push(error('attr-range', path + '.' + k, '属性「' + k + '」' + (e.label ? '（' + e.label + '）' : '') + '要在 ' + e.min + '–' + e.max + '（收到 ' + JSON.stringify(v) + '）'));
    });
    return out;
  }
  function mergeAttrs(parent, own) {
    var out = {};
    if (isPlain(parent)) Object.keys(parent).forEach(function (k) { out[k] = parent[k]; });
    if (isPlain(own)) Object.keys(own).forEach(function (k) { out[k] = own[k]; });
    return out;
  }
  [
    { id: 'moss', min: 0, max: 1, def: 0, label: '苔藓覆盖', doc: '0 干净，1 长满' },
    { id: 'age', min: 0, max: 300, def: 0, label: '年岁（年）', doc: '这一块造好多少年了' },
    { id: 'wet', min: 0, max: 1, def: 0, label: '潮湿', doc: '0 干，1 湿透（颜色变深、更光）' },
    { id: 'wear', min: 0, max: 1, def: 0, label: '磨损', doc: '0 新，1 磨得很旧' },
    { id: 'dust', min: 0, max: 1, def: 0, label: '积灰', doc: '0 干净，1 灰很厚' },
    { id: 'char', min: 0, max: 1, def: 0, label: '烧焦', doc: '0 没烧过，1 烧黑' },
    { id: 'damp', min: 0, max: 1, def: 0, label: '返潮 / 雨痕', doc: '0 干，1 湿得发暗：墙脚返碱、檐下雨水冲刷痕（按高度往上递减）' },

    { id: 'soak', min: 0, max: 1, def: 1, label: '水线浸痕', doc: '1 自然（站在水里的部分在水位处留一条浸水横带），0 不要；没水的地方恒为 0' },

    { id: 'weather', min: 0, max: 1, def: 1, label: '风化斑', doc: '1 自然（按材质年数出风化斑：木面褪成银灰的一片片），0 不要（新漆面 / 新换的件）' },

    { id: 'fire', min: 0, max: 1, def: 0, label: '烧成深浅', doc: '烧结料（砖 / 瓦）每块窑位不同：0 = 欠火（最浅、偏暖），1 = 过火（最深、偏冷）；具体颜色由材质 attrMix 定' },
  ].forEach(function (a) { registerAttribute(a, 'builtin'); });

  var FIELD_SPACES = ['world', 'object', 'part', 'ground', 'narrow'];
  function attrMixIssues(v, path) {
    var out = [];
    if (!Array.isArray(v) || v.length > ATTR_LIMITS.mixPerToken) return [error('material-attr', path, '`attrMix` 要是数组（≤' + ATTR_LIMITS.mixPerToken + ' 条）：[{attr, color?, roughness?, emissive?, amount?}]')];
    v.forEach(function (m, i) {
      var p = path + '[' + i + ']';
      if (!isPlain(m)) { out.push(error('material-attr', p, '每条写 {attr, color?, roughness?, emissive?, amount?}')); return; }
      Object.keys(m).forEach(function (k) { if (['attr', 'color', 'roughness', 'emissive', 'amount', 'field', 'tone'].indexOf(k) < 0) out.push(error('material-attr', p + '.' + k, '`attrMix` 每条只认 attr / color / roughness / emissive / amount / field / tone')); });

      if (m.tone !== undefined && m.tone !== 'keep') out.push(error('material-attr', p + '.tone', "tone 只认 'keep'（保留明暗、只换色）"));

      if (m.field !== undefined) {
        var fd = m.field;

        if (!isPlain(fd) || ['height', 'up', 'noise', 'streak', 'edge', 'convex', 'cavity', 'waterline', 'top', 'corner'].indexOf(str(fd.by)) < 0) out.push(error('material-attr', p + '.field', "field 要写 {by:'height'|'up'|'noise'|'streak'|'edge'|'convex'|'cavity'|'waterline'|'top'|'corner', from?, to?, scale?, invert?, space?:'world'|'object'|'part'|'ground'|'narrow', radius?, walk?}"));
        else {
          Object.keys(fd).forEach(function (k) { if (['by', 'from', 'to', 'scale', 'invert', 'space', 'radius', 'walk', 'ragged', 'cut', 'edge', 'drip', 'ends'].indexOf(k) < 0) out.push(error('material-attr', p + '.field.' + k, 'field 只认 by / from / to / scale / invert / space / radius / walk / ragged / cut / edge / drip / ends')); });

          [['ragged', 'height', 0, 2], ['cut', 'noise', 0, 1], ['edge', 'noise', 0, 0.5], ['drip', 'streak', 0, 1], ['ends', 'streak', 0, 1]].forEach(function (r) {
            if (fd[r[0]] === undefined) return;
            if (str(fd.by) !== r[1]) out.push(error('material-attr', p + '.field.' + r[0], r[0] + ' 只用于 by:' + r[1]));
            else if (!(isFiniteNum(fd[r[0]]) && fd[r[0]] >= r[2] && fd[r[0]] <= r[3])) out.push(error('material-attr', p + '.field.' + r[0], r[0] + ' 要在 ' + r[2] + '–' + r[3]));
          });
          if ((fd.drip !== undefined || fd.ends !== undefined) && ['part', 'object'].indexOf(str(fd.space)) < 0) out.push(error('material-attr', p + '.field.space', "挂流雨痕（drip / ends）从构件 / 配方上沿往下挂，要写 space:'part' 或 'object'"));
          var wearBy = str(fd.by) === 'convex' || str(fd.by) === 'cavity';
          if (fd.radius !== undefined && (!wearBy || !(isFiniteNum(fd.radius) && fd.radius >= 0.003 && fd.radius <= 0.15))) out.push(error('material-attr', p + '.field.radius', wearBy ? 'radius 是量棱角 / 凹缝看的那一圈（米），0.003–0.15' : 'radius 只给 convex / cavity 用'));
          if (wearBy) ['from', 'to'].forEach(function (k) { if (fd[k] !== undefined && !(isFiniteNum(fd[k]) && fd[k] >= 0 && fd[k] <= 1)) out.push(error('material-attr', p + '.field.' + k, 'convex / cavity 的 ' + k + ' 是 0..1 的阈值')); });
          if (wearBy && isFiniteNum(fd.from) && isFiniteNum(fd.to) && fd.to === fd.from) out.push(error('material-attr', p + '.field', 'from 与 to 不能相等'));

          if (fd.walk !== undefined && typeof fd.walk !== 'boolean') out.push(error('material-attr', p + '.field.walk', 'walk 要是 true / false'));
          if (fd.walk === true && str(fd.by) !== 'height' && str(fd.by) !== 'waterline') out.push(error('material-attr', p + '.field.walk', 'walk 只与 by:height / waterline（从所站面往上长的分布）一起用'));
          ['from', 'to'].forEach(function (k) { if (fd[k] !== undefined && !(isFiniteNum(fd[k]) && Math.abs(fd[k]) <= 500)) out.push(error('material-attr', p + '.field.' + k, k + ' 是米，-500..500')); });

          var wearBy2 = str(fd.by) === 'convex' || str(fd.by) === 'cavity', sMax = wearBy2 ? 200 : 50;
          if (fd.scale !== undefined && !(isFiniteNum(fd.scale) && fd.scale > 0 && fd.scale <= sMax)) out.push(error('material-attr', p + '.field.scale', 'scale 是噪声频率（每米），0–' + sMax));
          if (fd.space !== undefined && FIELD_SPACES.indexOf(str(fd.space)) < 0) out.push(error('material-attr', p + '.field.space', 'space 只认 ' + FIELD_SPACES.join(' / ')));
          if (fd.invert !== undefined && typeof fd.invert !== 'boolean') out.push(error('material-attr', p + '.field.invert', 'invert 要是 true / false'));
          if (str(fd.by) === 'height' && isFiniteNum(fd.from) && isFiniteNum(fd.to) && fd.to === fd.from) out.push(error('material-attr', p + '.field', 'height 的 from 与 to 不能相等'));

          if (str(fd.by) === 'waterline') {
            if (fd.to !== undefined && !(isFiniteNum(fd.to) && fd.to > 0)) out.push(error('material-attr', p + '.field.to', 'waterline 的 to 是半带宽（米），要 > 0'));
            if (fd.space !== undefined && str(fd.space) !== 'ground') out.push(error('material-attr', p + '.field.space', 'waterline 永远离所站的水面量：space 不写或写 ground'));
          }

          if ((str(fd.by) === 'top' || str(fd.by) === 'corner') && ['part', 'object'].indexOf(str(fd.space)) < 0) out.push(error('material-attr', p + '.field.space', str(fd.by) + " 量的是离构件 / 配方的上沿或竖直棱，要写 space:'part' 或 'object'"));
          if ((str(fd.by) === 'top' || str(fd.by) === 'corner') && isFiniteNum(fd.from) && isFiniteNum(fd.to) && !(fd.to > fd.from)) out.push(error('material-attr', p + '.field', str(fd.by) + ' 的 to 要大于 from（米）'));
        }
      }
      if (!ATTR_SPECS[str(m.attr)]) out.push(error('attr-unknown', p + '.attr', '属性「' + str(m.attr) + '」还没登记；现有：' + attributeIds().join(' / ')));
      if (m.color === undefined && m.roughness === undefined && m.emissive === undefined) out.push(error('material-attr', p, '至少写一个混向的目标：color / roughness / emissive'));
      ['color', 'emissive'].forEach(function (k) { if (m[k] !== undefined && !COLOR_RE.test(str(m[k]))) out.push(error('material-attr', p + '.' + k, k + ' 要写成 #rrggbb')); });
      ['roughness', 'amount'].forEach(function (k) { if (m[k] !== undefined && !(isFiniteNum(m[k]) && m[k] >= 0 && m[k] <= 1)) out.push(error('material-attr', p + '.' + k, k + ' 要在 0–1')); });
    });
    return out;
  }

  function polySpec(base) {
    return {
      params: {
        radius: { kind: 'number', def: 1, min: 0.001, max: 1000 },
        detail: { kind: 'number', def: 0, min: 0, max: 8, int: true },
      },
      triangles: function (p) { return base * Math.pow(4, p.detail); },
    };
  }

  var OP_TYPES = ['transform', 'array', 'scatter', 'merge', 'extrudeLinear', 'extrudeRotate', 'lathe', 'noise'];

  var RESERVED_OPS = {
    union: '布尔并', subtract: '布尔减', intersect: '布尔交',
    'csg.union': '布尔并', 'csg.subtract': '布尔减', 'csg.intersect': '布尔交',
    sdf: 'SDF 求场', lsystem: 'L-system', terrain: '地形', tree: '低模树',
    simplify: '减面', decimate: '减面',
  };
  var RESERVED_COMMON_FIELDS = ['type', 'material', 'transform', 'parameters'];
  var RESERVED_FIELDS = {
    union: ['children'], subtract: ['children'], intersect: ['children'],
    'csg.union': ['children'], 'csg.subtract': ['children'], 'csg.intersect': ['children'],
    simplify: ['child', 'ratio', 'triangles', 'error'],
    decimate: ['child', 'ratio', 'triangles', 'error'],
    terrain: ['generator', 'seed', 'resolution', 'size', 'minHeight', 'maxHeight', 'frequency', 'steps', 'turbulent'],
    lsystem: ['axiom', 'rules', 'iterations', 'angle', 'length', 'radius', 'seed'],
    tree: ['seed'],
    sdf: ['children', 'child', 'profile', 'depth', 'axiom', 'rules', 'iterations', 'generator', 'seed'],
  };

  var NODE_FIELDS = {
    effect: ['type', 'effect', 'child'],
    split: ['type', 'axis', 'length', 'parts', 'role', 'material'],
    light: ['type', 'light', 'child', 'role'],
    primitive: ['type', 'primitive', 'child', 'role'],
    particle: ['type', 'particle', 'child', 'role'],
    anim: ['type', 'anim', 'child', 'role'],
    leaf: ['type', 'parameters', 'material', 'transform', 'role'],
    transform: ['type', 'transform', 'child', 'material', 'role'],
    merge: ['type', 'children', 'role'],
    array: ['type', 'count', 'rows', 'columns', 'step', 'spacing', 'child', 'material', 'role'],
    scatter: ['type', 'count', 'area', 'seed', 'child', 'material', 'rotation', 'scale', 'role'],
    extrudeLinear: ['type', 'profile', 'depth', 'steps', 'bevel', 'material', 'transform', 'edge', 'edgeSize', 'edgeDensity', 'edgeSeed'],
    lathe: ['type', 'profile', 'points', 'segments', 'phiStart', 'phiLength', 'material', 'transform', 'edge', 'edgeSize', 'edgeDensity', 'edgeSeed'],
    noise: ['type', 'amplitude', 'frequency', 'octaves', 'seed', 'child', 'material'],
    macro: ['type', 'macro', 'params', 'transform', 'material'],
    effectRef: ['id', 'params'],
    primitiveRef: ['kind', 'id', 'params'],
    reservedCommon: RESERVED_COMMON_FIELDS
  };
  var RESERVED_REASON = 'This operation requires a registered geometry extension.';

  var TOP_KEYS = ['format', 'recipeVersion', 'generator', 'seed', 'budget', 'materials', 'root', 'name', 'description', 'tags', 'rationale'];
  var ALL_TOP_KEYS = TOP_KEYS.concat(['lods', 'stand']);
  var BUDGET_KEYS = ['nodes', 'depth', 'triangles'];
  var BUDGET_OPTIONAL = [];
  var TRANSFORM_KEYS = ['position', 'rotation', 'scale'];
  var GEN_RE = /^[a-z0-9][a-z0-9._-]*@\d+\.\d+\.\d+$/i;
  var TOKEN_RE = /^[a-z][a-z0-9_-]{0,31}$/;
  var COLOR_RE = /^#[0-9a-fA-F]{6}$/;

  var EFFECT_ID_RE = /^[a-z][a-z0-9]*(?:\.[a-z0-9]+)*$/;
  var EFFECT_MAX_ID = 64;


  var DENY_CALL_WORDS = ['e' + 'v' + 'a' + 'l', 'Func' + 'tion'];
  var DENY_CALL_RE = new RegExp('(?:' + DENY_CALL_WORDS.join('|') + ')\\s*\\(', 'i');
  var DENY_DYNAMIC_RE = new RegExp('im' + 'port\\s*\\(', 'i');
  var DENY_CTOR_RE = new RegExp('con' + 'structor\\s*\\(', 'i');
  var FORBIDDEN_KEYS = ['$fn', 'fn', 'expr', 'expression', 'code', 'script', 'source', 'callback', 'handler', 'onload', 'onfinish', '__proto__', 'prototype', 'constructor'];

  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function isPlain(v) {
    if (!isObj(v)) return false;

    var proto = Object.getPrototypeOf(v);
    return proto === null || Object.getPrototypeOf(proto) === null;
  }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function str(v) { return typeof v === 'string' ? v : ''; }
  function isFiniteNum(v) { return typeof v === 'number' && isFinite(v); }
  function isInt(v) { return isFiniteNum(v) && Math.floor(v) === v; }
  function clone(v) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(clone);
    var out = {};
    Object.keys(v).forEach(function (k) { out[k] = clone(v[k]); });
    return out;
  }

  function error(code, path, message, extra) {
    var e = { code: code, path: path, nodePath: path, message: message };
    if (extra) Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    return e;
  }
  function uiText(key, fallback, vars) {
    var s = String(fallback == null ? '' : fallback);
    if (isObj(vars)) Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    return s;
  }
  function meshHashOk(v) { return typeof v === 'string' && MESH_HASH_RE.test(v); }
  function normHash(v) { return typeof v === 'string' ? v.toLowerCase() : ''; }
  function isModelKind(kind) { return str(kind) === 'model'; }


  function resolveAsset(assets, hash) {
    return resolveAssetVia(assets, hash);
  }
  function resolveAssetVia(assets, hash) {
    if (!assets) return { ok: false, code: 'no-asset-library' };
    var r = null;
    try {
      if (typeof assets === 'function') r = assets(hash);
      else if (typeof assets.resolve === 'function') r = assets.resolve(hash);
      else if (typeof assets.pick === 'function') r = assets.pick(hash);
      else return { ok: false, code: 'bad-asset-adapter' };
    } catch (e) { return { ok: false, code: 'asset-lookup-threw', why: String((e && e.message) || e) }; }
    if (r && r.ok === true && r.entry) return { ok: true, entry: r.entry };
    if (r && r.ok === false) return { ok: false, code: r.code || r.error || 'not-found', kind: str(r.kind) };
    if (isObj(r) && (r.kind || r.content || r.url || r.mime || r.name)) return { ok: true, entry: r };
    return { ok: false, code: 'not-found' };
  }
  function assetInfo(entry) {
    var e = entry || {};
    return {
      name: str(e.name), author: str(e.author), license: (e.license === undefined ? null : e.license),
      mime: str(e.mime), kind: str(e.kind), community: e.community || null,
    };
  }

  function stableStringify(value) {
    if (value === null) return 'null';
    var t = typeof value;
    if (t === 'number') return isFinite(value) ? JSON.stringify(value) : 'null';
    if (t === 'boolean' || t === 'string') return JSON.stringify(value);
    if (t === 'undefined') return 'null';
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    if (isObj(value)) {
      return '{' + Object.keys(value).sort().map(function (k) { return JSON.stringify(k) + ':' + stableStringify(value[k]); }).join(',') + '}';
    }
    return 'null';
  }


  function canonical(recipe) { return stableStringify(recipe); }


  var MACRO_LIMITS = { depth: 4, expansions: 64 };
  var MACROS = Object.create(null);
  function registerMacro(entry, owner) {
    if (!isObj(entry) || !/^[a-z][a-zA-Z0-9._-]{0,47}$/.test(str(entry.id)) || !isObj(entry.root)) return { ok: false, errors: [{ code: 'macro-invalid', message: 'Macro requires a valid id and root node.' }] };
    var id = str(entry.id), who = str(owner) || 'extension', current = MACROS[id];
    if (current && current.owner !== who) return { ok: false, errors: [{ code: 'macro-taken', message: 'Macro id is already registered by another owner.' }] };
    if (current) return { ok: false, errors: [{ code: 'macro-duplicate', message: 'Macro id is already registered.' }] };
    MACROS[id] = { id: id, label: str(entry.label) || id, params: isObj(entry.params) ? clone(entry.params) : {}, root: clone(entry.root), owner: who };
    return { ok: true, id: id, owner: who };
  }
  function unregisterMacro(id, owner) {
    var current = MACROS[str(id)];
    if (!current || (owner && current.owner !== str(owner))) return { ok: false, errors: [{ code: 'macro-owner', message: 'Macro is missing or belongs to another owner.' }] };
    delete MACROS[str(id)];
    return { ok: true, id: str(id) };
  }
  function macroIds() { return Object.keys(MACROS).sort(); }
  function hasMacroNode(node, depth) {
    if (depth > 64 || !node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(function (x) { return hasMacroNode(x, depth + 1); });
    if (node.type === 'macro') return true;
    return hasMacroNode(node.child, depth + 1) || hasMacroNode(node.children, depth + 1);
  }
  function macroParamOk(spec, v) {
    var t = spec.type;
    if (t === 'color') return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    if (t === 'boolean') return typeof v === 'boolean';
    if (t === 'string') return typeof v === 'string' && v.length <= 200;
    if (typeof v !== 'number' || !isFinite(v) || (t === 'integer' && Math.floor(v) !== v)) return false;
    return !(typeof spec.min === 'number' && v < spec.min) && !(typeof spec.max === 'number' && v > spec.max);
  }

  var EXPR_LIB = null, EXPR_TRIED = false;

  function fnv1a(str) {
    var s = String(str), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }
  function exprEval() {
    if (EXPR_TRIED) return EXPR_LIB;
    EXPR_TRIED = true;
    try {
      if (typeof module !== 'undefined' && module.exports && typeof require === 'function') EXPR_LIB = require('./expr-eval.cjs');
      else EXPR_LIB = (root && root.DataEngineExpressionEvaluator) || (typeof globalThis !== 'undefined' ? globalThis.DataEngineExpressionEvaluator : null);
    } catch (e) { EXPR_LIB = null; }
    return EXPR_LIB;
  }

  var EACH_MAX = 512;

  function spliceOf(r) {
    if (isObj(r) && Array.isArray(r.__splice)) return r.__splice;
    return null;
  }
  function pushOut(list, r) {
    if (r === null || r === undefined) return;

    if (Array.isArray(r)) { for (var ai = 0; ai < r.length; ai++) pushOut(list, r[ai]); return; }
    if (isObj(r) && Array.isArray(r.__splice)) { r.__splice.forEach(function (x) { if (x !== null && x !== undefined) list.push(x); }); return; }
    list.push(r);
  }
  function unwrapSplice(r) {
    if (isObj(r) && Array.isArray(r.__splice)) return { type: 'merge', children: r.__splice };
    return r;
  }

  var OP_REG = Object.create(null), OP_OWNER = Object.create(null), OP_DEPTH = 0;
  var OP_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,23}$/;
  var OP_RESERVED = { param: 1, expr: 1, pick: 1, when: 1, each: 1, fold: 1, range: 1, hash: 1, chunk: 1, op: 1, pathFrames: 1 };
  function registerOperator(def, owner) {
    if (!isObj(def)) return { ok: false, why: '结构算子注册要是对象' };
    var name = String(def.name || '');
    if (!OP_NAME_RE.test(name)) return { ok: false, why: '算子名要字母或下划线开头（≤24）：' + JSON.stringify(def.name) };
    if (OP_RESERVED[name]) return { ok: false, why: '「' + name + '」是内置算子，不能覆盖（换个名字）' };
    var who = String(owner || 'user');
    if (OP_REG[name] && OP_OWNER[name] !== who) return { ok: false, why: '结构算子「' + name + '」已由 ' + OP_OWNER[name] + ' 登记' };
    if (!isObj(def.template)) return { ok: false, why: '要写 template（一个 ops 子树）' };
    var ps = Array.isArray(def.params) ? def.params.map(String) : [];
    if (ps.length > 16) return { ok: false, why: '算子参数最多 16 个' };
    for (var i = 0; i < ps.length; i++) if (!OP_NAME_RE.test(ps[i])) return { ok: false, why: '参数名要合法标识符：' + ps[i] };
    OP_REG[name] = { name: name, params: ps, template: def.template, label: String(def.label || name), portable: true };
    OP_OWNER[name] = who;
    return { ok: true, name: name, portable: true };
  }
  function unregisterOperator(name, owner) {
    var n = String(name || '');
    if (!OP_REG[n]) return { ok: false, why: '没有登记过：' + n };
    if (owner && OP_OWNER[n] !== String(owner)) return { ok: false, why: '「' + n + '」属于 ' + OP_OWNER[n] };
    delete OP_REG[n]; delete OP_OWNER[n];
    return { ok: true };
  }
  function listOperators() {
    return Object.keys(OP_REG).sort().map(function (k) {
      return { name: k, label: OP_REG[k].label, params: OP_REG[k].params.slice(), portable: true, owner: OP_OWNER[k] };
    });
  }

  (function registerLayoutOperators() {
    var X = function (e) { return { $expr: e }; }, P = function (k) { return { $param: k }; };
    function run(axis, fit) {
      var N = 'max(1, ' + fit + '(len/unit))', B = '((len - (' + N + ' - 1)*seam)/' + N + ')';
      var at = axis + ' + i*(' + B + ' + seam) + ' + B + '/2';
      var size = { width: axis === 'x' ? X(B) : P('w'), height: axis === 'y' ? X(B) : P('h'), depth: axis === 'z' ? X(B) : P('d') };
      var pos = ['x', 'y', 'z'].map(function (c) { return c === axis ? X(at) : P(c); });
      return { $each: { over: { $range: [0, X(N)] }, as: 'i',
        child: { type: 'BoxGeometry', parameters: size, material: P('mat'), transform: { position: pos } } } };
    }
    function byFit(axis) {
      return { $pick: { on: P('fit'), cases: { round: run(axis, 'round'), floor: run(axis, 'floor'), ceil: run(axis, 'ceil') }, 'default': run(axis, 'round') } };
    }
    registerOperator({ name: 'splitRun', label: '等分排布（缝只在块间、首尾齐边）',
      template: { $pick: { on: P('axis'), cases: { x: byFit('x'), y: byFit('y'), z: byFit('z') }, 'default': byFit('x') } },
      params: ['axis', 'len', 'unit', 'seam', 'fit', 'w', 'h', 'd', 'x', 'y', 'z', 'mat'] }, 'builtin');

    registerOperator({ name: 'alongPath', label: '沿路径排布（朝向切线）',
      template: { $each: { over: { $pathFrames: { path: P('path'), count: P('count'), spacing: P('spacing'), start: P('start'), end: P('end') } },
        child: { type: 'transform', transform: { position: [P('x'), P('y'), P('z')], rotation: [P('rx'), P('ry'), P('rz')] }, child: P('child') } } },
      params: ['path', 'count', 'spacing', 'start', 'end', 'child'] }, 'builtin');
  })();
  function substitute(v, params, errs, path, dryRun) {
    if (Array.isArray(v)) {
      var out = [];
      v.forEach(function (x) {
        var r = substitute(x, params, errs, path, dryRun);
        var sp = spliceOf(r);
        if (sp) { sp.forEach(function (y) { if (y !== null && y !== undefined) out.push(y); }); return; }

        if (Array.isArray(r) && r.some(function (y) { return isObj(y) && typeof y.type === 'string'; })) { r.forEach(function (y) { if (y !== null && y !== undefined) out.push(y); }); return; }
        if (r !== null && r !== undefined) out.push(r);
      });
      return out;
    }
    if (isObj(v)) {
      var ks = Object.keys(v);
      if (ks.length === 1 && ks[0] === '$param') return clone(params[String(v.$param)]);
      if (ks.length === 1 && ks[0] === '$expr') {
        if (dryRun) return clone(v);
        var E = exprEval(), src = String(v.$expr);
        if (!E) {
          if (errs) errs.push(error('macro-expr-unavailable', path || '', '$expr 需要表达式求值器，当前运行环境未加载该能力'));
          return null;
        }
        var r = E.evaluate(src, params);
        if (!r.ok) {
          if (errs) errs.push(error('macro-expr', path || '', '$expr 算不出来：' + r.why));
          return null;
        }
        return r.v;
      }

      if (ks.length === 1 && ks[0] === '$when') {
        if (dryRun) return clone(v);
        var w = v.$when || {};
        var cond = substitute(w['if'], params, errs, path, dryRun);
        var truthy = typeof cond === 'number' ? (isFinite(cond) && cond !== 0)
          : (cond === true || (typeof cond === 'string' && cond.length > 0));
        var branch = truthy ? w.then : w['else'];
        if (branch === undefined || branch === null) return null;
        var br = substitute(branch, params, errs, path, dryRun);
        return Array.isArray(br) ? { __splice: br } : br;
      }
      if (ks.length === 1 && ks[0] === '$pick') {
        if (dryRun) return clone(v);
        var spec = v.$pick || {};
        var on = substitute(spec.on, params, errs, path, dryRun);
        var key = on === undefined || on === null ? '' : String(on);
        var cases = isObj(spec.cases) ? spec.cases : {};
        var chosen = own(cases, key) ? cases[key] : (spec['default'] !== undefined ? spec['default'] : undefined);
        if (chosen === undefined) {
          if (errs) errs.push(error('pick-no-case', path || '', '$pick 没有这个取值的分支：' + JSON.stringify(key) + '（有：' + (Object.keys(cases).join(' / ') || '无') + '，也没写 default）'));
          return null;
        }
        var picked = substitute(chosen, params, errs, path, dryRun);

        return Array.isArray(picked) ? { __splice: picked } : picked;
      }
      if (ks.length === 1 && ks[0] === '$hash') {
        if (dryRun) return clone(v);
        var hs = v.$hash, of = null, hseed = 0;
        if (Array.isArray(hs)) of = hs;
        else if (isObj(hs)) { of = Array.isArray(hs.of) ? hs.of : null; if (hs.seed !== undefined) hseed = substitute(hs.seed, params, errs, path, dryRun); }
        if (!of) {
          if (errs) errs.push(error('hash-shape', path || '', '$hash 要写成数组或 {of:[…], seed?}'));
          return null;
        }
        var hparts = of.map(function (x) { return substitute(x, params, errs, path, dryRun); });
        return fnv1a(stableStringify(hparts) + '|' + String(hseed)) & 0x7fffffff;
      }
      if (ks.length === 1 && ks[0] === '$fold') {
        if (dryRun) return clone(v);
        var f = v.$fold || {};
        var flist = substitute(f.over, params, errs, path, dryRun);
        if (!Array.isArray(flist)) {
          if (errs) errs.push(error('fold-not-list', path || '', '$fold.over 要是一个数组（拿到了 ' + (flist === null ? 'null' : typeof flist) + '）'));
          return null;
        }
        if (flist.length > EACH_MAX) {
          if (errs) errs.push(error('fold-too-many', path || '', '$fold 最多 ' + EACH_MAX + ' 条（这份有 ' + flist.length + '）'));
          return null;
        }

        var state = {};
        var initSpec = isObj(f.init) ? f.init : {};
        Object.keys(initSpec).forEach(function (k) { state[k] = substitute(initSpec[k], params, errs, path, dryRun); });
        var fkids = [];
        for (var fi = 0; fi < flist.length; fi++) {
          var fit = flist[fi], fin = {};
          Object.keys(params).forEach(function (k) { fin[k] = params[k]; });
          if (isObj(fit)) {
            var fitOk = true;
            Object.keys(fit).forEach(function (k) {
              var val = fit[k];
              if (val === null || typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') fin[k] = val;
              else fitOk = false;
            });
            if (!fitOk) {
              if (errs) errs.push(error('fold-item', path || '', '$fold 的第 ' + (fi + 1) + ' 条里有非标量字段（条目只能是数字 / 字符串 / 布尔）'));
              return null;
            }
          }

          Object.keys(state).forEach(function (k) { fin[k] = state[k]; });
          fin.__i = fi; fin.__n = flist.length;
          var step = isObj(f.step) ? f.step : {};
          var emitted = substitute(step.emit, fin, errs, path, dryRun);
          if (Array.isArray(emitted)) emitted.forEach(function (y) { if (y !== null && y !== undefined) fkids.push(y); });
          else pushOut(fkids, emitted);

          if (isObj(step.next)) {
            var nxt = {};
            Object.keys(step.next).forEach(function (k) { nxt[k] = substitute(step.next[k], fin, errs, path, dryRun); });
            Object.keys(nxt).forEach(function (k) { state[k] = nxt[k]; });
          }
        }

        if (f.after !== undefined && f.after !== null) {
          var aft = {}, aparams = params;
          Object.keys(aparams).forEach(function (k) { aft[k] = aparams[k]; });
          Object.keys(state).forEach(function (k) { aft[k] = state[k]; });
          aft.__i = flist.length; aft.__n = flist.length;
          var made = substitute(f.after, aft, errs, path, dryRun);
          if (Array.isArray(made)) made.forEach(function (y) { if (y !== null && y !== undefined) fkids.push(y); });
          else pushOut(fkids, made);
        }
        return fkids.length ? { __splice: fkids } : null;
      }

      if (ks.length === 1 && ks[0] === '$op') {
        if (dryRun) return clone(v);
        var call = isObj(v.$op) ? v.$op : {};
        var oname = String(call.name || '');
        var oent = OP_REG[oname];
        if (!oent) {
          if (errs) errs.push(error('op-unknown', path || '', '$op 没有登记过的结构算子「' + oname + '」（已登记：' + (Object.keys(OP_REG).sort().join(' / ') || '无') + '）'));
          return null;
        }
        if (OP_DEPTH >= 16) {
          if (errs) errs.push(error('op-too-deep', path || '', '$op 嵌套超过 16 层（可能是自己调自己）：' + oname));
          return null;
        }
        var given = isObj(call.args) ? call.args : {};
        var bound = {};
        Object.keys(params).forEach(function (k) { bound[k] = params[k]; });

        Object.keys(given).forEach(function (k) { bound[k] = substitute(given[k], params, errs, path, dryRun); });
        OP_DEPTH++;
        try { return substitute(oent.template, bound, errs, path, dryRun); }
        finally { OP_DEPTH--; }
      }

      if (ks.length === 1 && ks[0] === '$chunk') {
        if (dryRun) return clone(v);
        var ck = v.$chunk || {};
        var csize = ck.size === undefined ? 100 : substitute(ck.size, params, errs, path, dryRun);
        var clist = substitute(ck.of, params, errs, path, dryRun);
        if (!Array.isArray(clist)) {
          if (errs) errs.push(error('chunk-shape', path || '', '$chunk 要写成 {size?, of:[节点…]}（of 得是数组）'));
          return null;
        }
        if (!isFinite(csize) || csize < 2) {
          if (errs) errs.push(error('chunk-size', path || '', '$chunk.size 要是不小于 2 的数字'));
          return null;
        }
        var cap = Math.floor(csize), arr = clist.filter(function (x) { return x !== null && x !== undefined; });
        if (!arr.length) return null;
        while (arr.length > cap) {
          var layer = [];
          for (var ci = 0; ci < arr.length; ci += cap) layer.push({ type: 'merge', children: arr.slice(ci, ci + cap) });
          arr = layer;
        }
        return { type: 'merge', children: arr };
      }


      if (ks.length === 1 && ks[0] === '$pathFrames') {
        if (dryRun) return clone(v);
        var pfs = isObj(v.$pathFrames) ? v.$pathFrames : {}, pfo = {};
        ['count', 'spacing', 'start', 'end'].forEach(function (k2) { if (pfs[k2] !== undefined) { var x2 = substitute(pfs[k2], params, errs, path, dryRun); if (x2 !== undefined && x2 !== null) pfo[k2] = x2; } });
        var pfr = framesAlong(substitute(pfs.path, params, errs, path, dryRun), pfo);
        if (!pfr.ok) { if (errs) errs.push(error('path-frames', path || '', '$pathFrames：' + pfr.why)); return null; }
        return pfr.items;
      }
      if (ks.length === 1 && ks[0] === '$range') {
        if (dryRun) return clone(v);
        var rg = v.$range, rfrom = 0, rto = 0, rstep = 1;
        var sub = function (x) { return substitute(x, params, errs, path, dryRun); };
        if (Array.isArray(rg)) { rfrom = sub(rg[0]); rto = sub(rg[1]); if (rg[2] !== undefined) rstep = sub(rg[2]); }
        else if (isObj(rg)) {
          rfrom = rg.from === undefined ? 0 : sub(rg.from);
          rto = sub(rg.to);
          rstep = rg.step === undefined ? 1 : sub(rg.step);
        } else {
          if (errs) errs.push(error('range-shape', path || '', '$range 要写成 [from,to,step?] 或 {from,to,step?}'));
          return null;
        }
        if (!isFinite(rfrom) || !isFinite(rto) || !isFinite(rstep) || rstep === 0) {
          if (errs) errs.push(error('range-bad', path || '', '$range 的 from / to / step 要是有限数字，且 step 不为 0'));
          return null;
        }
        var rcount = Math.floor((rto - rfrom) / rstep);
        if (rcount > EACH_MAX) {
          if (errs) errs.push(error('range-too-many', path || '', '$range 最多 ' + EACH_MAX + ' 个数（这份要 ' + rcount + ' 个）'));
          return null;
        }
        var rlist = [];
        for (var ri = 0; ri < rcount; ri++) rlist.push(rfrom + ri * rstep);
        return rlist;
      }
      if (ks.length === 1 && ks[0] === '$each') {
        if (dryRun) return clone(v);
        var e = v.$each || {};
        var list = substitute(e.over, params, errs, path, dryRun);
        if (!Array.isArray(list)) {
          if (errs) errs.push(error('each-not-list', path || '', '$each.over 要是一个数组（拿到了 ' + (list === null ? 'null' : typeof list) + '）'));
          return null;
        }
        if (list.length > EACH_MAX) {
          if (errs) errs.push(error('each-too-many', path || '', '$each 最多 ' + EACH_MAX + ' 条（这份有 ' + list.length + '）'));
          return null;
        }
        var kids = [];
        for (var i = 0; i < list.length; i++) {
          var inner = {}, it = list[i];
          Object.keys(params).forEach(function (k) { inner[k] = params[k]; });

          inner.__i = i;
          inner.__n = list.length;

          if (!isObj(it)) {
            inner.__v = it;
            if (typeof e.as === 'string' && e.as) inner[e.as] = it;
          }
          if (isObj(it)) {
            var okItem = true;
            Object.keys(it).forEach(function (k) {
              var val = it[k];
              if (val === null || typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') inner[k] = val;
              else okItem = false;
            });
            if (!okItem) {
              if (errs) errs.push(error('each-item', path || '', '$each 的第 ' + (i + 1) + ' 条里有非标量字段（条目只能是数字 / 字符串 / 布尔）'));
              return null;
            }
          }
          var made = substitute(e.child, inner, errs, path, dryRun);
          pushOut(kids, made);
        }
        return kids.length ? { __splice: kids } : null;
      }
      var o = {}; ks.forEach(function (k) { o[k] = k === 'children' ? substitute(v[k], params, errs, path, dryRun) : unwrapSplice(substitute(v[k], params, errs, path, dryRun)); }); return o;
    }
    return v;
  }

  function expandMacros(recipe) {
    if (!isObj(recipe) || !hasMacroNode(recipe.root, 0)) return { ok: true, recipe: recipe, expanded: 0, errors: [] };
    var errors = [], count = { n: 0 };
    function one(node, path, depth) {
      if (Array.isArray(node)) return node.map(function (x, i) { return one(x, path + '[' + i + ']', depth); });
      if (!isObj(node)) return node;
      if (node.type !== 'macro') {
        var o = {};
        Object.keys(node).forEach(function (k) { o[k] = (k === 'child' || k === 'children') ? one(node[k], path + '.' + k, depth) : clone(node[k]); });
        return o;
      }
      if (depth >= MACRO_LIMITS.depth) { errors.push(error('macro-too-deep', path, '宏套宏超过 ' + MACRO_LIMITS.depth + ' 层')); return null; }
      if (++count.n > MACRO_LIMITS.expansions) { errors.push(error('macro-too-many', path, '一份配方最多展开 ' + MACRO_LIMITS.expansions + ' 次宏')); return null; }
      var allowed = NODE_FIELDS.macro;
      Object.keys(node).forEach(function (k) { if (allowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'macro 节点只认 ' + allowed.join(' / '))); });
      var m = MACROS[str(node.macro)] || null;
      if (!m) { errors.push(error('unknown-macro', path + '.macro', '没有登记过这个配方宏：' + JSON.stringify(node.macro) + '（已登记：' + (macroIds().join(' / ') || '无') + '）')); return null; }
      var given = isObj(node.params) ? node.params : {}, spec = m.params || {}, params = {};
      Object.keys(given).forEach(function (k) { if (!spec[k]) errors.push(error('macro-param-unknown', path + '.params.' + k, '宏「' + m.id + '」没有参数 ' + k)); });
      Object.keys(spec).forEach(function (k) {
        var v = given[k] !== undefined ? given[k] : spec[k].def;
        if (v === undefined) { errors.push(error('macro-param-missing', path + '.params.' + k, '宏「' + m.id + '」缺参数 ' + k)); return; }
        if (!macroParamOk(spec[k], v)) { errors.push(error('macro-param-invalid', path + '.params.' + k, '宏「' + m.id + '」的参数 ' + k + ' 要是 ' + spec[k].type + (typeof spec[k].min === 'number' || typeof spec[k].max === 'number' ? '（' + (spec[k].min !== undefined ? spec[k].min : '…') + '–' + (spec[k].max !== undefined ? spec[k].max : '…') + '）' : ''))); return; }
        params[k] = v;
      });
      var body = one(substitute(m.root, params, errors, path + '<' + m.id + '>'), path + '<' + m.id + '>', depth + 1);
      if (isObj(body) && node.material !== undefined && body.material === undefined) body.material = clone(node.material);
      if (node.transform !== undefined) return { type: 'transform', transform: clone(node.transform), child: body };
      return body;
    }
    var out = clone(recipe);
    out.root = one(recipe.root, 'root', 0);
    return { ok: errors.length === 0, recipe: out, expanded: count.n, errors: errors };
  }


  var ROLE_VALUES = ['floor', 'wall', 'roof'];
  function roleBehavior(id) {
    return str(id);
  }
  function checkRole(v, path, errors) {
    if (ROLE_VALUES.indexOf(roleBehavior(v)) < 0) {
      errors.push(error('bad-role', path + '.role', 'role 要是 ' + ROLE_VALUES.join(' / ') + '，或一个登记过、且按这三种之一行为的角色名（收到 ' + JSON.stringify(v) + '）'));
    }
  }

  function canonicalForHash(recipe) {

    var ex = expandMacros(recipe);
    var copy = clone(ex.ok ? ex.recipe : recipe);
    if (copy && typeof copy === 'object') { delete copy.generator; delete copy.rationale; }
    return stableStringify(copy);
  }
  function generatorOf(recipe) {
    return (recipe && typeof recipe.generator === 'string') ? recipe.generator : '';
  }
  function hashInput(recipe) {
    return canonicalForHash(recipe) + '\n@generator=' + generatorOf(recipe);
  }

  function limitOf(budget, key) {
    var hard = HARD_LIMITS[key];
    var want = budget && isFiniteNum(budget[key]) ? budget[key] : hard;
    return Math.min(want, hard);
  }




  var TEXTURE_KEYS = ['asset', 'id', 'params', 'repeat', 'size', 'seed', 'normal', 'rough', 'bump', 'ao', 'normalAsset', 'roughAsset', 'aoAsset', 'tint', 'bundled', 'rotate', 'align', 'vary', 'trans', 'detile'];

  var TEXTURE_SIZES = [32, 64, 128, 256, 512];

  var RECIPE_LIGHT = { perRecipe: 16, maxIntensity: 3, minRange: 0.1, maxRange: 8, defIntensity: 1.2, defRange: 4, defColor: '#ffd395' };
  var TEXTURE_LIMITS = {
    perRecipe: 8, size: 512, defaultSize: 256, repeat: 64, repeatMin: 0.01,

    scenePixels: 25165824, pixels: 1572864,
    params: 20, assetDim: 1024, assetBytes: 4 * 1024 * 1024,


    auxPerRef: 3, auxMaps: ['normalAsset', 'roughAsset', 'aoAsset'],
  };

  var EDGES = Object.create(null);
  function normEdge(e) {
    if (!isObj(e)) return null;
    var id = str(e.id);
    if (!/^[a-z][a-z0-9-]{0,31}$/.test(id)) return null;
    var kind = ['rounded', 'chipped'].indexOf(str(e.kind)) >= 0 ? str(e.kind) : 'none';
    var ds = typeof e.defaultSize === 'number' && isFinite(e.defaultSize) ? e.defaultSize : 0.02;
    var dd = typeof e.defaultDensity === 'number' && isFinite(e.defaultDensity) ? Math.max(0, Math.min(1, e.defaultDensity)) : 0.5;
    return { id: id, kind: kind, defaultSize: Math.max(0, Math.min(0.25, ds)), defaultDensity: dd, label: str(e.label) || id, say: str(e.say) || '', owner: str(e.owner) || 'builtin' };
  }
  [['sharp', 'none', 0, '直边', '不做倒角（默认，省面数）'],
   ['chamfer', 'rounded', 0.015, '小倒角', '四角做 1.5% 的小圆角，光下有转折'],
   ['round', 'rounded', 0.04, '圆角', '四角做 4% 圆角，适合木构件与栏杆'],
   ['chipped', 'chipped', 0.006, '磕损棱', '石料的棱：一段段随机磕口 + 一层磨钝（几何真缺一块）；edgeSize 深度、edgeDensity 密度、edgeSeed 换一组', 0.5]]
    .forEach(function (r) { registerEdgeProfile({ id: r[0], kind: r[1], defaultSize: r[2], label: r[3], say: r[4], defaultDensity: r[5] }, 'builtin'); });
  function registerEdgeProfile(entry, owner) {
    var e = normEdge(entry);
    if (!e) return { ok: false, errors: [{ code: 'edge-invalid', message: '边要 {id, kind:"none"|"rounded", defaultSize?, label?, say?}，id 小写字母开头' }] };
    if (EDGES[e.id] && EDGES[e.id].owner !== 'builtin' && str(owner) !== EDGES[e.id].owner) return { ok: false, errors: [{ code: 'edge-taken', message: '边「' + e.id + '」已被占用' }] };
    e.owner = str(owner) || 'user'; EDGES[e.id] = e;
    return { ok: true, id: e.id };
  }
  function unregisterEdgeProfile(id, owner) {
    var e = EDGES[str(id)];
    if (!e || e.owner === 'builtin' || (owner && str(owner) !== e.owner)) return false;
    delete EDGES[str(id)]; return true;
  }
  function edgeProfileIds() { return Object.keys(EDGES); }
  function edgeProfile(id) { return EDGES[str(id)] || null; }


  var CHANNELS = Object.create(null);
  function normChannel(e) {
    if (!isObj(e)) return null;
    var id = str(e.id), prop = str(e.prop) || id;
    if (!/^[a-z][A-Za-z0-9]{0,31}$/.test(id)) return null;
    if (!/^[a-zA-Z][A-Za-z0-9]{0,31}$/.test(prop)) return null;
    return { id: id, prop: prop, label: str(e.label) || id, say: str(e.say) || '', owner: str(e.owner) || 'builtin' };
  }
  [['map', 'map', '颜色', '底色贴图'],
   ['normalMap', 'normalMap', '法线', '凹凸：由生成器写高度、平台现算'],
   ['roughnessMap', 'roughnessMap', '粗糙度', '由生成器写粗糙度'],
   ['aoMap', 'aoMap', '遮蔽', '环境遮蔽；几何没有第二套 UV 时按第一套取（channel=0）'],

   ['transMap', 'jzTransMap', '透光', '薄片料逐像素透光：R 相对透光率（128 = 平均），G / B / A = 霉 / 破口 / 补纸的候选位置（材质 translucent.place 按构件位置定长在哪）']]
    .forEach(function (r) { registerTextureChannel({ id: r[0], prop: r[1], label: r[2], say: r[3] }, 'builtin'); });
  function registerTextureChannel(entry, owner) {
    var c = normChannel(entry);
    if (!c) return { ok: false, errors: [{ code: 'channel-invalid', message: '通道要 {id, prop?, label?, say?}，id 小写字母开头' }] };
    if (CHANNELS[c.id] && CHANNELS[c.id].owner !== 'builtin' && str(owner) !== CHANNELS[c.id].owner) {
      return { ok: false, errors: [{ code: 'channel-taken', message: '通道「' + c.id + '」已被 ' + CHANNELS[c.id].owner + ' 占用' }] };
    }
    c.owner = str(owner) || 'user';
    CHANNELS[c.id] = c;
    return { ok: true, id: c.id };
  }
  function unregisterTextureChannel(id, owner) {
    var c = CHANNELS[str(id)];
    if (!c || c.owner === 'builtin' || (owner && str(owner) !== c.owner)) return false;
    delete CHANNELS[str(id)]; return true;
  }
  function textureChannelIds() { return Object.keys(CHANNELS); }
  function textureChannel(id) { return CHANNELS[str(id)] || null; }
  var TEXTURE_CHANNELS = textureChannelIds;
  var TEXTURE_PARAM_TYPES = ['number', 'int', 'boolean', 'color', 'enum'];
  var TEXTURE_PARAM_NAME_RE = /^[a-z][A-Za-z0-9]{0,31}$/;
  var TEXTURE_OWNER_BUILTIN = 'builtin';
  var TEXTURES = Object.create(null);
  var TEXTURE_ORDER = [];

  function texHash(text) {
    var h = 2166136261, s = String(text);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function texRng(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function textureDupError(id, prevOwner, nextOwner) {
    var e = new Error('duplicate texture: ' + id + '（已由 ' + prevOwner + ' 登记，' + nextOwner + ' 又登记了一次）');
    e.code = 'RECIPE_TEXTURE_DUPLICATE';
    e.kind = 'texture'; e.id = id;
    e.conflict = { id: id, owners: [prevOwner, nextOwner] };
    return e;
  }
  function textureEntryError(message) {
    var e = new Error(message);
    e.code = 'RECIPE_TEXTURE_INVALID';
    return e;
  }

  function textureParamSchema(id, params) {
    var out = {};
    if (params === undefined || params === null) return out;
    if (!isPlain(params)) throw textureEntryError('texture ' + id + ': params 必须是普通对象（参数名 → 规则）');
    var keys = Object.keys(params);
    if (keys.length > TEXTURE_LIMITS.params) throw textureEntryError('texture ' + id + ': 参数最多 ' + TEXTURE_LIMITS.params + ' 个');
    keys.forEach(function (k) {
      if (!TEXTURE_PARAM_NAME_RE.test(k) || FORBIDDEN_KEYS.indexOf(k.toLowerCase()) >= 0) throw textureEntryError('texture ' + id + ': 参数名 `' + k + '` 不合法（小写字母开头的字母数字，且不能是保留字）');
      var r = params[k];
      if (!isPlain(r)) throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 的规则必须是对象');
      var type = str(r.type);
      if (TEXTURE_PARAM_TYPES.indexOf(type) < 0) throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 的类型只认 ' + TEXTURE_PARAM_TYPES.join(' / '));
      var rule = { type: type };
      if (type === 'number' || type === 'int') {
        if (!isFiniteNum(r.min) || !isFiniteNum(r.max) || r.min > r.max) throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 要给 min ≤ max');
        if (!isFiniteNum(r.def) || r.def < r.min || r.def > r.max) throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 的默认值要落在 min..max 里');
        if (type === 'int' && (!isInt(r.min) || !isInt(r.max) || !isInt(r.def))) throw textureEntryError('texture ' + id + ': 整数参数 `' + k + '` 的 min / max / def 都要是整数');
        rule.min = r.min; rule.max = r.max; rule.def = r.def;
      } else if (type === 'boolean') {
        if (typeof r.def !== 'boolean') throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 的默认值要是 true/false');
        rule.def = r.def;
      } else if (type === 'color') {
        if (!COLOR_RE.test(str(r.def))) throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 的默认值要写成 #rrggbb');
        rule.def = str(r.def).toLowerCase();
      } else {
        if (!Array.isArray(r.values) || !r.values.length || r.values.length > 16 || !r.values.every(function (x) { return typeof x === 'string' && /^[a-z0-9_-]{1,24}$/.test(x); })) {
          throw textureEntryError('texture ' + id + ': 枚举参数 `' + k + '` 要给 1..16 个小写短词');
        }
        if (r.values.indexOf(r.def) < 0) throw textureEntryError('texture ' + id + ': 参数 `' + k + '` 的默认值要在 values 里');
        rule.values = r.values.slice(); rule.def = r.def;
      }
      out[k] = rule;
    });
    return out;
  }

  function registerTexture(entry, owner) {
    if (!isObj(entry)) throw textureEntryError('texture entry must be an object');
    var id = str(entry.id);
    if (!id || id.length > EFFECT_MAX_ID || !EFFECT_ID_RE.test(id)) throw textureEntryError('texture id must be lowercase dotted: ' + JSON.stringify(id));
    var who = str(owner) || str(entry.owner) || 'unknown';
    var prev = TEXTURES[id];
    if (prev) throw textureDupError(id, prev.owner, who);
    if (typeof entry.generate !== 'function') throw textureEntryError('texture ' + id + ' needs generate(ctx)');
    var version = entry.version === undefined ? 1 : entry.version;
    if (!isInt(version) || version < 1 || version > 9999) throw textureEntryError('texture ' + id + ': version 要是 1..9999 的整数');

    var src = String(entry.generate) + (typeof entry.sourceExtra === 'string' && entry.sourceExtra ? '\n' + entry.sourceExtra : '');
    var item = {
      id: id, version: version, owner: who, desc: str(entry.desc).slice(0, 200),
      params: textureParamSchema(id, entry.params), generate: entry.generate,
      fingerprint: ('0000000' + texHash(src).toString(16)).slice(-8),
      worker: who === TEXTURE_OWNER_BUILTIN ? 'builtin' : (entry.worker === true ? 'source' : ''),
      source: who !== TEXTURE_OWNER_BUILTIN && entry.worker === true ? String(entry.generate) : '', rawParams: entry.params === undefined ? null : clone(entry.params),
    };
    TEXTURES[id] = item;
    TEXTURE_ORDER.push(id);
    TEXTURE_ORDER.sort();
    return textureInfo(item);
  }

  function unregisterTexture(id, owner) {
    var it = TEXTURES[str(id)];
    if (!it) return false;
    if (it.owner === TEXTURE_OWNER_BUILTIN || str(owner) !== it.owner) return false;
    delete TEXTURES[it.id];
    TEXTURE_ORDER = TEXTURE_ORDER.filter(function (x) { return x !== it.id; });
    return true;
  }
  function textureInfo(it) { return { id: it.id, version: it.version, owner: it.owner, desc: it.desc, params: clone(it.params), fingerprint: it.fingerprint, worker: it.worker }; }

  function textureWorkerEntry(id) {
    var it = TEXTURES[str(id)]; if (!it) return null;
    return { id: it.id, version: it.version, owner: it.owner, desc: it.desc, worker: it.worker, fingerprint: it.fingerprint, source: it.source, params: it.rawParams };
  }


  var TEX_RUNTIME_DEPS = ['generateTexture', 'isObj', 'str', 'textureParamsOf', 'rgbOf', 'isInt', 'texHash', 'stableStringify', 'texRng',
    'texChannelOn', 'texChannelStrength', 'clone', 'texNormalFromHeight', 'texAOFromHeight', 'texRoughnessData', 'textureParamDefaults', 'isPlain', 'own', 'isFiniteNum'];
  var TEX_RUNTIME_FP = null;
  function textureRuntimeFingerprint() {
    if (TEX_RUNTIME_FP) return TEX_RUNTIME_FP;
    var fns = { generateTexture: generateTexture, isObj: isObj, str: str, textureParamsOf: textureParamsOf, rgbOf: rgbOf, isInt: isInt, texHash: texHash,
      stableStringify: stableStringify, texRng: texRng, texChannelOn: texChannelOn, texChannelStrength: texChannelStrength, clone: clone,
      texNormalFromHeight: texNormalFromHeight, texAOFromHeight: texAOFromHeight, texRoughnessData: texRoughnessData,
      textureParamDefaults: textureParamDefaults, isPlain: isPlain, own: own, isFiniteNum: isFiniteNum };
    var src = TEX_RUNTIME_DEPS.map(function (n) { return n + ':' + String(fns[n]); }).join('\n') + '\nsizes:' + TEXTURE_SIZES.join(',') + '|def:' + TEXTURE_LIMITS.defaultSize;
    TEX_RUNTIME_FP = ('0000000' + texHash(src).toString(16)).slice(-8);
    return TEX_RUNTIME_FP;
  }
  function textureCacheKey(ref, options) {
    var r = isObj(ref) ? ref : {}, o = isObj(options) ? options : {}, it = TEXTURES[str(r.id)];
    if (!it) return null;
    var size = r.size === undefined ? TEXTURE_LIMITS.defaultSize : r.size;
    var pv = textureParamsOf(it, r.params);
    if (!pv.ok) return null;
    var ch = function (v) { return texChannelOn(v, false) ? texChannelStrength(v, 1) : 0; };
    return 'tex|' + it.id + '@' + it.version + '#' + it.fingerprint + '|' + size + '|' + (isInt(o.seed) ? o.seed : 0) + '|' + (isInt(r.seed) ? r.seed : 0)
      + '|' + rgbOf(o.color).join(',') + '|n' + ch(r.normal !== undefined ? r.normal : r.bump) + '|r' + ch(r.rough) + '|a' + ch(r.ao) + (texChannelOn(r.trans, false) ? '|t1' : '') + '|' + stableStringify(pv.params)

      + (it.layers && it.layers.base && textureStandard(it.layers.base) ? '|s' + stableStringify(textureStandard(it.layers.base)) : '')
      + '|k' + textureRuntimeFingerprint();
  }
  function textureGet(id) { var it = TEXTURES[str(id)]; return it ? textureInfo(it) : null; }
  function textureIds() { return TEXTURE_ORDER.slice(); }
  function textureList() { return TEXTURE_ORDER.map(function (id) { return textureInfo(TEXTURES[id]); }); }
  function textureParamDefaults(it) {
    var out = {};
    Object.keys(it.params).forEach(function (k) { out[k] = it.params[k].def; });
    return out;
  }

  function textureParamsOf(it, params) {
    var out = textureParamDefaults(it), errors = [];
    if (params === undefined || params === null) return { ok: true, params: out, errors: errors };
    if (!isPlain(params)) return { ok: false, params: out, errors: [{ key: '', message: '`params` 必须是普通对象（参数名 → 值）' }] };
    Object.keys(params).forEach(function (k) {
      var rule = own(it.params, k) ? it.params[k] : null;
      if (!rule) {
        errors.push({ key: k, message: '纹理 `' + it.id + '` 没有参数 `' + k + '`；可用：' + (Object.keys(it.params).join(' / ') || '（无）') });
        return;
      }
      var v = params[k];
      if (rule.type === 'number' || rule.type === 'int') {
        if (!isFiniteNum(v) || (rule.type === 'int' && !isInt(v))) { errors.push({ key: k, message: '参数 `' + k + '` 必须是' + (rule.type === 'int' ? '整数' : '数字') + '（收到 ' + JSON.stringify(v) + '）' }); return; }
        if (v < rule.min || v > rule.max) { errors.push({ key: k, message: '参数 `' + k + '` 必须在 ' + rule.min + '..' + rule.max + ' 之间（收到 ' + v + '）' }); return; }
        out[k] = v;
      } else if (rule.type === 'boolean') {
        if (typeof v !== 'boolean') { errors.push({ key: k, message: '参数 `' + k + '` 必须是 true/false' }); return; }
        out[k] = v;
      } else if (rule.type === 'color') {
        if (!COLOR_RE.test(str(v))) { errors.push({ key: k, message: '参数 `' + k + '` 必须写成 #rrggbb（收到 ' + JSON.stringify(v) + '）' }); return; }
        out[k] = str(v).toLowerCase();
      } else {
        if (rule.values.indexOf(v) < 0) { errors.push({ key: k, message: '参数 `' + k + '` 只认 ' + rule.values.join(' / ') + '（收到 ' + JSON.stringify(v) + '）' }); return; }
        out[k] = v;
      }
    });
    return { ok: errors.length === 0, params: out, errors: errors };
  }
  function repeatOf(v) {
    if (v === undefined) return [1, 1];
    if (isFiniteNum(v)) return [v, v];
    if (Array.isArray(v) && v.length === 2 && isFiniteNum(v[0]) && isFiniteNum(v[1])) return [v[0], v[1]];
    return null;
  }
  function isImageEntry(entry) {
    var k = str(entry && entry.kind), m = str(entry && entry.mime);
    return k === 'image' || k === 'texture' || /^image\//i.test(m);
  }
  function rgbOf(hex) {
    var s = COLOR_RE.test(str(hex)) ? str(hex) : '#9a9a9a';
    return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
  }


  var SPLIT_LIMITS = { parts: 32, cells: 256, lengthMax: 500 };
  function splitLayout(node) {
    var errs = [], cells = [];
    var axis = str(node && node.axis);
    if (['x', 'y', 'z'].indexOf(axis) < 0) errs.push({ code: 'split-axis', at: '.axis', message: 'axis 要是 x / y / z' });
    var L = node && node.length;
    if (!isFiniteNum(L) || L <= 0 || L > SPLIT_LIMITS.lengthMax) errs.push({ code: 'split-length', at: '.length', message: 'length 是这一段的总长（米），0–' + SPLIT_LIMITS.lengthMax });
    var parts = node && Array.isArray(node.parts) ? node.parts : null;
    if (!parts || !parts.length || parts.length > SPLIT_LIMITS.parts) { errs.push({ code: 'split-parts', at: '.parts', message: 'parts 要写 1–' + SPLIT_LIMITS.parts + ' 段' }); return { ok: false, errors: errs, cells: [] }; }
    var fixed = 0, frTotal = 0, rep = null, kinds = [];
    parts.forEach(function (p, i) {
      var sz = isPlain(p) ? p.size : undefined, k = null;
      if (isFiniteNum(sz) && sz > 0) { k = { t: 'm', v: sz }; fixed += sz; }
      else if (typeof sz === 'string' && /^\d+(\.\d+)?fr$/.test(sz)) { k = { t: 'fr', v: parseFloat(sz) }; frTotal += k.v; }
      else if (typeof sz === 'string' && /^~\d+(\.\d+)?$/.test(sz) && parseFloat(sz.slice(1)) > 0) { k = { t: 'rep', v: parseFloat(sz.slice(1)) }; if (rep !== null) errs.push({ code: 'split-repeat', at: '.parts[' + i + '].size', message: '一个 split 里只能有一段 ~ 重复' }); rep = i; }
      else errs.push({ code: 'split-size', at: '.parts[' + i + '].size', message: 'size 写米数（0.6）、份数（"1fr"）或约宽重复（"~1.2"）' });
      kinds.push(k);
    });
    if (rep !== null && frTotal > 0) errs.push({ code: 'split-mixed', at: '.parts', message: '剩余只能有一种分法：有 "~" 重复段时不要再写 "fr"' });
    if (isFiniteNum(L) && fixed > L + 1e-9) errs.push({ code: 'split-overflow', at: '.parts', message: '固定段加起来 ' + (+fixed.toFixed(4)) + ' 米，超过总长 ' + L + ' 米（多了 ' + (+(fixed - L).toFixed(4)) + ' 米）' });
    if (errs.length) return { ok: false, errors: errs, cells: [] };
    var remain = L - fixed, at = -L / 2;
    parts.forEach(function (p, i) {
      var k = kinds[i];
      if (k.t === 'm') { cells.push({ part: i, start: at, size: k.v, center: at + k.v / 2 }); at += k.v; return; }
      if (k.t === 'fr') { var w = frTotal > 0 ? remain * k.v / frTotal : 0; cells.push({ part: i, start: at, size: w, center: at + w / 2 }); at += w; return; }
      var n = Math.max(1, Math.round(remain / k.v)), cw = remain / n;
      for (var c = 0; c < n; c++) { cells.push({ part: i, start: at, size: cw, center: at + cw / 2, index: c }); at += cw; }
    });
    if (cells.length > SPLIT_LIMITS.cells) return { ok: false, errors: [{ code: 'split-cells', at: '.parts', message: '切出来 ' + cells.length + ' 格，最多 ' + SPLIT_LIMITS.cells }], cells: [] };
    if (rep === null && frTotal === 0 && Math.abs(remain) > 1e-6) return { ok: false, errors: [{ code: 'split-underfill', at: '.parts', message: '固定段加起来 ' + (+fixed.toFixed(4)) + ' 米，比总长少 ' + (+remain.toFixed(4)) + ' 米（加一段 "1fr" 或 "~米数" 吃掉剩余）' }], cells: [] };
    return { ok: true, axis: axis, length: L, cells: cells, errors: [] };
  }


  function checkTextureRef(ref, path, ctx) {
    var errors = ctx.errors, warnings = ctx.warnings, stats = ctx.stats;
    if (!isPlain(ref)) { errors.push(error('texture-shape', path, '`texture` must be an object containing a registered texture id or caller supplied asset reference.')); return null; }
    if (ref.bundled !== undefined) {
      errors.push(error('texture-bundled-unsupported', path + '.bundled', 'Bundled image assets are not included. Register a texture generator or provide an asset adapter.'));
      return null;
    }
    var bad = false;
    Object.keys(ref).forEach(function (k) {
      if (FORBIDDEN_KEYS.indexOf(k.toLowerCase()) >= 0 || k.charAt(0) === '$') { bad = true; return; }
      if (TEXTURE_KEYS.indexOf(k) < 0) { bad = true; errors.push(error('texture-field', path + '.' + k, '贴图不认字段 `' + k + '`；只允许 ' + TEXTURE_KEYS.join(' / '))); }
    });
    var hasAsset = ref.asset !== undefined, hasId = ref.id !== undefined;
    if (hasAsset === hasId) {
      errors.push(error('texture-source', path, '贴图要么写 `asset`（资产库里一张图的内容哈希），要么写 `id`（参数化纹理），二选一'));
      return null;
    }

    if (ref.vary !== undefined) {
      var vy = ref.vary;
      if (!isPlain(vy)) { bad = true; errors.push(error('texture-vary', path + '.vary', '「vary」 写 {offset?:0..1, rotate?:0..180, tint?:0..0.3, seed?:整数}')); }
      else {
        Object.keys(vy).forEach(function (k) { if (['offset', 'rotate', 'tint', 'seed'].indexOf(k) < 0) { bad = true; errors.push(error('texture-vary', path + '.vary.' + k, '「vary」 只认 offset / rotate / tint / seed')); } });
        [['offset', 0, 1], ['rotate', 0, 180], ['tint', 0, 0.3]].forEach(function (r) { if (vy[r[0]] !== undefined && !(isFiniteNum(vy[r[0]]) && vy[r[0]] >= r[1] && vy[r[0]] <= r[2])) { bad = true; errors.push(error('texture-vary', path + '.vary.' + r[0], r[0] + ' 要在 ' + r[1] + '..' + r[2])); } });
        if (vy.seed !== undefined && !(isInt(vy.seed) && vy.seed >= 0 && vy.seed <= 2147483647)) { bad = true; errors.push(error('texture-vary', path + '.vary.seed', 'seed 是 0..2147483647 的整数')); }
      }
    }
    if (ref.rotate !== undefined && !(isFiniteNum(ref.rotate) && ref.rotate >= -360 && ref.rotate <= 360)) {
      bad = true; errors.push(error('texture-rotate', path + '.rotate', '`rotate` 是贴图在面上转的角度（度），-360..360（收到 ' + JSON.stringify(ref.rotate) + '）'));
    }

    if (ref.detile !== undefined && ref.detile !== false && ref.detile !== true && !(isFiniteNum(ref.detile) && ref.detile >= 0.25 && ref.detile <= 8)) {
      bad = true; errors.push(error('texture-detile', path + '.detile', '`detile` 写 true（一图块一格）或格宽 0.25..8（几个图块一格）（收到 ' + JSON.stringify(ref.detile) + '）'));
    }
    if (ref.align !== undefined && ref.align !== 'long') {
      bad = true; errors.push(error('texture-align', path + '.align', '`align` 只认 "long"（贴图 v 轴顺每个构件的长轴：竖件竖纹、横件横纹、圆框顺圆周）（收到 ' + JSON.stringify(ref.align) + '）'));
    }
    var rep = repeatOf(ref.repeat);
    if (!rep || rep[0] < TEXTURE_LIMITS.repeatMin || rep[1] < TEXTURE_LIMITS.repeatMin || rep[0] > TEXTURE_LIMITS.repeat || rep[1] > TEXTURE_LIMITS.repeat) {
      bad = true;
      errors.push(error('texture-repeat', path + '.repeat', '`repeat` 是每 1 个单位长度铺几次：一个数或 [x,y]，范围 ' + TEXTURE_LIMITS.repeatMin + '..' + TEXTURE_LIMITS.repeat + '（收到 ' + JSON.stringify(ref.repeat) + '）'));
      rep = [1, 1];
    }
    if (hasAsset) {
      ['params', 'size', 'seed'].forEach(function (k) {
        if (ref[k] !== undefined) { bad = true; errors.push(error('texture-field', path + '.' + k, '`' + k + '` 只对参数化纹理（`id`）有意义；引用资产图时不要写')); }
      });
      if (ref.tint !== undefined && !COLOR_RE.test(str(ref.tint))) { bad = true; errors.push(error('texture-tint', path + '.tint', '`tint` 要写成 #rrggbb（乘在图上的染色；收到 ' + JSON.stringify(ref.tint) + '）')); }
      if (!meshHashOk(ref.asset)) {
        errors.push(error('texture-asset-hash', path + '.asset', '`asset` 必须是 16–128 位十六进制（资产库里那张图的内容哈希；收到 ' + JSON.stringify(ref.asset) + '）'));
        return null;
      }
      var auxA = auxOf(ref, path, errors);
      if (auxA === null) return null;
      var h = normHash(ref.asset);
      var rec = { path: path, source: 'asset', hash: h, repeat: rep };
      if (ref.tint !== undefined) rec.tint = str(ref.tint).toLowerCase();
      if (auxA) rec.aux = auxA;
      if (!ctx.assets) {
        rec.verified = false;
        stats.textureUnverified.push({ path: path, hash: h });
      } else {
        var got = resolveAsset(ctx.assets, h);
        if (!got.ok) {
          var msgMiss = '贴图引用的图在这台机器的资产库里找不到（hash=' + h + '）';
          if (ctx.textureFallback) {
            rec.missing = true;
            warnings.push({ code: 'texture-asset-missing', path: path + '.asset', hash: h, message: msgMiss + ' —— 这块回退成纯色' });
          } else {
            errors.push(error('texture-asset-missing', path + '.asset', msgMiss + ' —— 先把图导入资产库，或换一个真哈希，或改用参数化纹理（`id`）', { hash: h, reason: got.code || 'not-found' }));
            return null;
          }
        } else if (!isImageEntry(got.entry)) {
          errors.push(error('texture-asset-kind', path + '.asset', '资产库里 hash=' + h + ' 的那件不是图片（kind=' + (str(got.entry.kind) || 'unknown') + '）—— 贴图只引用图片', { hash: h, kind: str(got.entry.kind) }));
          return null;
        } else {
          var ai = assetInfo(got.entry);
          rec.verified = true; rec.name = ai.name; rec.author = ai.author; rec.license = ai.license;
        }
      }
      return bad ? null : rec;
    }
    var id = str(ref.id);
    if (!id || id.length > EFFECT_MAX_ID || !EFFECT_ID_RE.test(id)) {
      errors.push(error('texture-id', path + '.id', '纹理 id 必须是小写字母开头、点分（例如 brick / mypack.marble；收到 ' + JSON.stringify(ref.id) + '）'));
      return null;
    }
    var size = ref.size === undefined ? TEXTURE_LIMITS.defaultSize : ref.size;
    if (TEXTURE_SIZES.indexOf(size) < 0) {
      bad = true;
      errors.push(error('texture-size', path + '.size', '`size` 只许 ' + TEXTURE_SIZES.join(' / ') + '（收到 ' + JSON.stringify(ref.size) + '）'));
      size = TEXTURE_LIMITS.defaultSize;
    }
    if (ref.seed !== undefined && (!isInt(ref.seed) || ref.seed < 0 || ref.seed > 2147483647)) {
      bad = true;
      errors.push(error('texture-seed', path + '.seed', '贴图种子必须是 0..2147483647 的整数'));
    }

    ['normal', 'bump', 'rough', 'ao', 'trans'].forEach(function (k) {
      var v = ref[k];
      if (v === undefined) return;
      if (typeof v !== 'boolean' && !(isFiniteNum(v) && v >= 0 && v <= 4)) {
        bad = true;
        errors.push(error('texture-channel', path + '.' + k, '`' + k + '` 只认 true / false 或 0–4 的数字（收到 ' + JSON.stringify(v) + '）'));
      }
    });

    var aux = auxOf(ref, path, errors);
    if (aux === null) return null;
    if (ref.tint !== undefined) { bad = true; errors.push(error('texture-tint-source', path + '.tint', '`tint` 只给 `asset`（资产贴图）；参数化纹理的颜色由令牌 color 与生成器决定')); }
    if (aux) {
      bad = true;
      errors.push(error('texture-aux-source', path, '`normalAsset` / `roughAsset` / `aoAsset` 只给 `asset`（资产贴图）；参数化纹理的法线 / 粗糙度由生成器现算（写 normal / rough）'));
    }
    if (bad) return null;
    var it = TEXTURES[id];
    if (!it) {
      var msgUnknown = '这台机器上没有登记纹理 `' + id + '`；可用的有：' + (TEXTURE_ORDER.join(' / ') || '（一个都没有）');
      if (ctx.textureFallback) {
        warnings.push({ code: 'unknown-texture', path: path + '.id', texture: id, message: msgUnknown + ' —— 这块回退成纯色' });
        return bad ? null : { path: path, source: 'generated', id: id, size: size, repeat: rep, missing: true, seed: 0, params: {} };
      }
      errors.push(error('unknown-texture', path + '.id', msgUnknown, { texture: id }));
      return null;
    }
    var pv = textureParamsOf(it, ref.params);
    if (!pv.ok) {
      pv.errors.forEach(function (e) { errors.push(error('texture-param', path + '.params' + (e.key ? '.' + e.key : ''), e.message, { texture: id, param: e.key })); });
      return null;
    }
    if (bad) return null;
    return { path: path, source: 'generated', id: id, version: it.version, owner: it.owner, size: size, repeat: rep,
      seed: ref.seed === undefined ? 0 : ref.seed, params: pv.params,
      normal: texChannelOn(ref.normal !== undefined ? ref.normal : ref.bump, false), normalStrength: texChannelStrength(ref.normal !== undefined ? ref.normal : ref.bump, 1),
      rough: texChannelOn(ref.rough, false), roughStrength: texChannelStrength(ref.rough, 1),
      aux: aux ? aux : null };
  }

  function auxOf(ref, path, errors) {
    var out = {}, written = false, ok = true;
    TEXTURE_LIMITS.auxMaps.forEach(function (k) {
      var v = ref[k];
      if (v === undefined) return;
      written = true;
      if (!meshHashOk(v)) {
        ok = false;
        errors.push(error('texture-aux-hash', path + '.' + k, '`' + k + '` 必须是 16–128 位十六进制（资产库里那张图的内容哈希；收到 ' + JSON.stringify(v) + '）'));
        return;
      }
      out[k] = normHash(v);
    });
    if (!ok) return null;
    return written ? out : undefined;
  }
  function validateTextures(recipe, ctx) {
    var mats = recipe.materials, stats = ctx.stats, errors = ctx.errors;
    if (!isPlain(mats)) return;
    var count = 0, pixels = 0, limitHit = false, pixelHit = false, seenTex = Object.create(null);
    Object.keys(mats).forEach(function (tok) {
      var def = mats[tok];
      if (!TOKEN_RE.test(tok) || !isPlain(def) || def.texture === undefined) return;
      var path = 'materials.' + tok + '.texture';
      count++;
      if (count > TEXTURE_LIMITS.perRecipe) {
        if (!limitHit) { limitHit = true; errors.push(error('texture-limit', path, '一份配方最多 ' + TEXTURE_LIMITS.perRecipe + ' 张贴图')); }
        return;
      }
      var rec = checkTextureRef(def.texture, path, ctx);
      if (!rec) return;
      rec.token = tok;
      if (rec.source === 'generated') {

        var cst = textureCost(def.texture, def.color);
        rec.sheets = cst.sheets; rec.texKey = cst.key;
        if (!seenTex[cst.key]) { seenTex[cst.key] = 1; pixels += cst.pixels; }
        if (pixels > TEXTURE_LIMITS.pixels && !pixelHit) {
          pixelHit = true;
          errors.push(error('texture-pixels', path, '现画的贴图合计 ' + pixels + ' 像素（三通道按颜色 + 法线 + 粗糙度三张算），超过上限 ' + TEXTURE_LIMITS.pixels
            + '（单配方份额 = 场景现画贴图显存预算 scenePixels ÷ 16，推法见 TEXTURE_LIMITS 注释；同一套像素本配方只记一次）；把 `size` 调小，或把 normal / rough / ao 关掉'));
        }
      } else if (rec.aux) {

        rec.sheets = 1 + Object.keys(rec.aux).length;
      }
      stats.textures.push(rec);
    });
    stats.texturePixels = pixels;
  }


  function textureRefs(recipe) {
    var out = [];
    var mats = recipe && recipe.materials;
    if (!isPlain(mats)) return out;
    Object.keys(mats).forEach(function (tok) {
      var def = mats[tok];
      if (!isPlain(def) || !isPlain(def.texture)) return;
      var t = def.texture, path = 'materials.' + tok + '.texture';
      if (t.asset !== undefined) {
        out.push({ path: path, token: tok, source: 'asset', hash: normHash(t.asset) });
        TEXTURE_LIMITS.auxMaps.forEach(function (k) { if (t[k] !== undefined) out.push({ path: path + '.' + k, token: tok, source: 'asset', hash: normHash(t[k]), channel: k }); });
      }
      else if (t.id !== undefined) {
        var it = TEXTURES[str(t.id)];
        out.push({ path: path, token: tok, source: 'generated', id: str(t.id), owner: it ? it.owner : '', known: !!it,
          normal: texChannelOn(t.normal !== undefined ? t.normal : t.bump, false), rough: texChannelOn(t.rough, false) });
      }
    });
    return out;
  }


  function generateTexture(ref, options) {
    var o = isObj(options) ? options : {};
    var r = isObj(ref) ? ref : {};
    var it = TEXTURES[str(r.id)];
    if (!it) return { ok: false, code: 'unknown-texture', error: '这台机器上没有登记纹理 `' + str(r.id) + '`' };
    var size = r.size === undefined ? TEXTURE_LIMITS.defaultSize : r.size;
    if (TEXTURE_SIZES.indexOf(size) < 0) return { ok: false, code: 'texture-size', error: '`size` 只许 ' + TEXTURE_SIZES.join(' / ') };
    var pv = textureParamsOf(it, r.params);
    if (!pv.ok) return { ok: false, code: 'texture-param', error: pv.errors[0].message, errors: pv.errors };
    var base = rgbOf(o.color);

    var seedParams = pv.params; if (own(seedParams, 'fade')) { seedParams = clone(seedParams); delete seedParams.fade; }
    var seed = ((isInt(o.seed) ? o.seed : 0) ^ (isInt(r.seed) ? r.seed : 0) ^ texHash(it.id + '@' + it.version + '|' + stableStringify(seedParams))) >>> 0;
    var rand = texRng(seed);

    var layoutSeed = ((isInt(o.seed) ? o.seed : 0) ^ (isInt(r.seed) ? r.seed : 0) ^ texHash(it.id + '@' + it.version)) >>> 0;
    var data = new Uint8Array(size * size * 4);
    for (var i = 0; i < size * size; i++) { data[i * 4] = base[0]; data[i * 4 + 1] = base[1]; data[i * 4 + 2] = base[2]; data[i * 4 + 3] = 255; }
    function byte(v) { v = Math.round(v); return v < 0 ? 0 : (v > 255 ? 255 : v); }
    function lattice(ix, iy, cells, salt) {
      var x = ((ix % cells) + cells) % cells, y = ((iy % cells) + cells) % cells;
      var h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul((seed ^ salt) | 1, 2246822519);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function noise(u, v, cells, salt) {
      var c = Math.max(1, Math.floor(cells) || 1), s = salt | 0;
      var x = u * c, y = v * c, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      var a = lattice(ix, iy, c, s), b = lattice(ix + 1, iy, c, s), d = lattice(ix, iy + 1, c, s), e = lattice(ix + 1, iy + 1, c, s);
      var top = a + (b - a) * sx, bottom = d + (e - d) * sx;
      return top + (bottom - top) * sy;
    }
    function fbm(u, v, cells, octaves) {
      var n = 0, amp = 1, norm = 0, c = Math.max(1, Math.floor(cells) || 1), oc = Math.max(1, Math.min(6, Math.floor(octaves) || 1));
      for (var k = 0; k < oc; k++) { n += amp * noise(u, v, c, k + 1); norm += amp; amp *= 0.5; c *= 2; }
      return n / norm;
    }

    var wantNormal = texChannelOn(r.normal !== undefined ? r.normal : r.bump, false);
    var wantRough = texChannelOn(r.rough, false);
    var wantAO = texChannelOn(r.ao, false);

    var wantTrans = texChannelOn(r.trans, false);
    var trans = wantTrans ? new Float32Array(size * size * 4) : null;
    if (trans) for (var ti0 = 0; ti0 < size * size; ti0++) trans[ti0 * 4] = 1;
    var height = (wantNormal || wantAO) ? new Float32Array(size * size) : null;
    var rough = wantRough ? new Float32Array(size * size) : null;
    if (height) height.fill(0.5);
    if (rough) rough.fill(-1);
    var normalStrength = texChannelStrength(r.normal !== undefined ? r.normal : r.bump, 1);
    var roughStrength = texChannelStrength(r.rough, 1);

    function setHeight(x, y, h) {
      if (!height) return;
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && x < size && y >= 0 && y < size)) return;
      height[y * size + x] = h < 0 ? 0 : (h > 1 ? 1 : h);
    }
    function setRough(x, y, rr) {
      if (!rough) return;
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && x < size && y >= 0 && y < size)) return;
      rough[y * size + x] = rr < 0 ? 0 : (rr > 1 ? 1 : rr);
    }
    function set(x, y, cr, cg, cb) {
      x = Math.floor(x); y = Math.floor(y);
      if (!(x >= 0 && x < size && y >= 0 && y < size)) return;
      var at = (y * size + x) * 4;
      data[at] = byte(cr); data[at + 1] = byte(cg); data[at + 2] = byte(cb);
    }

    function writeRow(y, rgbRow, hRow, rRow) {
      y = Math.floor(y);
      if (!(y >= 0 && y < size)) return false;
      var base0 = y * size, x, v;
      if (rgbRow) {
        if (!(rgbRow.length >= size * 3)) return false;
        for (x = 0; x < size; x++) {
          var at = (base0 + x) * 4, k = x * 3;
          v = Math.round(rgbRow[k]); data[at] = v < 0 ? 0 : (v > 255 ? 255 : v);
          v = Math.round(rgbRow[k + 1]); data[at + 1] = v < 0 ? 0 : (v > 255 ? 255 : v);
          v = Math.round(rgbRow[k + 2]); data[at + 2] = v < 0 ? 0 : (v > 255 ? 255 : v);
        }
      }
      if (hRow && height) {
        if (!(hRow.length >= size)) return false;
        for (x = 0; x < size; x++) { v = hRow[x]; height[base0 + x] = v < 0 ? 0 : (v > 1 ? 1 : v); }
      }
      if (rRow && rough) {
        if (!(rRow.length >= size)) return false;
        for (x = 0; x < size; x++) { v = rRow[x]; rough[base0 + x] = v < 0 ? 0 : (v > 1 ? 1 : v); }
      }
      return true;
    }
    var ctx = {
      size: size, params: clone(pv.params), color: base.slice(), seed: seed, layoutSeed: layoutSeed, writeRow: writeRow,
      rand: rand, noise: function (u, v, cells) { return noise(u, v, cells, 0); }, fbm: fbm, set: set,
      shade: function (x, y, k) { set(x, y, base[0] * k, base[1] * k, base[2] * k); },
      mix: function (a, b, t) { var q = t < 0 ? 0 : (t > 1 ? 1 : t); return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q]; },
      rgb: rgbOf,

      channels: { normal: !!height, rough: !!rough, trans: !!trans },

      writeTransRow: function (y, tRow) {
        if (!trans) return false;
        y = Math.floor(y);
        if (!(y >= 0 && y < size) || !(tRow && tRow.length >= size * 4)) return false;
        for (var x = 0, b0 = y * size * 4; x < size * 4; x++) { var v = tRow[x], hi = (x & 3) === 0 ? 2 : 1; trans[b0 + x] = v < 0 ? 0 : (v > hi ? hi : v); }
        return true;
      },
      setHeight: setHeight, setRough: setRough,

      voronoi: function (u, v, cells) {
        var m = Math.max(1, Math.round(cells || 4)), fx = u * m, fy = v * m, cx = Math.floor(fx), cy = Math.floor(fy), d1 = 9, d2 = 9, who = 0;
        for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
          var gx = cx + ox, gy = cy + oy, wx = ((gx % m) + m) % m, wy = ((gy % m) + m) % m, h = (wy * 73856093) ^ (wx * 19349663) ^ (seed | 0);
          var rx = ((h >>> 0) % 1000) / 1000, ry = (((h * 2654435761) >>> 0) % 1000) / 1000, dx = gx + rx - fx, dy = gy + ry - fy, d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) { d2 = d1; d1 = d; who = wy * m + wx; } else if (d < d2) d2 = d;
        }
        return { f1: d1, f2: d2, id: who };
      },
    };
    try { it.generate(ctx); }
    catch (e) { return { ok: false, code: 'texture-generate-threw', error: '纹理 `' + it.id + '` 的生成器出错：' + String((e && e.message) || e) }; }
    var out = { ok: true, id: it.id, version: it.version, owner: it.owner, width: size, height: size, data: data, params: pv.params, seed: seed };
    if (height && wantNormal) out.normal = texNormalFromHeight(height, size, normalStrength);
    if (height && wantAO) out.ao = texAOFromHeight(height, size, texChannelStrength(r.ao, 1));
    if (rough) out.roughness = texRoughnessData(rough, size, roughStrength);
    if (trans) { var tb = new Uint8Array(size * size * 4); for (var tj = 0; tj < size * size * 4; tj++) { var tv = (tj & 3) === 0 ? trans[tj] * 128 : trans[tj] * 255; tb[tj] = tv < 0 ? 0 : (tv > 255 ? 255 : Math.round(tv)); } out.trans = tb; }
    return out;
  }


  function texAOFromHeight(h, size, strength) {
    var r = Math.max(1, Math.round(size / 32)), tmp = new Float32Array(size * size), blur = new Float32Array(size * size), out = new Uint8Array(size * size * 4), w = 2 * r + 1;
    for (var y = 0; y < size; y++) { var acc = 0, k; for (k = -r; k <= r; k++) acc += h[y * size + ((k % size) + size) % size];
      for (var x = 0; x < size; x++) { tmp[y * size + x] = acc / w; acc += h[y * size + (x + r + 1) % size] - h[y * size + ((x - r) % size + size) % size]; } }
    for (var x2 = 0; x2 < size; x2++) { var acc2 = 0, k2; for (k2 = -r; k2 <= r; k2++) acc2 += tmp[(((k2 % size) + size) % size) * size + x2];
      for (var y2 = 0; y2 < size; y2++) { blur[y2 * size + x2] = acc2 / w; acc2 += tmp[((y2 + r + 1) % size) * size + x2] - tmp[(((y2 - r) % size + size) % size) * size + x2]; } }
    for (var i = 0; i < size * size; i++) {

      var cav = Math.max(0, blur[i] - h[i]), ao = 1 - Math.min(0.65, cav * 2.4 * strength), b = Math.round(ao * 255);
      out[i * 4] = b; out[i * 4 + 1] = b; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
    }
    return out;
  }


  function textureCost(ref, color) {
    var r = isObj(ref) ? ref : {}, size = r.size === undefined ? TEXTURE_LIMITS.defaultSize : r.size;
    var nOn = texChannelOn(r.normal !== undefined ? r.normal : r.bump, false), rOn = texChannelOn(r.rough, false), aOn = texChannelOn(r.ao, false), tOn = texChannelOn(r.trans, false);
    var sheets = 1 + (nOn ? 1 : 0) + (rOn ? 1 : 0) + (aOn ? 1 : 0) + (tOn ? 1 : 0);
    var key = 'tex|' + stableStringify([str(r.id), isObj(r.params) ? r.params : {}, size, r.seed === undefined ? 0 : r.seed, [nOn, rOn, aOn, tOn], str(color)]);
    return { key: key, size: size, sheets: sheets, pixels: isFiniteNum(size) ? size * size * sheets : 0 };
  }


  var SPLIT_OPS = ['merge', 'transform', 'group'];
  function splitByTokens(recipe, tokens, opts) {
    if (!isPlain(recipe) || !isPlain(recipe.root) || !Array.isArray(tokens) || !tokens.length) return null;
    var T = Object.create(null); tokens.forEach(function (t) { T[str(t)] = 1; });
    function kidsOf(n) { return Array.isArray(n.children) ? n.children : (isPlain(n.child) ? [n.child] : []); }
    function only(n) {
      var k = kidsOf(n);
      if (!k.length) return !!T[n.material];
      if (n.material !== undefined && !T[n.material]) return false;
      return k.every(only);
    }
    var moved = 0;
    function walk(n) {
      if (only(n)) { moved++; return [null, n]; }
      var k = kidsOf(n);
      if (!k.length || SPLIT_OPS.indexOf(n.type) < 0) return [n, null];
      var keep = [], take = [];
      k.forEach(function (c) { var r = walk(c); if (r[0]) keep.push(r[0]); if (r[1]) take.push(r[1]); });
      if (!take.length) return [n, null];
      function withKids(list) {
        if (!list.length) return null;
        var o = {}; Object.keys(n).forEach(function (key) { if (key !== 'children' && key !== 'child') o[key] = n[key]; });
        if (Array.isArray(n.children)) o.children = list; else o.child = list[0];
        return o;
      }
      return [withKids(keep), withKids(take)];
    }
    var r = walk(recipe.root);
    if (!r[1] || !r[0]) return null;
    var clone = function (v) { return JSON.parse(JSON.stringify(v)); };
    function usedTokens(root) { var u = Object.create(null); (function w(n) { if (!isPlain(n)) return; if (typeof n.material === 'string') u[n.material] = 1; kidsOf(n).forEach(w); })(root); return u; }
    function groupsOf(root) { var g = Object.create(null); (function w(n) { if (!isPlain(n)) return; if (typeof n.group === 'string') g[n.group] = 1; kidsOf(n).forEach(w); })(root); return g; }
    function make(root, lodScale) {
      var o = {}; Object.keys(recipe).forEach(function (key) { if (key !== 'root' && key !== 'materials' && key !== 'lods') o[key] = clone(recipe[key]); });
      o.root = clone(root);
      var used = usedTokens(o.root), mats = {};
      Object.keys(recipe.materials || {}).forEach(function (t) { if (used[t]) mats[t] = clone(recipe.materials[t]); });
      o.materials = mats;
      if (Array.isArray(recipe.lods)) {
        var g = groupsOf(o.root), out = [], prev = 2;
        recipe.lods.forEach(function (l) {
          var e = {}; Object.keys(l).forEach(function (key) { e[key] = Array.isArray(l[key]) ? l[key].filter(function (x) { return g[x]; }) : l[key]; });
          if (isFiniteNum(e.at) && isFiniteNum(lodScale)) e.at = Math.min(1, +(e.at * lodScale).toFixed(4));
          if (Array.isArray(e.show) && !e.show.length) delete e.show;
          if (!(e.at < prev)) return;
          prev = e.at; out.push(e);
        });
        var any = out.some(function (e) { return (Array.isArray(e.drop) && e.drop.length) || Array.isArray(e.keep) || e.show; });
        if (any) o.lods = out;
      }
      return o;
    }
    var o2 = isPlain(opts) ? opts : {};
    return { rest: make(r[0], null), part: make(r[1], o2.lodScale), moved: moved };
  }
  function sceneTextureCost(recipes) {
    var seen = Object.create(null), total = 0;
    Object.keys(recipes || {}).forEach(function (n) {
      var mats = recipes[n] && recipes[n].materials;
      if (!isObj(mats)) return;
      Object.keys(mats).forEach(function (t) { var d = mats[t]; if (!isObj(d) || !isObj(d.texture) || d.texture.asset !== undefined) return; var c = textureCost(d.texture, d.color); if (!seen[c.key]) { seen[c.key] = 1; total += c.pixels; } });
    });
    return { pixels: total, keys: Object.keys(seen).length, limit: TEXTURE_LIMITS.scenePixels, over: total > TEXTURE_LIMITS.scenePixels };
  }
  function texChannelOn(v, dflt) {
    if (v === undefined || v === null) return !!dflt;
    if (typeof v === 'boolean') return v;
    if (isFiniteNum(v)) return v > 0;
    return !!dflt;
  }

  function texChannelStrength(v, dflt) {
    var d = isFiniteNum(dflt) ? dflt : 1;
    if (v === true || v === undefined || v === null) return d;
    if (v === false) return 0;
    if (!isFiniteNum(v)) return d;
    return v < 0 ? 0 : (v > 4 ? 4 : v);
  }

  function texNormalFromHeight(h, size, strength) {
    var out = new Uint8Array(size * size * 4), k = 2 * strength / 1;
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var xm = (x - 1 + size) % size, xp = (x + 1) % size, ym = (y - 1 + size) % size, yp = (y + 1) % size;
      var dx = (h[y * size + xp] - h[y * size + xm]) * k;
      var dy = (h[yp * size + x] - h[ym * size + x]) * k;
      var nx = -dx, ny = -dy, nz = 1, L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      var at = (y * size + x) * 4;
      out[at] = Math.round((nx / L * 0.5 + 0.5) * 255);
      out[at + 1] = Math.round((ny / L * 0.5 + 0.5) * 255);
      out[at + 2] = Math.round((nz / L * 0.5 + 0.5) * 255);
      out[at + 3] = 255;
    }
    return out;
  }

  function texRoughnessData(rough, size, strength, baseRough) {
    var base = isFiniteNum(baseRough) ? baseRough : 0.85;
    var out = new Uint8Array(size * size * 4);
    for (var i = 0; i < size * size; i++) {
      var v = rough[i] < 0 ? base : rough[i];
      if (strength !== 1) v = base + (v - base) * strength;
      var b = Math.round((v < 0 ? 0 : (v > 1 ? 1 : v)) * 255);
      out[i * 4] = b; out[i * 4 + 1] = b; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
    }
    return out;
  }


  function textureContractLines() {
    return textureList().map(function (t) {
      var parts = Object.keys(t.params).map(function (k) {
        var r = t.params[k];
        var range = (r.type === 'number' || r.type === 'int') ? (r.min + '..' + r.max) : r.type === 'enum' ? r.values.join('|') : r.type === 'color' ? '#rrggbb' : 'true|false';
        return k + ':' + r.type + ' ' + range + ' = ' + JSON.stringify(r.def);
      });
      return '- ' + t.id + (t.desc ? '（' + t.desc + '）' : '') + (parts.length ? ' 参数：' + parts.join('，') : ' 无参数');
    });
  }

  var MAT_LAYER_ID_RE = /^[a-z][a-z0-9.-]{0,47}$/;
  var MAT_BASES = Object.create(null), MAT_FINISHES = Object.create(null);

  var TEX_STANDARD = Object.create(null);
  function setTextureStandard(id, values) {
    var k = str(id);
    if (!k) return { ok: false, errors: [{ code: 'texture-standard-invalid', message: '贴图强度标准要给一个 id' }] };
    if (!isPlain(values)) return { ok: false, errors: [{ code: 'texture-standard-invalid', message: '贴图强度标准 ' + k + ' 要给对象' }] };
    var bad = Object.keys(values).filter(function (f) { return !isFiniteNum(values[f]); });
    if (bad.length) return { ok: false, errors: [{ code: 'texture-standard-invalid', message: '贴图强度标准 ' + k + ' 的 ' + bad.join(' / ') + ' 要是数字' }] };
    var tgt = TEX_STANDARD[k] || (TEX_STANDARD[k] = {});
    Object.keys(values).forEach(function (f) { tgt[f] = values[f]; });
    return { ok: true, id: k, values: clone(tgt) };
  }
  function textureStandard(id) { return TEX_STANDARD[str(id)] || null; }

  var AGING_PARAMS = {
    age: { type: 'number', def: 0.55, min: 0, max: 1 },
    chips: { type: 'number', def: 0.4, min: 0, max: 1 },
    streaks: { type: 'number', def: 0.35, min: 0, max: 1 },
    grime: { type: 'number', def: 0.6, min: 0, max: 1 },
    damp: { type: 'number', def: 0.4, min: 0, max: 1 },
    moss: { type: 'number', def: 0.15, min: 0, max: 1 },
  };

  var AGING_TAU = 30 / -Math.log(1 - 0.55);
  function agingAge(years) { var y = +years; return y > 0 && isFinite(y) ? +(1 - Math.exp(-y / AGING_TAU)).toFixed(4) : 0; }
  function agingYears(age) { var a = +age; return a > 0 && a < 1 ? +(-AGING_TAU * Math.log(1 - a)).toFixed(1) : (a >= 1 ? Infinity : 0); }
  function matLayerNorm(kind, e) {
    if (!isObj(e)) return { error: (kind === RECIPE_TYPE.BASE ? '基材' : '做法') + '条目要是对象' };
    var id = str(e.id);
    if (!MAT_LAYER_ID_RE.test(id)) return { error: 'id 要小写字母开头的字母 / 数字 / 点 / 连字符（≤48）：' + JSON.stringify(e.id) };
    if (typeof e.paint !== 'function') return { error: (kind === RECIPE_TYPE.BASE ? '基材' : '做法') + ' ' + id + ' 要给 paint(S, p)' };
    var params;
    try { params = textureParamSchema(kind + ':' + id, e.params); } catch (err) { return { error: String(err && err.message || err) }; }
    var families = e.families === undefined ? (e.family === undefined ? [] : [e.family]) : e.families;
    if (!Array.isArray(families) || !families.every(function (family) { return typeof family === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(family); })) return { error: 'families must be an array of lowercase family ids' };
    if (e.family !== undefined && (typeof e.family !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(e.family))) return { error: 'family must be a lowercase family id' };
    if (e.family !== undefined && families.length && families.indexOf(e.family) < 0) return { error: 'family must be included in families' };
    var family = e.family === undefined ? (families.length === 1 ? families[0] : '') : e.family;
    var out = { id: id, kind: kind, label: str(e.label) || id, say: str(e.say).slice(0, 200), family: family, families: families.slice(), params: params, paint: e.paint, rawParams: e.params === undefined ? null : clone(e.params) };
    return { entry: out };
  }
  function matLayerRegister(table, kind, entry, owner) {
    var r = matLayerNorm(kind, entry);
    if (r.error) return { ok: false, errors: [{ code: 'material-' + kind + '-invalid', message: r.error }] };
    var e = r.entry, who = str(owner) || 'user', prev = table[e.id];

    if (prev && (prev.owner === TEXTURE_OWNER_BUILTIN || prev.owner !== who)) return { ok: false, errors: [{ code: 'material-' + kind + '-taken', message: (kind === RECIPE_TYPE.BASE ? '基材' : '做法') + '「' + e.id + '」已由 ' + prev.owner + ' 登记' }] };
    e.owner = who; table[e.id] = e;
    return { ok: true, id: e.id };
  }
  function matLayerUnregister(table, id, owner) {
    var e = table[str(id)];
    if (!e || e.owner === TEXTURE_OWNER_BUILTIN || str(owner) !== e.owner) return false;
    delete table[e.id]; return true;
  }
  function matLayerInfo(e) {
    if (!e) return null;
    var o = { id: e.id, kind: e.kind, label: e.label, say: e.say, owner: e.owner, params: clone(e.params) };
    return o;
  }
  function registerMaterialBase(entry, owner) { return matLayerRegister(MAT_BASES, 'base', entry, owner); }
  function unregisterMaterialBase(id, owner) { return matLayerUnregister(MAT_BASES, id, owner); }
  function materialBase(id) { return matLayerInfo(MAT_BASES[str(id)]); }
  function materialBaseIds() { return Object.keys(MAT_BASES).sort(); }

  function materialMicro(textureId, params) {
    var it = TEXTURES[str(textureId)], L = it && it.layers, b = L ? MAT_BASES[L.base] : null;
    if (!b || typeof b.micro !== 'function') return null;
    var p = {}, src = b.rawParams || {}, given = isPlain(params) ? params : {};
    Object.keys(src).forEach(function (k) { p[k] = own(given, k) && isFiniteNum(given[k]) ? given[k] : src[k].def; });
    var r; try { r = b.micro(p); } catch (e) { return null; }
    if (!isPlain(r) || !(isFiniteNum(r.mm) && r.mm > 0)) return null;
    var c = function (v, lo, hi, d) { return isFiniteNum(v) ? Math.max(lo, Math.min(hi, v)) : d; };
    return { mm: c(r.mm, 0.2, 50, 2), dark: c(r.dark, 0, 1, 0), light: c(r.light, 0, 1, 0), mid: c(r.mid, -1, 1, 0), amp: c(r.amp, 0, 1, 0.5), bump: c(r.bump, 0, 0.005, 0), round: c(r.round, 0, 1, 0), cubic: r.cubic ? 1 : 0 };
  }
  function registerMaterialFinish(entry, owner) { return matLayerRegister(MAT_FINISHES, 'finish', entry, owner); }
  function unregisterMaterialFinish(id, owner) { return matLayerUnregister(MAT_FINISHES, id, owner); }
  function materialFinish(id) { return matLayerInfo(MAT_FINISHES[str(id)]); }
  function materialFinishIds() { return Object.keys(MAT_FINISHES).sort(); }


  function texSurface(c) {
    var n = c.size, NN = n * n, seed = c.layoutSeed | 0;
    function hsh(x, y, s) {
      var h = Math.imul((x | 0) + 1, 374761393) ^ Math.imul((y | 0) + 1, 668265263) ^ Math.imul(((seed ^ s) + 1013904223) | 0, 2246822519);
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    }
    function sst(a, b, x) { var t = (x - a) / (b - a); t = t < 0 ? 0 : (t > 1 ? 1 : t); return t * t * (3 - 2 * t); }
    function mkN(px, py, s) {
      var t = new Float32Array(px * py);
      for (var yy = 0; yy < py; yy++) for (var xx = 0; xx < px; xx++) t[yy * px + xx] = hsh(xx, yy, s);
      return { t: t, px: px, py: py };
    }
    function vt(N, u, v) {
      var px = N.px, py = N.py, x = u * px, y = v * py, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      if (ix >= px || ix < 0) { ix %= px; if (ix < 0) ix += px; } if (iy >= py || iy < 0) { iy %= py; if (iy < 0) iy += py; }
      var x1 = ix + 1 === px ? 0 : ix + 1, r0 = iy * px, r1 = (iy + 1 === py ? 0 : iy + 1) * px, t = N.t;
      var sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = t[r0 + ix], top = a + (t[r0 + x1] - a) * sx, d = t[r1 + ix];
      return top + (d + (t[r1 + x1] - d) * sx - top) * sy;
    }
    function mkF(cells, oct, s) { var L = []; for (var k = 0; k < oct; k++) L.push(mkN(cells << k, cells << k, s + k * 101)); return L; }
    function ft(F, u, v) { var t = 0, amp = 1, nm = 0; for (var k = 0; k < F.length; k++) { t += amp * vt(F[k], u, v); nm += amp; amp *= 0.5; } return t / nm; }
    var LR = Math.max(8, n >> 2);
    function field(fn) { var F = new Float32Array(LR * LR); for (var yy = 0; yy < LR; yy++) for (var xx = 0; xx < LR; xx++) F[yy * LR + xx] = fn((xx + 0.5) / LR, (yy + 0.5) / LR); return F; }
    var UX0 = new Int32Array(n), UX1 = new Int32Array(n), UFX = new Float32Array(n);
    for (var ux = 0; ux < n; ux++) { var gx0 = (ux + 0.5) / n * LR - 0.5, fl0 = Math.floor(gx0); UFX[ux] = gx0 - fl0; UX0[ux] = (fl0 % LR + LR) % LR; UX1[ux] = (UX0[ux] + 1) % LR; }
    var ua = 0, ub = 0, uf = 0, ur0 = 0, ur1 = 0, ufy = 0;
    function at(F) { var a = F[ur0 + ua], top = a + (F[ur0 + ub] - a) * uf, d = F[ur1 + ua]; return top + (d + (F[ur1 + ub] - d) * uf - top) * ufy; }
    function setRow(yy) { ur0 = UX0[yy] * LR; ur1 = UX1[yy] * LR; ufy = UFX[yy]; }
    function setCol(xx) { ua = UX0[xx]; ub = UX1[xx]; uf = UFX[xx]; }
    function mkV(m, s) { var a = new Float32Array(m * m * 2); for (var yy = 0; yy < m; yy++) for (var xx = 0; xx < m; xx++) { a[(yy * m + xx) * 2] = hsh(xx, yy, s); a[(yy * m + xx) * 2 + 1] = hsh(xx, yy, s + 1); } return { a: a, m: m }; }
    var VO = { f1: 0, f2: 0, dx: 0, dy: 0, id: 0 };
    function vor(V, u, v) {
      var m = V.m, fx = u * m, fy = v * m, cx = Math.floor(fx), cy = Math.floor(fy), b1 = 9, b2 = 9, bx = 0, by = 0, who = 0;
      for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
        var gx = cx + ox, gy = cy + oy, wx = gx < 0 ? gx + m : (gx >= m ? gx - m : gx), wy = gy < 0 ? gy + m : (gy >= m ? gy - m : gy), q = (wy * m + wx) * 2;
        var dx = gx + V.a[q] - fx, dy = gy + V.a[q + 1] - fy, d = dx * dx + dy * dy;
        if (d < b1) { b2 = b1; b1 = d; bx = dx; by = dy; who = wy * m + wx; } else if (d < b2) b2 = d;
      }
      VO.f1 = Math.sqrt(b1); VO.f2 = Math.sqrt(b2); VO.dx = -bx; VO.dy = -by; VO.id = who;
      return VO;
    }
    function polyDist(dx, dy, id, k) {
      var mm = 0, a0 = hsh(id, 12, 541) * 6.2832;
      for (var e = 0; e < k; e++) { var a = a0 + e * 6.2832 / k + (hsh(id, 20 + e, 547) - 0.5) * 0.9; var t = dx * Math.cos(a) + dy * Math.sin(a); if (t > mm) mm = t; }
      return mm;
    }
    function boxBlur(src, R) {
      var T = new Float32Array(NN), BL = new Float32Array(NN), W = 2 * R + 1, xx, yy;
      for (yy = 0; yy < n; yy++) {
        var acc = 0, kx;
        for (kx = -R; kx <= R; kx++) acc += src[yy * n + ((kx % n) + n) % n];
        for (xx = 0; xx < n; xx++) { T[yy * n + xx] = acc / W; acc += src[yy * n + (xx + R + 1) % n] - src[yy * n + ((xx - R) % n + n) % n]; }
      }
      for (xx = 0; xx < n; xx++) {
        var acc2 = 0, ky;
        for (ky = -R; ky <= R; ky++) acc2 += T[(((ky % n) + n) % n) * n + xx];
        for (yy = 0; yy < n; yy++) { BL[yy * n + xx] = acc2 / W; acc2 += T[((yy + R + 1) % n) * n + xx] - T[(((yy - R) % n + n) % n) * n + xx]; }
      }
      return BL;
    }
    return {
      n: n, NN: NN, c: c, color: c.color.slice(), mix: c.mix, rgb: c.rgb,
      hsh: hsh, sst: sst, mkN: mkN, vt: vt, mkF: mkF, ft: ft, LR: LR, field: field, at: at, setRow: setRow, setCol: setCol,
      mkV: mkV, vor: vor, polyDist: polyDist, boxBlur: boxBlur,

      H: new Float32Array(NN), HF: new Float32Array(NN), LB: new Float32Array(NN), RB: new Float32Array(NN), VE: new Float32Array(NN), FI: new Float32Array(NN),
      TP: new Float32Array(NN), TA: new Float32Array(NN), CH: new Float32Array(NN), SO: new Float32Array(NN), FG: new Float32Array(NN), XT: new Float32Array(NN).fill(1),

      SA: new Float32Array(NN), CT: new Float32Array(NN),

      WF: null,

      DG: new Float32Array(NN),
      col: c.color.slice(), veinC: null, tool: { h: 0, l: 0, r: 0 }, aniso: null, tileM: 1 / 3, uv: 0, fleck: 1, pit: 1, flake: 0, underC: null, sheet: 0, mold: 0, drift: null,

      corr: null, patina: null, touch: 0,    };
  }



  var CHIP_CLUSTER = { lo: 0.05, hi: 3.3, from: 0.5, to: 0.76, big: 0.12, bigScale: 2.2, satellites: 2 };
  var CHIP_CORNER = 1.5;
  function chipClusterWeight(nz) { var t = (nz - CHIP_CLUSTER.from) / (CHIP_CLUSTER.to - CHIP_CLUSTER.from); t = t < 0 ? 0 : (t > 1 ? 1 : t); return CHIP_CLUSTER.lo + (CHIP_CLUSTER.hi - CHIP_CLUSTER.lo) * t * t * (3 - 2 * t); }

  var LOWCAP = { knee: 0.06, floor: 0.11, passes: 3, radii: [8] };

  var WEATHER_PIT = { amount: 0.3, light: 0.5, pitFrom: 0.9 };

  var ERODE = { amount: 0.14 };

  var UV_VEIL = { flatten: 0.65, tint: 0.1, dark: 0.9, warm: [14, 0, -10], fibers: [[1.2, 0.06, 30]] };


  var VEIL_PATCH = { patches: [[2.5, 0.08, 8], [4.5, 0.05, 6], [9, 0.1, 4], [25, 0.095, 2]], edge: 0.11 };
  var VEIL_LINES = { laneMm: 0.9, cellMm: 50, rate: 0.55, len: [0.25, 0.9], width: [0.25, 0.7], light: 0.3, dark: 0.36, wobbleMm: 0.35 };

  var EFFLOR = { color: [196, 196, 190], amount: 0.42, from: 0.05, to: 0.65, patchMm: [60, 18], edge: 0.12, rough: 0.08 };

  var CAST = { k: 0.06 };

  var FLOW = { streakFloor: 0.25, mossFloor: 0.2 };
  function agingFiberLines(S, FL, k) {
    var n = S.n, hsh = S.hsh, vt = S.vt, mm = n / (Math.max(0.01, S.tileM) * 1000), alongV = S.aniso.axis !== 'u';
    var L = Math.max(8, Math.round(n / (VEIL_LINES.laneMm * mm))), M = Math.max(1, Math.round(n / (VEIL_LINES.cellMm * mm))), NWB = S.mkN(32, 4, 1601);
    for (var a = 0; a < L; a++) for (var b = 0; b < M; b++) {
      if (!(hsh(a, b, 1603) < VEIL_LINES.rate)) continue;
      var sg = hsh(a, b, 1605) < 0.5 ? VEIL_LINES.light : -VEIL_LINES.dark, c0 = (a + 0.15 + 0.7 * hsh(a, b, 1607)) / L * n, s0 = (b + hsh(a, b, 1609)) / M * n;
      var len = (VEIL_LINES.len[0] + (VEIL_LINES.len[1] - VEIL_LINES.len[0]) * hsh(a, b, 1611)) / M * n, w = (VEIL_LINES.width[0] + (VEIL_LINES.width[1] - VEIL_LINES.width[0]) * hsh(a, b, 1613)) * mm;
      var amp = sg * k * (0.6 + 0.4 * hsh(a, b, 1615));
      for (var t = 0; t < len; t++) {
        var s = Math.floor(s0 + t), cc = c0 + (vt(NWB, (c0 + 0.5) / n, (s + 0.5) / n) - 0.5) * 2 * VEIL_LINES.wobbleMm * mm, lo = cc - w / 2, hi = cc + w / 2;
        for (var x = Math.floor(lo); x <= Math.floor(hi); x++) {
          var cov = Math.min(hi, x + 1) - Math.max(lo, x); if (cov <= 0) continue;
          var X = ((x % n) + n) % n, Y = ((s % n) + n) % n, i = alongV ? Y * n + X : X * n + Y;
          FL[i] += amp * Math.min(1, cov);
        }
      }
    }
  }


  var CORRODE = { film: 0.2, patch: 0.85, seed: 1, near: 3, far: 9, cav: 0.7, th0: 1.3, thAge: 1.05, edge: 0.16, ragged: 0.85, reachMm: [1.5, 6], noiseMm: [2.5, 11], black: 0.5, blackK: 0.45, rubClean: 0.9 };

  var RUST = {
    patchCellMm: 1.6, edgePx: 0.6, edgeRamp: 0.03, fineRag: 0.5, clumpMm: 10, clumpTh: 0.38, clumpEdge: 0.05, warpMm: 7, warp: 0.06, crackW: 0.10, crackDark: 0.5, crackDepth: 0.02,
    gritMm: 1.4, gritMm2: 0.62, gritMm3: 0.3, gritEdge: 0.16, flakes: 0.16, flakesH: 0.05, flaked: 0.55, pitH: 0.06, pitDark: 0.45,
    through: 0.2, rough: 0.22, lipH: 0.03, seamDark: 0.14, lipLight: 0.55,
  };

  var CORR_DERIVE = { thin: 0.75, pit: 0.38 };
  var TOUCH = { light: 0.12, rough: 0.4, from: 0.15, to: 0.7 };
  var PATINA = { th: 0.36, edge: 0.18, ragged: 0.5, noiseMm: 4, mix: 0.9 };
  var CHECKS = { laneMm: 7, cellMm: 140, len: [0.35, 1.1], width: [0.35, 1.1], rate: 0.45, depth: 0.45, dark: 0.4, rough: 0.12 };

  function agingChecks(S, KC, k, age) {
    var n = S.n, hsh = S.hsh, sst = S.sst, vt = S.vt, mm = n / (Math.max(0.01, S.tileM) * 1000), alongV = !S.aniso || S.aniso.axis !== 'u';
    var L = Math.max(4, Math.round(n / (CHECKS.laneMm * mm))), M = Math.max(1, Math.round(n / (CHECKS.cellMm * mm))), NWG = S.mkN(16, 16, 1211);
    for (var a = 0; a < L; a++) for (var b = 0; b < M; b++) {
      if (!(hsh(a, b, 1201) < k * CHECKS.rate)) continue;
      var c0 = (a + 0.2 + 0.6 * hsh(a, b, 1203)) / L * n, s0 = (b + 0.5 * hsh(a, b, 1205)) / M * n;
      var len = (CHECKS.len[0] + (CHECKS.len[1] - CHECKS.len[0]) * hsh(a, b, 1207)) / M * n;
      var hw0 = 0.5 * (CHECKS.width[0] + (CHECKS.width[1] - CHECKS.width[0]) * hsh(a, b, 1209)) * mm * (0.4 + 0.6 * age);
      for (var t = 0; t < len; t++) {
        var tt = t / len, tap = sst(0, 0.18, tt) * sst(1, 0.75, tt), hw = hw0 * tap, s = Math.floor(s0 + t);
        var cc = c0 + (vt(NWG, (c0 + 0.5) / n, (s + 0.5) / n) - 0.5) * 3 * mm;
        for (var x = Math.floor(cc - hw - 1); x <= Math.ceil(cc + hw + 1); x++) {
          var d = Math.abs(x + 0.5 - cc), v = sst(hw + 0.7, Math.max(0, hw - 0.3), d) * (0.5 + 0.5 * tap);
          if (v <= 0) continue;
          var X = ((x % n) + n) % n, Y = ((s % n) + n) % n, i = alongV ? Y * n + X : X * n + Y;
          if (v > KC[i]) KC[i] = v;
        }
      }
    }
  }

  var SHEET_MARK = { cellMm: 55, tearRate: 0.55, tearMm: [3, 11], edgeMm: 1.1, patchRate: 0.32, patchMm: [18, 55], clusterMm: 40, spotCellMm: 2.6, spotMm: [0.2, 0.9], spotRate: 0.95 };
  function agingSheetMarks(S, dmg, bio, age) {
    var n = S.n, NN = S.NN, hsh = S.hsh, vt = S.vt, sst = S.sst, mm = n / (Math.max(0.01, S.tileM) * 1000);
    var XH = new Float32Array(NN), XP = new Float32Array(NN), XM = new Float32Array(NN), NCL = S.mkN(4, 4, 1801);
    function put(B, x, y, v) { var X = ((x % n) + n) % n, Y = ((y % n) + n) % n, i = Y * n + X; if (v > B[i]) B[i] = v; }
    var M = Math.max(1, Math.round(n / (SHEET_MARK.cellMm * mm)));
    if (dmg > 0) for (var cy = 0; cy < M; cy++) for (var cx = 0; cx < M; cx++) {
      var cid = cy * M + cx, w = chipClusterWeight(vt(NCL, (cx + 0.5) / M, (cy + 0.5) / M));
      var fx = (cx + 0.15 + 0.7 * hsh(cid, 1, 1811)) / M * n, fy = (cy + 0.15 + 0.7 * hsh(cid, 2, 1813)) / M * n;
      var torn = hsh(cid, 3, 1815) < dmg * SHEET_MARK.tearRate * w;
      if (torn) {
        var rr = (SHEET_MARK.tearMm[0] + (SHEET_MARK.tearMm[1] - SHEET_MARK.tearMm[0]) * hsh(cid, 4, 1817)) * (0.7 + 0.6 * age) * mm, fr = SHEET_MARK.edgeMm * mm, R = Math.ceil(rr * 1.3 + fr) + 1;
        for (var oy = -R; oy <= R; oy++) for (var ox = -R; ox <= R; ox++) {
          var pd = S.polyDist(ox, oy, cid * 3 + 1, 3);
          if (pd < rr) put(XH, Math.round(fx + ox), Math.round(fy + oy), 1);
          else if (pd < rr + fr) put(XH, Math.round(fx + ox), Math.round(fy + oy), 0.45 * (1 - (pd - rr) / fr));
        }
      }
      if (hsh(cid, 5, 1819) < dmg * SHEET_MARK.patchRate * (torn ? 2 : 1) * w) {
        var pw = (SHEET_MARK.patchMm[0] + (SHEET_MARK.patchMm[1] - SHEET_MARK.patchMm[0]) * hsh(cid, 6, 1821)) * mm, ph = pw * (0.6 + 0.6 * hsh(cid, 7, 1823)), an = (hsh(cid, 8, 1825) - 0.5) * 0.5;
        var px0 = torn ? fx : (cx + hsh(cid, 9, 1827)) / M * n, py0 = torn ? fy : (cy + hsh(cid, 10, 1829)) / M * n, ca = Math.cos(an), sa = Math.sin(an), PR = Math.ceil(Math.max(pw, ph)) + 2;
        for (var qy = -PR; qy <= PR; qy++) for (var qx = -PR; qx <= PR; qx++) {
          var lu = qx * ca + qy * sa, lv = -qx * sa + qy * ca, e = Math.max(Math.abs(lu) - pw / 2, Math.abs(lv) - ph / 2) + (vt(NCL, (px0 + qx) / n * 9, (py0 + qy) / n * 9) - 0.5) * 1.2 * mm;
          if (e < 0.5) put(XP, Math.round(px0 + qx), Math.round(py0 + qy), e < -0.5 ? 1 : 0.5 - e);
        }
      }
    }
    if (bio > 0) {
      var K = Math.max(2, Math.round(n / (SHEET_MARK.clusterMm * mm))), NB = S.mkN(K, K, 1831), G = Math.max(4, Math.round(n / (SHEET_MARK.spotCellMm * mm)));
      for (var gy = 0; gy < G; gy++) for (var gx = 0; gx < G; gx++) {
        var gid = gy * G + gx, cw = sst(0.55, 0.85, vt(NB, (gx + 0.5) / G, (gy + 0.5) / G));
        if (!(hsh(gid, 1, 1833) < bio * SHEET_MARK.spotRate * cw)) continue;
        var sx = (gx + hsh(gid, 2, 1835)) / G * n, sy = (gy + hsh(gid, 3, 1837)) / G * n, rs = (SHEET_MARK.spotMm[0] + (SHEET_MARK.spotMm[1] - SHEET_MARK.spotMm[0]) * Math.pow(hsh(gid, 4, 1839), 2)) * mm * (0.6 + 0.8 * age), SR = Math.ceil(rs * 2.2) + 1;
        for (var sy2 = -SR; sy2 <= SR; sy2++) for (var sx2 = -SR; sx2 <= SR; sx2++) {
          var d = Math.sqrt(sx2 * sx2 + sy2 * sy2);
          var v = d < rs ? 1 - 0.3 * d / Math.max(rs, 1e-3) : (d < rs * 2.2 ? 0.32 * (1 - (d - rs) / (rs * 1.2)) : 0);
          if (v > 0) put(XM, Math.round(sx + sx2), Math.round(sy + sy2), v);
        }
      }
    }
    return { XH: XH, XP: XP, XM: XM };
  }
  function agingPaint(S, A, on) {
    var n = S.n, NN = S.NN, p = A, age = on ? p.age : 0, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst, hsh = S.hsh;
    var chipsK = on ? p.chips : 0, grimeK = on ? p.grime : 0, dampK = on ? p.damp : 0, mossP = on ? p.moss : 0, streaksK = on ? p.streaks : 0;

    var ageS = sst(0.08, 0.7, age), wear = 1 - 0.7 * age, fineK = 1 - 0.35 * age, kC = (1 - age) * (1 - age), kF = 1 - 0.3 * age;
    var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, VE = S.VE, FI = S.FI, TP = S.TP, TA = S.TA, CH = S.CH, tool = S.tool, col0 = S.col;
    var x, y;

    var VCH = S.mkV(14, 501), N56 = mkN(64, 64, 13), CM14 = VCH.m, NCL = mkN(3, 3, 505);
    function stamp(cid, fpx, fpy, rad) {
      var rp = Math.ceil(rad * 1.2 * n / CM14) + 1, ccx = Math.floor(fpx * n / CM14), ccy = Math.floor(fpy * n / CM14);
      for (var oy2 = -rp; oy2 <= rp; oy2++) for (var ox2 = -rp; ox2 <= rp; ox2++) {
        var X = ccx + ox2, Y = ccy + oy2, ddx = (X + 0.5) * CM14 / n - fpx, ddy = (Y + 0.5) * CM14 / n - fpy;
        X = ((X % n) + n) % n; Y = ((Y % n) + n) % n;
        var pd = S.polyDist(ddx, ddy, cid, 5) * (0.85 + 0.3 * vt(N56, (X + 0.5) / n, (Y + 0.5) / n));
        if (pd >= rad) continue;
        var cv = sst(rad, rad * 0.8, pd) * (0.5 + 0.5 * (1 - pd / Math.max(rad, 1e-4))), ci = Y * n + X;
        if (cv > CH[ci]) CH[ci] = cv;
      }
    }
    if (chipsK > 0 && !(S.sheet > 0)) for (var cyy = 0; cyy < CM14; cyy++) for (var cxx = 0; cxx < CM14; cxx++) {
      var cid = cyy * CM14 + cxx;
      if (!(hsh(cid, 5, 503) < chipsK * 0.28 * chipClusterWeight(vt(NCL, (cxx + 0.5) / CM14, (cyy + 0.5) / CM14)))) continue;
      var rad = (0.10 + 0.20 * hsh(cid, 6, 509)) * (0.8 + 0.4 * age) * (hsh(cid, 7, 511) < CHIP_CLUSTER.big ? CHIP_CLUSTER.bigScale : 1), fpx = cxx + VCH.a[cid * 2], fpy = cyy + VCH.a[cid * 2 + 1];
      stamp(cid, fpx, fpy, rad);

      var sat = Math.floor(hsh(cid, 8, 513) * (CHIP_CLUSTER.satellites + 1));
      for (var si = 0; si < sat; si++) {
        var sa = hsh(cid, 30 + si, 517) * 6.2832, sd = rad * (1.7 + 1.1 * hsh(cid, 40 + si, 519));
        stamp(cid * 7 + si + 1, fpx + Math.cos(sa) * sd, fpy + Math.sin(sa) * sd, rad * (0.35 + 0.25 * hsh(cid, 50 + si, 521)));
      }
    }

    var FFL = mkF(40, 2, 521), N7 = mkN(7, 7, 523), FMF = field(function (u, v) { return vt(N7, u, v); });
    var N20 = mkN(20, 20, 15), FWF = field(function (u, v) { return (vt(N20, u, v) - 0.5) * 0.02; });

    var fleckOn = on && !(S.sheet > 0) ? (S.fleck > 0 ? Math.min(1, S.fleck) : 0) : 0;
    var MK = on && ((S.sheet > 0 && chipsK > 0) || (S.mold > 0 && mossP > 0)) ? agingSheetMarks(S, S.sheet > 0 ? chipsK * S.sheet : 0, S.mold > 0 ? mossP * S.mold : 0, age) : null;
    var transOn = !!(S.c.channels && S.c.channels.trans);

    var drK = on && S.drift && S.drift.k > 0 ? S.drift.k * sst(0, 0.8, age) : 0, drC = drK > 0 ? S.drift.c : null, DRF = drK > 0 ? (function () { var FD = mkF(3, 2, 1851); return field(function (u, v) { return ft(FD, u, v); }); })() : null;

    var FWE = mkF(24, 2, 1101), NPT = mkN(160, 160, 1103), weK = on ? ageS * WEATHER_PIT.amount * (S.pit >= 0 ? Math.min(1, S.pit) : 1) : 0;
    var uvK = on && S.uv > 0 ? Math.min(1, S.uv) * sst(0, 0.6, age) : 0, vY = 0.299 * col0[0] + 0.587 * col0[1] + 0.114 * col0[2], vC = [vY * UV_VEIL.dark + UV_VEIL.warm[0], vY * UV_VEIL.dark + UV_VEIL.warm[1], vY * UV_VEIL.dark + UV_VEIL.warm[2]];
    var vB = [col0[0] * (1 - 0.07 * age), col0[1] * (1 - 0.07 * age), col0[2] * (1 - 0.07 * age)], vF = 1 - UV_VEIL.flatten * uvK, vT = UV_VEIL.tint * uvK, VFB = [];
    var VPS = [];
    if (uvK > 0) { var pmm = n / (Math.max(0.01, S.tileM) * 1000), pAlongV = !S.aniso || S.aniso.axis !== 'u', pIso = !(S.aniso && (S.aniso.axis === 'u' || S.aniso.axis === 'v'));
      VEIL_PATCH.patches.forEach(function (pp, pi) { var ac = Math.max(2, Math.round(n / (pp[0] * pmm))), al = pIso ? ac : Math.max(1, Math.round(ac / pp[2]));
        VPS.push([pAlongV ? mkN(ac, al, 1701 + pi * 4) : mkN(al, ac, 1701 + pi * 4), pAlongV ? mkN(ac * 2, al * 2, 1703 + pi * 4) : mkN(al * 2, ac * 2, 1703 + pi * 4), pp[1]]); }); }
    var FLN = null; if (uvK > 0 && S.aniso && (S.aniso.axis === 'u' || S.aniso.axis === 'v')) { FLN = new Float32Array(NN); agingFiberLines(S, FLN, uvK); }
    if (uvK > 0) { var vmm = n / (Math.max(0.01, S.tileM) * 1000), vAlongV = !S.aniso || S.aniso.axis !== 'u', vIso = !(S.aniso && (S.aniso.axis === 'u' || S.aniso.axis === 'v'));
      UV_VEIL.fibers.forEach(function (fb, fi) { var ac = Math.max(2, Math.round(n / (fb[0] * vmm))), al = vIso ? ac : Math.max(1, Math.round(ac / fb[2])); VFB.push([vAlongV ? mkN(ac, al, 1501 + fi * 2) : mkN(al, ac, 1501 + fi * 2), fb[1]]); }); }
    var SO = S.SO, erK = on ? ageS * ERODE.amount : 0, anK = S.aniso && S.aniso.k > 0 ? Math.min(1, S.aniso.k) : 0, ckK = on ? anK * sst(0.05, 0.6, age) : 0, KC = null;
    if (ckK > 0) { KC = new Float32Array(NN); agingChecks(S, KC, ckK, age); }

    for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
      S.setCol(x);
      var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
      var tp = TP[i], groove = 0;
      if (tp > 0) groove = (tp * (1 - age) + sst(0, 1, tp) * tp * age) * TA[i] * wear;
      var chip = CH[i];
      var fleck = 0;
      if (fleckOn) { var fn = ft(FFL, u + at(FWF), v), fm = at(FMF); fleck = sst(0.7 - 0.05 * chipsK, 0.76 - 0.05 * chipsK, fn) * sst(0.62 - 0.25 * chipsK, 0.75 - 0.25 * chipsK, fm) * fleckOn; }
      LB[i] += S.FG[i] * vF;
      if (FLN !== null) LB[i] += FLN[i];
      var we = 0, pit = 0;
      if (weK > 0) { we = (ft(FWE, u, v) - 0.5) * weK; var pv = vt(NPT, u, v); pit = pv > WEATHER_PIT.pitFrom ? sst(WEATHER_PIT.pitFrom, 1, pv) * weK : 0; }
      H[i] = H[i] + HF[i] * fineK + groove * tool.h - chip * 0.32 + fleck * 0.02 + we * 0.12 - pit * 0.25;
      LB[i] = LB[i] + groove * tool.l * vF + chip * 0.22 * kC + fleck * (0.18 + 0.12 * FI[i]) * kF + we * WEATHER_PIT.light - pit * 0.35;
      RB[i] = RB[i] + groove * tool.r + chip * 0.1 + fleck * 0.06 + pit * 0.08;
      if (erK > 0 && SO[i] > 0) H[i] -= SO[i] * erK;
      if (KC !== null && KC[i] > 0) { var kq = KC[i]; H[i] -= kq * CHECKS.depth; LB[i] -= kq * CHECKS.dark; RB[i] += kq * CHECKS.rough; }
    }

    var BL = S.boxBlur(H, Math.max(1, Math.round(n / 128))), BB = S.boxBlur(H, Math.max(1, Math.round(n / 24)));
    var veinC = S.veinC || [col0[0] * 1.3 + 22, col0[1] * 1.3 + 22, col0[2] * 1.3 + 22];


    var prodRef = (S.corr && S.corr.ref) || (S.patina && S.patina.ref) || null;
    var prodF = prodRef ? [0, 1, 2].map(function (q) { return Math.max(0.25, Math.min(4, Math.max(1, col0[q]) / Math.max(1, prodRef[q]))); }) : null;
    var prodK = function (c) { return prodF ? [c[0] * prodF[0], c[1] * prodF[1], c[2] * prodF[2]] : c; };
    var CO = S.corr, PA = S.patina, DG = S.DG, coK = on && CO ? Math.min(1, CO.k) * sst(0, 0.8, age) : 0, paK = on && PA ? Math.min(1, PA.k) * sst(0.25, 0.9, age) : 0, tuK = on && S.touch > 0 ? Math.min(1, S.touch) * sst(0.05, 0.5, age) : 0;
    var DGA = null, DGB = null, CNA = null, CNB = null, CNC = null, CNC2 = null, CNC3 = null, CWU = null, CWV = null, PNZ = null, RVP = null, NCR = null, NG1 = null, NG2 = null, NG3 = null, NPH = null;
    if (coK > 0 || paK > 0) { var cmm = n / (Math.max(0.01, S.tileM) * 1000), cells = function (m) { return Math.max(2, Math.round(n / (m * cmm))); };
      if (coK > 0) { DGA = S.boxBlur(DG, Math.max(1, Math.min(n >> 2, Math.round(CORRODE.reachMm[0] * cmm)))); DGB = S.boxBlur(DG, Math.max(1, Math.min(n >> 2, Math.round(CORRODE.reachMm[1] * cmm))));
        CNA = mkN(cells(CORRODE.noiseMm[0]), cells(CORRODE.noiseMm[0]), 2501); CNB = mkN(cells(CORRODE.noiseMm[1]), cells(CORRODE.noiseMm[1]), 2503); CNC = mkN(cells(1.2), cells(1.2), 2505); CNC2 = mkN(cells(RUST.clumpMm), cells(RUST.clumpMm), 2507); CNC3 = mkN(cells(RUST.clumpMm / 2.3), cells(RUST.clumpMm / 2.3), 2509); CWU = mkN(cells(RUST.warpMm), cells(RUST.warpMm), 2511); CWV = mkN(cells(RUST.warpMm), cells(RUST.warpMm), 2513);

        RVP = S.mkV(cells(RUST.patchCellMm), 2601); NCR = mkN(cells(3.5), cells(3.5), 2605); NG1 = mkN(cells(RUST.gritMm), cells(RUST.gritMm), 2611); NG2 = mkN(cells(RUST.gritMm2), cells(RUST.gritMm2), 2613); NG3 = mkN(cells(RUST.gritMm3), cells(RUST.gritMm3), 2615); NPH = mkN(cells(3), cells(3), 2617); }
      if (paK > 0) PNZ = mkN(cells(PATINA.noiseMm), cells(PATINA.noiseMm), 2507); }

    var NST1 = mkN(16, 3, 901), NST2 = mkN(40, 5, 903), N96 = mkN(96, 96, 1003), N128 = mkN(128, 128, 1005);
    var FDM = mkF(3, 2, 911), DMF = field(function (u, v) { return ft(FDM, u, v); });
    var FMS = mkF(4, 2, 1001), MSF = field(function (u, v) { return ft(FMS, u, v); });

    var SVR = 32, STT = new Float32Array(n * SVR);
    for (var sr = 0; sr < SVR; sr++) for (var sx2 = 0; sx2 < n; sx2++) { var su = (sx2 + 0.5) / n, sv2 = sr / SVR; STT[sr * n + sx2] = sst(0.55, 0.82, vt(NST1, su, sv2) * 0.6 + vt(NST2, su, sv2) * 0.4); }
    var stK = streaksK * ageS;
    var dsK = on ? 0.06 + 0.16 * age : 0, mossK = (S.mold > 0 ? 0 : Math.min(1, mossP * 2)) * sst(0.2, 0.9, age), mlo = 0.64 - 0.22 * mossP, mhi = 0.72 - 0.16 * mossP;

    var SA = S.SA, CT = S.CT, WF = S.WF, saOn = false, ctOn = false, ci0;
    for (ci0 = 0; ci0 < NN && !(saOn && ctOn); ci0++) { if (SA[ci0] > 0) saOn = true; if (CT[ci0] !== 0) ctOn = true; }
    var efK = on && saOn ? EFFLOR.amount * sst(EFFLOR.from, EFFLOR.to, age) * (0.5 + dampK) : 0, EFP = [];
    if (efK > 0) { var emm = n / (Math.max(0.01, S.tileM) * 1000); EFFLOR.patchMm.forEach(function (pm, pi) { var ec = Math.max(2, Math.round(n / (pm * emm))); EFP.push(mkN(ec, ec, 1801 + pi * 2)); }); }

    var CR = new Float32Array(NN), CG = new Float32Array(NN), CB = new Float32Array(NN), HO = new Float32Array(NN), RO = new Float32Array(NN), LU = new Float32Array(NN);
    for (y = 0; y < n; y++) { S.setRow(y); for (x = 0; x < n; x++) {
      S.setCol(x);
      var j = y * n + x, uu = (x + 0.5) / n, vv = (y + 0.5) / n, hj = H[j];
      var sy0 = (vv * SVR) | 0, syf = vv * SVR - sy0, sy1 = sy0 + 1 === SVR ? 0 : sy0 + 1;
      var cavK = Math.min(1, Math.max(0, BL[j] - hj) * 7);
      var bigK = Math.min(1, Math.max(0, BB[j] - hj) * 6), bigX = Math.min(1, Math.max(0, hj - BB[j]) * 6);
      var streak = stK > 0 ? (STT[sy0 * n + x] + (STT[sy1 * n + x] - STT[sy0 * n + x]) * syf) * stK : 0;
      if (WF !== null && streak > 0) streak *= FLOW.streakFloor + (1 - FLOW.streakFloor) * WF[j];
      var damp = sst(0.5, 0.76, at(DMF)) * dampK * ageS;
      var grime = (bigK * 0.8 + cavK * 0.2) * grimeK * (0.25 + 0.75 * age);
      var moss = mossK > 0 ? sst(mlo, mhi, at(MSF)) * (0.45 + bigK) * mossK : 0;
      if (WF !== null && moss > 0) moss *= FLOW.mossFloor + (1 - FLOW.mossFloor) * WF[j];
      if (moss > 1) moss = 1;
      var L = 1 + LB[j] + bigX * 0.06 * age - streak * 0.09 - damp * 0.13 - 0.07 * age;
      var cr = col0[0] * L, cg = col0[1] * L, cb2 = col0[2] * L;
      if (ctOn && CT[j] !== 0) { cr *= 1 - CAST.k * CT[j]; cb2 *= 1 + CAST.k * CT[j]; }
      var ve = VE[j] * (1 - 0.4 * grime) * 0.7;
      cr += (veinC[0] - cr) * ve; cg += (veinC[1] - cg) * ve; cb2 += (veinC[2] - cb2) * ve;
      var gm = grime * 0.55 + streak * 0.2;
      cr += (60 - cr) * gm; cg += (62 - cg) * gm; cb2 += (63 - cb2) * gm;
      var lum = 0.3 * cr + 0.59 * cg + 0.11 * cb2;
      cr += (lum - cr) * dsK; cg += (lum - cg) * dsK; cb2 += (lum - cb2) * dsK;
      if (uvK > 0) { var vs = 1; for (var vq = 0; vq < VFB.length; vq++) vs += (vt(VFB[vq][0], uu, vv) - 0.5) * 2 * VFB[vq][1] * uvK;
        for (var vp = 0; vp < VPS.length; vp++) vs += (sst(0.5 - VEIL_PATCH.edge, 0.5 + VEIL_PATCH.edge, 0.65 * vt(VPS[vp][0], uu, vv) + 0.35 * vt(VPS[vp][1], uu, vv)) - 0.5) * 2 * VPS[vp][2] * uvK; cr = (cr + (vC[0] - vB[0]) * vT) * vs; cg = (cg + (vC[1] - vB[1]) * vT) * vs; cb2 = (cb2 + (vC[2] - vB[2]) * vT) * vs; }
      if (drK > 0) { var dk = drK * (1 + 0.3 * (at(DRF) - 0.5)); cr += (drC[0] - cr) * dk; cg += (drC[1] - cg) * dk; cb2 += (drC[2] - cb2) * dk; }
      if (MK !== null && !transOn) { var xh = MK.XH[j], xp = MK.XP[j], xm = MK.XM[j];
        if (xp > 0) { cr += (col0[0] * 1.04 - cr) * xp * 0.8; cg += (col0[1] * 1.04 - cg) * xp * 0.8; cb2 += (col0[2] * 1.02 - cb2) * xp * 0.8; }
        if (xm > 0) { cr += (58 - cr) * xm * 0.75; cg += (52 - cg) * xm * 0.75; cb2 += (40 - cb2) * xm * 0.75; }
        if (xh > 0 && xp < 0.5) { var hk = xh >= 1 ? 0.8 : xh; cr *= 1 - hk; cg *= 1 - hk; cb2 *= 1 - hk; } }
      var hOut = hj, efv = 0;
      if (efK > 0 && SA[j] > 0) {
        var ep = 0.6 * vt(EFP[0], uu, vv) + 0.4 * (EFP[1] ? vt(EFP[1], uu, vv) : 0.5);
        efv = sst(0.5 - EFFLOR.edge, 0.5 + EFFLOR.edge, ep) * SA[j] * efK;
        if (efv > 0) { cr += (EFFLOR.color[0] - cr) * efv; cg += (EFFLOR.color[1] - cg) * efv; cb2 += (EFFLOR.color[2] - cb2) * efv; }
      }
      if (moss > 0) {
        var mt = vt(N96, uu, vv), mk = moss * 0.85;
        cr += (74 + 34 * mt - cr) * mk; cg += (84 + 32 * mt - cg) * mk; cb2 += (50 + 20 * mt - cb2) * mk;
        hOut += moss * 0.04 * vt(N128, uu, vv);
      }
      var mRo = 0;
      if (coK > 0 || paK > 0 || tuK > 0) {
        var rub = tuK > 0 ? sst(TOUCH.from, TOUCH.to, bigX) * tuK : 0;
        if (coK > 0) {
          var cnz = vt(CNA, uu, vv) * 0.6 + vt(CNB, uu, vv) * 0.4;

          var crK = CO.crust === undefined ? 1 : Math.max(0, Math.min(1, CO.crust));


          var frs = CO.fresh > 0 && S.SCR ? Math.min(1, S.SCR[j] * CO.fresh) : 0;
          var spread = DG[j] * CORRODE.seed + DGA[j] * CORRODE.near + DGB[j] * CORRODE.far + cavK * CORRODE.cav, cth = CORRODE.th0 - CORRODE.thAge * coK;
          var rs = spread + (cnz - 0.5) * CORRODE.ragged;

          var cwu = uu + (vt(CWU, uu, vv) - 0.5) * RUST.warp, cwv = vv + (vt(CWV, uu, vv) - 0.5) * RUST.warp;
          var clump = sst(RUST.clumpTh, RUST.clumpTh + RUST.clumpEdge, vt(CNC2, cwu, cwv) * 0.65 + vt(CNC3, cwu, cwv) * 0.35);
          var zone = (1 - frs) * CORRODE.patch * crK * clump * sst(cth, cth + RUST.edgeRamp, rs + (vt(CNC, uu, vv) - 0.5) * RUST.fineRag) * (1 - rub * CORRODE.rubClean);

          var pv = S.vor(RVP, uu, vv);
          var gapW = RUST.crackW * RUST.patchCellMm * cmm, gap = zone * sst(gapW, gapW * 0.35, (pv.f2 - pv.f1) * cmm) * sst(0.42, 0.55, vt(NCR, uu, vv));

          var gn1 = vt(NG1, uu, vv), gn2 = vt(NG2, uu, vv), gn3 = vt(NG3, uu, vv);
          var grit = (gn1 * 0.5 + gn2 * 0.32 + gn3 * 0.18);
          var gLit = sst(0.5 - RUST.gritEdge, 0.5 + RUST.gritEdge, grit), gDeep = sst(0.62, 0.38, grit);
          var shade = (grit - 0.5) * 2 * RUST.flakes;

          var flakeOn = sst(RUST.flaked - 0.1, RUST.flaked + 0.1, vt(NPH, uu, vv)) > 0 ? 0 : 1;
          var lip = (1 - flakeOn) * gLit * RUST.lipLight;
          var film = CORRODE.film * coK * (1 - rub * CORRODE.rubClean) * (1 - frs);

          var cr2 = prodK(CO.rgb), th = CO.thin ? prodK(CO.thin) : [cr2[0] * CORR_DERIVE.thin, cr2[1] * CORR_DERIVE.thin, cr2[2] * CORR_DERIVE.thin], pit = CO.pit ? prodK(CO.pit) : [cr2[0] * CORR_DERIVE.pit, cr2[1] * CORR_DERIVE.pit, cr2[2] * CORR_DERIVE.pit];

          var relf = 1 + LB[j];

          cr += (th[0] * relf - cr) * film; cg += (th[1] * relf - cg) * film; cb2 += (th[2] * relf - cb2) * film;

          var zk = zone * (1 - gap * RUST.crackDark);

          var zf = 1 - RUST.through + RUST.through * relf;
          var r2c = cr2[0] * zf * (1 + shade), g2c = cr2[1] * zf * (1 + shade * 0.9), b2c = cr2[2] * zf * (1 + shade * 0.8);
          cr += (r2c - cr) * zk; cg += (g2c - cg) * zk; cb2 += (b2c - cb2) * zk;

          var pk = zone * (1 - flakeOn) * (0.4 + 0.6 * gDeep) * 0.75;
          cr += (pit[0] * relf - cr) * pk; cg += (pit[1] * relf - cg) * pk; cb2 += (pit[2] * relf - cb2) * pk;

          var blk = Math.min(1, (bigK * 0.5 + cavK * 0.5) * CORRODE.black * coK + gap * 0.5) * (1 - frs);
          cr += (th[0] * CORRODE.blackK * relf - cr) * blk; cg += (th[1] * CORRODE.blackK * relf - cg) * blk; cb2 += (th[2] * CORRODE.blackK * relf - cb2) * blk;

          cr += lip * 26 * zone; cg += lip * 14 * zone; cb2 += lip * 8 * zone;
          hOut += zone * (RUST.flakesH * (0.4 + 0.6 * grit * 2) + RUST.lipH * gLit + lip * 0.02) - pk * RUST.pitH - gap * RUST.crackDepth;
          mRo += zone * RUST.rough + film * CORRODE.blackK * 0.3;
        }
        if (paK > 0) {
          var wet = sst(0.45, 0.72, at(DMF)) * dampK, wc = Math.min(1, cavK * 1.2 + bigK * 0.25);
          var pt = paK * sst(PATINA.th, PATINA.th + PATINA.edge, wc * wet * 2 + (vt(PNZ, uu, vv) - 0.5) * PATINA.ragged) * (1 - rub) * PATINA.mix * (1 - (CO && CO.fresh > 0 && S.SCR ? Math.min(1, S.SCR[j] * CO.fresh) : 0)), ptn = prodK(PA.rgb);

          cr += (ptn[0] * relf - cr) * pt; cg += (ptn[1] * relf - cg) * pt; cb2 += (ptn[2] * relf - cb2) * pt;
          mRo += pt * PA.rough;
        }
        if (rub > 0) { var lt = 1 + rub * TOUCH.light; cr *= lt; cg *= lt; cb2 *= lt; mRo -= rub * TOUCH.rough; }
      }
      CR[j] = cr; CG[j] = cg; CB[j] = cb2; HO[j] = hOut; LU[j] = 0.299 * cr + 0.587 * cg + 0.114 * cb2;
      var rr = RB[j] - bigX * 0.14 * age - damp * 0.14 + streak * 0.03 + grime * 0.06 + mRo + efv * EFFLOR.rough;
      RO[j] = rr + (0.96 - rr) * moss;
    } }


    if (on) for (var pass = 0; pass < LOWCAP.passes; pass++) {
      var li;
      if (pass > 0) for (li = 0; li < NN; li++) LU[li] = 0.299 * CR[li] + 0.587 * CG[li] + 0.114 * CB[li];
      var LP = S.boxBlur(LU, Math.max(2, Math.round(n / LOWCAP.radii[pass % LOWCAP.radii.length]))), lmu = 0;
      for (li = 0; li < NN; li++) lmu += LP[li]; lmu /= NN;
      var capKnee = lmu * (1 - LOWCAP.knee), capSpan = lmu * (LOWCAP.floor - LOWCAP.knee);
      if (capSpan > 0) for (li = 0; li < NN; li++) {
        var low = LP[li];
        if (low >= capKnee || !(low > 0)) continue;
        var f = (capKnee - capSpan * Math.tanh((capKnee - low) / capSpan)) / low;
        CR[li] *= f; CG[li] *= f; CB[li] *= f;
      }
    }

    var FLAKE = { m: 0.24, rag: 0.012, cover: 0.6, edge: 0.006, rim: 0.05, rimDark: 0.14, depth: 0.1, rough: 0.08, damp: 0.25 };
    var flK = on && S.flake > 0 && S.underC ? Math.min(1, S.flake) * sst(0.15, 0.75, age) : 0;
    if (flK > 0) {
      var fT = Math.max(0.01, S.tileM), fc = function (m2) { return Math.max(1, Math.round(fT / m2)); };
      var NF1 = mkN(fc(FLAKE.m), fc(FLAKE.m), 1801), NF2 = mkN(fc(FLAKE.m / 3), fc(FLAKE.m / 3), 1803), NF3 = mkN(Math.min(n, fc(FLAKE.rag)), Math.min(n, fc(FLAKE.rag)), 1805), uc = S.underC;
      var fthr = 1 - FLAKE.cover * flK;
      for (y = 0; y < n; y++) { S.setRow(y); for (x = 0; x < n; x++) {
        S.setCol(x);
        var fj = y * n + x, fu = (x + 0.5) / n, fv = (y + 0.5) / n;
        var fn2 = 0.62 * vt(NF1, fu, fv) + 0.28 * vt(NF2, fu, fv) + 0.1 * vt(NF3, fu, fv) + (at(DMF) - 0.5) * FLAKE.damp;
        var fin = sst(fthr - FLAKE.edge, fthr + FLAKE.edge, fn2), frim = sst(fthr - FLAKE.rim, fthr - FLAKE.edge, fn2) * (1 - fin);
        if (fin <= 0 && frim <= 0) continue;
        var fdk = 1 - FLAKE.rimDark * frim;
        CR[fj] = (CR[fj] + (uc[0] - CR[fj]) * fin) * fdk; CG[fj] = (CG[fj] + (uc[1] - CG[fj]) * fin) * fdk; CB[fj] = (CB[fj] + (uc[2] - CB[fj]) * fin) * fdk;
        HO[fj] -= fin * FLAKE.depth; RO[fj] += fin * FLAKE.rough;
      } }
    }
    if (p.fade > 0) fadeBright(CR, CG, CB, NN, p.fade);
    var ROWC = new Float64Array(n * 3), ROWH = new Float64Array(n), ROWR = new Float64Array(n), ROWT = transOn ? new Float64Array(n * 4) : null, XT = S.XT, xtMu = 0;

    if (ROWT !== null) { for (var xq = 0; xq < NN; xq++) xtMu += XT[xq]; xtMu = xtMu > 0 ? xtMu / NN : 1; }
    for (y = 0; y < n; y++) {
      for (x = 0; x < n; x++) { var q = y * n + x; ROWC[x * 3] = CR[q]; ROWC[x * 3 + 1] = CG[q]; ROWC[x * 3 + 2] = CB[q]; ROWH[x] = HO[q]; ROWR[x] = RO[q]; }
      S.c.writeRow(y, ROWC, ROWH, ROWR);
      if (ROWT !== null) { for (x = 0; x < n; x++) { var qt = y * n + x; ROWT[x * 4] = XT[qt] / xtMu; ROWT[x * 4 + 1] = MK ? MK.XM[qt] : 0; ROWT[x * 4 + 2] = MK ? MK.XH[qt] : 0; ROWT[x * 4 + 3] = MK ? MK.XP[qt] : 0; } S.c.writeTransRow(y, ROWT); }
    }
  }




  var LAYER_PARAMS = { coarse: { type: 'number', def: 1, min: 0, max: 1 }, swirl: { type: 'number', def: 1, min: 0, max: 1 }, fade: { type: 'number', def: 0, min: 0, max: 2 } };

  var FADE_DARK_CAP = 2;
  function fadeBright(CR, CG, CB, NN, fade) {
    var i, mu = 0;
    for (i = 0; i < NN; i++) mu += 0.299 * CR[i] + 0.587 * CG[i] + 0.114 * CB[i];
    mu /= NN; if (!(mu > 0)) return;
    for (i = 0; i < NN; i++) {
      var Y = 0.299 * CR[i] + 0.587 * CG[i] + 0.114 * CB[i], k = Y / mu;
      if (!(k > 0)) continue;
      var s = Math.min(FADE_DARK_CAP, Math.pow(k, -fade));
      CR[i] = Y + (CR[i] - Y) * s; CG[i] = Y + (CG[i] - Y) * s; CB[i] = Y + (CB[i] - Y) * s;
    }
  }
  function coarseAttenuate(S, k, div) {
    var R = Math.max(1, Math.round(S.n / (div || 24)));
    [S.LB, S.H].forEach(function (A) {
      var B = S.boxBlur(S.boxBlur(A, R), R), m = 0, i;
      for (i = 0; i < S.NN; i++) m += B[i];
      m /= S.NN;
      for (i = 0; i < S.NN; i++) A[i] -= (1 - k) * (B[i] - m);
    });
  }
  function layeredGenerate(c, def) {
    var base = MAT_BASES[def.base], fin = def.finish ? MAT_FINISHES[def.finish] : null;
    if (!base) throw new Error('没有登记这个基材：' + def.base);
    if (def.finish && !fin) throw new Error('没有登记这个做法：' + def.finish);
    var S = texSurface(c), p = c.params;
    base.paint(S, p);
    if (isFiniteNum(p.coarse) && p.coarse < 1) coarseAttenuate(S, p.coarse);
    if (isFiniteNum(p.swirl) && p.swirl < 1) coarseAttenuate(S, p.swirl, 48);
    if (fin && def.layers.finish !== false) fin.paint(S, p);
    agingPaint(S, p, def.layers.aging !== false);
  }

  function registerLayeredTexture(entry, owner) {
    if (!isObj(entry)) throw textureEntryError('组合纹理条目要是对象');
    var bId = str(entry.base), fId = entry.finish === undefined || entry.finish === null ? '' : str(entry.finish);
    var b = MAT_BASES[bId], f = fId ? MAT_FINISHES[fId] : null;
    if (!b) throw textureEntryError('组合纹理 ' + str(entry.id) + '：没有登记基材 ' + JSON.stringify(bId) + '（已登记：' + (materialBaseIds().join(' / ') || '无') + '）');
    if (fId && !f) throw textureEntryError('组合纹理 ' + str(entry.id) + '：没有登记做法 ' + JSON.stringify(fId) + '（已登记：' + (materialFinishIds().join(' / ') || '无') + '）');
    if (f && f.families && f.families.length && f.families.indexOf(b.family) < 0) throw textureEntryError('做法 ' + fId + ' 只用于 ' + f.families.join(' / ') + '，基材 ' + bId + ' 是 ' + b.family);
    var params = {}, from = {};
    [['base', b.rawParams], ['finish', f ? f.rawParams : null], ['aging', AGING_PARAMS], ['layer', LAYER_PARAMS]].forEach(function (pair) {
      var src = pair[1] || {};
      Object.keys(src).forEach(function (k) {
        if (own(params, k)) throw textureEntryError('组合纹理 ' + str(entry.id) + '：参数 ' + k + ' 在 ' + from[k] + ' 与 ' + pair[0] + ' 两层重名');
        params[k] = clone(src[k]); from[k] = pair[0];
      });
    });
    var defs = isPlain(entry.defaults) ? entry.defaults : {};
    Object.keys(defs).forEach(function (k) { if (!own(params, k)) throw textureEntryError('组合纹理 ' + str(entry.id) + '：defaults 里的 ' + k + ' 不是任何一层的参数'); params[k].def = clone(defs[k]); });
    var layers = isPlain(entry.layers) ? { finish: entry.layers.finish !== false, aging: entry.layers.aging !== false } : { finish: true, aging: true };
    var def = { base: bId, finish: fId, layers: layers };
    var info = registerTexture({
      id: entry.id, version: entry.version, desc: entry.desc || (b.label + (f ? ' × ' + f.label : '') + ' × 做旧'), params: params,
      generate: function (c) { layeredGenerate(c, def); },

      sourceExtra: [String(b.paint), f ? String(f.paint) : '', String(agingPaint), String(texSurface), String(layeredGenerate), String(coarseAttenuate), JSON.stringify(def)].join('\n'),
    }, owner);
    TEXTURES[info.id].layers = { base: bId, finish: fId, aging: layers.aging, finishOn: layers.finish, from: from };
    info.layers = clone(TEXTURES[info.id].layers);
    return info;
  }
  function textureLayers(id) { var it = TEXTURES[str(id)]; return it && it.layers ? clone(it.layers) : null; }

  function validateMaterials(materials, errors, stats) {
    if (materials === undefined || materials === null) return;
    if (!isPlain(materials)) { errors.push(error('materials', 'materials', '材质令牌表必须是普通对象')); return; }
    var keys = Object.keys(materials);
    if (keys.length > MAX_MATERIALS) errors.push(error('materials-limit', 'materials', '材质令牌最多 ' + MAX_MATERIALS + ' 个'));
    keys.forEach(function (tok) {
      var path = 'materials.' + tok;
      if (!TOKEN_RE.test(tok)) { errors.push(error('material-token', path, '令牌名只许小写字母开头、字母数字下划线连字符')); return; }
      var def = materials[tok];
      if (!isPlain(def)) { errors.push(error('material-def', path, '令牌定义必须是普通对象')); return; }
      Object.keys(def).forEach(function (k) {

        if (k === 'texture') return;
        var allowed = root.DataEngineMaterialRegistry && root.DataEngineMaterialRegistry.ALLOWED_OVERRIDE;
        var list = Array.isArray(allowed) ? allowed : ['color', 'roughness', 'metalness', 'opacity', 'emissive', 'emissiveIntensity', 'transparent', 'light', 'attrMix', 'translucent', 'nightGlow', 'shading'];
        if (list.indexOf(k) < 0) { errors.push(error('material-field', path + '.' + k, '材质定义不认字段 `' + k + '`；只允许 ' + list.concat(['texture']).join(' / ') + '（贴图通道走 texture 的通道登记表；倒角是盒体参数 edge，走边登记表）')); return; }
        var v = def[k];
        if (k === 'attrMix') { attrMixIssues(v, path + '.attrMix').forEach(function (e) { errors.push(e); }); return; }
        if (k === 'translucent') { translucentIssues(v, path + '.translucent').forEach(function (e) { errors.push(e); }); return; }
        if (k === 'nightGlow') { if (!(isFiniteNum(v) && v >= 0 && v <= 4)) errors.push(error('material-field', path + '.nightGlow', '`nightGlow`（入夜自发光强度）要是 0..4 的数字')); return; }
        if (k === 'light') {
          if (!isPlain(v)) { errors.push(error('material-light', path + '.light', '`light` 要是对象 {color?, intensity?, range?}')); return; }
          Object.keys(v).forEach(function (lk) { if (['color', 'intensity', 'range'].indexOf(lk) < 0) errors.push(error('material-light', path + '.light.' + lk, '`light` 只认 color / intensity / range')); });
          if (v.color !== undefined && !COLOR_RE.test(str(v.color))) errors.push(error('material-light', path + '.light.color', '灯色要写成 #rrggbb'));
          if (v.intensity !== undefined && !(isFiniteNum(v.intensity) && v.intensity >= 0 && v.intensity <= RECIPE_LIGHT.maxIntensity)) errors.push(error('material-light', path + '.light.intensity', '强度要在 0–' + RECIPE_LIGHT.maxIntensity));
          if (v.range !== undefined && !(isFiniteNum(v.range) && v.range >= RECIPE_LIGHT.minRange && v.range <= RECIPE_LIGHT.maxRange)) errors.push(error('material-light', path + '.light.range', '照亮范围要在 ' + RECIPE_LIGHT.minRange + '–' + RECIPE_LIGHT.maxRange + ' 米'));
          return;
        }

        if (k === 'shading') { if (['flat', 'smooth'].indexOf(v) < 0) errors.push(error('material-field', path + '.shading', '`shading` 只认 "flat" / "smooth"')); return; }
        if (k === 'color' || k === 'emissive') {
          if (!str(v) || !COLOR_RE.test(v)) errors.push(error('material-color', path + '.' + k, '颜色必须写成 `#rrggbb`（收到 ' + JSON.stringify(v) + '）'));
        } else if (k === 'transparent') {
          if (typeof v !== 'boolean') errors.push(error('material-field', path + '.' + k, '`transparent` 必须是布尔值'));
        } else if (!isFiniteNum(v) || v < 0 || v > (k === 'emissiveIntensity' ? 8 : 1)) {
          errors.push(error('material-field', path + '.' + k, '`' + k + '` 必须是 0..' + (k === 'emissiveIntensity' ? 8 : 1) + ' 的数字'));
        }
      });
      if (stats.materials.indexOf(tok) < 0) stats.materials.push(tok);
    });
  }


  var RECIPE_LOD_MAX = 4;

  var TRANS_KEYS = ['amount', 'color', 'inside', 'forward', 'core', 'place', 'decay', 'patch'], TRANS_PLACE_KEYS = ['bottom', 'top', 'topWeight', 'base'];
  function translucentIssues(v, path) {
    if (!isPlain(v)) return [error('material-translucent', path, '`translucent` 要是对象 {amount, color?, inside?, forward?, place?, decay?, patch?}')];
    var out = [];
    Object.keys(v).forEach(function (k) {
      if (TRANS_KEYS.indexOf(k) < 0) { out.push(error('material-translucent', path + '.' + k, '`translucent` 只认 ' + TRANS_KEYS.join(' / '))); return; }
      var x = v[k];
      if (k === 'color' || k === 'decay' || k === 'patch') { if (!COLOR_RE.test(str(x))) out.push(error('material-translucent', path + '.' + k, k + ' 要写成 #rrggbb')); return; }
      if (k === 'place') {
        if (!isPlain(x)) { out.push(error('material-translucent', path + '.place', 'place 要是 {bottom?, top?, topWeight?, base?}')); return; }
        Object.keys(x).forEach(function (pk) {
          if (TRANS_PLACE_KEYS.indexOf(pk) < 0) { out.push(error('material-translucent', path + '.place.' + pk, 'place 只认 ' + TRANS_PLACE_KEYS.join(' / '))); return; }
          var hi = pk === 'bottom' || pk === 'top' ? 5 : 1;
          if (!(isFiniteNum(x[pk]) && x[pk] >= 0 && x[pk] <= hi)) out.push(error('material-translucent', path + '.place.' + pk, pk + ' 要在 0..' + hi));
        });
        return;
      }
      if (!(isFiniteNum(x) && x >= 0 && x <= 1)) out.push(error('material-translucent', path + '.' + k, k + ' 要是 0..1 的数字'));
    });
    if (!isFiniteNum(v.amount)) out.push(error('material-translucent', path + '.amount', '`translucent` 至少要写 amount（平均透光率 0..1）'));
    return out;
  }

  var STAND_KEYS = ['groundY', 'waterY'];
  function standIssues(st) {
    if (!isPlain(st)) return [error('stand', 'stand', '`stand` 要写 {groundY?, waterY?}（配方坐标里的米数）')];
    var out = [], n = 0;
    Object.keys(st).forEach(function (k) {
      if (STAND_KEYS.indexOf(k) < 0) { out.push(error('stand', 'stand.' + k, 'stand 只认 groundY / waterY')); return; }
      n++;
      if (!(isFiniteNum(st[k]) && Math.abs(st[k]) <= 500)) out.push(error('stand', 'stand.' + k, k + ' 是米，-500..500'));
    });
    if (!n) out.push(error('stand', 'stand', 'stand 至少写 groundY 或 waterY 之一（都不知道就不写 stand）'));
    return out;
  }

  function standOf(recipe) {
    var st = recipe && isPlain(recipe.stand) ? recipe.stand : null;
    if (!st) return null;
    if (isFiniteNum(st.waterY)) return { y: st.waterY, from: 'waterY' };
    if (isFiniteNum(st.groundY)) return { y: st.groundY, from: 'groundY' };
    return null;
  }
  function lodsIssues(lods, groups) {
    var out = [], names = Object.keys(groups || {});
    if (!Array.isArray(lods) || !lods.length || lods.length > RECIPE_LOD_MAX) return [error('lods', 'lods', '`lods` 要是 1–' + RECIPE_LOD_MAX + ' 档的数组：[{at, drop:[组名]}]')];
    var prevAt = 2, prevDrop = {};
    lods.forEach(function (l, i) {
      var p = 'lods[' + i + ']';
      if (!isPlain(l)) { out.push(error('lods', p, '每档写 {at, drop:[组名]} 或 {at, keep:[组名]}')); return; }
      Object.keys(l).forEach(function (k) { if (['at', 'drop', 'keep', 'show', 'cell'].indexOf(k) < 0) out.push(error('lods', p + '.' + k, '每档只认 at / drop / keep / show / cell')); });

      if (l.cell !== undefined && (!isFiniteNum(l.cell) || l.cell <= 0)) out.push(error('lods', p + '.cell', 'cell 是空间块边长（米），要是正数'));

      if (l.show !== undefined) {
        if (!Array.isArray(l.show) || !l.show.length) out.push(error('lods', p + '.show', 'show 要是非空组名数组（这一档换上的替身组）'));
        else l.show.forEach(function (n) {
          if (names.indexOf(n) < 0) out.push(error('lods-group', p + '.show', '替身组「' + n + '」在配方里不存在'));
          if (Array.isArray(l.drop) && l.drop.indexOf(n) >= 0) out.push(error('lods', p + '.show', '组「' + n + '」同一档里又换上又丢掉'));
        });
      }
      if (!isFiniteNum(l.at) || l.at <= 0 || l.at > 1) out.push(error('lods', p + '.at', 'at 是屏幕占比门槛，0–1'));
      else if (l.at >= prevAt) out.push(error('lods', p + '.at', 'at 要逐档变小（越远越小）'));
      if (isFiniteNum(l.at)) prevAt = l.at;
      var drop = {};
      if (l.drop !== undefined && l.keep !== undefined) out.push(error('lods', p, 'drop 与 keep 只写一个'));
      if (l.drop !== undefined) {
        if (!Array.isArray(l.drop)) out.push(error('lods', p + '.drop', 'drop 要是组名数组'));
        else l.drop.forEach(function (n) { if (names.indexOf(n) < 0) out.push(error('lods-group', p + '.drop', '组「' + n + '」在配方里不存在；现有组：' + (names.join(' / ') || '（没有，节点上写 group 才有）'))); else drop[n] = 1; });
      } else if (l.keep !== undefined) {
        if (l.keep !== 'all' && !Array.isArray(l.keep)) out.push(error('lods', p + '.keep', 'keep 要是组名数组或 all'));
        else if (Array.isArray(l.keep)) { l.keep.forEach(function (n) { if (names.indexOf(n) < 0) out.push(error('lods-group', p + '.keep', '组「' + n + '」在配方里不存在')); }); names.forEach(function (n) { if (l.keep.indexOf(n) < 0) drop[n] = 1; }); }
      } else out.push(error('lods', p, '要写 drop 或 keep'));
      Object.keys(prevDrop).forEach(function (n) { if (!drop[n]) out.push(error('lods-monotonic', p, '上一档丢的组「' + n + '」这一档又留回来了（远处不会比近处多东西）')); });
      prevDrop = drop;
    });
    return out;
  }

  function validateTop(recipe, errors, stats) {
    if (!isPlain(recipe)) {
      errors.push(error('not-object', 'root', '配方必须是一个普通对象（不能是数组 / 函数 / 字符串）'));
      return false;
    }
    Object.keys(recipe).forEach(function (k) {
      if (FORBIDDEN_KEYS.indexOf(k.toLowerCase()) >= 0 || k.charAt(0) === '$') return;
      if (ALL_TOP_KEYS.indexOf(k) < 0) errors.push(error('unknown-field', k, '配方顶层不认字段 `' + k + '`；只允许 ' + ALL_TOP_KEYS.join(' / ')));
    });
    if (recipe.format !== FORMAT) {
      errors.push(error('format', 'format', '配方格式必须是 `' + FORMAT + '`（收到 ' + JSON.stringify(recipe.format) + '）'));
    }
    if (recipe.recipeVersion !== RECIPE_VERSION) {
      errors.push(error('recipe-version', 'recipeVersion', '配方版本只支持 ' + RECIPE_VERSION + '（收到 ' + JSON.stringify(recipe.recipeVersion) + '）'));
    }
    if (!str(recipe.generator) || !GEN_RE.test(recipe.generator)) {
      errors.push(error('generator', 'generator', '生成器必须写成 `名字@x.y.z`（例如 `' + GENERATOR + '`）'));
    }
    if (!isInt(recipe.seed) || recipe.seed < 0 || recipe.seed > 2147483647) {
      errors.push(error('seed', 'seed', '种子必须是 0..2147483647 的整数（缺省会让散布不可复现）'));
    }
    if (!isPlain(recipe.budget)) {
      errors.push(error('budget', 'budget', '缺少预算 `budget:{nodes,depth,triangles}` —— 上限不许留空'));
    } else {
      BUDGET_KEYS.forEach(function (k) {
        var v = recipe.budget[k];
        if (!isInt(v) || v < 1) errors.push(error('budget', 'budget.' + k, '预算 `' + k + '` 必须是正整数（收到 ' + JSON.stringify(v) + '）'));
        else if (v > HARD_LIMITS[k]) errors.push(error('budget-over-hard', 'budget.' + k, '预算 `' + k + '` = ' + v + ' 超过硬上限 ' + HARD_LIMITS[k] + '；配方预算只能更小'));
      });
      BUDGET_OPTIONAL.forEach(function (k) {
        if (recipe.budget[k] === undefined) return;
        var v = recipe.budget[k];
        if (!isInt(v) || v < 1) errors.push(error('budget', 'budget.' + k, '预算 `' + k + '` 必须是正整数（收到 ' + JSON.stringify(v) + '）'));
        else if (v > HARD_LIMITS.triangles) errors.push(error('budget-over-hard', 'budget.' + k, '预算 `' + k + '` = ' + v + ' 超过硬上限 ' + HARD_LIMITS.triangles));
      });
      Object.keys(recipe.budget).forEach(function (k) {
        if (BUDGET_KEYS.indexOf(k) < 0 && BUDGET_OPTIONAL.indexOf(k) < 0) errors.push(error('unknown-field', 'budget.' + k, 'budget accepts only nodes, depth, and triangles.'));
      });
    }
    validateMaterials(recipe.materials, errors, stats);

    if (recipe.rationale !== undefined) {
      if (typeof recipe.rationale !== 'string') {
        errors.push(error('rationale', 'rationale', '决策依据 `rationale` 必须是一段纯文本（收到 ' + (Array.isArray(recipe.rationale) ? '数组' : typeof recipe.rationale) + '）'));
      } else if (recipe.rationale.length > RATIONALE_MAX) {
        errors.push(error('rationale-too-long', 'rationale', '决策依据最多 ' + RATIONALE_MAX + ' 个字符（收到 ' + recipe.rationale.length + '）；只写取舍要点'));
      }
    }
    return errors.length === 0;
  }

  function checkForbidden(value, path, errors, seen) {
    if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
      errors.push(error('data-not-code', path, '配方里不许出现函数 / symbol / bigint —— 它必须是纯数据'));
      return;
    }
    if (typeof value === 'string') {
      if (DENY_CALL_RE.test(value) || DENY_DYNAMIC_RE.test(value) || DENY_CTOR_RE.test(value) || value.indexOf('=>') >= 0) {
        errors.push(error('data-not-code', path, '字符串里出现了可执行代码的样子；配方只接受数据，不接受表达式 / 函数串'));
      }
      return;
    }
    if (Array.isArray(value) || isObj(value)) {

      var stack = seen || new Set();
      if (stack.has(value)) {
        errors.push(error('cycle', path, '配方里出现了循环引用（同一个对象包含了自己）—— 配方必须是一棵可 JSON 化的树'));
        return;
      }
      stack.add(value);
      try {
        if (Array.isArray(value)) value.forEach(function (v, i) { checkForbidden(v, path + '[' + i + ']', errors, stack); });
        else Object.keys(value).forEach(function (k) {
          var p = path + '.' + k;
          if (FORBIDDEN_KEYS.indexOf(k.toLowerCase()) >= 0 || k.charAt(0) === '$') {
            errors.push(error('forbidden-key', p, '字段 `' + k + '` 不许出现在配方里（配方不执行任何东西）'));
            return;
          }
          checkForbidden(value[k], p, errors, stack);
        });
      } finally { stack.delete(value); }
    }
  }

  function checkVec3(value, path, errors, key, positive) {
    if (!Array.isArray(value) || value.length !== 3) {
      errors.push(error('transform', path, '`' + key + '` 必须是 3 个数字的数组（收到 ' + JSON.stringify(value) + '）'));
      return;
    }
    value.forEach(function (v, i) {
      if (!isFiniteNum(v)) errors.push(error('transform', path, '`' + key + '[' + i + ']` 必须是数字'));
      else if (positive && v <= 0) errors.push(error('transform', path, '`' + key + '[' + i + ']` 必须大于 0'));
      else if (Math.abs(v) > 10000) errors.push(error('transform', path, '`' + key + '[' + i + ']` 绝对值不能超过 10000'));
    });
  }

  function checkTransform(t, path, errors) {
    if (t === undefined) return;
    if (!isPlain(t)) { errors.push(error('transform', path, '`transform` 必须是 {position?,rotation?,scale?} 对象')); return; }
    Object.keys(t).forEach(function (k) {
      var p = path + '.' + k;
      if (TRANSFORM_KEYS.indexOf(k) < 0) { errors.push(error('transform', p, '`transform` 只认 position / rotation / scale')); return; }
      checkVec3(t[k], p, errors, k, k === 'scale');
    });
  }

  function checkParameters(type, spec, params, path, errors) {
    var out = leafDefaults(type);
    if (params === undefined) return out;
    if (!isPlain(params)) { errors.push(error('parameters', path + '.parameters', '`parameters` 必须是普通对象')); return out; }
    Object.keys(params).forEach(function (k) {
      var pp = path + '.parameters.' + k;
      var rule = spec.params[k];
      if (!rule) {
        errors.push(error('unknown-parameter', pp, type + ' 不认参数 `' + k + '`；可用参数：' + Object.keys(spec.params).join(' / ')));
        return;
      }
      var v = params[k];

      if (k === 'edge') {
        var epHit = EDGES[str(v)];
        if (!epHit) errors.push(error('edge-unknown', pp, '不认识的边「' + str(v) + '」；已登记：' + edgeProfileIds().join(' / ')));
        else out[k] = epHit.id;
        return;
      }
      if (rule.kind === 'boolean') {
        if (typeof v !== 'boolean') errors.push(error('parameter-type', pp, '`' + k + '` 必须是 true/false（收到 ' + JSON.stringify(v) + '）'));
        else out[k] = v;
        return;
      }
      if (rule.kind === RECIPE_TYPE.EDGEMASK) {
        if (isInt(v) && v >= -1 && v <= 2147483647) out[k] = v;
        else if (Array.isArray(v) && v.length <= MAX_POINTS && v.every(function (x) { return isInt(x) && x >= 0 && x < MAX_POINTS; })) out[k] = v.slice();
        else errors.push(error('parameter-type', pp, '`edgeMask` 必须是 -1 / 0..2147483647 位掩码，或 0..' + (MAX_POINTS - 1) + ' 的角点索引数组'));
        return;
      }
      if (rule.kind === RECIPE_TYPE.POINTS) {
        if (!Array.isArray(v) || v.length < rule.min || v.length > rule.max) {
          errors.push(error('parameter-points', pp, '点列必须是 ' + rule.min + '..' + rule.max + ' 个 [x,y] 点'));
          return;
        }
        var pts = [];
        for (var i = 0; i < v.length; i++) {
          var p = v[i];
          if (!Array.isArray(p) || p.length !== 2 || !isFiniteNum(p[0]) || !isFiniteNum(p[1])) {
            errors.push(error('parameter-points', pp + '[' + i + ']', '每个点必须是 [x,y] 两个数字'));
            return;
          }
          pts.push([p[0], p[1]]);
        }
        out[k] = pts;
        return;
      }

      if (rule.kind === RECIPE_TYPE.STRING) {
        if (typeof v !== 'string' || v.length > (rule.max || 64)) { errors.push(error('parameter-type', pp, '`' + k + '` 必须是不超过 ' + (rule.max || 64) + ' 个字的字符串')); return; }
        out[k] = v;
        return;
      }
      if (rule.kind === RECIPE_TYPE.POINTS3) {
        if (!Array.isArray(v) || v.length < rule.min || v.length > rule.max) { errors.push(error('parameter-points', pp, '点列必须是 ' + rule.min + '..' + rule.max + ' 个 [x,y,z] 点')); return; }
        var p3 = [];
        for (var i3 = 0; i3 < v.length; i3++) {
          var q3 = v[i3];
          if (!Array.isArray(q3) || q3.length !== 3 || !isFiniteNum(q3[0]) || !isFiniteNum(q3[1]) || !isFiniteNum(q3[2])) { errors.push(error('parameter-points', pp + '[' + i3 + ']', '每个点必须是 [x,y,z] 三个数字')); return; }
          p3.push([q3[0], q3[1], q3[2]]);
        }
        out[k] = p3;
        return;
      }
      if (rule.kind === RECIPE_TYPE.PATH) {

        var npth = normPath(v);
        if (!npth.ok) errors.push(error('parameter-path', pp, npth.why));
        else { var fpth = flattenPath(npth.path); if (!fpth.ok) errors.push(error('parameter-path', pp, fpth.why)); else out[k] = npth.path; }
        return;
      }
      if (rule.kind === RECIPE_TYPE.LOOPS) {

        if (!Array.isArray(v) || v.length > rule.max || v.length < (rule.min || 0)) { errors.push(error('parameter-loops', pp, '轮廓组必须是 ' + (rule.min || 0) + '..' + rule.max + ' 条点列')); return; }
        var loops = [];
        for (var li = 0; li < v.length; li++) {
          var lp = v[li];
          if (!Array.isArray(lp) || lp.length < 3 || lp.length > rule.points) { errors.push(error('parameter-loops', pp + '[' + li + ']', '每条轮廓要 3..' + rule.points + ' 个 [x,y] 点')); return; }
          var lpts = [];
          for (var lj = 0; lj < lp.length; lj++) {
            var q = lp[lj];
            if (!Array.isArray(q) || q.length !== 2 || !isFiniteNum(q[0]) || !isFiniteNum(q[1])) { errors.push(error('parameter-loops', pp + '[' + li + '][' + lj + ']', '每个点必须是 [x,y] 两个数字')); return; }
            lpts.push([q[0], q[1]]);
          }
          loops.push(lpts);
        }
        out[k] = loops;
        return;
      }
      if (rule.kind === 'hash') {

        if (!meshHashOk(v)) {
          errors.push(error('mesh-hash', pp, uiText('ui.recipeMesh.hash',
            '`hash` 必须是 16–128 位十六进制（资产库里模型的内容哈希；收到 {got}）', { got: JSON.stringify(v) })));
          return;
        }
        out[k] = v;
        return;
      }
      if (!isFiniteNum(v)) { errors.push(error('parameter-type', pp, '`' + k + '` 必须是数字（收到 ' + JSON.stringify(v) + '）')); return; }
      if (rule.int && !isInt(v)) { errors.push(error('parameter-type', pp, '`' + k + '` 必须是整数')); return; }
      if (v < rule.min || v > rule.max) {
        errors.push(error('parameter-range', pp, '`' + k + '` 必须在 ' + rule.min + '..' + rule.max + ' 之间（收到 ' + v + '）'));
        return;
      }
      out[k] = v;
    });
    return out;
  }


  function checkEffectRef(node, path, ctx, field, allowedSlots) {
    var errors = ctx.errors, warnings = ctx.warnings || [];
    var f = str(field) || 'effect';
    var slots = Array.isArray(allowedSlots) && allowedSlots.length ? allowedSlots : ['material', 'vertex'];
    var ref = node[f];
    var p = path + '.' + f;
    if (!isPlain(ref)) {
      errors.push(error('effect-shape', p, '`' + f + '` 必须是 {id, params?} 对象（写成字符串 / 数组都不认）'));
      return null;
    }
    Object.keys(ref).forEach(function (k) {
      if (NODE_FIELDS.effectRef.indexOf(k) < 0) errors.push(error('unknown-field', p + '.' + k, '效果引用只认 id / params'));
    });
    var id = str(ref.id);
    if (!id || id.length > EFFECT_MAX_ID || !EFFECT_ID_RE.test(id)) {
      errors.push(error('effect-id', p + '.id', '效果 id 必须是小写字母开头、点分（例如 grass.sway / my-shader.sparkle）'));
      return null;
    }
    var lib = null;
    if (!lib || typeof lib.get !== 'function') {
      warnings.push({ code: 'effect-unchecked', path: p,
        message: 'Effect ` + id + ` could not be fully validated in this runtime; build-time checks will apply.' });
      return { id: id, params: isPlain(ref.params) ? clone(ref.params) : {} };
    }
    var entry = lib.get(id);
    if (!entry) {
      var known = (typeof lib.ids === 'function' ? lib.ids() : []).join(' / ');
      errors.push(error('unknown-effect', p + '.id',
        '效果库里没有 `' + id + '`；这台机器上可用的效果有：' + (known || '（一个都没有）'), { effect: id }));
      return null;
    }
    if (slots.indexOf(entry.slot) < 0) {
      errors.push(error('effect-slot', p + '.id',
        '`' + id + '` 是 ' + entry.slot + ' 型效果，不能挂在 `' + f + '` 节点上（它只认 ' + slots.join(' / ') + '）', { effect: id, slot: entry.slot }));
      return null;
    }
    if (entry.kind === 'vendor' && slots.indexOf('material') >= 0) {
      errors.push(error('effect-vendor', p + '.id',
        '`' + id + '` 由随包材质按参数建（vendor），环境层自己用；配方里不能引用它', { effect: id }));
      return null;
    }
    var pv = lib.validateParams(id, ref.params);
    if (!pv.ok) {
      pv.errors.forEach(function (e) {
        errors.push(error('effect-param', p + (e.path && e.path !== 'params' ? '.' + e.path.replace(/^params\./, 'params.') : ''),
          e.message, { effect: id, param: e.path }));
      });
      return null;
    }
    var tier = str(ctx.tier) || 'high';
    var b = lib.checkBudget(id, tier);
    if (!b.ok) {
      b.errors.forEach(function (e) {
        errors.push(error('effect-budget', p, e.message, { effect: id, tier: b.tier, key: e.key, used: e.used, limit: e.limit }));
      });
      return null;
    }
    if (entry.slot === 'particle') (ctx.stats.particles = ctx.stats.particles || []).push(id);
    else if (entry.slot === 'anim') (ctx.stats.animations = ctx.stats.animations || []).push(id);
    else (ctx.stats.effects = ctx.stats.effects || []).push(id);
    return { id: id, params: pv.params, version: entry.version, owner: entry.owner, slot: entry.slot, tier: tier, usage: b.usage };
  }


  function checkPrimitiveRef(node, path, ctx) {
    var p = path + '.primitive', ref = node.primitive;
    if (!isPlain(ref)) { ctx.errors.push(error('primitive-shape', p, '`primitive` 必须是 {kind, id, params?} 对象')); return null; }
    Object.keys(ref).forEach(function (k) { if (NODE_FIELDS.primitiveRef.indexOf(k) < 0) ctx.errors.push(error('unknown-field', p + '.' + k, '原语引用只认 kind / id / params')); });
    var kind = str(ref.kind), id = str(ref.id);
    if (!/^[a-z][a-zA-Z0-9]{1,31}$/.test(kind)) { ctx.errors.push(error('primitive-kind', p + '.kind', '原语的类名要字母开头（例如 rig）')); return null; }
    if (!id) { ctx.errors.push(error('primitive-id', p + '.id', '原语引用要写 id（哪一条？）')); return null; }
    var reg = null;
    if (!reg || typeof reg.of !== 'function') {
      ctx.warnings.push({ code: 'primitive-unchecked', path: p, message: 'Primitive ` + kind + ` is not available for full validation in this runtime; build-time checks will apply.' });
      return { kind: kind, id: id, params: isPlain(ref.params) ? clone(ref.params) : {} };
    }
    var h = reg.of(kind);
    if (!h) {
      var kinds = (typeof reg.list === 'function' ? reg.list() : []).map(function (x) { return x.kind; });
      ctx.errors.push(error('unknown-primitive', p + '.kind', '这台机器上没有 `' + kind + '` 这一类原语；现在有的：' + (kinds.join(' / ') || '（还没有）'), { kind: kind }));
      return null;
    }
    if (typeof h.has === 'function' && !h.has(id)) {
      var ids = typeof h.ids === 'function' ? h.ids() : [];
      ctx.errors.push(error('unknown-primitive-id', p + '.id', '`' + kind + '` 里没有 `' + id + '`；可用的：' + (ids.join(' / ') || '（一个都没有）'), { kind: kind, id: id }));
      return null;
    }
    (ctx.stats.primitives = ctx.stats.primitives || []).push({ kind: kind, id: id });
    return { kind: kind, id: id, params: isPlain(ref.params) ? clone(ref.params) : {} };
  }

  function checkMaterial(node, recipe, path, stats, errors) {    var token = node.material === undefined ? 'wood' : node.material;
    if (!str(token) || !TOKEN_RE.test(token)) {
      errors.push(error('material', path + '.material', '材质令牌必须是小写字母开头的字符串（收到 ' + JSON.stringify(token) + '）'));
      return 'wood';
    }
    var local = isPlain(recipe.materials) && own(recipe.materials, token);
    var known = !!(root.DataEngineMaterialRegistry && typeof root.DataEngineMaterialRegistry.has === 'function' && root.DataEngineMaterialRegistry.has(token));
    if (!known && !local) {
      errors.push(error('unknown-material', path + '.material', 'Material token ` + token + ` is undefined; register it or declare it in recipe materials.'));
      return token;
    }
    if (stats.materials.indexOf(token) < 0) stats.materials.push(token);
    return token;
  }

  function checkArrayNode(node, path, errors) {
    var linear = node.count !== undefined;
    var grid = node.rows !== undefined || node.columns !== undefined;
    if (linear && grid) { errors.push(error('array-shape', path, 'array 节点要么给 count（线性），要么给 rows+columns（网格），不能混用')); return null; }
    if (!linear && !grid) { errors.push(error('array-shape', path, 'array 节点必须给 count，或 rows+columns')); return null; }
    if (linear) {
      if (!isInt(node.count) || node.count < 1 || node.count > 4096) { errors.push(error('array-count', path + '.count', 'count 必须是 1..4096 的整数')); return null; }
      if (node.step !== undefined) checkVec3(node.step, path + '.step', errors, 'step', false);
      return { count: node.count, shape: 'linear' };
    }
    if (!isInt(node.rows) || node.rows < 1 || node.rows > 128) { errors.push(error('array-count', path + '.rows', 'rows 必须是 1..128 的整数')); return null; }
    if (!isInt(node.columns) || node.columns < 1 || node.columns > 128) { errors.push(error('array-count', path + '.columns', 'columns 必须是 1..128 的整数')); return null; }
    if (node.spacing !== undefined) {
      if (!Array.isArray(node.spacing) || node.spacing.length !== 2 || !isFiniteNum(node.spacing[0]) || !isFiniteNum(node.spacing[1])) {
        errors.push(error('array-spacing', path + '.spacing', 'spacing 必须是 [x,z] 两个数字'));
      }
    }
    if (node.step !== undefined) errors.push(error('array-shape', path + '.step', '网格 array 用 spacing，不用 step'));
    return { count: node.rows * node.columns, shape: 'grid', rows: node.rows, columns: node.columns };
  }


  var GROUP_RE = /^[A-Za-z_][A-Za-z0-9._:-]{0,31}$/;

  function walk(node, path, depth, ctx, recipe) {
    if (!isPlain(node) || node.attrs === undefined) return walkGroup(node, path, depth, ctx, recipe);
    attrsIssues(node.attrs, path + '.attrs').forEach(function (e) { ctx.errors.push(e); });
    if (isPlain(node.attrs)) Object.keys(node.attrs).forEach(function (k) { ctx.stats.attrs = ctx.stats.attrs || {}; ctx.stats.attrs[k] = (ctx.stats.attrs[k] || 0) + 1; });
    var bare = {};
    Object.keys(node).forEach(function (k) { if (k !== 'attrs') bare[k] = node[k]; });
    return walkGroup(bare, path, depth, ctx, recipe);
  }
  function walkGroup(node, path, depth, ctx, recipe) {
    if (!isPlain(node) || node.group === undefined) return walkInner(node, path, depth, ctx, recipe);
    if (typeof node.group !== 'string' || !GROUP_RE.test(node.group)) {
      ctx.errors.push(error('group-name', path + '.group', 'group 要写成字母或下划线开头的名字（<=32）：' + JSON.stringify(node.group)));
      return walkInner(node, path, depth, ctx, recipe);
    }
    var stripped = {};
    Object.keys(node).forEach(function (k) { if (k !== 'group') stripped[k] = node[k]; });
    var r = walkInner(stripped, path, depth, ctx, recipe);
    var g = (ctx.stats.groups[node.group] || (ctx.stats.groups[node.group] = { triangles: 0, nodes: 0 }));
    g.triangles += Math.max(0, r.tri | 0);
    g.nodes++;
    return r;
  }

  function walkInner(node, path, depth, ctx, recipe) {
    var errors = ctx.errors, stats = ctx.stats;
    stats.nodes++;
    if (stats.nodes > ctx.nodeLimit) {
      if (!ctx.nodeLimitHit) {
        ctx.nodeLimitHit = true;
        errors.push(error('nodes-limit', path, '节点数超过上限 ' + ctx.nodeLimit + '（配方预算 budget.nodes / 硬上限 ' + HARD_LIMITS.nodes + '）'));
      }
      return { tri: 0, inst: 0 };
    }
    if (depth > ctx.depthLimit) {
      errors.push(error('depth-limit', path, '节点深度超过上限 ' + ctx.depthLimit + '（配方预算 budget.depth / 硬上限 ' + HARD_LIMITS.depth + '）'));
      return { tri: 0, inst: 0 };
    }
    stats.depth = Math.max(stats.depth, depth);
    if (!isPlain(node)) { errors.push(error('node-shape', path, '节点必须是普通对象')); return { tri: 0, inst: 0 }; }
    var type = str(node.type);
    if (!type) { errors.push(error('node-type', path + '.type', '节点必须有 `type`')); return { tri: 0, inst: 0 }; }


    if (type === 'effect') {
      var eAllowed = NODE_FIELDS.effect;
      Object.keys(node).forEach(function (k) {
        if (eAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'effect 节点不认字段 `' + k + '`；只允许 ' + eAllowed.join(' / ')));
      });
      checkEffectRef(node, path, ctx, 'effect', ['material', 'vertex']);
      if (node.child === undefined) { errors.push(error('node-child', path + '.child', 'effect 节点必须有 child（效果要挂在一个东西上）')); return { tri: 0, inst: 0 }; }
      var er = walk(node.child, path + '.child', depth + 1, ctx, recipe);
      return { tri: er.tri, inst: er.inst };
    }


    if (type === 'split') {
      var sAllowed = NODE_FIELDS.split;
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) { if (sAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'split 节点不认字段 `' + k + '`；只允许 ' + sAllowed.join(' / '))); });
      var lay = splitLayout(node);
      if (!lay.ok) { lay.errors.forEach(function (e) { errors.push(error(e.code, path + e.at, e.message)); }); return { tri: 0, inst: 0 }; }
      var stri = 0, sinst = 0;
      node.parts.forEach(function (p, i) {
        if (p.child === undefined) { errors.push(error('node-child', path + '.parts[' + i + '].child', '每一段要有 child（这一格放什么）')); return; }
        var cr = walk(p.child, path + '.parts[' + i + '].child', depth + 1, ctx, recipe);
        var n = lay.cells.filter(function (c) { return c.part === i; }).length;
        stri += cr.tri * n; sinst += cr.inst * n;
      });
      return { tri: stri, inst: sinst };
    }


    if (type === 'light') {
      var lAllowed = NODE_FIELDS.light;
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (lAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'light 节点不认字段 `' + k + '`；只允许 ' + lAllowed.join(' / ')));
      });
      var lt = node.light === undefined ? {} : node.light;
      if (!isPlain(lt)) errors.push(error('light-shape', path + '.light', '`light` 要是对象 {color?, intensity?, range?}'));
      else {
        Object.keys(lt).forEach(function (k) { if (['color', 'intensity', 'range'].indexOf(k) < 0) errors.push(error('light-field', path + '.light.' + k, '`light` 只认 color / intensity / range')); });
        if (lt.color !== undefined && !COLOR_RE.test(str(lt.color))) errors.push(error('light-color', path + '.light.color', '灯色要写成 #rrggbb'));
        if (lt.intensity !== undefined && !(isFiniteNum(lt.intensity) && lt.intensity >= 0 && lt.intensity <= RECIPE_LIGHT.maxIntensity)) errors.push(error('light-intensity', path + '.light.intensity', '强度要在 0–' + RECIPE_LIGHT.maxIntensity + '（夜里整体变亮靠光照预设的 lampScale，不靠把单盏写大）'));
        if (lt.range !== undefined && !(isFiniteNum(lt.range) && lt.range >= RECIPE_LIGHT.minRange && lt.range <= RECIPE_LIGHT.maxRange)) errors.push(error('light-range', path + '.light.range', '照亮范围要在 ' + RECIPE_LIGHT.minRange + '–' + RECIPE_LIGHT.maxRange + ' 米'));
      }
      stats.lights = (stats.lights || 0) + 1;
      if (stats.lights === RECIPE_LIGHT.perRecipe + 1) errors.push(error('light-count', path, '一份配方最多 ' + RECIPE_LIGHT.perRecipe + ' 处光源（多了运行时也只点亮离镜头最近的几处，其余靠自发光）'));
      if (node.child === undefined) { errors.push(error('node-child', path + '.child', 'light 节点必须有 child（光源挂在一个构件上，例如灯笼）')); return { tri: 0, inst: 0 }; }
      var lr = walk(node.child, path + '.child', depth + 1, ctx, recipe);
      return { tri: lr.tri, inst: lr.inst };
    }


    if (type === 'primitive') {
      var pAllowed = NODE_FIELDS.primitive;
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (pAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'primitive 节点不认字段 `' + k + '`；只允许 ' + pAllowed.join(' / ')));
      });
      checkPrimitiveRef(node, path, ctx);
      var pr = { tri: 0, inst: 0 };
      if (node.child === undefined) {
        errors.push(error('node-child', path + '.child', 'primitive 节点必须有 child（原语要挂在一个东西上，例如水车的立柱）'));
        return pr;
      }
      pr = walk(node.child, path + '.child', depth + 1, ctx, recipe);
      return pr;
    }


    if (type === 'particle' || type === 'anim') {
      var nAllowed = NODE_FIELDS[type];
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (nAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, type + ' 节点不认字段 `' + k + '`；只允许 ' + nAllowed.join(' / ')));
      });
      checkEffectRef(node, path, ctx, type, [type]);
      if (node.child === undefined) { errors.push(error('node-child', path + '.child', type + ' 节点必须有 child（发射器 / 动画要挂在一个东西上）')); return { tri: 0, inst: 0 }; }
      var nr = walk(node.child, path + '.child', depth + 1, ctx, recipe);
      return { tri: nr.tri, inst: nr.inst };
    }

    if (own(LEAF_SPECS, type)) {
      var spec = LEAF_SPECS[type];

      var allowed = NODE_FIELDS.leaf;
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (allowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, type + ' 节点不认字段 `' + k + '`；只允许 ' + allowed.join(' / ')));
      });
      checkTransform(node.transform, path + '.transform', errors);
      checkMaterial(node, recipe, path, stats, errors);
      var params = checkParameters(type, spec, node.parameters, path, errors);

      if (params.edge && EDGES[params.edge] && EDGES[params.edge].kind === RECIPE_TYPE.ROUNDED) {
        if (type === 'BoxGeometry' && legacyChamfer(EDGES[params.edge], root.DataEngineGeometryUtils)) {
          ctx.warnings.push({ code: 'legacy-box-chamfer', path: path + '.parameters.edge',
            message: '未加载外部圆角库，v1 的 chamfer 保留直边网格。需要实体圆角请改用 edge="round" 或 RoundedBoxGeometry。' });
        } else if (type === 'SweepGeometry') sweepPlan(params, errors, path + '.parameters');
        else if (type === 'LoftGeometry') loftPlan(params, errors, path + '.parameters');
        else if (type === 'LatheGeometry') roundedLoop(params, params.points, path + '.parameters', errors, false);
        else if (type !== 'BoxGeometry' && type !== 'RoundedBoxGeometry') errors.push(error('edge-kind', path + '.parameters.edge', type + ' 当前不支持 rounded 边'));
      }
      if (type === 'RoundedBoxGeometry') {
        var maxR = Math.min(params.width, params.height, params.depth) / 2;
        if (params.radius > maxR) errors.push(error('parameter-range', path + '.parameters.radius', '圆角半径不能超过最短边的一半（' + maxR + '）'));
      }
      if (spec.external === true) {

        var mh = normHash(params.hash), mlod = isInt(params.lod) ? params.lod : 0;
        var mpath = path + '.parameters.hash';
        var meshRec = { type: 'mesh', path: path, hash: mh, lod: mlod };
        if (!meshHashOk(mh)) {

          var already = false;
          for (var ei = 0; ei < errors.length; ei++) { if (errors[ei].path === mpath) { already = true; break; } }
          if (!already) errors.push(error('mesh-hash', mpath, uiText('ui.recipeMesh.hashRequired',
            'mesh 叶子必须写 `parameters.hash`（16–128 位十六进制，资产库里模型的内容哈希）')));
          meshRec.invalid = true;
        } else if (!ctx.assets) {
          meshRec.verified = false;
          stats.meshUnverified.push({ path: path, hash: mh });
        } else {
          var got = resolveAsset(ctx.assets, mh);
          if (!got.ok) {
            errors.push(error('mesh-asset-missing', mpath, uiText('ui.recipeMesh.missing',
              'mesh 叶子引用的模型在资产库里找不到（hash={hash}）—— 不渲染灰盒，也不把字节内联进配方；先把 GLB 导入资产库，或换一个真哈希。',
              { hash: mh }), { hash: mh, reason: got.code || 'not-found' }));
            meshRec.missing = true;
          } else if (!isModelKind(got.entry.kind)) {
            errors.push(error('mesh-asset-missing', mpath, uiText('ui.recipeMesh.notModel',
              '资产库里 hash={hash} 的那件不是模型（kind={kind}）—— mesh 叶子只引用资产库里的模型（kind:"model" 的 GLB）。',
              { hash: mh, kind: str(got.entry.kind) || 'unknown' }), { hash: mh, reason: 'not-model', kind: str(got.entry.kind) }));
            meshRec.missing = true;
          } else {
            var ai = assetInfo(got.entry);
            meshRec.verified = true;
            meshRec.name = ai.name; meshRec.author = ai.author; meshRec.license = ai.license;
            stats.meshSources.push({ path: path, hash: mh, lod: mlod, name: ai.name, author: ai.author, license: ai.license });
          }
        }
        stats.meshes.push(meshRec);
        stats.leaves++;

        return { tri: 0, inst: 1 };
      }
      var tri = spec.triangles(params);
      stats.leaves++;
      addTri(path, tri, ctx, errors);
      return { tri: tri, inst: 1 };
    }

    if (type === 'transform') {
      var tAllowed = NODE_FIELDS.transform;
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (tAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'transform 节点只认 transform / child / material / role'));
      });
      checkTransform(node.transform, path + '.transform', errors);
      if (node.material !== undefined) checkMaterial(node, recipe, path, stats, errors);
      if (node.child === undefined) { errors.push(error('node-child', path + '.child', 'transform 节点必须有 child')); return { tri: 0, inst: 0 }; }
      return walk(node.child, path + '.child', depth + 1, ctx, recipe);
    }

    if (type === 'merge') {
      if (!Array.isArray(node.children) || !node.children.length) { errors.push(error('node-children', path + '.children', 'merge 节点必须有非空 children 数组')); return { tri: 0, inst: 0 }; }
      if (node.children.length > MAX_CHILDREN) { errors.push(error('node-children', path + '.children', 'merge 的子节点最多 ' + MAX_CHILDREN + ' 个')); return { tri: 0, inst: 0 }; }
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (NODE_FIELDS.merge.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'merge 节点只认 children / role'));
      });
      var tri = 0, inst = 0;
      node.children.forEach(function (c, i) {
        var r = walk(c, path + '.children[' + i + ']', depth + 1, ctx, recipe);
        tri += r.tri; inst += r.inst;
      });
      return { tri: tri, inst: inst };
    }

    if (type === 'array' || type === 'scatter') {
      var arr = type === 'array' ? checkArrayNode(node, path, errors) : null;
      var allowed2 = NODE_FIELDS[type];
      if (node.role !== undefined) checkRole(node.role, path, errors);
      Object.keys(node).forEach(function (k) {
        if (allowed2.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, type + ' 节点不认字段 `' + k + '`'));
      });
      if (node.material !== undefined) checkMaterial(node, recipe, path, stats, errors);
      var count = 1;
      if (type === 'array') {
        if (!arr) return { tri: 0, inst: 0 };
        count = arr.count;
        stats.array += count;
        if (stats.array > HARD_LIMITS.array) {
          if (!ctx.arrayLimitHit) { ctx.arrayLimitHit = true; errors.push(error('array-limit', path, '阵列实例总数超过硬上限 ' + HARD_LIMITS.array)); }
        }
      } else {
        if (!isInt(node.count) || node.count < 1 || node.count > 4096) { errors.push(error('scatter-count', path + '.count', '散布数量必须是 1..4096 的整数')); return { tri: 0, inst: 0 }; }
        count = node.count;
        if (node.area !== undefined) {
          if (!Array.isArray(node.area) || node.area.length !== 2 || !isFiniteNum(node.area[0]) || !isFiniteNum(node.area[1]) || node.area[0] <= 0 || node.area[1] <= 0 || node.area[0] > 1000 || node.area[1] > 1000) {
            errors.push(error('scatter-area', path + '.area', '散布区域必须是 [x,z] 两个正数（<=1000）'));
          }
        }
        if (node.seed !== undefined && (!isInt(node.seed) || node.seed < 0 || node.seed > 2147483647)) {
          errors.push(error('scatter-seed', path + '.seed', '散布种子必须是 0..2147483647 的整数'));
        }
        if (node.rotation !== undefined && typeof node.rotation !== 'boolean') errors.push(error('scatter-rotation', path + '.rotation', 'rotation 必须是 true/false'));
        if (node.scale !== undefined) {
          if (!Array.isArray(node.scale) || node.scale.length !== 2 || !isFiniteNum(node.scale[0]) || !isFiniteNum(node.scale[1]) || node.scale[0] <= 0 || node.scale[1] < node.scale[0]) {
            errors.push(error('scatter-scale', path + '.scale', 'scale 必须是 [min,max] 两个正数且 max >= min'));
          }
        }
        stats.scatter += count;
        if (stats.scatter > HARD_LIMITS.scatter) {
          if (!ctx.scatterLimitHit) { ctx.scatterLimitHit = true; errors.push(error('scatter-limit', path, '散布实例总数超过硬上限 ' + HARD_LIMITS.scatter)); }
        }
      }
      if (node.child === undefined) { errors.push(error('node-child', path + '.child', type + ' 节点必须有 child')); return { tri: 0, inst: 0 }; }
      var cr = walk(node.child, path + '.child', depth + 1, ctx, recipe);
      var totalTri = cr.tri * count;
      addTri(path, totalTri - cr.tri, ctx, errors);
      return { tri: totalTri, inst: cr.inst * count };
    }

    if (type === 'extrudeLinear') {
      var eAllowed = NODE_FIELDS.extrudeLinear;
      Object.keys(node).forEach(function (k) { if (eAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'extrudeLinear 节点不认字段 `' + k + '`')); });
      checkTransform(node.transform, path + '.transform', errors);
      checkMaterial(node, recipe, path, stats, errors);
      var prof = checkProfile(node.profile, path + '.profile', errors);
      var depthV = node.depth === undefined ? 1 : node.depth;
      if (!isFiniteNum(depthV) || depthV <= 0 || depthV > 1000) errors.push(error('extrude-depth', path + '.depth', '挤出深度必须是 0..1000 的正数'));
      var stepsV = node.steps === undefined ? 1 : node.steps;
      if (!isInt(stepsV) || stepsV < 1 || stepsV > 32) errors.push(error('extrude-steps', path + '.steps', 'steps 必须是 1..32 的整数'));
      if (node.bevel !== undefined && typeof node.bevel !== 'boolean') errors.push(error('extrude-bevel', path + '.bevel', 'bevel 必须是 true/false'));
      var etri = Math.max(4, (prof ? prof.length : 4) * 2 * (isInt(stepsV) ? stepsV : 1) + (prof ? prof.length : 4) * 2);
      var ecp = checkNodeEdge(node, path, errors);
      if (ecp && prof && isFiniteNum(depthV)) etri = chipMeshTriCap(etri, chipFeatureLenExtrude([prof], depthV), ecp.depth);
      stats.leaves++;
      addTri(path, etri, ctx, errors);
      return { tri: etri, inst: 1 };
    }

    if (type === 'extrudeRotate' || type === 'lathe') {
      var lAllowed = NODE_FIELDS.lathe;
      Object.keys(node).forEach(function (k) { if (lAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, type + ' 节点不认字段 `' + k + '`')); });
      checkTransform(node.transform, path + '.transform', errors);
      checkMaterial(node, recipe, path, stats, errors);
      var lprof = checkProfile(node.profile !== undefined ? node.profile : node.points, path + (node.profile !== undefined ? '.profile' : '.points'), errors);
      var segs = node.segments === undefined ? 12 : node.segments;
      if (!isInt(segs) || segs < 3 || segs > 128) errors.push(error('lathe-segments', path + '.segments', 'segments 必须是 3..128 的整数'));
      if (node.phiStart !== undefined && !isFiniteNum(node.phiStart)) errors.push(error('lathe-phi', path + '.phiStart', 'phiStart 必须是数字'));
      if (node.phiLength !== undefined && (!isFiniteNum(node.phiLength) || node.phiLength <= 0)) errors.push(error('lathe-phi', path + '.phiLength', 'phiLength 必须是正数'));
      var ltri = 2 * (isInt(segs) ? segs : 12) * Math.max(1, (lprof ? lprof.length : 4) - 1);
      var lcp = checkNodeEdge(node, path, errors);
      if (lcp && lprof) ltri = chipMeshTriCap(ltri, chipFeatureLenLathe(lprof, isFiniteNum(node.phiLength) ? node.phiLength : PI2), lcp.depth);
      stats.leaves++;
      addTri(path, ltri, ctx, errors);
      return { tri: ltri, inst: 1 };
    }

    if (type === 'noise') {
      var nAllowed = NODE_FIELDS.noise;
      Object.keys(node).forEach(function (k) { if (nAllowed.indexOf(k) < 0) errors.push(error('unknown-field', path + '.' + k, 'noise 节点不认字段 `' + k + '`')); });
      var amp = node.amplitude === undefined ? 0.08 : node.amplitude;
      var freq = node.frequency === undefined ? 1.5 : node.frequency;
      if (!isFiniteNum(amp) || amp < 0 || amp > 10) errors.push(error('noise-amplitude', path + '.amplitude', 'amplitude 必须是 0..10 的数字'));
      if (!isFiniteNum(freq) || freq <= 0 || freq > 100) errors.push(error('noise-frequency', path + '.frequency', 'frequency 必须是 0..100 的正数'));
      if (node.octaves !== undefined && (!isInt(node.octaves) || node.octaves < 1 || node.octaves > 8)) errors.push(error('noise-octaves', path + '.octaves', 'octaves 必须是 1..8 的整数'));
      if (node.seed !== undefined && (!isInt(node.seed) || node.seed < 0 || node.seed > 2147483647)) errors.push(error('noise-seed', path + '.seed', 'noise 种子必须是 0..2147483647 的整数'));
      if (node.material !== undefined) checkMaterial(node, recipe, path, stats, errors);
      if (node.child === undefined) { errors.push(error('node-child', path + '.child', 'noise 节点必须有 child')); return { tri: 0, inst: 0 }; }

      return walk(node.child, path + '.child', depth + 1, ctx, recipe);
    }

    if (own(RESERVED_OPS, type)) {
      stats.unavailable.push({ type: type, path: path, need: 'geometry-extension' });
      var rAllowed = RESERVED_COMMON_FIELDS.concat(RESERVED_FIELDS[type] || []);
      Object.keys(node).forEach(function (k) {
        if (rAllowed.indexOf(k) < 0) {
          errors.push(error('unknown-field', path + '.' + k, type + ' 节点不认字段 `' + k + '`'));
        }
      });
      return { tri: 0, inst: 0 };
    }

    errors.push(error('unknown-node-type', path + '.type', '未知节点类型 `' + type + '`；2a 可用：' + Object.keys(LEAF_SPECS).concat(OP_TYPES, Object.keys(RESERVED_OPS), ['effect', 'particle', 'anim', 'primitive', 'light', 'split', 'macro']).join(' / ')));
    return { tri: 0, inst: 0 };
  }


  function checkNodeEdge(node, path, errors) {
    if (node.edge === undefined) {
      if (node.edgeSize !== undefined || node.edgeDensity !== undefined || node.edgeSeed !== undefined) errors.push(error('edge-unknown', path + '.edge', '写了 edgeSize / edgeDensity / edgeSeed 却没写 edge（要哪一种边）'));
      return null;
    }
    var ep = EDGES[str(node.edge)];
    if (!ep) { errors.push(error('edge-unknown', path + '.edge', '不认识的边「' + str(node.edge) + '」；已登记：' + edgeProfileIds().join(' / '))); return null; }
    if (ep.kind === RECIPE_TYPE.ROUNDED) { errors.push(error('edge-kind', path + '.edge', '此运算节点暂不支持 rounded 边；请用 SweepGeometry / LoftGeometry / LatheGeometry')); return null; }
    if (node.edgeSize !== undefined && !(isFiniteNum(node.edgeSize) && node.edgeSize >= 0 && node.edgeSize <= 0.25)) errors.push(error('parameter-range', path + '.edgeSize', 'edgeSize 是磕口最大深度（米），0..0.25'));
    if (node.edgeDensity !== undefined && !(isFiniteNum(node.edgeDensity) && node.edgeDensity >= -1 && node.edgeDensity <= 1)) errors.push(error('parameter-range', path + '.edgeDensity', 'edgeDensity 是 -1（用登记项默认）或 0..1'));
    if (node.edgeSeed !== undefined && !(isInt(node.edgeSeed) && node.edgeSeed >= 0 && node.edgeSeed <= 65535)) errors.push(error('parameter-range', path + '.edgeSeed', 'edgeSeed 是 0..65535 的整数'));
    return chipParamsOf(node);
  }
  function checkProfile(profile, path, errors) {
    if (!Array.isArray(profile) || profile.length < 2 || profile.length > MAX_POINTS) {
      errors.push(error('profile', path, 'profile 必须是 2..' + MAX_POINTS + ' 个 [x,y] 点'));
      return null;
    }
    var out = [];
    for (var i = 0; i < profile.length; i++) {
      var p = profile[i];
      if (!Array.isArray(p) || p.length !== 2 || !isFiniteNum(p[0]) || !isFiniteNum(p[1])) {
        errors.push(error('profile', path + '[' + i + ']', '每个轮廓点必须是 [x,y] 两个数字'));
        return null;
      }
      out.push([p[0], p[1]]);
    }
    return out;
  }

  function addTri(path, tri, ctx, errors) {
    ctx.stats.estimatedTriangles += tri;
    if (ctx.stats.estimatedTriangles > ctx.triLimit) {
      if (!ctx.triLimitHit) {
        ctx.triLimitHit = true;
        errors.push(error('triangles-limit', path, '预估三角面超过上限 ' + ctx.triLimit + '（配方预算 budget.triangles / 硬上限 ' + HARD_LIMITS.triangles + '）'));
      }
    }
  }

  function validate(recipe, options) {
    var o = isObj(options) ? options : {};
    var out = { ok: true, errors: [], warnings: [], stats: null };
    var errors = out.errors;
    var stats = { nodes: 0, depth: 0, array: 0, scatter: 0, estimatedTriangles: 0, triangles: 0, leaves: 0,

      groups: {},
      materials: [], unavailable: [],
       effects: [],
       particles: [], animations: [],
       primitives: [],
       meshes: [], meshSources: [], meshUnverified: [],
       textures: [], textureUnverified: [], texturePixels: 0 };
    if (!validateTop(recipe, errors, stats)) {
      out.ok = false;
      out.stats = stats;
      return out;
    }
    checkForbidden(recipe, 'recipe', errors);
    if (recipe.root !== undefined) {
      var mx = expandMacros(recipe);
      if (!mx.ok) { mx.errors.forEach(function (e) { errors.push(e); }); out.ok = false; out.stats = stats; return out; }
      if (mx.expanded) { recipe = mx.recipe; stats.macros = mx.expanded; }
    }
    if (recipe.root === undefined) {
      errors.push(error('root-missing', 'root', '配方必须有 `root` 节点'));
      out.ok = false; out.stats = stats; return out;
    }
    var ctx = {
      errors: errors, stats: stats,

      warnings: out.warnings,
      tier: isObj(o) && typeof o.tier === 'string' ? o.tier : 'high',

      assets: o.assets || null,

      textureFallback: o.textureFallback === true,
      nodeLimit: limitOf(recipe.budget, 'nodes'),
      depthLimit: limitOf(recipe.budget, 'depth'),

      triLimit: limitOf(recipe.budget, 'triangles'),
      nodeLimitHit: false, triLimitHit: false, arrayLimitHit: false, scatterLimitHit: false,
    };
    validateTextures(recipe, ctx);
    var rootResult = walk(recipe.root, 'root', 0, ctx, recipe);
    if (recipe.lods !== undefined) lodsIssues(recipe.lods, stats.groups).forEach(function (e) { errors.push(e); });
    if (recipe.stand !== undefined) standIssues(recipe.stand).forEach(function (e) { errors.push(e); });
    stats.triangles = rootResult.tri;
    stats.instances = rootResult.inst;
    if (!isFinite(stats.triangles)) stats.triangles = 0;
    out.stats = stats;
    out.ok = errors.length === 0;
    if (!out.ok) return out;
    if (stats.unavailable.length) out.warnings.push({ code: 'op-unavailable', message: stats.unavailable.length + ' recipe nodes require a registered geometry extension.', paths: stats.unavailable.map(function (u) { return u.path; }) });
    if (stats.meshUnverified.length) out.warnings.push({
      code: 'mesh-asset-unverified',
      message: uiText('ui.recipeMesh.unverified',
        '配方里有 {n} 个 mesh 叶子这次没核资产库（校验没带资产库）：只校了哈希格式；生成时仍会按资产库解析，缺件如实报 mesh-asset-missing，不画灰盒。',
        { n: stats.meshUnverified.length }),
      paths: stats.meshUnverified.map(function (u) { return u.path; }),
    });
    if (stats.textureUnverified.length) out.warnings.push({
      code: 'texture-asset-unverified',
      message: '配方里有 ' + stats.textureUnverified.length + ' 张资产贴图这次没核资产库（校验没带资产库）：只校了哈希格式；构建时找不到那张图会回退纯色并如实写原因。',
      paths: stats.textureUnverified.map(function (u) { return u.path; }),
    });
    if (typeof o.expectedGenerator === 'string' && recipe.generator !== o.expectedGenerator) {
      out.warnings.push({ code: 'generator-differs', message: '配方生成器版本与本机生成器不同：' + recipe.generator + '（本机 ' + o.expectedGenerator + '）' });
    }
    return out;
  }

  function unavailable(type, path) {
    return {
      ok: false, code: 'op-unavailable',
      errors: [error('op-unavailable', path || 'root', 'Node `' + type + '` is registered but its geometry extension is unavailable: ' + RESERVED_REASON, { op: type, need: 'geometry-extension' })],
    };
  }


  function leafDefaults(type, given) {
    var spec = LEAF_SPECS[type];
    if (!spec) return {};
    var out = {};
    Object.keys(spec.params).forEach(function (k) { out[k] = clone(spec.params[k].def); });
    if (isPlain(given)) Object.keys(given).forEach(function (k) { if (own(out, k)) out[k] = clone(given[k]); });
    return out;
  }

  async function cacheKey(recipe) {
    var v = validate(recipe);
    if (!v.ok) return { ok: false, code: 'invalid-recipe', errors: v.errors };
    var c = root && root.crypto;
    if (!c || !c.subtle || typeof c.subtle.digest !== 'function') {
      return { ok: false, code: 'digest-unavailable', error: '这台环境没有 WebCrypto SHA-256，无法计算缓存键（不拿别的哈希冒充）' };
    }
    var bytes;
    try { bytes = new TextEncoder().encode(hashInput(recipe)); }
    catch (e) { return { ok: false, code: 'digest-unavailable', error: 'UTF-8 编码失败：' + String((e && e.message) || e) }; }
    try {
      var digest = await c.subtle.digest('SHA-256', bytes);
      var view = new Uint8Array(digest), hex = '';
      for (var i = 0; i < view.length; i++) hex += ('0' + view[i].toString(16)).slice(-2);
      return { ok: true, key: hex, generator: generatorOf(recipe), canonical: canonical(recipe) };
    } catch (e) {
      return { ok: false, code: 'digest-failed', error: String((e && e.message) || e) };
    }
  }


  function meshRefs(recipe) {
    var out = [];
    function visit(node, path, depth) {
      if (!isPlain(node) || depth > 64) return;
      var t = str(node.type);
      if (t === 'mesh') {
        var p = isPlain(node.parameters) ? node.parameters : {};
        out.push({ path: path, hash: str(p.hash), lod: isInt(p.lod) ? p.lod : 0 });
        return;
      }
      if (node.child !== undefined) visit(node.child, path + '.child', depth + 1);
      if (Array.isArray(node.children)) node.children.forEach(function (c, i) { visit(c, path + '.children[' + i + ']', depth + 1); });
    }
    visit(recipe && recipe.root, 'root', 0);
    return out;
  }
  function attribution(recipe, options) {
    var o = isObj(options) ? options : {};
    var refs = meshRefs(recipe), sources = [], errors = [];
    var memo = Object.create(null), byKey = Object.create(null);
    refs.forEach(function (ref) {
      var mpath = ref.path + '.parameters.hash';
      if (!meshHashOk(ref.hash)) {
        errors.push(error('mesh-hash', mpath, uiText('ui.recipeMesh.hash', '`hash` 必须是 16–128 位十六进制（收到 {got}）', { got: JSON.stringify(ref.hash) })));
        return;
      }
      if (!(ref.hash in memo)) memo[ref.hash] = resolveAsset(o.assets || null, ref.hash);
      var got = memo[ref.hash];
      if (!got.ok) {
        errors.push(error('mesh-asset-missing', mpath, uiText('ui.recipeMesh.missing',
          'mesh 叶子引用的模型在资产库里找不到（hash={hash}）—— 不渲染灰盒，也不把字节内联进配方；先把 GLB 导入资产库，或换一个真哈希。',
          { hash: ref.hash }), { hash: ref.hash, reason: got.code || 'not-found' }));
        return;
      }
      if (!isModelKind(got.entry.kind)) {
        errors.push(error('mesh-asset-missing', mpath, uiText('ui.recipeMesh.notModel',
          '资产库里 hash={hash} 的那件不是模型（kind={kind}）—— mesh 叶子只引用资产库里的模型（kind:"model" 的 GLB）。',
          { hash: ref.hash, kind: str(got.entry.kind) || 'unknown' }), { hash: ref.hash, reason: 'not-model', kind: str(got.entry.kind) }));
        return;
      }
      var ai = assetInfo(got.entry);
      var key = ref.hash + '#' + ref.lod;
      if (byKey[key]) { byKey[key].paths.push(ref.path); return; }
      var row = { hash: ref.hash, lod: ref.lod, paths: [ref.path], name: ai.name, author: ai.author, license: ai.license };
      byKey[key] = row;
      sources.push(row);
    });
    return { ok: errors.length === 0, sources: sources, errors: errors };
  }


  function guideCfg() {
    return { l0Max: 0, l1Max: 0, searchMax: 0, searchMinHits: Infinity };
  }
  function paramLine(spec) {
    return Object.keys(spec || {}).map(function (k) {
      var s = spec[k] || {};
      var r = s.kind === RECIPE_TYPE.NUMBER ? (s.int ? '整数' : '数') + (s.min !== undefined ? ' ' + s.min + '..' + s.max : '') : (s.kind === RECIPE_TYPE.PATH ? '路径' : (s.kind === RECIPE_TYPE.POINTS ? '二维点' : (s.kind === RECIPE_TYPE.POINTS3 ? '三维点' : (s.kind === RECIPE_TYPE.LOOPS ? '多圈二维点' : (s.kind === RECIPE_TYPE.STRING ? '字串' : s.kind)))));
      return k + '(' + r + ')';
    }).join(' ');
  }
  function liveLeafIds() { return Object.keys(LEAF_SPECS).sort(); }
  var CURVE_IDS = { SweepGeometry: 1, LoftGeometry: 1 };
  var GEOMETRY_GUIDE = [];
  function guideFamily(id) { for (var i = 0; i < GEOMETRY_GUIDE.length; i++) if (GEOMETRY_GUIDE[i].id === str(id)) return GEOMETRY_GUIDE[i]; return null; }
  var GUIDE_SECTIONS = ['how', 'spec', 'why', 'example'];
  var GUIDE_SECTION_LABEL = { how: '怎么用', spec: '规格', why: '为什么这样设计', example: '最小例子' };
  function sectionText(f, s) { var v = f[s]; if (typeof v === 'function') { try { v = v(); } catch (e) { v = ''; } } return str(v); }

  function geometryCatalog() {
    var max = guideCfg().l0Max;
    var head = 'Geometry guidance by family and optional section';
    var lines = GEOMETRY_GUIDE.map(function (f) { return '· ' + f.id + '：' + f.can; });
    var out = head + '\n' + lines.join('\n');
    while (out.length > max && lines.length > 1) { lines.pop(); out = head + '\n' + lines.join('\n'); }
    return out.length > max ? '' : out;
  }

  function geometryGuide(family, section) {
    var max = guideCfg().l1Max, f = guideFamily(family);
    if (!f) return { ok: false, why: '没有这一族：' + JSON.stringify(family) + '；可取 ' + GEOMETRY_GUIDE.map(function (x) { return x.id; }).join(' / '), families: GEOMETRY_GUIDE.map(function (x) { return { id: x.id, title: x.title, can: x.can }; }) };
    var secs = section ? [str(section)] : GUIDE_SECTIONS.slice();
    if (secs.some(function (s) { return GUIDE_SECTIONS.indexOf(s) < 0; })) return { ok: false, why: '小节只认 ' + GUIDE_SECTIONS.join(' / ') };
    var out = { ok: true, family: f.id, title: f.title, registrars: f.registrars.slice() };
    secs.forEach(function (s) { var t = sectionText(f, s); if (t) out[s] = t; });
    var size = JSON.stringify(out).length;
    if (size > max) {
      return { ok: true, family: f.id, title: f.title, partial: true, why: '整族 ' + size + ' 字超过单次上限 ' + max + '，请按小节取',
        sections: GUIDE_SECTIONS.map(function (s) { return { section: s, label: GUIDE_SECTION_LABEL[s], chars: sectionText(f, s).length }; }).filter(function (r) { return r.chars; }) };
    }
    return out;
  }

  function bigrams(s) { var t = str(s).toLowerCase().replace(/\s+/g, ''), m = {}; for (var i = 0; i + 1 < t.length; i++) m[t.slice(i, i + 2)] = 1; return m; }
  function geometryGuideSearch(question, opts) {
    var c = guideCfg(), o = isObj(opts) ? opts : {}, q = bigrams(question), qn = Object.keys(q).length, order = { how: 0, example: 1, spec: 2, why: 3 };
    if (!qn) return { ok: true, hits: [], chars: 0 };
    var rows = [];
    GEOMETRY_GUIDE.forEach(function (f) {
      GUIDE_SECTIONS.forEach(function (s) {
        var t = sectionText(f, s); if (!t) return;
        var b = bigrams(f.title + f.can + (f.words || []).join(' ') + t), hit = 0; Object.keys(q).forEach(function (k) { if (b[k]) hit++; });
        rows.push({ family: f.id, section: s, score: hit, text: t });
      });
    });
    rows.sort(function (a, b) { return b.score - a.score || order[a.section] - order[b.section]; });
    var max = o.max || c.searchMax, minScore = o.minHits || c.searchMinHits, out = [], used = 0;
    for (var i = 0; i < rows.length && out.length < 2; i++) {
      if (rows[i].score < minScore) break;
      if (used + rows[i].text.length > max) continue;
      used += rows[i].text.length; out.push({ family: rows[i].family, section: rows[i].section, score: rows[i].score, text: rows[i].text });
    }
    return { ok: true, hits: out, chars: used };
  }

  function geometryRelevant(text) { var t = str(text).toLowerCase(); if (!t) return false; return GEOMETRY_GUIDE.some(function (f) { return (f.words || []).some(function (w) { return t.indexOf(w.toLowerCase()) >= 0; }); }); }
  function geometryGuideFamilies() { return GEOMETRY_GUIDE.map(function (f) { return { id: f.id, title: f.title, can: f.can, registrars: f.registrars.slice() }; }); }


  return {
    FORMAT: FORMAT, RECIPE_VERSION: RECIPE_VERSION,
    GENERATOR_ID: GENERATOR_ID, GENERATOR_VERSION: GENERATOR_VERSION, GENERATOR: GENERATOR,
    ROLE_VALUES: ROLE_VALUES.slice(), roleBehavior: roleBehavior,
    registerAttribute: registerAttribute, unregisterAttribute: unregisterAttribute, attributeIds: attributeIds, attributeOf: attributeOf,
    attrNorm: attrNorm, attrsIssues: attrsIssues, mergeAttrs: mergeAttrs, ATTR_LIMITS: ATTR_LIMITS,
    lodsIssues: lodsIssues, RECIPE_LOD_MAX: RECIPE_LOD_MAX,
    HARD_LIMITS: clone(HARD_LIMITS),

    get LEAF_TYPES() { return Object.keys(LEAF_SPECS); },
    get OP_TYPES() { return OP_TYPES.slice(); },

    geometryCatalog: geometryCatalog, geometryGuide: geometryGuide, geometryGuideSearch: geometryGuideSearch, geometryGuideFamilies: geometryGuideFamilies, geometryRelevant: geometryRelevant, GUIDE_SECTIONS: GUIDE_SECTIONS.slice(),
    RESERVED_OPS: Object.keys(RESERVED_OPS),

    grammarSpec: function () {
      var leaves = {};
      Object.keys(LEAF_SPECS).forEach(function (type) { leaves[type] = Object.keys(LEAF_SPECS[type].params || {}); });
      return {
        top: ALL_TOP_KEYS.slice(), budget: BUDGET_KEYS.concat(BUDGET_OPTIONAL),
        leaves: leaves, ops: OP_TYPES.slice(), reserved: clone(RESERVED_OPS),
        reservedFields: clone(RESERVED_FIELDS), commonFields: RESERVED_COMMON_FIELDS.slice(),
        transformFields: TRANSFORM_KEYS.slice(),
        fields: clone(NODE_FIELDS), macros: ['$param', '$expr', '$pick', '$when', '$range', '$each', '$fold', '$hash', '$chunk', '$pathFrames', '$op'],
        dynamicTypes: Object.keys(NODE_FIELDS).filter(function (key) {
          return ['leaf', 'effectRef', 'primitiveRef', 'reservedCommon'].indexOf(key) < 0
            && !own(LEAF_SPECS, key) && OP_TYPES.indexOf(key) < 0 && !own(RESERVED_OPS, key);
        })
      };
    },
    TOP_KEYS: TOP_KEYS.slice(), ALL_TOP_KEYS: ALL_TOP_KEYS.slice(), standOf: standOf,
    RATIONALE_MAX: RATIONALE_MAX,
    validate: validate,
    expandMacros: expandMacros, registerMacro: registerMacro, unregisterMacro: unregisterMacro, macroIds: macroIds, MACRO_LIMITS: clone(MACRO_LIMITS),

    substituteParams: function (tree, params) {
      var errs = [];
      var out = substitute(tree, params || {}, errs, 'ops');
      return { ok: errs.length === 0, node: out, errors: errs };
    },

    registerOperator: registerOperator, unregisterOperator: unregisterOperator, listOperators: listOperators,
    canonical: canonical,
    canonicalForHash: canonicalForHash,
    hashInput: hashInput,
    cacheKey: cacheKey, textureCost: textureCost, sceneTextureCost: sceneTextureCost, splitByTokens: splitByTokens,
    unavailable: unavailable,
    leafDefaults: leafDefaults,

    registerPrimitive: registerPrimitive, unregisterPrimitive: unregisterPrimitive, meshTopology: meshTopology, orientGeometry: orientGeometry,
    primitiveIds: primitiveIds, primitiveOf: primitiveOf,
    stableStringify: stableStringify,

    MESH_HASH_SOURCE: MESH_HASH_RE.source, MESH_LOD_MAX: MESH_LOD_MAX,
    meshRefs: meshRefs, attribution: attribution,

    TEXTURE_KEYS: TEXTURE_KEYS.slice(), TEXTURE_SIZES: TEXTURE_SIZES.slice(), TEXTURE_LIMITS: clone(TEXTURE_LIMITS),
    registerTextureChannel: registerTextureChannel, unregisterTextureChannel: unregisterTextureChannel,
    textureChannelIds: textureChannelIds, textureChannel: textureChannel,
    normPath: normPath, flattenPath: flattenPath, pathFrames: pathFrames, framesAlong: framesAlong, catenaryA: catenaryA,
    registerEdgeProfile: registerEdgeProfile, unregisterEdgeProfile: unregisterEdgeProfile,
    edgeProfileIds: edgeProfileIds, edgeProfile: edgeProfile,
    chipMesh: chipMesh, meshRefine: meshRefine, creaseNormals: creaseNormals, CREASE_DEG: CREASE_DEG, chipParamsOf: chipParamsOf, chipMeshTriCap: chipMeshTriCap, chipFeatureLenExtrude: chipFeatureLenExtrude, chipFeatureLenLathe: chipFeatureLenLathe, CHIP_MESH: CHIP_MESH,
    registerTexture: registerTexture, unregisterTexture: unregisterTexture, textureCacheKey: textureCacheKey, textureRuntimeDeps: function () { return TEX_RUNTIME_DEPS.slice(); }, textureRuntimeFingerprint: textureRuntimeFingerprint, textureWorkerEntry: textureWorkerEntry,

    registerMaterialBase: registerMaterialBase, unregisterMaterialBase: unregisterMaterialBase, materialBase: materialBase, materialBaseIds: materialBaseIds, materialMicro: materialMicro,
    registerMaterialFinish: registerMaterialFinish, unregisterMaterialFinish: unregisterMaterialFinish, materialFinish: materialFinish, materialFinishIds: materialFinishIds,
    registerLayeredTexture: registerLayeredTexture, textureLayers: textureLayers, AGING_PARAMS: clone(AGING_PARAMS), agingAge: agingAge, agingYears: agingYears,
    setTextureStandard: setTextureStandard, textureStandard: textureStandard,
    textureGet: textureGet, textureIds: textureIds, textureList: textureList,
    textureRefs: textureRefs, generateTexture: generateTexture, textureContractLines: textureContractLines,

    texChannelOn: texChannelOn, texChannelStrength: texChannelStrength, texNormalFromHeight: texNormalFromHeight, texRoughnessData: texRoughnessData,
    RECIPE_LIGHT: RECIPE_LIGHT, splitLayout: splitLayout, SPLIT_LIMITS: SPLIT_LIMITS,
    isImageEntry: isImageEntry,
  };
});







}
