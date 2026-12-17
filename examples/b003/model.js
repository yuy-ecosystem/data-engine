import { scope } from '../../src/vendor/browser-scope.js';
import { createEngine } from '../../src/browser.js';

const owner = 'b003-example';
const engine = createEngine();
let ready = false;

function check(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors || result.error || result));
  return result;
}

function prepare() {
  if (ready) return;
  // 第八轮的 2 毫米切角只用于本例的缺省盒体。复用内核的切角实现。
  const box = scope.DataEngineRecipeKernel.primitiveOf('BoxGeometry');
  check(engine.registerPrimitive({
    id: 'ShopBoxGeometry', params: box.params, triangles: () => 44,
    build: context => box.build({ ...context, p: { ...context.p, edge: undefined, edgeSize: 0.002 } }),
  }, owner));
  registerTextures(engine);
  ready = true;
}

function place(item, variant) {
  const { id, rotation, position, attrs } = item;
  const args = {};
  for (const [key, param] of Object.entries(parts[id].params)) {
    if (param.def !== undefined) args[key] = param.def;
  }
  Object.assign(args, item.args);
  if (variant && id === 'G02') Object.assign(args, { style: 'straight', cols: 5 });
  let node = check(scope.DataEngineRecipeKernel.substituteParams(parts[id].ops, args)).node;
  function bevel(box) {
    if (!box || typeof box !== 'object') return;
    if (box.type === 'BoxGeometry' && !box.parameters?.edge) box.type = 'ShopBoxGeometry';
    for (const child of Object.values(box)) bevel(child);
  }
  bevel(node);
  if (rotation) node = { type: 'transform', transform: { rotation }, child: node };
  if (position) node = { type: 'transform', transform: { position }, child: node };
  if (attrs) node.attrs = attrs;
  return node;
}

function buildGroup(THREE, piece, variant) {
  const { key, seed, budget, tokens, items } = piece;
  const recipe = {
    format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
    seed, budget, materials: Object.fromEntries(tokens.map(id => [id, palette[id]])),
    root: { type: 'merge', children: items.map(item => place(item, variant)) },
  };
  const result = check(engine.buildRecipe(recipe));
  if (result.textureErrors.length) throw new Error(key + JSON.stringify(result.textureErrors));
  const group = new THREE.Group();
  group.name = key;
  for (const { geometry, material, token } of result.meshes) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = token;
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export async function buildB003(THREE, options = {}) {
  prepare();
  const root = new THREE.Group();
  root.name = 'B003';
  for (const piece of assembly) root.add(buildGroup(THREE, piece, options.variant === true));
  return { root };
}

// 独立调用保留装配里的做工参数，去掉世界位置和朝向。
const choices = {
  G02: ['w', 'h', 'style', 'cols', 'rows', 'lap', 'miter'],
  G52: ['arms', 'armLen', 'armHgt', 'colW', 'seatDepth', 'd'],
  G58: ['len', 'h', 'd', 'shelves', 'bayW', 'sag', 'tenon', 'pegN'],
  G101: ['d', 'h', 'seal', 'chip', 'seg', 'th'],
  G105: ['rodL', 'panD', 'weightD', 'scale'],
};

export async function buildB003Part(THREE, id, overrides = {}) {
  if (!Object.hasOwn(choices, id)) throw new RangeError('未知选件 ' + id);
  const source = assembly.find(piece => piece.items.some(item => item.id === id));
  const args = { ...source.items.find(item => item.id === id).args };
  for (const [key, value] of Object.entries(overrides)) {
    if (!choices[id].includes(key)) throw new RangeError(id + ' 未开放参数 ' + key);
    const rule = parts[id].params[key];
    if (rule.enum ? !rule.enum.includes(value)
      : !Number.isFinite(value) || value < rule.min || value > rule.max ||
        (rule.type === 'integer' && !Number.isInteger(value))) {
      throw new RangeError(id + ' 参数超出范围 ' + key);
    }
    args[key] = value;
  }
  prepare();
  const piece = { ...source, key: id, items: [{ id, args }] };
  return { root: buildGroup(THREE, piece, false), args };
}

// 装配保留构件局部坐标、旋转和实际入参，单位为米和弧度。
const assembly = [
  {
    "key": "base",
    "seed": 3001,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["stone-qing","mortar-lime"],
    "items": [{"id":"G04","args":{"span":9.5,"deck":9.799999999999999,"baseH":0.15,"courseH":0.15,"cap":0,"style":"ashlar"},"attrs":{"damp":1,"moss":0.3,"dust":0.3},"position":[0,-0.15,0.1]}]
  },
  {
    "key": "walls-gable-w",
    "seed": 3002,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["brick-grey","plaster-inner","plaster-wall","stone-qing","plaster","plaster-stain"],
    "items": [
      {
        "id": "G49",
        "args": {
          "wallLen": 6.920000000000001,
          "wallH": 6,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "patchN": 3,
          "patchY0": 0.21,
          "patchY1": 1.17,
          "patchHMin": 0.25,
          "patchHMax": 0.43,
          "peelSeed": 16,
          "plasterMaterial": "plaster-wall",
          "innerMaterial": "plaster-inner",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [-4.73,0,1.2599999999999998],
        "rotation": [0,-1.5707963267948966,0]
      },
      {"id":"G29","args":{"w":7,"rise":1.75,"d":0.38000000000000006},"attrs":{"damp":1,"wear":0.6},"position":[-4.56,6,1.2999999999999998],"rotation":[0,1.5707963267948966,0]}
    ]
  },
  {
    "key": "walls-gable-e",
    "seed": 3003,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["brick-grey","plaster-inner","plaster-wall","stone-qing","plaster","plaster-stain"],
    "items": [
      {
        "id": "G49",
        "args": {
          "wallLen": 6.920000000000001,
          "wallH": 6,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "patchN": 3,
          "patchY0": 0.43,
          "patchY1": 1.61,
          "patchHMin": 0.25,
          "patchHMax": 0.59,
          "peelSeed": 16,
          "plasterMaterial": "plaster-wall",
          "innerMaterial": "plaster-inner",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [4.73,0,1.2599999999999998],
        "rotation": [0,1.5707963267948966,0]
      },
      {"id":"G29","args":{"w":7,"rise":1.75,"d":0.38000000000000006},"attrs":{"damp":1,"wear":0.6},"position":[4.56,6,1.2999999999999998],"rotation":[0,1.5707963267948966,0]}
    ]
  },
  {
    "key": "piers-w",
    "seed": 3004,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["brick-grey","plaster","stone-qing","tile-old"],
    "items": [
      {
        "id": "G49",
        "args": {
          "wallLen": 0.45,
          "wallH": 6,
          "outerTh": 0.02,
          "coreTh": 0.64,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "patchN": 0,
          "patchY0": 0.8,
          "patchY1": 1.9,
          "peelSeed": 13
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [-4.525,0,4.78]
      },
      {"id":"G86","args":{"w":0.45,"h":0.45,"out":0.12,"courses":3},"attrs":{"damp":1,"wear":0.6},"position":[-4.525,5.55,4.8]}
    ]
  },
  {
    "key": "piers-e",
    "seed": 3027,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["brick-grey","plaster","stone-qing","tile-old"],
    "items": [
      {
        "id": "G49",
        "args": {
          "wallLen": 0.45,
          "wallH": 6,
          "outerTh": 0.02,
          "coreTh": 0.64,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "patchN": 0,
          "patchY0": 0.8,
          "patchY1": 1.9,
          "peelSeed": 36
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [4.525,0,4.78]
      },
      {"id":"G86","args":{"w":0.45,"h":0.45,"out":0.12,"courses":3},"attrs":{"damp":1,"wear":0.6},"position":[4.525,5.55,4.8]}
    ]
  },
  {
    "key": "wall-back",
    "seed": 3005,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["brick-grey","plaster-wall","stone-qing","wood-dark","wood-old","iron-dark"],
    "items": [
      {
        "id": "G49",
        "args": {
          "wallLen": 8.74,
          "wallH": 3.2,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "openings": [{"x":0,"y0":0,"w":0.9,"h":2.1}],
          "patchN": 3,
          "patchY0": 0.43,
          "patchY1": 1.61,
          "patchHMin": 0.2,
          "patchHMax": 0.59,
          "peelSeed": 12,
          "plasterMaterial": "plaster-wall",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [0,0,-2.18],
        "rotation": [0,3.141592653589793,0]
      },
      {
        "id": "G49",
        "args": {
          "wallLen": 8.74,
          "wallH": 2.8,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "openings": [{"x":0,"y0":0.8999999999999995,"w":0.6,"h":0.6}],
          "patchN": 3,
          "patchY0": 0.43,
          "patchY1": 1.61,
          "patchHMin": 0.2,
          "patchHMax": 0.59,
          "peelSeed": 12,
          "plasterMaterial": "plaster-wall",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [0,3.2,-2.18],
        "rotation": [0,3.141592653589793,0]
      },
      {"id":"G27","args":{"w":0.9,"h":2.1,"frameW":0.08,"d":0.05,"miter":1,"sillOut":0.04,"sillMaterial":"wood-dark"},"attrs":{"damp":1,"wear":0.6},"position":[0,0,-2.0100000000000002]},
      {"id":"G01","args":{"w":0.9,"h":2.04},"attrs":{"damp":1,"wear":0.6},"position":[0,0,-2.0100000000000002]}
    ]
  },
  {
    "key": "leanto",
    "seed": 3006,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["brick-grey","plaster-wall","stone-qing"],
    "items": [
      {
        "id": "G49",
        "args": {
          "wallLen": 2.5999999999999996,
          "wallH": 2.6,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "patchN": 3,
          "patchY0": 0.21,
          "patchY1": 1.17,
          "patchHMin": 0.25,
          "patchHMax": 0.43,
          "peelSeed": 9,
          "plasterMaterial": "plaster-wall",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [-4.73,0,-3.5],
        "rotation": [0,-1.5707963267948966,0]
      },
      {
        "id": "G49",
        "args": {
          "wallLen": 2.5999999999999996,
          "wallH": 2.6,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "patchN": 3,
          "patchY0": 0.21,
          "patchY1": 1.17,
          "patchHMin": 0.25,
          "patchHMax": 0.43,
          "peelSeed": 9,
          "plasterMaterial": "plaster-wall",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [4.73,0,-3.5],
        "rotation": [0,1.5707963267948966,0]
      },
      {
        "id": "G49",
        "args": {
          "wallLen": 8.74,
          "wallH": 2.6,
          "outerTh": 0.02,
          "coreTh": 0.34,
          "innerTh": 0.02,
          "baseH": 0.6,
          "baseOut": 0.02,
          "wetH": 0.02,
          "baseMaterial": "stone-qing",
          "openings": [{"x":-2.8667,"y0":0,"w":1,"h":2.1}],
          "patchN": 3,
          "patchY0": 0.21,
          "patchY1": 1.17,
          "patchHMin": 0.25,
          "patchHMax": 0.43,
          "peelSeed": 9,
          "plasterMaterial": "plaster-wall",
          "peelCell": 0.11,
          "coreMaterial": "brick-grey"
        },
        "attrs": {"damp":1,"wear":0.6},
        "position": [0,0,-4.78],
        "rotation": [0,3.141592653589793,0]
      }
    ]
  },
  {
    "key": "door-frame",
    "seed": 3007,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["stone-wall","stone-qing","wood-dark","wood-old"],
    "items": [
      {"id":"G36","args":{"len":1,"h":0.12,"material":"stone-wall","wornMaterial":"stone-qing"},"attrs":{"wear":0.8},"position":[2.8667,0,-4.609999999999999]},
      {
        "id": "G27",
        "args": {"w":1,"h":2.1,"frameW":0.08,"d":0.05,"miter":1,"sillOut":0.04,"sillMaterial":"wood-dark"},
        "attrs": {"wear":0.8},
        "position": [2.8667,0,-4.609999999999999],
        "rotation": [0,3.141592653589793,0]
      },
      {"id":"G37","args":{"len":1.24,"h":0.12,"d":0.19000000000000003,"padH":0,"material":"stone-wall"},"attrs":{"wear":0.8},"position":[2.8667,2.1,-4.705]}
    ]
  },
  {
    "key": "back-door",
    "seed": 3026,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-old","iron-dark"],
    "items": [{"id":"G01","args":{"w":0.88,"h":1.92,"material":"wood-old"},"attrs":{"wear":0.8},"position":[2.8667,0.12,-4.609999999999999],"rotation":[0,3.141592653589793,0]}]
  },
  {
    "key": "leanto-roof",
    "seed": 3009,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["tile-b003"],
    "items": [
      {
        "id": "G59",
        "args": {"span":9.5,"slopeLen":3.2422985673746947,"slopeDeg":26.565,"moss":0,"dripH":0.06,"material":"tile-b003","darkMaterial":"tile-b003"},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [0,2.45,-5.1]
      }
    ]
  },
  {
    "key": "shopfront",
    "seed": 3010,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark"],
    "items": [
      {
        "id": "G38",
        "args": {"w":0.3074,"h":2.37,"d":0.035,"boardW":0.3074,"gap":0.004,"battens":0,"material":"wood-dark","backMaterial":"wood-dark","seamBack":0},
        "attrs": {"wear":0.8},
        "position": [2.11665,0,0.55],
        "rotation": [-0.13,0,0]
      },
      {
        "id": "G38",
        "args": {"w":0.3074,"h":2.37,"d":0.035,"boardW":0.3074,"gap":0.004,"battens":0,"material":"wood-dark","backMaterial":"wood-dark","seamBack":0},
        "attrs": {"wear":0.8},
        "position": [2.51665,0,0.5950000000000001],
        "rotation": [-0.14200000000000002,0,0]
      },
      {
        "id": "G38",
        "args": {"w":0.3074,"h":2.37,"d":0.035,"boardW":0.3074,"gap":0.004,"battens":0,"material":"wood-dark","backMaterial":"wood-dark","seamBack":0},
        "attrs": {"wear":0.8},
        "position": [2.9166499999999997,0,0.55],
        "rotation": [-0.154,0,0]
      },
      {
        "id": "G38",
        "args": {"w":0.3074,"h":2.37,"d":0.035,"boardW":0.3074,"gap":0.004,"battens":0,"material":"wood-dark","backMaterial":"wood-dark","seamBack":0},
        "attrs": {"wear":0.8},
        "position": [3.3166499999999997,0,0.5950000000000001],
        "rotation": [-0.13,0,0]
      },
      {
        "id": "G38",
        "args": {"w":0.3074,"h":2.37,"d":0.035,"boardW":0.3074,"gap":0.004,"battens":0,"material":"wood-dark","backMaterial":"wood-dark","seamBack":0},
        "attrs": {"wear":0.8},
        "position": [3.7166499999999996,0,0.55],
        "rotation": [-0.14200000000000002,0,0]
      }
    ]
  },
  {
    "key": "transom",
    "seed": 3011,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","paper-dim","wood-lattice","wood-old"],
    "items": [
      {
        "id": "G46",
        "args": {"w":2.7666999999999997,"h":0.3500000000000001,"style":"lattice","cellW":0.15,"sillH":0.08499999999999999,"fill":"dim","frameMaterial":"wood-lattice"},
        "attrs": {"wear":0.4},
        "position": [-2.9166499999999997,2.4,4.46]
      },
      {"id":"G37","args":{"len":2.7666999999999997,"h":0.4,"d":0.2,"padH":0},"attrs":{"wear":0.4},"position":[-2.9166499999999997,2.75,4.4]},
      {
        "id": "G46",
        "args": {"w":2.6666999999999996,"h":0.3500000000000001,"style":"lattice","cellW":0.15,"sillH":0.08499999999999999,"fill":"dim","frameMaterial":"wood-lattice"},
        "attrs": {"wear":0.4},
        "position": [0.00004999999999988347,2.4,4.46]
      },
      {"id":"G37","args":{"len":2.6666999999999996,"h":0.4,"d":0.2,"padH":0},"attrs":{"wear":0.4},"position":[0.00004999999999988347,2.75,4.4]},
      {
        "id": "G46",
        "args": {"w":2.7666999999999997,"h":0.3500000000000001,"style":"lattice","cellW":0.15,"sillH":0.08499999999999999,"fill":"dim","frameMaterial":"wood-lattice"},
        "attrs": {"wear":0.4},
        "position": [2.9166499999999997,2.4,4.46]
      },
      {"id":"G37","args":{"len":2.7666999999999997,"h":0.4,"d":0.2,"padH":0},"attrs":{"wear":0.4},"position":[2.9166499999999997,2.75,4.4]}
    ]
  },
  {
    "key": "columns",
    "seed": 3012,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","wood-old","stone-grey","stone-wet","stone-moss"],
    "items": [
      {"id":"G28","args":{"h":3,"sect":0.2},"attrs":{"wear":0.8},"position":[-1.4333,0,4.4]},
      {"id":"G15","args":{"h":0.12,"baseW":0.3,"topW":0.3,"postFitD":0.2,"postSect":"square","profile":"box","carve":"plain"},"attrs":{"wear":0.8},"position":[-1.4333,0,4.4]},
      {"id":"G28","args":{"h":3,"sect":0.2},"attrs":{"wear":0.8},"position":[1.4333999999999998,0,4.4]},
      {"id":"G15","args":{"h":0.12,"baseW":0.3,"topW":0.3,"postFitD":0.2,"postSect":"square","profile":"box","carve":"plain"},"attrs":{"wear":0.8},"position":[1.4333999999999998,0,4.4]}
    ]
  },
  {
    "key": "inner-columns",
    "seed": 3013,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","wood-old"],
    "items": [
      {"id":"G28","args":{"h":3.2,"sect":0.2},"position":[-1.4333,0,1.2999999999999998]},
      {"id":"G28","args":{"h":2.8,"sect":0.2},"position":[-1.4333,3.2,1.2999999999999998]},
      {"id":"G28","args":{"h":3.2,"sect":0.2},"position":[1.4333999999999998,0,1.2999999999999998]},
      {"id":"G28","args":{"h":2.8,"sect":0.2},"position":[1.4333999999999998,3.2,1.2999999999999998]}
    ]
  },
  {
    "key": "yaoyan",
    "seed": 3014,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["tile-b003"],
    "items": [
      {
        "id": "G59",
        "args": {"span":8.6,"slopeLen":1.0062305898749055,"slopeDeg":26.565,"moss":0,"dripH":0.06,"material":"tile-b003","darkMaterial":"tile-b003"},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [0,3.06,5.4],
        "rotation": [0,3.141592653589793,0]
      }
    ]
  },
  {
    "key": "front-2f",
    "seed": 3015,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-aged","wood-dark"],
    "items": [
      {"id":"G38","args":{"w":2.8667,"h":0.8999999999999995,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[-2.86665,3.2,4.46]},
      {"id":"G38","args":{"w":0.2333,"h":1.2000000000000002,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[-4.1833,4.1,4.46]},
      {"id":"G38","args":{"w":0.2333,"h":1.2000000000000002,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[-1.55,4.1,4.46]},
      {"id":"G38","args":{"w":2.8667,"h":0.8500000000000005,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[-2.86665,5.3,4.46]},
      {"id":"G38","args":{"w":2.8667,"h":0.8999999999999995,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[0.00004999999999988347,3.2,4.46]},
      {"id":"G38","args":{"w":0.2333,"h":1.2000000000000002,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[-1.3166,4.1,4.46]},
      {"id":"G38","args":{"w":0.2333,"h":1.2000000000000002,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[1.3166999999999998,4.1,4.46]},
      {"id":"G38","args":{"w":2.8667,"h":0.8500000000000005,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[0.00004999999999988347,5.3,4.46]},
      {"id":"G38","args":{"w":2.8667,"h":0.8999999999999995,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[2.8667499999999997,3.2,4.46]},
      {"id":"G38","args":{"w":0.2333,"h":1.2000000000000002,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[1.5500999999999998,4.1,4.46]},
      {"id":"G38","args":{"w":0.2333,"h":1.2000000000000002,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[4.1834,4.1,4.46]},
      {"id":"G38","args":{"w":2.8667,"h":0.8500000000000005,"boardW":0.25,"battens":1,"material":"wood-aged"},"attrs":{"wear":0.4},"position":[2.8667499999999997,5.3,4.46]}
    ]
  },
  {
    "key": "sash",
    "seed": 3016,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","paper-warm"],
    "items": [
      {"id":"G27","args":{"w":2.4,"h":1.2000000000000002,"frameW":0.08,"d":0.05,"miter":1,"sillMaterial":"wood-dark"},"attrs":{"wear":0.4},"position":[-2.86665,4.1,4.46]},
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "attrs": {"wear":0.4},
        "position": [-3.76665,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "attrs": {"wear":0.4},
        "position": [-3.1666499999999997,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "attrs": {"wear":0.4},
        "position": [-2.56665,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "attrs": {"wear":0.4},
        "position": [-1.96665,4.699999999999999,4.4]
      }
    ]
  },
  {
    "key": "sash-e",
    "seed": 3116,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","paper-warm"],
    "items": [
      {"id":"G27","args":{"w":2.4,"h":1.2000000000000002,"frameW":0.08,"d":0.05,"miter":1,"sillMaterial":"wood-dark"},"position":[0.00004999999999988347,4.1,4.46]},
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [-0.89995,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [-0.2999500000000001,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [0.3000499999999999,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [0.9000499999999998,4.699999999999999,4.4]
      }
    ]
  },
  {
    "key": "sash-3",
    "seed": 3216,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","paper-warm"],
    "items": [
      {"id":"G27","args":{"w":2.4,"h":1.2000000000000002,"frameW":0.08,"d":0.05,"miter":1,"sillMaterial":"wood-dark"},"position":[2.8667499999999997,4.1,4.46]},
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [1.9667499999999998,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [2.56675,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [3.1667499999999995,4.699999999999999,4.4]
      },
      {
        "id": "G02",
        "args": {"w":0.594,"h":1.1940000000000002,"fill":"paper","style":"grid","miter":1,"cols":4,"rows":4,"material":"wood-dark","sillMaterial":"wood-dark","lap":1},
        "position": [3.7667499999999996,4.699999999999999,4.4]
      }
    ]
  },
  {
    "key": "floor",
    "seed": 3017,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-floor-in","wood-old","wood-dark"],
    "items": [
      {
        "id": "G40",
        "args": {"span":8.74,"deckD":6.24,"th":0.15,"holW":0.95,"holD":2.75,"holX":-3.895,"holZ":-0.855,"boardMaterial":"wood-floor-in","boardW":0.17,"gap":0.006,"boardVary":0.6},
        "attrs": {"wear":0.6},
        "position": [0,3.2,1.2999999999999998]
      }
    ]
  },
  {
    "key": "stair",
    "seed": 3018,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-stair","wood-dark"],
    "items": [
      {
        "id": "G53",
        "args": {"stepN":16,"stepH":0.2,"treadD":0.25,"flightW":0.78,"stringerW":0.06,"railH":0.9,"balGap":0.105,"balW":0.04,"balJitter":0.014,"railW":0.075,"railT":0.045,"material":"wood-stair"},
        "attrs": {"wear":0.6},
        "position": [-3.92,0,2.82],
        "rotation": [0,3.141592653589793,0]
      }
    ]
  },
  {
    "key": "stair-rail",
    "seed": 3019,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","wood-old"],
    "items": [{"id":"G34","args":{"span":2.75,"railH":0.9},"position":[-3.42,3.2,0.44499999999999984],"rotation":[0,1.5707963267948966,0]}]
  },
  {
    "key": "roof-eave",
    "seed": 3020,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","wood-old"],
    "items": [
      {"id":"G60","args":{"span":9.5,"over":0.6,"inner":0.38000000000000006,"pitchDeg":26.565,"rafterH":0.06,"boardTh":0.02,"gap":0.32},"position":[0,5.7,5.3999999999999995]},
      {
        "id": "G60",
        "args": {"span":9.5,"over":0.6,"inner":0.38000000000000006,"pitchDeg":26.565,"rafterH":0.06,"boardTh":0.02,"gap":0.32},
        "position": [0,5.7,-2.8000000000000003],
        "rotation": [0,3.141592653589793,0]
      }
    ]
  },
  {
    "key": "roof",
    "seed": 3021,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["tile-b003"],
    "items": [
      {
        "id": "G59",
        "args": {"span":9.5,"slopeLen":4.583939353874569,"slopeDeg":26.565,"moss":0,"dripH":0.06,"material":"tile-b003","darkMaterial":"tile-b003"},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [0,5.7,5.3999999999999995],
        "rotation": [0,3.141592653589793,0]
      },
      {
        "id": "G59",
        "args": {"span":9.5,"slopeLen":4.583939353874569,"slopeDeg":26.565,"moss":0,"dripH":0.06,"material":"tile-b003","darkMaterial":"tile-b003"},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [0,5.7,-2.8000000000000003]
      }
    ]
  },
  {
    "key": "ridge",
    "seed": 3022,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["tile-dark","plaster","tile-blue"],
    "items": [{"id":"G39","args":{"runLen":9.5,"ridgeH":0.25},"attrs":{"moss":0.35,"dust":0.2},"position":[0,7.75,1.2999999999999998]}]
  },
  {
    "key": "gable-cap-w",
    "seed": 3023,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["plaster","mortar-lime","tile-old"],
    "items": [
      {
        "id": "G88",
        "args": {"len":3.913118960624632,"w":0.38000000000000006,"wallUp":0.09999999999999998,"capOver":0.055,"drip":0.018},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [-4.56,6.142344418537486,4.8],
        "rotation": [0.4636476090008061,0,0]
      },
      {
        "id": "G88",
        "args": {"len":3.913118960624632,"w":0.38000000000000006,"wallUp":0.09999999999999998,"capOver":0.055,"drip":0.018},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [-4.56,6.142344418537486,-2.2],
        "rotation": [-0.4636476090008061,3.141592653589793,0]
      }
    ]
  },
  {
    "key": "gable-cap-e",
    "seed": 3028,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["plaster","mortar-lime","tile-old"],
    "items": [
      {
        "id": "G88",
        "args": {"len":3.913118960624632,"w":0.38000000000000006,"wallUp":0.09999999999999998,"capOver":0.055,"drip":0.018},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [4.56,6.142344418537486,4.8],
        "rotation": [0.4636476090008061,0,0]
      },
      {
        "id": "G88",
        "args": {"len":3.913118960624632,"w":0.38000000000000006,"wallUp":0.09999999999999998,"capOver":0.055,"drip":0.018},
        "attrs": {"moss":0.35,"dust":0.2},
        "position": [4.56,6.142344418537486,-2.2],
        "rotation": [-0.4636476090008061,3.141592653589793,0]
      }
    ]
  },
  {
    "key": "counter",
    "seed": 3024,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","wood-counter"],
    "items": [
      {
        "id": "G57",
        "args": {"lenA":2.2,"lenB":0.5,"d":0.5,"h":0.9,"stileGap":0.32,"material":"wood-counter"},
        "attrs": {"wear":0.8},
        "position": [1.5699999999999998,0,2.7199999999999998],
        "rotation": [0,-1.5707963267948966,0]
      }
    ]
  },
  {
    "key": "shelves",
    "seed": 3025,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-old","wood-dark"],
    "items": [
      {
        "id": "G58",
        "args": {"len":2.4699999999999998,"d":0.4,"h":2.2,"boardTh":0.039,"boardVar":0.205,"sag":0.004,"tenon":1,"drawerMaterial":"wood-old","pegN":1},
        "position": [-1.935,0,-1.82]
      },
      {"id":"G58","args":{"len":3.67,"d":0.4,"h":2.2,"boardTh":0.039,"boardVar":0.205,"sag":0.004,"tenon":1,"drawerMaterial":"wood-old","pegN":1},"position":[2.535,0,-1.82]}
    ]
  },
  {
    "key": "ground-floor",
    "seed": 3043,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["soil","brick-floor"],
    "items": [
      {
        "id": "G81",
        "args": {"w":8.74,"d":6.24,"slabL":0.6,"slabW":0.3,"gap":0.01,"sink":0.007,"stagger":1,"fireLo":0.22,"fireHi":0.78,"wearMid":0.6,"dustEdge":0.55,"seed":7,"material":"brick-floor"},
        "position": [0,0.015,1.2999999999999998]
      }
    ]
  },
  {
    "key": "shop-props-counter",
    "seed": 3044,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-old"],
    "items": [
      {"id":"G91","args":{"w":0.46,"d":0.44,"seatH":0.45,"backH":0,"material":"wood-old"},"position":[-2.4,0,3.27],"rotation":[0,2.6,0]},
      {"id":"G91","args":{"w":0.46,"d":0.44,"seatH":0.45,"backH":0,"material":"wood-old"},"position":[-3.05,0,3.07],"rotation":[0,3.3,0]}
    ]
  },
  {
    "key": "shop-props-jars",
    "seed": 3046,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["stone-grey","clay-glaze","wood-old"],
    "items": [{"id":"G94","args":{"d":0.62,"h":0.7,"lid":1},"position":[-0.78,0.015,3.52]},{"id":"G94","args":{"d":0.6,"h":0.62,"lid":0},"position":[-1.38,0.015,3.32]}]
  },
  {
    "key": "shop-goods-jars",
    "seed": 3047,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["clay-glaze","clay-celadon","bamboo-old","clay-glaze-worn","lacquer-red","clay-raw"],
    "items": [
      {"id":"G101","args":{"d":0.32,"h":0.42,"seal":1,"material":"clay-glaze"},"position":[1.92,0.015,3.7],"rotation":[0,0.35,0]},
      {"id":"G101","args":{"d":0.24,"h":0.3,"seal":2,"material":"clay-celadon"},"position":[2.2,0.015,3.78],"rotation":[0,-0.55,0]},
      {"id":"G101","args":{"d":0.3,"h":0.36,"seal":3,"material":"clay-glaze-worn"},"position":[2.48,0.015,3.66],"rotation":[0,0.9,0]},
      {"id":"G101","args":{"d":0.22,"h":0.28,"seal":4,"material":"clay-raw"},"position":[3.05,0.015,3.82],"rotation":[0,-1.25,0]},
      {"id":"G101","args":{"d":0.34,"h":0.44,"seal":1,"chip":1,"material":"clay-celadon"},"position":[3.46,0.015,3.6399999999999997],"rotation":[0,3,0]},
      {"id":"G101","args":{"d":0.28,"h":0.5,"seal":3,"material":"clay-glaze-worn"},"position":[2.06,0.015,3.44],"rotation":[0,0.15,0]},
      {"id":"G101","args":{"d":0.23,"h":0.26,"seal":0,"material":"clay-raw"},"position":[2.4,0.015,3.5],"rotation":[0,-2.4,0]},
      {"id":"G101","args":{"d":0.26,"h":0.34,"seal":2,"material":"clay-celadon"},"position":[3.02,0.015,3.44],"rotation":[0.16,0.5,0.05]},
      {"id":"G101","args":{"d":0.2,"h":0.24,"seal":4,"material":"clay-glaze"},"position":[1.92,0.455,3.7],"rotation":[0,0.7,0]},
      {"id":"G101","args":{"d":0.21,"h":0.25,"seal":2,"material":"clay-raw"},"position":[3.46,0.475,3.6399999999999997],"rotation":[0,1.1,0]}
    ]
  },
  {
    "key": "shop-goods-ladles",
    "seed": 3048,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["bamboo-old"],
    "items": [{"id":"G102","args":{"d":0.085,"h":0.26,"handleL":0.34,"tilt":0.5},"position":[-0.78,0.52,3.52],"rotation":[0.15,0.6,0.1]}]
  },
  {
    "key": "shop-goods-parcels",
    "seed": 3049,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["bamboo-old"],
    "items": [
      {"id":"G103","args":{"d":0.22,"h":0.15},"position":[2.12,0.9500000000000001,2.9899999999999998],"rotation":[0,0.4,0]},
      {"id":"G103","args":{"d":0.19,"h":0.13},"position":[2.9899999999999998,0.9500000000000001,2.9899999999999998],"rotation":[0,1.1,0]}
    ]
  },
  {
    "key": "shop-shelf-ware",
    "seed": 3050,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["porcelain-white"],
    "items": [
      {"id":"G104","args":{"d":0.26,"h":0.3,"lid":1},"position":[-2.95,0.84,-1.6]},
      {"id":"G104","args":{"d":0.24,"h":0.28,"lid":1},"position":[-2.55,0.84,-1.6]},
      {"id":"G104","args":{"d":0.25,"h":0.29,"lid":0},"position":[-2.15,0.84,-1.6]},
      {"id":"G104","args":{"d":0.24,"h":0.27,"lid":1},"position":[2.35,0.84,-1.6]},
      {"id":"G104","args":{"d":0.26,"h":0.3,"lid":1},"position":[2.78,0.84,-1.6]},
      {"id":"G104","args":{"d":0.23,"h":0.26,"lid":0},"position":[3.18,0.84,-1.6]}
    ]
  },
  {
    "key": "shop-goods-counter-tools",
    "seed": 3051,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","iron-dark","lacquer-red","paper-warm","bamboo-old"],
    "items": [
      {"id":"G105","args":{"rodL":0.56,"panD":0.16},"position":[3.29,0.9450000000000001,2.9699999999999998],"rotation":[0,0.35,0]},
      {"id":"G106","args":{"w":0.26,"d":0.18},"position":[1.8699999999999999,0.9450000000000001,2.8099999999999996],"rotation":[0,-0.22,0]}
    ]
  },
  {
    "key": "shop-shelf-parcels",
    "seed": 3052,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["bamboo-old"],
    "items": [
      {"id":"G103","args":{"d":0.17,"h":0.12},"position":[-2.95,0.838,-1.62],"rotation":[0,0.6,0]},
      {"id":"G103","args":{"d":0.16,"h":0.11},"position":[-2.55,0.838,-1.62],"rotation":[0,1.4,0]}
    ]
  },
  {
    "key": "shop-shelf-upper",
    "seed": 3053,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["bamboo-old","porcelain-white"],
    "items": [
      {"id":"G103","args":{"d":0.16,"h":0.11},"position":[-2.9,1.172,-1.62],"rotation":[0,0.3,0]},
      {"id":"G103","args":{"d":0.15,"h":0.1},"position":[-2.52,1.172,-1.62],"rotation":[0,0.9,0]},
      {"id":"G104","args":{"d":0.24,"h":0.28,"lid":1},"position":[2.42,1.172,-1.62]},
      {"id":"G104","args":{"d":0.23,"h":0.26,"lid":1},"position":[2.82,1.172,-1.62]}
    ]
  },
  {
    "key": "bedroom-furniture",
    "seed": 3054,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark","wood-old"],
    "items": [{"id":"G87","args":{"w":2,"d":1.5,"h":2.05,"seatH":0.48},"position":[3.3200000000000003,3.2,-0.8700000000000001]}]
  },
  {
    "key": "finishing-sills",
    "seed": 3055,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark"],
    "items": [
      {"id":"G107","args":{"w":2.66,"h":0.09,"d":0.075,"material":"wood-dark"},"position":[-2.86665,5.35,4.542]},
      {"id":"G107","args":{"w":2.66,"h":0.09,"d":0.075,"material":"wood-dark"},"position":[0.00004999999999988347,5.35,4.542]},
      {"id":"G107","args":{"w":2.66,"h":0.09,"d":0.075,"material":"wood-dark"},"position":[2.8667499999999997,5.35,4.542]}
    ]
  },
  {
    "key": "finishing-rail-end",
    "seed": 3057,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark"],
    "items": [{"id":"G107","args":{"w":0.09,"h":1.02,"d":0.09,"material":"wood-dark"},"position":[-3.55,3.71,-0.9000000000000004]}]
  },
  {
    "key": "sparrow-eave",
    "seed": 3040,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark"],
    "items": [
      {"id":"G52","args":{"armLen":0.45,"armHgt":0.3,"d":0.05,"colW":0.2,"arms":2,"seatDepth":0},"position":[-1.43335,2.75,4.5]},
      {"id":"G52","args":{"armLen":0.45,"armHgt":0.3,"d":0.05,"colW":0.2,"arms":2,"seatDepth":0},"position":[1.43335,2.75,4.5]}
    ]
  },
  {
    "key": "sparrow-inner-low",
    "seed": 3041,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark"],
    "items": [
      {"id":"G52","args":{"armLen":0.45,"armHgt":0.3,"d":0.05,"colW":0.2,"arms":2,"seatDepth":0},"position":[-1.43335,3.2,1.2999999999999998]},
      {"id":"G52","args":{"armLen":0.45,"armHgt":0.3,"d":0.05,"colW":0.2,"arms":2,"seatDepth":0},"position":[1.43335,3.2,1.2999999999999998]}
    ]
  },
  {
    "key": "sparrow-inner-up",
    "seed": 3042,
    "budget": {"nodes":512,"depth":16,"triangles":300000},
    "tokens": ["wood-dark"],
    "items": [
      {"id":"G52","args":{"armLen":0.45,"armHgt":0.3,"d":0.05,"colW":0.2,"arms":2,"seatDepth":0},"position":[-1.43335,6,1.2999999999999998]},
      {"id":"G52","args":{"armLen":0.45,"armHgt":0.3,"d":0.05,"colW":0.2,"arms":2,"seatDepth":0},"position":[1.43335,6,1.2999999999999998]}
    ]
  }
];

// 按组取用的材质令牌。
const palette = {
  "stone-qing": {
    "color": "#aea18d",
    "roughness": 0.85,
    "texture": {
      "id": "stone.dressed",
      "size": 256,
      "repeat": 3,
      "seed": 3,
      "normal": 1.2,
      "rough": true,
      "detile": 0.5,
      "params": {"age":0.55,"moss":0.06,"streaks":0,"tone":"#aea18d","toneMix":1,"coarse":0.5,"swirl":0.35,"grain":0.9,"fade":0.9},
      "vary": {"offset":1,"tint":0.035,"seed":3}
    }
  },
  "mortar-lime": {"color":"#4a4742","roughness":0.94},
  "brick-grey": {
    "color": "#5d5a55",
    "roughness": 0.889,
    "texture": {
      "id": "brick.grey",
      "size": 128,
      "repeat": 1,
      "seed": 19,
      "normal": 1,
      "rough": true,
      "params": {"tileM":0.42,"trowel":0,"chips":0.8,"streaks":0,"damp":0.5,"cloud":0.9,"pores":0.7,"lime":0.5}
    }
  },
  "plaster-inner": {
    "color": "#e6dfd9",
    "roughness": 0.82,
    "texture": {
      "id": "plaster.lime",
      "size": 256,
      "repeat": 1,
      "seed": 3,
      "normal": 1.2,
      "rough": true,
      "detile": true,
      "params": {"age":0.55,"streaks":0,"chips":0.14,"damp":0.55,"grime":0.22,"moss":0,"flake":0.4,"mottle":0.11,"trowel":0.12}
    }
  },
  "plaster-wall": {
    "color": "#e6dfd9",
    "roughness": 0.82,
    "texture": {"id":"plaster.wall","size":256,"repeat":0.45,"seed":13,"normal":1.2,"rough":true,"detile":true,"params":{"mottle":2,"trowel":0.55,"sand":1,"age":0.55}}
  },
  "plaster": {
    "color": "#e6dfd9",
    "roughness": 0.82,
    "texture": {
      "id": "plaster.lime",
      "size": 256,
      "repeat": 1,
      "seed": 3,
      "normal": 1.2,
      "rough": true,
      "detile": true,
      "params": {"age":0.55,"streaks":0,"chips":0.06,"damp":0.65,"grime":0.25,"moss":0.03,"flake":0.4,"mottle":0.11,"trowel":0.12}
    }
  },
  "plaster-stain": {"color":"#787a70","roughness":0.95,"opacity":0.22,"transparent":true},
  "tile-old": {"color":"#4a4a4f","roughness":0.877},
  "wood-dark": {
    "color": "#55483d",
    "roughness": 0.62,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 2,
      "seed": 7,
      "normal": 1.2,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":0.5,"ringMm":6,"latewood":0.779,"age":0.493,"chips":0.05,"moss":0,"streaks":0,"damp":0.2,"grime":0.5,"fade":0.65}
    }
  },
  "wood-old": {
    "color": "#775b43",
    "roughness": 0.58,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 2,
      "seed": 6,
      "normal": 1.2,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":0.5,"ringMm":6,"latewood":0.779,"age":0.308,"chips":0.05,"moss":0,"streaks":0,"damp":0.2,"grime":0.5,"fade":0.65}
    }
  },
  "iron-dark": {
    "color": "#3d3430",
    "roughness": 0.7,
    "metalness": 0.4,
    "texture": {"id":"iron.forged","size":256,"repeat":6.6667,"seed":5,"normal":1.2,"rough":true,"ao":0.5,"params":{"tileM":0.15,"age":0.55,"grime":0.5,"damp":0.7}}
  },
  "stone-wall": {"color":"#ab9e8a","roughness":0.84,"texture":{"id":"stone.wall","size":256,"repeat":6,"seed":17,"normal":1.4,"rough":true,"params":{"scabble":1,"grain":1,"age":0.55}}},
  "tile-b003": {
    "color": "#4a4a4f",
    "roughness": 0.877,
    "texture": {
      "id": "tile.roof",
      "size": 128,
      "repeat": 1,
      "normal": 1,
      "rough": true,
      "params": {"tileM":0.9,"ridgeM":0.18,"courseM":0.128,"ridges":1,"burn":0.55,"warp":0.35,"chips":0.08,"age":0.5},
      "seed": 3
    }
  },
  "paper-dim": {"color":"#4f4c45","roughness":0.92,"opacity":0.96,"transparent":true,"emissive":"#ffb877","emissiveIntensity":0},
  "wood-lattice": {
    "color": "#8b6340",
    "roughness": 0.55,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 2,
      "seed": 5,
      "normal": 1.2,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":0.5,"ringMm":6,"latewood":0.779,"age":0.184,"chips":0.05,"moss":0,"streaks":0,"damp":0.2,"grime":0.5,"fade":0.65}
    }
  },
  "stone-grey": {
    "color": "#ab9e8a",
    "roughness": 0.84,
    "texture": {
      "id": "stone.dressed",
      "size": 512,
      "repeat": 3,
      "seed": 3,
      "normal": 1.2,
      "rough": true,
      "detile": 0.5,
      "params": {"age":0.55,"moss":0.06,"streaks":0,"tone":"#ab9e8a","toneMix":1,"coarse":0.5,"swirl":0.35,"grain":0.9,"fade":0.9},
      "vary": {"offset":1,"tint":0.035,"seed":3}
    }
  },
  "stone-wet": {"color":"#6d6a61","roughness":0.85},
  "stone-moss": {"color":"#717258","roughness":0.92},
  "wood-aged": {
    "color": "#6b5441",
    "roughness": 0.59,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 2,
      "seed": 17,
      "normal": 1.2,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":0.5,"ringMm":6,"latewood":0.779,"age":0.367,"chips":0.05,"moss":0,"streaks":0,"damp":0.2,"grime":0.5,"fade":0.65}
    }
  },
  "paper-warm": {"color":"#e8e0cc","roughness":0.92,"opacity":0.86,"transparent":true,"emissive":"#ffc48a","emissiveIntensity":0},
  "wood-floor-in": {
    "color": "#643f1a",
    "roughness": 0.7,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 2,
      "seed": 34,
      "normal": 1.2,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":0.5,"ringMm":6,"latewood":0.779,"age":0.447,"chips":0.05,"moss":0,"streaks":0,"damp":0.2,"grime":0.5,"fade":0.65}
    }
  },
  "wood-stair": {
    "color": "#6d5440",
    "roughness": 0.59,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 0.55,
      "seed": 37,
      "normal": 1.1,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":3,"ringMm":14,"latewood":0.68,"age":0.42,"chips":0.04,"moss":0,"streaks":0,"damp":0.1,"grime":0.35,"fade":0.45}
    }
  },
  "tile-dark": {"color":"#37373c","roughness":0.89},
  "tile-blue": {"color":"#4a4a4f","roughness":0.877,"texture":{"id":"tile","size":256,"repeat":1,"normal":1,"rough":true,"ao":true,"seed":7}},
  "wood-counter": {
    "color": "#6d5540",
    "roughness": 0.59,
    "texture": {
      "id": "fir.planed",
      "size": 256,
      "repeat": 2,
      "seed": 24,
      "normal": 1.2,
      "rough": true,
      "align": "long",
      "detile": true,
      "params": {"tileM":0.5,"ringMm":6,"latewood":0.779,"age":0.367,"chips":0.05,"moss":0,"streaks":0,"damp":0.2,"grime":0.5,"fade":0.65}
    }
  },
  "soil": {"color":"#6b5136","roughness":0.98},
  "brick-floor": {
    "color": "#5b5854",
    "roughness": 0.889,
    "texture": {
      "id": "brick.grey",
      "size": 256,
      "repeat": 1,
      "seed": 21,
      "normal": 1,
      "rough": true,
      "params": {"tileM":0.42,"trowel":0,"chips":0.8,"streaks":0,"damp":0.5,"cloud":0.9,"pores":0.7,"lime":0.5}
    }
  },
  "clay-glaze": {
    "color": "#625340",
    "roughness": 0.4,
    "texture": {"id":"clay.glazed","size":256,"repeat":3,"seed":13,"normal":0.8,"rough":true,"ao":0.3,"params":{"tileM":0.5,"sand":0.6,"pores":0.5,"lumps":0.5,"wheel":0.45}}
  },
  "clay-celadon": {
    "color": "#6d7068",
    "roughness": 0.34,
    "texture": {"id":"clay.glazed","size":256,"repeat":3,"seed":17,"normal":0.7,"rough":true,"ao":0.3,"params":{"tileM":0.5,"sand":0.5,"pores":0.5,"lumps":0.5,"wheel":0.45}}
  },
  "bamboo-old": {"color":"#8c9864","roughness":0.92},
  "clay-glaze-worn": {
    "color": "#625340",
    "roughness": 0.62,
    "texture": {"id":"clay.glazed","size":256,"repeat":3,"seed":29,"normal":0.9,"rough":true,"ao":0.35,"params":{"tileM":0.5,"sand":0.85,"pores":0.8,"lumps":0.6,"wheel":0.25}}
  },
  "lacquer-red": {"color":"#872d21","roughness":0.6},
  "clay-raw": {
    "color": "#7b7f76",
    "roughness": 0.62,
    "texture": {"id":"clay.glazed","size":256,"repeat":3,"seed":23,"normal":0.8,"rough":true,"ao":0.25,"params":{"tileM":0.5,"sand":0.7,"pores":0.6,"lumps":0.4,"wheel":0.7}}
  },
  "porcelain-white": {"color":"#aba7a1","roughness":0.2,"texture":{"id":"porcelain.ware","size":256,"repeat":4,"seed":7,"normal":0.6,"rough":true,"params":{"tileM":0.3,"sand":0.35,"pinholes":0.4}}}
};

// 只登记此装配用到的基材、做法与纹理。
function registerTextures(engine) {
  var PLANE_CHATTER_MM = 2.5;
  var METAL_RELIEF = 300;
  var METAL_SCRATCH = { perCm2: 1, len: [0.0008, 0.028], width: [0.1, 0.4], depth: 0.00025, light: 0.22, rough: -0.12 };
  var SCALE_CRACK = { cellMm: 4, width: 0.06, depth: 0.00015, dark: 0.08, rough: 0.08 };
  function metalScratches(S, density) {
    var n = S.n, hsh = S.hsh, sst = S.sst, T = Math.max(0.01, S.tileM), mm = n / (T * 1000), H = S.H, LB = S.LB, RB = S.RB, DG = S.DG;
    var cnt = Math.round(METAL_SCRATCH.perCm2 * density * (T * 100) * (T * 100));


    var SCR = new Float32Array(n * n);
    for (var s2 = 0; s2 < cnt; s2++) {
      var sx = hsh(s2, 1, 2131) * n, sy = hsh(s2, 2, 2133) * n;

      var ang = hsh(s2, 3, 2135) * 6.2832, lenT = (METAL_SCRATCH.len[0] + (METAL_SCRATCH.len[1] - METAL_SCRATCH.len[0]) * hsh(s2, 4, 2137) * hsh(s2, 7, 2143)) * 1000 * mm, lenPx = Math.max(1, lenT);
      var hwT = 0.5 * (METAL_SCRATCH.width[0] + (METAL_SCRATCH.width[1] - METAL_SCRATCH.width[0]) * hsh(s2, 5, 2139)) * mm, hw = Math.max(0.35, hwT);

      var areaK = Math.min(1, hwT / hw) * Math.min(1, lenT / lenPx);
      var bend = (hsh(s2, 6, 2141) - 0.5) * 0.6, steps = Math.max(2, Math.ceil(lenPx * 2));
      for (var st2 = 0; st2 <= steps; st2++) {
        var t2 = lenPx * st2 / steps, tt = st2 / steps, cs = Math.cos(ang + bend * tt), sn = Math.sin(ang + bend * tt);
        var px2 = sx + cs * t2, py2 = sy + sn * t2, tap = sst(0, 0.15, tt) * sst(1, 0.85, tt);
        for (var d2 = -Math.ceil(hw + 1); d2 <= Math.ceil(hw + 1); d2++) {
          var qx = Math.floor(px2 - sn * d2), qy = Math.floor(py2 + cs * d2), dd = Math.abs(d2);
          var cov = areaK * tap * (hw <= 0.5 ? Math.max(0, 1 - (dd - 0.5) / 0.6) : Math.max(0, Math.min(1, hw + 0.5 - dd)));
          if (cov <= 0) continue;
          var X = ((qx % n) + n) % n, Y = ((qy % n) + n) % n, ii = Y * n + X;
          if (cov > SCR[ii]) SCR[ii] = cov;
        }
      }
    }
    S.SCR = SCR;

    var dgK = S.corr && S.corr.fresh > 0 ? 1 - Math.min(1, S.corr.fresh) : 1;
    for (var si = 0; si < n * n; si++) { var sc = SCR[si]; if (sc <= 0) continue;
      H[si] -= METAL_SCRATCH.depth * METAL_RELIEF * sc; LB[si] += METAL_SCRATCH.light * sc; RB[si] += METAL_SCRATCH.rough * sc;
      if (sc * dgK > DG[si]) DG[si] = sc * dgK; }
  }
  check(engine.registerTexture({
      id: 'plaster.wall', version: 1, desc: '白粉墙（不重复）：多尺度石灰斑 + 抹子弧 + 细砂',
      params: {
        mottle: { type: 'number', def: 1, min: 0, max: 2 },
        trowel: { type: 'number', def: 0.35, min: 0, max: 1 },
        sand: { type: 'number', def: 0.5, min: 0, max: 1 },
        age: { type: 'number', def: 0.55, min: 0, max: 1 },
      },
      generate: function (c) {
        var n = c.size, p = c.params;
        for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
          var u = x / n, v = y / n;
          var lo = c.fbm(u * 1.3 + 0.31, v * 1.3 + 0.77, 4, 2.1) - 0.5;
          var mid = c.fbm(u * 5.1 + 3.7, v * 5.1 + 1.9, 3, 2.0) - 0.5;
          var hi = c.noise(u * 17.3 + 0.5, v * 17.3 + 0.9, 160) - 0.5;
          var sand = c.noise(u * 61.0 + 9.1, v * 61.0 + 2.3, 256) - 0.5;
          var tw = Math.sin((u * 2.6 + v * 1.1) * 6.2832 + lo * 2.2) * p.trowel * 0.035;
          var b = 1 + (lo * 0.02 + mid * 0.05 + hi * 0.10 + sand * 0.10) * p.mottle + tw;
          b -= p.age * 0.04;
          c.shade(x, y, b);
          c.setHeight(x, y, 0.5 + mid * 0.28 + hi * 0.10 + sand * 0.06 + tw * 1.6);
          c.setRough(x, y, 0.80 + hi * 0.06 + sand * 0.06);
        }
      },
    }, owner));
  check(engine.registerTexture({
      id: 'stone.wall', version: 1, desc: '石面（不重复）：錾痕 + 矿物颗粒 + 低频云',
      params: {
        scabble: { type: 'number', def: 0.7, min: 0, max: 1 },
        grain: { type: 'number', def: 0.6, min: 0, max: 1 },
        age: { type: 'number', def: 0.55, min: 0, max: 1 },
      },
      generate: function (c) {
        var n = c.size, p = c.params;
        for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
          var u = x / n, v = y / n;
          var w1 = c.fbm(u * 3.1, v * 3.7, 2, 2) - 0.5;
          var w2 = c.fbm(u * 2.3 + 5.1, v * 2.9 + 3.3, 2, 2) - 0.5;
          var s1 = Math.sin((u * 7.3 + v * 5.1) * 6.2832 + w1 * 2.4);
          var s2 = Math.sin((u * 11.7 - v * 8.3) * 6.2832 + w2 * 3.1);
          var chop = Math.max(0, s1) * 0.6 + Math.max(0, s2) * 0.4;
          var g = c.noise(u * 41 + 1.7, v * 41 + 9.3, 200) - 0.5;
          var m = c.fbm(u * 1.7, v * 1.7, 3, 2) - 0.5;
          var b = 1 + (chop - 0.5) * 0.24 * p.scabble + g * 0.09 * p.grain + m * 0.05;
          b -= p.age * 0.05;
          c.shade(x, y, b);
          c.setHeight(x, y, 0.5 + (chop - 0.5) * 0.45 * p.scabble + g * 0.09);
          c.setRough(x, y, 0.86 + g * 0.05);
        }
      },
    }, owner));
  check(engine.registerTexture({
      id: 'tile', version: 1, desc: '瓦片：一排压一排的弧形瓦',
      params: {
        rows: { type: 'int', def: 4, min: 1, max: 16 },
        cols: { type: 'int', def: 4, min: 1, max: 16 },
        depth: { type: 'number', def: 0.45, min: 0, max: 1 },
      },
      generate: function (c) {
        var n = c.size, p = c.params;
        for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
          var fy = y / n * p.rows, row = Math.floor(fy), ly = fy - row;
          var fx = x / n * p.cols + (row % 2 ? 0.5 : 0), lx = fx - Math.floor(fx);
          var arc = Math.sin(lx * Math.PI);
          var lip = ly > 0.82 - 0.14 * arc ? (1 - p.depth * 0.7) : 1;
          var k = (1 - p.depth * 0.35 + p.depth * 0.5 * arc) * (1 - p.depth * 0.25 * ly) * lip;
          c.shade(x, y, k * (1 + (c.noise(x / n, y / n, 40) - 0.5) * 0.1));
          c.setHeight(x, y, 0.30 + 0.55 * arc * (1 - p.depth * 0.25 * ly) + (c.noise(x / n, y / n, 40) - 0.5) * 0.06);
          c.setRough(x, y, 0.82 - 0.22 * arc);
        }
      },
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.bluestone', family: 'stone', region: '江南', label: '江南青石',
      say: '本地青石（石灰岩）：青灰底、细颗粒、零星浅 / 深矿物颗粒、方解石白筋、天然细裂；做法与年代另由做法层 / 做旧层给',
      params: {
        grain: { type: 'number', def: 0.6, min: 0, max: 1 },
        cracks: { type: 'number', def: 0.3, min: 0, max: 1 },
        veins: { type: 'number', def: 0.3, min: 0, max: 1 },
        tone: { type: 'color', def: '#7e8386' },
        toneMix: { type: 'number', def: 0, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst;
        S.col = S.mix(S.color, S.rgb(p.tone), p.toneMix);
        var col0 = S.col;
        S.veinC = [col0[0] * 1.3 + 22, col0[1] * 1.3 + 22, col0[2] * 1.3 + 22];
        var LR = S.LR;
        var NW1 = mkN(3, 3, 81), NW2 = mkN(3, 3, 83), FG0 = mkF(2, 3, 91), FG1 = mkF(6, 3, 101), FBL = mkF(10, 3, 151);
        var W5a = mkN(5, 5, 17), W5b = mkN(5, 5, 19), FCN = mkF(3, 3, 701), FSV = mkF(3, 3, 801);
        var QX = field(function (u, v) { return u + (vt(NW1, u, v) - 0.5) * 0.3; }), QY = field(function (u, v) { return v + (vt(NW2, u, v) - 0.5) * 0.3; });
        var lri = 0, G0 = new Float32Array(LR * LR), G1 = new Float32Array(LR * LR), BLF = new Float32Array(LR * LR);
        for (lri = 0; lri < LR * LR; lri++) { var wx2 = QX[lri], wy2 = QY[lri]; G0[lri] = ft(FG0, wx2, wy2) - 0.5; G1[lri] = ft(FG1, wx2, wy2) - 0.5; BLF[lri] = ft(FBL, wx2, wy2); }
        var CN = field(function (u, v) { return ft(FCN, u + (vt(W5a, u, v) - 0.5) * 0.06, v + (vt(W5b, u, v) - 0.5) * 0.06); });
        var N4c = mkN(4, 4, 23), N24 = mkN(24, 24, 29), CM = field(function (u, v) { return sst(0.45, 0.62, vt(N4c, u, v)); });
        var CW = field(function (u, v) { return 0.0018 + 0.0022 * vt(N24, u, v); });
        var N24b = mkN(24, 24, 803), SV = field(function (u, v) { return u + 2 * v + (ft(FSV, u, v) - 0.5) * 0.5 + (vt(N24b, u, v) - 0.5) * 0.03; });
        var N12 = mkN(12, 12, 31), N40 = mkN(40, 40, 32), N4v = mkN(4, 4, 33);
        var VWF = field(function (u, v) { return 0.0015 + 0.005 * vt(N12, u, v) * vt(N40, u, v); });
        var VMF = field(function (u, v) { return sst(0.2, 0.45, vt(N4v, u, v)); });
        var SC = Math.max(1, n >> 1), FG2 = mkF(48, 2, 211), NG3 = mkN(SC, SC, 307), NSP = mkN(SC, SC, 401);
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, VE = S.VE, FI = S.FI;
        var kG = 0.4 + p.grain, kS = 0.5 + p.grain, x, y;
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var g0 = at(G0), g1 = at(G1), bl = at(BLF), blot = sst(0.6, 0.68, bl) - sst(0.36, 0.3, bl) * 0.8;
          var g2 = ft(FG2, u, v) - 0.5, g3 = vt(NG3, u, v) - 0.5;
          var r = NSP.t[Math.floor(v * SC) * SC + Math.floor(u * SC)], sp = 0;
          if (r < 0.04 * p.grain) sp = 1; else if (r > 1 - 0.012 * p.grain) sp = -1;
          var cw = at(CW), crack = sst(cw, cw * 0.25, Math.abs(at(CN) - 0.5)) * at(CM) * p.cracks;
          var sv = at(SV), dv = Math.abs(sv - Math.floor(sv) - 0.5) / 2.236, vw = at(VWF);
          var vein = sst(vw, vw * 0.2, dv) * at(VMF) * p.veins;
          var m2 = g2 + g3 * 0.6;
          H[i] = 0.55 + g0 * 0.09 + g1 * 0.14 - crack * 0.28;
          HF[i] = (g2 * 0.10 + g3 * 0.05 + sp * 0.03) * (0.4 + p.grain);
          FI[i] = m2; VE[i] = vein;
          LB[i] = g0 * 0.45 + g1 * 0.55 + blot * 0.2 * p.grain + m2 * 0.34 * kG + sp * 0.16 * kS - crack * 0.26;
          RB[i] = 0.8 + (m2 * 0.18 + sp * 0.06) * kG + crack * 0.08 - vein * 0.12;
        }
      },
    }, owner));
  check(engine.registerMaterialFinish({
      id: 'chisel', families: ['stone'], label: '錾凿 / 斧剁',
      say: '石匠用錾子一片片凿出的面：每片自己的方向、间距与深浅，片内断续短段、两头收尖（斜进的錾子一侧陡一侧缓）',
      params: {
        chisel: { type: 'number', def: 0.45, min: 0, max: 1 },
        chiselDensity: { type: 'int', def: 60, min: 8, max: 160 },
        chiselAngle: { type: 'number', def: 35, min: -90, max: 90 },
        chiselLength: { type: 'number', def: 0.4, min: 0, max: 1 },
        chiselJitter: { type: 'number', def: 0.5, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, at = S.at, vt = S.vt, mkN = S.mkN, field = S.field, sst = S.sst, hsh = S.hsh;
        var NJ = mkN(12, 12, 7), CJF = field(function (u, v) { return vt(NJ, u, v) - 0.5; }), N64 = mkN(64, 64, 8);
        var VGR = S.mkV(6, 601);
        var NGp = VGR.m * VGR.m, GA = new Float32Array(NGp), GC = new Float32Array(NGp), GS = new Float32Array(NGp), GD = new Float32Array(NGp), GK = new Float32Array(NGp), GP = new Float32Array(NGp);
        var spread = (6 + 22 * p.chiselJitter) * Math.PI / 180, base = p.chiselAngle * Math.PI / 180;
        for (var gi = 0; gi < NGp; gi++) {
          var ang = base + (hsh(gi, 1, 611) - 0.5) * 2 * spread;
          GA[gi] = Math.cos(ang); GC[gi] = Math.sin(ang);
          GD[gi] = p.chiselDensity * (1 - 0.3 * p.chiselJitter + 0.6 * p.chiselJitter * hsh(gi, 2, 613));
          GK[gi] = 0.25 + 0.75 * hsh(gi, 3, 617);
          GP[gi] = hsh(gi, 4, 619) * 7; GS[gi] = hsh(gi, 5, 623) * 3;
        }
        var segL = (0.018 + 0.05 * p.chiselLength) * 6;
        var segOn = 0.4 + 0.35 * p.chiselLength;
        var TP = S.TP, TA = S.TA, x, y;
        S.tool = { h: -0.34, l: -0.05, r: 0.1 };
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var gv = S.vor(VGR, u, v), gid = gv.id, ca = GA[gid], sa = GC[gid];
          var across = gv.dx * ca + gv.dy * sa, along = -gv.dx * sa + gv.dy * ca;
          var s = across * GD[gid] / VGR.m + GP[gid] + at(CJF) * 1.2 * p.chiselJitter + (vt(N64, u, v) - 0.5) * 0.35 * p.chiselJitter;
          var k = Math.floor(s), f = s - k, h2 = hsh(k, gid, 37), h3 = hsh(k, gid, 41);
          var q = (f - (0.5 + (h3 - 0.5) * 0.3)) / (0.16 + 0.2 * h2), prof = 0;
          if (q <= 0 && q > -1.6) prof = 1 + q / 1.6; else if (q > 0 && q < 0.55) prof = 1 - q / 0.55;
          if (prof > 0) {
            var ta = along / segL + hsh(k, gid, 43) * 3 + GS[gid], sg = Math.floor(ta), sf = ta - sg;
            if (hsh(sg, k * 131 + gid, 47) < segOn) {
              var taper = sst(0, 0.18, sf) * sst(1, 0.82, sf);
              TP[i] = prof;
              TA[i] = (0.4 + 0.6 * h2) * taper * GK[gid] * sst(0, 0.06, gv.f2 - gv.f1) * p.chisel;
            }
          }
        }
      },
    }, owner));
  check(engine.registerLayeredTexture({
      id: 'stone.dressed', version: 2, desc: '条石面：江南青石 × 錾凿 × 做旧（石缝、棱边磕口由几何出，贴图只画石面）',
      base: 'jiangnan.bluestone', finish: 'chisel',
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.fir', family: 'wood', region: '江南', label: '江南杉木',
      say: '本地杉木：灰褐底、早晚材分明（晚材细棱）、弦切山形纹、板间色差、顺纹纤维、零星节疤；做法与年代另由做法层 / 做旧层给',
      params: {
        tileM: { type: 'number', def: 0.5, min: 0.05, max: 4 },
        ringMm: { type: 'number', def: 6, min: 1, max: 20 },
        boardM: { type: 'number', def: 0.16, min: 0.02, max: 2 },
        latewood: { type: 'number', def: 0.55, min: 0, max: 1 },
        fiber: { type: 'number', def: 0.5, min: 0, max: 1 },
        knots: { type: 'number', def: 0.1, min: 0, max: 1 },
        checks: { type: 'number', def: 0.5, min: 0, max: 1 },
        blotch: { type: 'number', def: 0, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst, hsh = S.hsh;
        var BLOTCH = { mm: [38, 13], w: [0.65, 0.35], stretch: 1.2, th: 0.75, edge: 0.02, light: 0.8, rough: 0.05 };
        S.col = S.color.slice();
        S.tileM = p.tileM; S.aniso = { axis: 'v', k: p.checks }; S.uv = 1;
        var T = p.tileM, nb = Math.max(1, Math.round(T / p.boardM)), bw = T / nb, ringM = p.ringMm / 1000;
        var BC = [], BD = [], BA = [], BK = [], BP = [], BT = [], BR = [];
        for (var b = 0; b < nb; b++) {
          var hc = hsh(b, 1, 1301), side = hc < 0.5 ? -1 : 1;
          BC.push(hsh(b, 8, 1315) < 0.1 ? (hc - 0.5) * bw * 0.8 : side * bw * (0.6 + 1.6 * hsh(b, 9, 1317))); BD.push(0.04 + 0.12 * hsh(b, 2, 1303)); BA.push(0.0015 + 0.004 * hsh(b, 3, 1305));
          BK.push(1 + Math.floor(hsh(b, 4, 1307) * 1.99)); BP.push(hsh(b, 5, 1309)); BT.push((hsh(b, 6, 1311) - 0.5) * 0.3); BR.push(hsh(b, 7, 1313) * 9);
        }
        var KE = p.knots * 10 * T * T, kn = Math.floor(KE) + (hsh(0, 0, 1321) < KE - Math.floor(KE) ? 1 : 0), KN = [];
        for (var q = 0; q < kn; q++) { var rx = (0.003 + 0.005 * hsh(q, 2, 1325)) / T;    KN.push([hsh(q, 0, 1323), hsh(q, 1, 1324), rx, rx * (1.4 + 0.6 * hsh(q, 3, 1327))]); }
        var FW = mkF(3, 2, 1331), WF = field(function (u, v) { return (ft(FW, u, v) - 0.5) * 0.006; });
        var FLO = mkF(2, 3, 1333), LOF = field(function (u, v) { return ft(FLO, u, v) - 0.5; });
        var NF1 = mkN(Math.max(8, Math.round(n / 3)), 6, 1335), NF2 = mkN(Math.max(8, n >> 1), 40, 1337), NF3 = mkN(Math.max(8, n >> 3), 3, 1339), NF4 = mkN(Math.max(4, Math.round(T / 0.03)), 2, 1341);
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, FI = S.FI, SO = S.SO, FG = S.FG, x, y, lw = p.latewood, fb = p.fiber;
        var bSum = 0, BB = p.blotch > 0 ? new Float32Array(n * n) : null, BN = p.blotch > 0 ? BLOTCH.mm.map(function (mm, k) { var cu = Math.max(2, Math.round(T * 1000 / mm)); return mkN(cu, Math.max(1, Math.round(cu / BLOTCH.stretch)), 1351 + k * 2); }) : null;
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var bu = u * nb, bi = Math.min(nb - 1, Math.floor(bu)), xm = (bu - bi - 0.5) * bw;
          var d = BD[bi] + BA[bi] * Math.sin(6.2832 * (BK[bi] * v + BP[bi])) + at(WF);
          var r = Math.sqrt((xm - BC[bi]) * (xm - BC[bi]) + d * d), core = 0, halo = 0;
          for (var kq = 0; kq < KN.length; kq++) {
            var K0 = KN[kq], dx = u - K0[0], dy = v - K0[1];
            dx -= Math.round(dx); dy -= Math.round(dy);
            var e2 = (dx / K0[2]) * (dx / K0[2]) + (dy / K0[3]) * (dy / K0[3]);
            if (e2 > 30) continue;
            var e = Math.sqrt(e2);
            r += K0[2] * T * 0.4 * Math.exp(-e2 * 0.5);
            core = Math.max(core, sst(1, 0.7, e)); halo = Math.max(halo, e > 1 ? Math.exp(-(e - 1) * 1.6) : 1);
          }
          var ph = r / ringM + BR[bi], f = ph - Math.floor(ph);
          var late = sst(0.45, 0.88, f) * (1 - sst(0.93, 1, f));
          var f1 = vt(NF1, u, v) - 0.5, f2 = vt(NF2, u, v) - 0.5, f3 = vt(NF3, u, v) - 0.5, f4 = vt(NF4, u, v) - 0.5, lo = at(LOF);
          H[i] = 0.5 + late * 0.04 * (0.5 + lw) + core * 0.05;
          HF[i] = (f1 * 0.05 + f2 * 0.035) * (0.3 + fb);
          SO[i] = (1 - late) * (1 - core);
          FI[i] = f1 + 0.5 * f2;

          FG[i] = (0.5 - late) * 0.3 * lw;
          LB[i] = (f1 * 0.22 + f2 * 0.16 + f3 * 0.1 + f4 * 0.1) * fb + lo * 0.18 + BT[bi] - core * 0.42 - halo * 0.06;
          RB[i] = 0.8 + (1 - late) * 0.05 - core * 0.08 + f2 * 0.04;
          if (BB !== null) { var bs = sst(BLOTCH.th - BLOTCH.edge, BLOTCH.th + BLOTCH.edge, BLOTCH.w[0] * vt(BN[0], u, v) + BLOTCH.w[1] * vt(BN[1], u, v)); BB[i] = bs; bSum += bs; }
        }
        if (BB !== null) { var bMu = bSum / (n * n), bK = BLOTCH.light * p.blotch; for (var bi2 = 0; bi2 < n * n; bi2++) { LB[bi2] += (BB[bi2] - bMu) * bK; RB[bi2] += BB[bi2] * BLOTCH.rough * p.blotch * (bK > 0 ? 1 : 0); } }
      },
    }, owner));
  check(engine.registerMaterialFinish({
      id: 'plane', families: ['wood'], label: '刨削',
      say: '木匠顺纹推刨留下的面：一刨一道浅弧面（刨刃宽）、刨与刨之间一条微棱，顺纹方向有极浅的振纹；刨得越深弧面越明显',
      params: {
        plane: { type: 'number', def: 0.4, min: 0, max: 1 },
        planeMm: { type: 'number', def: 45, min: 10, max: 200 },
      },
      paint: function (S, p) {
        var n = S.n, vt = S.vt, mkN = S.mkN, hsh = S.hsh, T = Math.max(0.01, S.tileM) * 1000;
        var P = Math.max(1, Math.round(T / p.planeMm)), C = Math.max(1, Math.round(T / PLANE_CHATTER_MM)), NJ = mkN(8, 4, 1401), NC = mkN(24, 6, 1403);
        var TP = S.TP, TA = S.TA, x, y;
        S.tool = { h: -0.1, l: 0.03, r: -0.05 };
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var s = u * P + (vt(NJ, u, v) - 0.5) * 0.35, k = Math.floor(s), f = s - k;
          var kk = ((k % P) + P) % P, prof = 1 - (2 * f - 1) * (2 * f - 1);
          TP[i] = prof;
          TA[i] = (0.35 + 0.65 * hsh(kk, 1, 1405)) * p.plane * (0.82 + 0.18 * Math.cos(6.2832 * (v * C + (vt(NC, u, v) - 0.5) * 0.6)));
        }
      },
    }, owner));
  check(engine.registerLayeredTexture({
      id: 'fir.planed', version: 1, desc: '杉木板面：江南杉木 × 刨削 × 做旧（板缝、榫卯由几何出；顺纹 = 贴图 v，配 texture.align: long 顺构件长轴）',
      base: 'jiangnan.fir', finish: 'plane',
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.roof-tile', family: 'tile', region: '江南', label: '江南小青瓦',
      say: '本地烧结黏土小青瓦：青灰偏冷蓝、瓦背哑光、单片有微翘与烧制色差、瓦面一层细砂；垄、搭接、瓦当滴水由构件几何给，贴图只出瓦面本身',
      params: {
        tileM: { type: 'number', def: 0.9, min: 0.18, max: 2 },
        ridgeM: { type: 'number', def: 0.18, min: 0.06, max: 0.4 },
        courseM: { type: 'number', def: 0.128, min: 0.05, max: 0.4 },
        ridges: { type: 'number', def: 1, min: 0, max: 1 },
        warp: { type: 'number', def: 0.5, min: 0, max: 1 },
        burn: { type: 'number', def: 0.6, min: 0, max: 1 },
        sand: { type: 'number', def: 0.5, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, vt = S.vt, mkN = S.mkN, sst = S.sst, hsh = S.hsh;
        var T = p.tileM, rk = p.ridges;
        S.col = S.color.slice(); S.tileM = T;
        var TILE_TONE = {"burn":0.3,"patchRate":0.05,"patch":0.25,"capR":0.36,"capH":0.05,"capL":0.26,"gutterL":0.22,"lineW":0.05,"aoW":0.3,"lipL":0.45,"soft":0.5};
        if (!TILE_TONE) throw new Error('瓦垄纹强度标准没登记：jiangnan.roof-tile（标准层没加载，也没走 setTextureStandard 的出厂值）');
        var nr = Math.max(1, Math.round(T / p.ridgeM)), nc = Math.max(1, Math.round(T / p.courseM)), x, y;
        var NT = nr * nc * 2, TT = new Float32Array(NT), WU = new Float32Array(NT), WV = new Float32Array(NT), TB = new Float32Array(NT);
        for (var t = 0; t < NT; t++) {
          TT[t] = (hsh(t, 1, 2011) - 0.5) * 2 * TILE_TONE.burn + (hsh(t, 6, 2021) < TILE_TONE.patchRate ? TILE_TONE.patch : 0);
          WU[t] = (hsh(t, 2, 2013) - 0.5) * 2;
          WV[t] = (hsh(t, 3, 2015) - 0.5) * 2;
          TB[t] = (hsh(t, 5, 2019) - 0.5) * 2;
        }
        var SC = Math.max(1, n >> 1), NG = mkN(SC, SC, 2101), NSP = mkN(SC, SC, 2103), NG3 = mkN(Math.max(8, n >> 3), Math.max(8, n >> 3), 2105);
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, FI = S.FI, CT = S.CT, WF = S.WF = new Float32Array(n * n), CR = TILE_TONE.capR;
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var fu = u * nr, fv = v * nc, cv = Math.floor(fv), fy = fv - cv; if (cv >= nc) cv = nc - 1;
          var kc = Math.floor(fu + 0.5), d = Math.abs(fu - kc);
          var kp = Math.floor(fu);
          var cap = d < CR ? Math.sqrt(1 - (d / CR) * (d / CR)) : 0;
          var sw = TILE_TONE.soft * (1 - rk);
          var capM = sst(CR + 0.02 + sw * 0.4, CR - 0.03 - sw * 0.4, d);
          var cn = (cv + 1) % nc, cpv = (cv + nc - 1) % nc;
          var idC = (cv * nr + ((kc % nr) + nr) % nr) * 2, idP = (cv * nr + ((kp % nr) + nr) % nr) * 2 + 1;
          var idCn = (cn * nr + ((kc % nr) + nr) % nr) * 2, idPn = (cn * nr + ((kp % nr) + nr) % nr) * 2 + 1, idCp = (cpv * nr + ((kc % nr) + nr) % nr) * 2, idPp = (cpv * nr + ((kp % nr) + nr) % nr) * 2 + 1;
          var mN = sst(1 - sw - 0.004, 1 + sw + 0.004, fy) , mP = sst(sw + 0.004, -sw - 0.004, fy), mC = 1 - mN - mP;
          var fxP = fu - kp - 0.5, fxC = fu - kc;
          var eL = Math.min(fy, 1 - fy), lip = (sst(TILE_TONE.lineW, 0, eL) + sst(TILE_TONE.aoW, 0, eL) * 0.35) * rk;
          var g1 = vt(NG, u, v) - 0.5, g3 = vt(NG3, u, v) - 0.5;
          var r0 = NSP.t[Math.floor(v * SC) * SC + Math.floor(u * SC)], sp = 0;
          if (r0 < 0.05 * p.sand) sp = 1; else if (r0 > 1 - 0.015 * p.sand) sp = -1;
          var tone = (TT[idC] * mC + TT[idCn] * mN + TT[idCp] * mP) * capM + (TT[idP] * mC + TT[idPn] * mN + TT[idPp] * mP) * (1 - capM);
          var tint = (TB[idC] * mC + TB[idCn] * mN + TB[idCp] * mP) * capM + (TB[idP] * mC + TB[idPn] * mN + TB[idPp] * mP) * (1 - capM);
          var warp = ((WU[idC] * fxC + WV[idC] * (fy - 0.5)) * capM + (WU[idP] * fxP + WV[idP] * (fy - 0.5)) * (1 - capM)) * rk;
          H[i] = 0.5 + cap * TILE_TONE.capH * rk - lip * 0.02 + warp * 0.012 * p.warp + g1 * 0.008 + g3 * 0.004 + sp * 0.006;
          HF[i] = (g1 * 0.02 + g3 * 0.012 + sp * 0.012) * (0.4 + p.sand);
          FI[i] = g1 + 0.5 * g3;
          LB[i] = tone * p.burn + ((cap - 0.5) * TILE_TONE.capL - (1 - capM) * TILE_TONE.gutterL) * rk - lip * TILE_TONE.lipL + g1 * 0.07 + g3 * 0.035 + sp * 0.10 * p.sand;
          RB[i] = 0.86 + (1 - capM) * 0.06 * rk + sp * 0.06 * p.sand + g1 * 0.04 - cap * 0.03 * rk;
          CT[i] = tint * 0.9 * p.burn;
          WF[i] = 1 - capM * rk;
        }
      },
    }, owner));
  check(engine.registerMaterialFinish({
      id: 'trowel', families: ['tile', 'brick'], label: '压光 / 抹面',
      say: '黏土坯在模上用抹子压光：顺拉坯方向一道道极浅的宽弧压痕、痕间留细砂；烧结后收缩把痕抹平大半（青砖砖面、小青瓦瓦面同一手法，痕宽不同）',
      params: {
        trowel: { type: 'number', def: 0.35, min: 0, max: 1 },
        trowelMm: { type: 'number', def: 22, min: 4, max: 120 },
      },
      paint: function (S, p) {
        var n = S.n, vt = S.vt, mkN = S.mkN, hsh = S.hsh, T = Math.max(0.01, S.tileM) * 1000;
        var P = Math.max(1, Math.round(T / p.trowelMm)), NJ = mkN(8, 4, 2201), NB = mkN(Math.max(4, Math.round(T / 90)), 6, 2203);
        var TP = S.TP, TA = S.TA, x, y;
        S.tool = { h: -0.05, l: 0.04, r: -0.06 };
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var s = u * P + (vt(NJ, u, v) - 0.5) * 0.5, k = Math.floor(s), f = s - k, kk = ((k % P) + P) % P;
          TP[i] = 1 - (2 * f - 1) * (2 * f - 1);
          TA[i] = (0.3 + 0.7 * hsh(kk, 1, 2205)) * p.trowel * (0.55 + 0.45 * vt(NB, u, v));
        }
      },
    }, owner));
  check(engine.registerLayeredTexture({
      id: 'tile.roof', version: 1, desc: '小青瓦屋面：江南小青瓦 × 压光 × 做旧（垄、搭接、瓦当滴水由构件几何出；v = 沿坡、u = 跨垄，屋面盒投影天然如此）',
      base: 'jiangnan.roof-tile', finish: 'trowel', defaults: { chips: 0.08, streaks: 0.5, moss: 0.3, trowelMm: 30 },
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.grey-brick', family: 'brick', region: '江南', label: '江南青砖',
      say: '本地还原焰烧的青砖：青灰底带深浅云斑、磨细的砂面、气孔、零星石灰粒与过火深斑；砖缝、倒角、块间深浅另由几何 / 构件属性给，贴图只出砖面本身',
      params: {
        tileM: { type: 'number', def: 0.5, min: 0.1, max: 2 },
        sand: { type: 'number', def: 0.55, min: 0, max: 1 },
        pores: { type: 'number', def: 0.5, min: 0, max: 1 },
        cloud: { type: 'number', def: 0.55, min: 0, max: 1 },
        lime: { type: 'number', def: 0.35, min: 0, max: 1 },
        salt: { type: 'number', def: 0.6, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst;
        var T = p.tileM, mm = n / (T * 1000), x, y;
        S.col = S.color.slice(); S.tileM = T;
        var cells = function (mmSize) { return Math.max(2, Math.round(n / (mmSize * mm))); };
        var NW1 = mkN(3, 3, 2301), NW2 = mkN(3, 3, 2303);
        var FCL = mkF(cells(45), 3, 2305), FPO = mkF(cells(30), 2, 2307);
        var CL = field(function (u, v) { return ft(FCL, u + (vt(NW1, u, v) - 0.5) * 0.08, v + (vt(NW2, u, v) - 0.5) * 0.08); });
        var PO = field(function (u, v) { return ft(FPO, u, v); });
        var ns = Math.min(n, cells(0.6)), nm = Math.min(n, cells(1.6)), nl = Math.min(n, cells(3));
        var NSD = mkN(ns, ns, 2311), NSD2 = mkN(Math.max(2, ns >> 1), Math.max(2, ns >> 1), 2313), NPR = mkN(nm, nm, 2315), NLM = mkN(nl, nl, 2317), FBK = mkF(cells(12), 2, 2319);
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, FI = S.FI, SO = S.SO, SA = S.SA, CT = S.CT;
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var cl = at(CL) - 0.5, po = at(PO);
          var cloud = (sst(0.3, 0.7, cl + 0.5) - 0.5) * 2;
          var burnt = sst(0.7, 0.74, ft(FBK, u, v)) * sst(0.45, 0.7, 0.5 - cl);
          var s1 = vt(NSD, u, v) - 0.5, s2 = vt(NSD2, u, v) - 0.5;
          var pr = vt(NPR, u, v), pore = sst(0.86 - 0.12 * p.pores * po, 0.93 - 0.12 * p.pores * po, pr) * p.pores;
          var lm = vt(NLM, u, v), lime = sst(0.9 - 0.06 * p.lime, 0.93 - 0.06 * p.lime, lm) * p.lime;
          H[i] = 0.5 + cl * 0.02 - pore * 0.12 + lime * 0.02;
          HF[i] = (s1 * 0.06 + s2 * 0.035) * (0.3 + p.sand);
          FI[i] = s1 + 0.5 * s2;
          LB[i] = cloud * 0.22 * p.cloud - burnt * 0.2 + (s1 * 0.09 + s2 * 0.05) * (0.3 + p.sand) - pore * 0.28 + lime * 0.32;
          RB[i] = 0.9 + s1 * 0.05 + pore * 0.06 - lime * 0.04;
          SO[i] = po * 0.45 * (1 - burnt);
          SA[i] = p.salt * (0.35 + 0.65 * po);
          CT[i] = cloud * 0.4 * p.cloud + burnt * 0.8;
        }
      },
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.clay', family: 'clay', region: '江南', label: '江南陶土（缸 / 坛 / 盆）',
      say: '本地缸胎陶土：暖褐底、含砂的粗面、烧成气孔与零星团块；轮制的同心棱与釉面另由做法层给',
      params: {
        tileM: { type: 'number', def: 0.5, min: 0.1, max: 2 },
        sand: { type: 'number', def: 0.6, min: 0, max: 1 },
        pores: { type: 'number', def: 0.5, min: 0, max: 1 },
        lumps: { type: 'number', def: 0.5, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst;
        var T = p.tileM, mm = n / (T * 1000), x, y;
        S.col = S.color.slice(); S.tileM = T;
        var cells = function (mmSize) { return Math.max(2, Math.round(n / (mmSize * mm))); };
        var NW1 = mkN(3, 3, 3301), NW2 = mkN(3, 3, 3303);
        var FCL = mkF(cells(14), 3, 3305);
        var CL = field(function (u, v) { return ft(FCL, u + (vt(NW1, u, v) - 0.5) * 0.1, v + (vt(NW2, u, v) - 0.5) * 0.1); });
        var ns = Math.min(n, cells(0.5)), nm = Math.min(n, cells(1.4)), nh = Math.min(n, cells(2.6));
        var NSD = mkN(ns, ns, 3311), NPR = mkN(nm, nm, 3315), NLU = mkN(nh, nh, 3317);
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, FI = S.FI, SO = S.SO, CT = S.CT;
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var cl = at(CL) - 0.5;
          var s1 = vt(NSD, u, v) - 0.5;
          var pr = vt(NPR, u, v), pore = sst(0.86 - 0.1 * p.pores, 0.93 - 0.1 * p.pores, pr) * p.pores;
          var lu = vt(NLU, u, v), lump = sst(0.72, 0.8, lu) * p.lumps;
          H[i] = 0.5 + cl * 0.03 + lump * 0.06 - pore * 0.14;
          HF[i] = s1 * 0.07 * (0.3 + p.sand);
          FI[i] = s1;
          LB[i] = cl * 0.16 + lump * 0.10 + s1 * 0.08 - pore * 0.26;
          RB[i] = 0.86 + s1 * 0.06 + pore * 0.08;
          SO[i] = 0.5 + pore * 0.3;
          CT[i] = cl * 0.3;
        }
      },
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.porcelain', family: 'porcelain', region: '江南', label: '江南白瓷（酱菜坛 / 瓷罐）',
      say: '本地白瓷：暖白胎、薄釉、釉面细砂与缩釉小点、积釉处略深',
      params: {
        tileM: { type: 'number', def: 0.3, min: 0.1, max: 1 },
        sand: { type: 'number', def: 0.35, min: 0, max: 1 },
        pinholes: { type: 'number', def: 0.4, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var n = S.n, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst;
        var T = p.tileM, mm = n / (T * 1000), x, y;
        S.col = S.color.slice(); S.tileM = T;
        var cells = function (mmSize) { return Math.max(2, Math.round(n / (mmSize * mm))); };
        var NW1 = mkN(3, 3, 4301), FGL = mkF(cells(30), 3, 4303);
        var GL = field(function (u, v) { return ft(FGL, u + (vt(NW1, u, v) - 0.5) * 0.06, v); });
        var ns = Math.min(n, cells(0.4)), nh = Math.min(n, cells(0.9));
        var NSD = mkN(ns, ns, 4311), NPH = mkN(nh, nh, 4315);
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, FI = S.FI, CT = S.CT;
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var gl = at(GL) - 0.5;
          var s1 = vt(NSD, u, v) - 0.5;
          var ph = vt(NPH, u, v), pin = sst(0.9 - 0.06 * p.pinholes, 0.96 - 0.06 * p.pinholes, ph) * p.pinholes;
          H[i] = 0.5 + gl * 0.02 - pin * 0.05;
          HF[i] = s1 * 0.03 * (0.3 + p.sand);
          FI[i] = s1;
          LB[i] = gl * 0.10 + s1 * 0.03 - pin * 0.12;
          RB[i] = 0.30 + s1 * 0.05 + pin * 0.25;
          CT[i] = gl * 0.2;
        }
      },
    }, owner));
  check(engine.registerMaterialFinish({
      id: 'glaze', families: ['porcelain'], label: '施釉',
      say: '浸釉：釉面平、薄处透胎、积釉处略深（痕极浅）',
      params: { glaze: { type: 'number', def: 0.5, min: 0, max: 1 } },
      paint: function (S, p) {
        var n = S.n, x, y, TP = S.TP, TA = S.TA;
        S.tool = { h: -0.02, l: -0.01, r: -0.06 };
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) { TP[y * n + x] = 0.15 * p.glaze; TA[y * n + x] = 0.1 * p.glaze; }
      },
    }, owner));
  check(engine.registerLayeredTexture({ id: 'porcelain.ware', version: 1, desc: '瓷面：江南白瓷 × 施釉 × 做旧', base: 'jiangnan.porcelain', finish: 'glaze' }, owner));
  check(engine.registerMaterialFinish({
      id: 'wheel', families: ['clay'], label: '轮制',
      say: '拉坯：缸腹一圈圈同心细棱，棱间微凹，越靠口越密',
      params: {
        wheel: { type: 'number', def: 0.45, min: 0, max: 1 },
        wheelPitch: { type: 'int', def: 14, min: 4, max: 40 },
      },
      paint: function (S, p) {
        var n = S.n, x, y, TP = S.TP, TA = S.TA;
        S.tool = { h: -0.12, l: -0.03, r: 0.05 };
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
          var u = (x + 0.5) / n;
          var ring = 0.5 + 0.5 * Math.sin(u * 2 * Math.PI * p.wheelPitch);
          TP[y * n + x] = ring * 0.8 * p.wheel;
          TA[y * n + x] = ring * p.wheel;
        }
      },
    }, owner));
  check(engine.registerLayeredTexture({ id: 'clay.glazed', version: 1, desc: '陶缸面：江南陶土 × 轮制 × 做旧', base: 'jiangnan.clay', finish: 'wheel' }, owner));
  check(engine.registerLayeredTexture({
      id: 'brick.grey', version: 1, desc: '青砖砖面：江南青砖 × 压光 × 做旧（砖缝、倒角由几何出，块间深浅走构件属性 fire；贴图只画砖面，配 texture.align: long 顺砖长）',
      base: 'jiangnan.grey-brick', finish: 'trowel', defaults: { streaks: 0, chips: 0.15, damp: 0.5, trowelMm: 40, trowel: 0.3 },
    }, owner));
  check(engine.registerMaterialBase({
      id: 'jiangnan.lime', family: 'plaster', region: '江南', label: '江南石灰粉墙',
      say: '本地石灰抹面：暖白底、细砂颗粒、碳化收缩的针孔、手工抹灰的大面起伏、补过灰的那片与旧灰之间的色差与台阶；做法与年代另由做法层 / 做旧层给',
      params: {
        tileM: { type: 'number', def: 1, min: 0.1, max: 4 },
        grit: { type: 'number', def: 0.5, min: 0, max: 1 },
        pores: { type: 'number', def: 0.4, min: 0, max: 1 },
        undulate: { type: 'number', def: 0.5, min: 0, max: 1 },
        coats: { type: 'number', def: 0.35, min: 0, max: 1 },
        flake: { type: 'number', def: 0.5, min: 0, max: 1 },
        mottle: { type: 'number', def: 0, min: 0, max: 1 },
      },
      paint: function (S, p) {

        var MOTTLE = { mm: [120, 40, 15], w: [0.4, 0.36, 0.24], th: 0.85, edge: 0.02, light: -0.7, rough: 0.04, clusterM: 0.34, cluster: 0.55 };
        var LIME = { undulateM: [0.45, 0.16], undH: 0.12, undL: 0.012, toneM: [0.3, 0.03], toneL: 0.018, yellowM: 0.5, yellow: [10, 6, -8], yellowK: 0.35,
          coatM: 0.2, coatRagM: 0.012, coatFrac: [0.7, 0.16], coatEdge: 0.02, coatH: 0.035, coatL: 0.04, coatLip: [0.02, -0.035], gritM: 0.004, gritH: 0.05, gritL: 0.06,
          pore: { perM2: 2600, dMm: [0.4, 1.6], h: 0.12, l: 0.22, r: 0.05 }, fleck: 0.2, pit: 0.15, under: [0.74, 0.72, 0.68] };
        var n = S.n, NN = S.NN, at = S.at, vt = S.vt, mkN = S.mkN, field = S.field, sst = S.sst, hsh = S.hsh;
        S.col = S.color.slice(); S.tileM = p.tileM; S.uv = 0; S.fleck = LIME.fleck; S.pit = LIME.pit; S.flake = p.flake;
        S.underC = [S.col[0] * LIME.under[0], S.col[1] * LIME.under[1], S.col[2] * LIME.under[2]];
        var col0 = S.col, T = Math.max(0.01, p.tileM), mm = n / (T * 1000);
        S.veinC = [col0[0] + LIME.yellow[0], col0[1] + LIME.yellow[1], col0[2] + LIME.yellow[2]];
        function cells(m) { return Math.max(1, Math.round(T / m)); }
        var NU1 = mkN(cells(LIME.undulateM[0]), cells(LIME.undulateM[0]), 2101), NU2 = mkN(cells(LIME.undulateM[1]), cells(LIME.undulateM[1]), 2103);
        var NT1 = mkN(cells(LIME.toneM[0]), cells(LIME.toneM[0]), 2105), NT2 = mkN(cells(LIME.toneM[1]), cells(LIME.toneM[1]), 2107), NY = mkN(cells(LIME.yellowM), cells(LIME.yellowM), 2109);
        var NC = mkN(cells(LIME.coatM), cells(LIME.coatM), 2111), NC2 = mkN(cells(LIME.coatM / 3), cells(LIME.coatM / 3), 2113);
        var NCE = mkN(Math.min(n, cells(LIME.coatRagM)), Math.min(n, cells(LIME.coatRagM)), 2115), NG = mkN(Math.min(n, cells(LIME.gritM)), Math.min(n, cells(LIME.gritM)), 2117);
        var UF = field(function (u, v) { return (vt(NU1, u, v) - 0.5) * 0.7 + (vt(NU2, u, v) - 0.5) * 0.3; });
        var TF = field(function (u, v) { return (vt(NT1, u, v) - 0.5) * 0.55 + (vt(NT2, u, v) - 0.5) * 0.45; });
        var YF = field(function (u, v) { return vt(NY, u, v); });
        var CF = field(function (u, v) { return 0.78 * vt(NC, u, v) + 0.22 * vt(NC2, u, v); });
        var PO = new Float32Array(NN), np = Math.round(p.pores * LIME.pore.perM2 * T * T), k;
        for (k = 0; k < np; k++) {
          var px = hsh(k, 1, 2121) * n, py = hsh(k, 2, 2123) * n, rp = 0.5 * (LIME.pore.dMm[0] + (LIME.pore.dMm[1] - LIME.pore.dMm[0]) * hsh(k, 3, 2125) * hsh(k, 4, 2127)) * mm;
          for (var yy = Math.floor(py - rp - 1); yy <= Math.ceil(py + rp + 1); yy++) for (var xx = Math.floor(px - rp - 1); xx <= Math.ceil(px + rp + 1); xx++) {
            var d = Math.sqrt((xx + 0.5 - px) * (xx + 0.5 - px) + (yy + 0.5 - py) * (yy + 0.5 - py)), cov = Math.min(1, Math.max(0, rp + 0.5 - d)) * Math.min(1, rp * 2);
            if (cov <= 0) continue;
            var pi = (((yy % n) + n) % n) * n + (((xx % n) + n) % n);
            if (cov > PO[pi]) PO[pi] = cov;
          }
        }
        var th = LIME.coatFrac[0] - LIME.coatFrac[1] * p.coats, coatOn = Math.min(1, p.coats * 3);
        var mSum = 0, MB = p.mottle > 0 ? new Float32Array(NN) : null, MN = MB !== null ? MOTTLE.mm.map(function (q, k2) { var c2 = Math.max(2, Math.round(T * 1000 / q)); return mkN(c2, c2, 2141 + k2 * 2); }) : null,
          NCL = MB !== null ? mkN(cells(MOTTLE.clusterM), cells(MOTTLE.clusterM), 2161) : null;
        var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, VE = S.VE, FI = S.FI, x, y;
        for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
          S.setCol(x);
          var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
          var uf = at(UF), tone = at(TF), yel = at(YF);
          var cm = at(CF) + (vt(NCE, u, v) - 0.5) * 0.06, coat = sst(th - LIME.coatEdge, th + LIME.coatEdge, cm) * coatOn;
          var g1 = hsh(x, y, 2131) - 0.5, g2 = vt(NG, u, v) - 0.5, gr = (g1 * 0.55 + g2 * 0.45) * p.grit, po = PO[i];
          var lip = 4 * coat * (1 - coat);
          H[i] = 0.5 + uf * LIME.undH * p.undulate + coat * LIME.coatH + lip * LIME.coatLip[0] - po * LIME.pore.h;
          HF[i] = gr * LIME.gritH;
          FI[i] = g1 + g2;
          LB[i] = tone * LIME.toneL + uf * LIME.undL * p.undulate + gr * LIME.gritL + coat * LIME.coatL + lip * LIME.coatLip[1] - po * LIME.pore.l;
          VE[i] = sst(0.35, 0.75, yel) * LIME.yellowK * (1 - 0.8 * coat);
          RB[i] = 0.86 + gr * 0.1 - coat * 0.03 + po * LIME.pore.r;
          if (MB !== null) { var mv = MOTTLE.w[0] * vt(MN[0], u, v) + MOTTLE.w[1] * vt(MN[1], u, v) + MOTTLE.w[2] * vt(MN[2], u, v) + MOTTLE.cluster * (vt(NCL, u, v) - 0.5);
            var ms = sst(MOTTLE.th - MOTTLE.edge, MOTTLE.th + MOTTLE.edge, mv); MB[i] = ms; mSum += ms; }
        }
        if (MB !== null) { var mMu = mSum / NN, mK = MOTTLE.light * p.mottle; for (var mi = 0; mi < NN; mi++) { LB[mi] += (MB[mi] - mMu) * mK; RB[mi] += MB[mi] * MOTTLE.rough * p.mottle; } }
      },
    }, owner));
  check(engine.registerMaterialFinish({
      id: 'lime-trowel', families: ['plaster'], label: '抹灰压光',
      say: '泥抹子一抹一道的浅弧面（中间略凹、前沿一条细线）、后抹盖先抹；压光后整面更光滑微亮（纸筋灰罩面）',
      params: {
        trowel: { type: 'number', def: 0.45, min: 0, max: 1 },
        trowelMm: { type: 'number', def: 110, min: 40, max: 300 },
        polish: { type: 'number', def: 0.5, min: 0, max: 1 },
      },
      paint: function (S, p) {
        var TROWEL = { cellK: 1.3, swing: [2.5, 5], arc: [1.2, 1.8], dish: 0.45, lineMm: 3, jitter: 0.5, h: -0.3, l: 0.025, r: -0.6 };
        var n = S.n, hsh = S.hsh, sst = S.sst, T = Math.max(0.01, S.tileM), mm = n / (T * 1000), w = p.trowelMm * mm;
        var M = Math.max(1, Math.round(T * 1000 / (p.trowelMm * TROWEL.cellK))), cs = n / M, NC = M * M;
        var OX = new Float32Array(NC), OY = new Float32Array(NC), RR = new Float32Array(NC), A0 = new Float32Array(NC), AH = new Float32Array(NC), OR = new Float32Array(NC), DP = new Float32Array(NC);
        for (var c = 0; c < NC; c++) {
          var a = c % M, b = (c / M) | 0, cx = (a + 0.5 + (hsh(a, b, 2201) - 0.5) * TROWEL.jitter) * cs, cy = (b + 0.5 + (hsh(a, b, 2203) - 0.5) * TROWEL.jitter) * cs;
          var R = w * (TROWEL.swing[0] + (TROWEL.swing[1] - TROWEL.swing[0]) * hsh(a, b, 2205)), ph = hsh(a, b, 2207) * 6.2832;
          OX[c] = cx + Math.cos(ph) * R; OY[c] = cy + Math.sin(ph) * R; RR[c] = R; A0[c] = ph + Math.PI;
          AH[c] = 0.5 * w * (TROWEL.arc[0] + (TROWEL.arc[1] - TROWEL.arc[0]) * hsh(a, b, 2209)) / R;
          OR[c] = hsh(a, b, 2211); DP[c] = 0.5 + 0.5 * hsh(a, b, 2213);
        }
        var TP = S.TP, TA = S.TA, lineF = TROWEL.lineMm * mm / w, x, y;
        S.tool = { h: TROWEL.h, l: TROWEL.l * p.polish, r: TROWEL.r * p.polish };
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
          var i = y * n + x, ca = Math.floor((x + 0.5) / cs), cb = Math.floor((y + 0.5) / cs), best = -1, bf = 0, bt = 0;
          for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
            var ga = ca + ox, gb = cb + oy, wa = ((ga % M) + M) % M, wb = ((gb % M) + M) % M, cc = wb * M + wa;
            if (best >= 0 && OR[cc] <= OR[best]) continue;
            var dx = x + 0.5 - (OX[cc] + (ga - wa) * cs), dy = y + 0.5 - (OY[cc] + (gb - wb) * cs), rho = Math.sqrt(dx * dx + dy * dy);
            var f = (rho - (RR[cc] - w / 2)) / w;
            if (f < 0 || f > 1) continue;
            var da = Math.atan2(dy, dx) - A0[cc]; da -= Math.round(da / 6.2832) * 6.2832;
            var s = Math.abs(da) / AH[cc];
            if (s > 1) continue;
            best = cc; bf = f; bt = sst(1, 0.7, s);
          }
          if (best < 0) continue;
          TP[i] = Math.min(1, TROWEL.dish * (1 - (2 * bf - 1) * (2 * bf - 1)) + sst(lineF, 0, bf));
          TA[i] = DP[best] * bt * p.trowel;
        }
      },
    }, owner));
  check(engine.registerLayeredTexture({
      id: 'plaster.lime', version: 1, desc: '石灰粉墙：江南石灰 × 抹灰压光 × 做旧（墙脚返碱 / 雨痕 / 檐下暗带 / 转角污带 / 窗下水渍走材质 attrMix 的通用几何分布）',
      base: 'jiangnan.lime', finish: 'lime-trowel',
      defaults: { age: 0.55, chips: 0, streaks: 0, grime: 0.25, damp: 0, moss: 0.03, trowel: 0.12  },
    }, owner));
  check(engine.registerMaterialBase({
    id: 'jiangnan.wrought-iron', family: 'metal', subclass: 'iron', region: '江南', label: '江南锻铁',
    say: '本地锻铁：近黑的暗褐底（锻造留下的氧化皮）、表面细微起伏、粗糙度有变化；锻痕 / 砂眼由做法层给，铁锈由做旧层给',

    micro: function (p) { return { mm: 0.4, dark: 0.06 * p.scale, light: 0, mid: 0, amp: 0.08, bump: 0.00005, round: 1, cubic: 1 }; },
    params: {
      tileM: { type: 'number', def: 0.15, min: 0.03, max: 2 },
      scale: { type: 'number', def: 0.7, min: 0, max: 1 },
      scratches: { type: 'number', def: 0.6, min: 0, max: 1 },
      warpMm: { type: 'number', def: 0.35, min: 0, max: 2 },
    },
    paint: function (S, p) {
      var n = S.n, at = S.at, vt = S.vt, ft = S.ft, mkN = S.mkN, mkF = S.mkF, field = S.field, sst = S.sst;
      var T = Math.max(0.01, p.tileM), x, y, i;
      S.col = S.color.slice(); S.tileM = T;
      S.corr = { k: 1, rgb: [146, 74, 40], thin: [83, 57, 47], pit: [52, 33, 27], ref: [61, 52, 48], rough: 0.18 };
      S.patina = { k: 0.45, rgb: [58, 46, 40], rough: 0.2 };
      S.touch = 0.6;
      var FW = mkF(3, 2, 2201), FWS = mkF(2, 3, 2203);
      var WF = field(function (u, v) { return (ft(FW, u, v) - 0.5) + 0.35 * (ft(FWS, u, v) - 0.5); });
      var FR1 = mkF(Math.max(4, Math.round(T / 0.012)), 2, 2211), FR2 = mkN(Math.max(8, Math.round(T / 0.002)), Math.max(8, Math.round(T / 0.002)), 2213), FR3 = mkN(Math.max(8, n >> 2), Math.max(8, n >> 2), 2215);
      var H = S.H, HF = S.HF, LB = S.LB, RB = S.RB, FI = S.FI, DG = S.DG, sc = p.scale;
      var VSC = S.mkV(Math.max(2, Math.round(T * 1000 / SCALE_CRACK.cellMm)), 2221), NSC = mkN(Math.max(2, Math.round(T / 0.03)), Math.max(2, Math.round(T / 0.03)), 2223);
      for (y = 0; y < n; y++) for (S.setRow(y), x = 0; x < n; x++) {
        S.setCol(x);
        i = y * n + x;
        var u = (x + 0.5) / n, v = (y + 0.5) / n;
        var w = at(WF) * p.warpMm / 1000 * METAL_RELIEF;
        var r1 = ft(FR1, u, v) - 0.5, r2 = vt(FR2, u, v) - 0.5, r3 = vt(FR3, u, v) - 0.5;
        H[i] = 0.5 + w;
        HF[i] = (r2 * 0.006 + r3 * 0.003) * (0.5 + sc);
        var peel = sst(0.55, 0.7, at(WF) * 0.8 + r1 * 0.5);
        RB[i] = 0.52 + 0.2 * sc - peel * 0.05 + r1 * 0.08 + r2 * 0.06 + r3 * 0.03;
        LB[i] = r2 * 0.06 + r3 * 0.07 + w * 0.6 + peel * 0.05;
        FI[i] = r2;
        var cv = S.vor(VSC, u, v), edge = cv.f2 - cv.f1, ck = sst(SCALE_CRACK.width, 0, edge) * sst(0.45, 0.6, vt(NSC, u, v)) * sc;
        if (ck > 0) { H[i] -= ck * SCALE_CRACK.depth * METAL_RELIEF; LB[i] -= ck * SCALE_CRACK.dark; RB[i] += ck * SCALE_CRACK.rough; if (ck > DG[i]) DG[i] = ck; }
      }
      metalScratches(S, p.scratches);
    },
  }, owner));
  check(engine.registerMaterialFinish({
    id: 'forged', families: ['metal'], label: '锻打',
    say: '铁匠 / 铜匠一锤锤打出的面：一片片圆钝浅坑，坑与坑压着边（锤花连成一片），坑里略暗',
    params: {
      hammer: { type: 'number', def: 0.35, min: 0, max: 1 },
      hammerMm: { type: 'number', def: 12, min: 2, max: 60 },
    },
    paint: function (S, p) {
      var n = S.n, vt = S.vt, mkN = S.mkN, hsh = S.hsh, T = Math.max(0.01, S.tileM);
      var cx = Math.max(2, Math.round(T * 1000 / p.hammerMm));
      var NJ = mkN(8, 8, 2301), VH = S.mkV(cx, 2311), TP = S.TP, TA = S.TA, x, y;
      S.tool = { h: -1.6, l: -0.06, r: 0.12 };
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
        var i = y * n + x, u = (x + 0.5) / n, v = (y + 0.5) / n;
        var hv = S.vor(VH, u, v), id = hv.id;
        var rad = 0.75 + 0.35 * hsh(id, 3, 2307), d = hv.f1 / rad;
        if (d >= 1) continue;
        TP[i] = 1 - d * d;
        TA[i] = p.hammer * (0.45 + 0.55 * hsh(id, 4, 2309)) * (0.9 + 0.2 * (vt(NJ, u, v) - 0.5));
      }
    },
  }, owner));
  check(engine.registerLayeredTexture({
      id: 'iron.forged', version: 1, desc: '铁活：江南锻铁 × 锻打 × 做旧（铰链、包角、门钉；锈从划痕与孔洞起）',
      base: 'jiangnan.wrought-iron', finish: 'forged',
      defaults: { chips: 0, moss: 0, streaks: 0 },
    }, owner));
}

// 原构件的参数表和算子树，由引擎在每次构建时求值。
const parts = {
  "G04": {
    "params": {
      "span": {"type":"number","def":4,"min":1,"max":20},
      "baseH": {"type":"number","def":0.6,"min":0.1,"max":1.2},
      "inset": {"type":"number","def":0.02,"min":-0.1,"max":0.1},
      "courseH": {"type":"number","def":0.18,"min":0.1,"max":0.3},
      "blockLen": {"type":"number","def":0.5,"min":0.3,"max":0.8},
      "cobbleSize": {"type":"number","def":0.14,"min":0.08,"max":0.22},
      "capTh": {"type":"number","def":0.06,"min":0.03,"max":0.1},
      "cap": {"type":"integer","def":1,"min":0,"max":1},
      "wetLine": {"type":"number","def":0,"min":-1,"max":2},
      "mossRise": {"type":"number","def":0.12,"min":0.05,"max":0.2},
      "style": {"type":"string","def":"ashlar","enum":["ashlar","cobble","rammed","waterfront"]},
      "deck": {"type":"number","def":0,"min":0,"max":12},
      "material": {"type":"string","def":"stone-qing"},
      "wetMaterial": {"type":"string","def":"stone-wet"},
      "mossMaterial": {"type":"string","def":"moss"},
      "joint": {"type":"number","def":0.012,"min":0.004,"max":0.03},
      "jointDepth": {"type":"number","def":0.015,"min":0.004,"max":0.06},
      "jointMaterial": {"type":"string","def":"mortar-lime"},
      "chipDepth": {"type":"number","def":0.006,"min":0.002,"max":0.02}
    },
    "ops": {
      "$pick": {
        "on": {"$expr":"deck > 0"},
        "cases": {
          "1": {
            "$chunk": {
              "size": 100,
              "of": [
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$param":"span"},"height":{"$param":"baseH"},"depth":{"$param":"deck"}},
                  "material": {"$param":"material"},
                  "transform": {"position":[0,{"$expr":"baseH/2"},0]}
                },
                {
                  "type": "transform",
                  "transform": {"position":[0,0,{"$expr":"deck/2"}]},
                  "child": {
                    "type": "merge",
                    "children": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"span"},"height":{"$expr":"courseH*max(1, round(baseH/courseH))"},"depth":{"$expr":"0.10 - jointDepth"}},
                        "material": {"$param":"jointMaterial"},
                        "transform": {"position":[0,{"$expr":"courseH*max(1, round(baseH/courseH))/2"},{"$expr":"(0.10 - jointDepth)/2"}]}
                      },
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"max(1, round(baseH/courseH))"}]},
                          "as": "k",
                          "child": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(1, round(span/blockLen) + 1)"}]},
                              "as": "b",
                              "child": {
                                "$when": {
                                  "if": {
                                    "$expr": "(-span/2 + blockLen*b + (k % 2)*blockLen*0.5 <= span/2) * (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) > 0.01) * (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint >= 0.001)"
                                  },
                                  "then": {
                                    "$when": {
                                      "if": {"$expr":"k >= max(1, round(baseH/courseH)) - 1"},
                                      "then": [
                                        {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint"},
                                            "height": {"$expr":"courseH - joint"},
                                            "depth": 0.1,
                                            "edge": "chipped",
                                            "edgeSize": {"$param":"chipDepth"},
                                            "edgeMask": 8
                                          },
                                          "material": {"$param":"material"},
                                          "transform": {
                                            "position": [{"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},{"$expr":"courseH*(k + 0.5)"},0.05]
                                          },
                                          "group": "chips"
                                        },
                                        {
                                          "type": "BoxGeometry",
                                          "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint"},"height":{"$expr":"courseH - joint"},"depth":0.1},
                                          "material": {"$param":"material"},
                                          "transform": {
                                            "position": [{"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},{"$expr":"courseH*(k + 0.5)"},0.05]
                                          },
                                          "group": "blockFar"
                                        }
                                      ],
                                      "else": {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint"},"height":{"$expr":"courseH - joint"},"depth":0.1},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [{"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},{"$expr":"courseH*(k + 0.5)"},0.05]
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "type": "transform",
                  "transform": {"position":[0,0,{"$expr":"-deck/2"}],"rotation":[0,3.141592653589793,0]},
                  "child": {
                    "type": "merge",
                    "children": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"span"},"height":{"$expr":"courseH*max(1, round(baseH/courseH))"},"depth":{"$expr":"0.10 - jointDepth"}},
                        "material": {"$param":"jointMaterial"},
                        "transform": {"position":[0,{"$expr":"courseH*max(1, round(baseH/courseH))/2"},{"$expr":"(0.10 - jointDepth)/2"}]}
                      },
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"max(1, round(baseH/courseH))"}]},
                          "as": "k",
                          "child": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(1, round(span/blockLen) + 1)"}]},
                              "as": "b",
                              "child": {
                                "$when": {
                                  "if": {
                                    "$expr": "(-span/2 + blockLen*b + (k % 2)*blockLen*0.5 <= span/2) * (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) > 0.01) * (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint >= 0.001)"
                                  },
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint"},"height":{"$expr":"courseH - joint"},"depth":0.1},
                                    "material": {"$param":"material"},
                                    "transform": {
                                      "position": [{"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},{"$expr":"courseH*(k + 0.5)"},0.05]
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "type": "transform",
                  "transform": {"position":[{"$expr":"span/2"},0,0],"rotation":[0,1.5707963267948966,0]},
                  "child": {
                    "type": "merge",
                    "children": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"deck"},"height":{"$expr":"courseH*max(1, round(baseH/courseH))"},"depth":{"$expr":"0.10 - jointDepth"}},
                        "material": {"$param":"jointMaterial"},
                        "transform": {"position":[0,{"$expr":"courseH*max(1, round(baseH/courseH))/2"},{"$expr":"(0.10 - jointDepth)/2"}]}
                      },
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"max(1, round(baseH/courseH))"}]},
                          "as": "k",
                          "child": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(1, round(deck/blockLen) + 1)"}]},
                              "as": "b",
                              "child": {
                                "$when": {
                                  "if": {
                                    "$expr": "(-deck/2 + blockLen*b + (k % 2)*blockLen*0.5 <= deck/2) * (min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)) > 0.01) * (min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint >= 0.001)"
                                  },
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint"},"height":{"$expr":"courseH - joint"},"depth":0.1},
                                    "material": {"$param":"material"},
                                    "transform": {
                                      "position": [{"$expr":"-deck/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},{"$expr":"courseH*(k + 0.5)"},0.05]
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "type": "transform",
                  "transform": {"position":[{"$expr":"-span/2"},0,0],"rotation":[0,-1.5707963267948966,0]},
                  "child": {
                    "type": "merge",
                    "children": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"deck"},"height":{"$expr":"courseH*max(1, round(baseH/courseH))"},"depth":{"$expr":"0.10 - jointDepth"}},
                        "material": {"$param":"jointMaterial"},
                        "transform": {"position":[0,{"$expr":"courseH*max(1, round(baseH/courseH))/2"},{"$expr":"(0.10 - jointDepth)/2"}]}
                      },
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"max(1, round(baseH/courseH))"}]},
                          "as": "k",
                          "child": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(1, round(deck/blockLen) + 1)"}]},
                              "as": "b",
                              "child": {
                                "$when": {
                                  "if": {
                                    "$expr": "(-deck/2 + blockLen*b + (k % 2)*blockLen*0.5 <= deck/2) * (min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)) > 0.01) * (min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint >= 0.001)"
                                  },
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)) - joint"},"height":{"$expr":"courseH - joint"},"depth":0.1},
                                    "material": {"$param":"material"},
                                    "transform": {
                                      "position": [{"$expr":"-deck/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, deck/2 - (-deck/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},{"$expr":"courseH*(k + 0.5)"},0.05]
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "$when": {
                    "if": {"$param":"cap"},
                    "then": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"span + 0.08"},"height":{"$param":"capTh"},"depth":0.16},
                        "material": {"$param":"material"},
                        "transform": {"position":[0,{"$expr":"baseH + capTh/2"},{"$expr":"deck/2 + 0.02"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"span + 0.08"},"height":{"$param":"capTh"},"depth":0.16},
                        "material": {"$param":"material"},
                        "transform": {"position":[0,{"$expr":"baseH + capTh/2"},{"$expr":"-deck/2 - 0.02"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":0.16,"height":{"$param":"capTh"},"depth":{"$expr":"deck + 0.08"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"span/2 + 0.02"},{"$expr":"baseH + capTh/2"},0]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":0.16,"height":{"$param":"capTh"},"depth":{"$expr":"deck + 0.08"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"-span/2 - 0.02"},{"$expr":"baseH + capTh/2"},0]}
                      }
                    ]
                  }
                }
              ]
            }
          }
        },
        "default": {
          "$chunk": {
            "size": 100,
            "of": [
              {
                "$pick": {
                  "on": {"$param":"style"},
                  "cases": {
                    "cobble": [
                      {
                        "type": "array",
                        "count": {"$expr":"max(2, round(baseH/(cobbleSize*0.72)))"},
                        "step": [0,{"$expr":"cobbleSize*0.72"},0],
                        "child": {
                          "type": "array",
                          "count": {"$expr":"max(3, round(span/(cobbleSize*1.05)))"},
                          "step": [{"$expr":"cobbleSize*1.05"},0,0],
                          "child": {
                            "type": "DodecahedronGeometry",
                            "parameters": {"radius":{"$expr":"cobbleSize*0.62"},"detail":0},
                            "material": {"$param":"material"},
                            "transform": {"position":[0,0,{"$expr":"(-inset) + 0.12*0.55"}],"scale":[1,0.7,0.55]}
                          }
                        }
                      }
                    ],
                    "rammed": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$param":"span"},"height":{"$param":"baseH"},"depth":{"$expr":"0.12*2.2"}},
                        "material": "rammed-earth",
                        "transform": {"position":[0,{"$expr":"baseH/2"},{"$expr":"(-inset)"}],"rotation":[{"$expr":"-atan(1/1.3)*0.5"},0,0]}
                      },
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"max(3, round(baseH/0.12))"}]},
                          "as": "L",
                          "child": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$param":"span"},"height":0.012,"depth":0.02},
                            "material": "rammed-earth",
                            "transform": {"position":[0,{"$expr":"(baseH/max(3, round(baseH/0.12)))*(L + 0.5)"},{"$expr":"(-inset) + 0.12*1.1"}]}
                          }
                        }
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":0.45,"height":0.16,"depth":0.1},
                        "material": "soil",
                        "transform": {"position":[{"$expr":"span*0.18"},0.08,{"$expr":"(-inset) + 0.12*1.05"}]}
                      }
                    ],
                    "waterfront": [
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"max(1, round(baseH/courseH))"}]},
                          "as": "k",
                          "child": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(1, round(span/blockLen) + 1)"}]},
                              "as": "b",
                              "child": {
                                "$when": {
                                  "if": {"$expr":"(-span/2 + blockLen*b + (k % 2)*blockLen*0.5 <= span/2) * (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) > 0.01)"},
                                  "then": {
                                    "$when": {
                                      "if": {"$expr":"k >= max(1, round(baseH/courseH)) - 1"},
                                      "then": [
                                        {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5))*0.98"},
                                            "height": {"$expr":"courseH*0.96"},
                                            "depth": {"$expr":"0.12"},
                                            "edge": "chipped",
                                            "edgeSize": {"$param":"chipDepth"},
                                            "edgeMask": 8
                                          },
                                          "material": {"$param":"material"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},
                                              {"$expr":"courseH*(k + 0.5)"},
                                              {"$expr":"(-inset) + 0.12/2"}
                                            ]
                                          },
                                          "group": "chips"
                                        },
                                        {
                                          "type": "BoxGeometry",
                                          "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5))*0.98"},"height":{"$expr":"courseH*0.96"},"depth":{"$expr":"0.12"}},
                                          "material": {"$param":"material"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},
                                              {"$expr":"courseH*(k + 0.5)"},
                                              {"$expr":"(-inset) + 0.12/2"}
                                            ]
                                          },
                                          "group": "blockFar"
                                        }
                                      ],
                                      "else": {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5))*0.98"},"height":{"$expr":"courseH*0.96"},"depth":{"$expr":"0.12"}},
                                        "material": {"$when":{"if":{"$expr":"courseH*(k + 0.5) < wetLine"},"then":{"$param":"wetMaterial"},"else":{"$param":"material"}}},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},
                                            {"$expr":"courseH*(k + 0.5)"},
                                            {"$expr":"(-inset) + 0.12/2"}
                                          ]
                                        }
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"blockLen*0.6"},"height":{"$expr":"courseH*1.9"},"depth":{"$expr":"0.12*1.1"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"-span/2 + blockLen*0.3"},{"$expr":"courseH*0.95"},{"$expr":"(-inset) + 0.12/2"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"blockLen*0.6"},"height":{"$expr":"courseH*1.9"},"depth":{"$expr":"0.12*1.1"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"span/2 - blockLen*0.3"},{"$expr":"courseH*0.95"},{"$expr":"(-inset) + 0.12/2"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$param":"span"},"height":0.02,"depth":0.012},
                        "material": {"$param":"wetMaterial"},
                        "transform": {"position":[0,{"$param":"wetLine"},{"$expr":"(-inset) + 0.12 + 0.006"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$param":"span"},"height":{"$param":"mossRise"},"depth":0.014},
                        "material": {"$param":"mossMaterial"},
                        "transform": {"position":[0,{"$expr":"wetLine + mossRise/2"},{"$expr":"(-inset) + 0.12 + 0.004"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"span - 2*jointDepth"},"height":{"$expr":"courseH*max(1, round(baseH/courseH)) - jointDepth"},"depth":{"$expr":"0.12 - jointDepth"}},
                        "material": {"$param":"jointMaterial"},
                        "transform": {"position":[0,{"$expr":"(courseH*max(1, round(baseH/courseH)) - jointDepth)/2"},{"$expr":"(-inset) + (0.12 - jointDepth)/2"}]}
                      }
                    ]
                  },
                  "default": [
                    {
                      "$each": {
                        "over": {"$range":[0,{"$expr":"max(1, round(baseH/courseH))"}]},
                        "as": "k",
                        "child": {
                          "$each": {
                            "over": {"$range":[0,{"$expr":"max(1, round(span/blockLen) + 1)"}]},
                            "as": "b",
                            "child": {
                              "$when": {
                                "if": {"$expr":"(-span/2 + blockLen*b + (k % 2)*blockLen*0.5 <= span/2) * (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)) > 0.01)"},
                                "then": {
                                  "$when": {
                                    "if": {"$expr":"k >= max(1, round(baseH/courseH)) - 1"},
                                    "then": [
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {
                                          "width": {"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5))*0.98"},
                                          "height": {"$expr":"courseH*0.96"},
                                          "depth": {"$expr":"0.12"},
                                          "edge": "chipped",
                                          "edgeSize": {"$param":"chipDepth"},
                                          "edgeMask": 8
                                        },
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},
                                            {"$expr":"courseH*(k + 0.5)"},
                                            {"$expr":"(-inset) + 0.12/2"}
                                          ]
                                        },
                                        "group": "chips"
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5))*0.98"},"height":{"$expr":"courseH*0.96"},"depth":{"$expr":"0.12"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},
                                            {"$expr":"courseH*(k + 0.5)"},
                                            {"$expr":"(-inset) + 0.12/2"}
                                          ]
                                        },
                                        "group": "blockFar"
                                      }
                                    ],
                                    "else": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5))*0.98"},"height":{"$expr":"courseH*0.96"},"depth":{"$expr":"0.12"}},
                                      "material": {"$param":"material"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"-span/2 + blockLen*b + (k % 2)*blockLen*0.5 + (min(blockLen, span/2 - (-span/2 + blockLen*b + (k % 2)*blockLen*0.5)))/2"},
                                          {"$expr":"courseH*(k + 0.5)"},
                                          {"$expr":"(-inset) + 0.12/2"}
                                        ]
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"blockLen*0.6"},"height":{"$expr":"courseH*1.9"},"depth":{"$expr":"0.12*1.1"}},
                      "material": {"$param":"material"},
                      "transform": {"position":[{"$expr":"-span/2 + blockLen*0.3"},{"$expr":"courseH*0.95"},{"$expr":"(-inset) + 0.12/2"}]}
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"blockLen*0.6"},"height":{"$expr":"courseH*1.9"},"depth":{"$expr":"0.12*1.1"}},
                      "material": {"$param":"material"},
                      "transform": {"position":[{"$expr":"span/2 - blockLen*0.3"},{"$expr":"courseH*0.95"},{"$expr":"(-inset) + 0.12/2"}]}
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"span - 2*jointDepth"},"height":{"$expr":"courseH*max(1, round(baseH/courseH)) - jointDepth"},"depth":{"$expr":"0.12 - jointDepth"}},
                      "material": {"$param":"jointMaterial"},
                      "transform": {"position":[0,{"$expr":"(courseH*max(1, round(baseH/courseH)) - jointDepth)/2"},{"$expr":"(-inset) + (0.12 - jointDepth)/2"}]}
                    }
                  ]
                }
              },
              {
                "$when": {
                  "if": {"$param":"cap"},
                  "then": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$expr":"span + 0.04"},"height":{"$param":"capTh"},"depth":{"$expr":"0.12 + 0.04"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"baseH + capTh/2"},{"$expr":"(-inset) + 0.12/2 - 0.01"}]}
                  }
                }
              }
            ]
          }
        }
      }
    }
  },
  "G49": {
    "params": {
      "wallLen": {"type":"number","def":4,"min":0.1,"max":24},
      "wallH": {"type":"number","def":3,"min":0.3,"max":9},
      "outerTh": {"type":"number","def":0.02,"min":0,"max":0.05},
      "coreTh": {"type":"number","def":0.34,"min":0.06,"max":0.6},
      "innerTh": {"type":"number","def":0,"min":0,"max":0.05},
      "baseH": {"type":"number","def":0.3,"min":0,"max":0.6},
      "baseOut": {"type":"number","def":0.02,"min":0,"max":0.05},
      "wetH": {"type":"number","def":0,"min":0,"max":0.05},
      "runoff": {"type":"integer","def":0,"min":0,"max":16},
      "dampH": {"type":"number","def":0,"min":0,"max":1.2},
      "stainMaterial": {"type":"string","def":"plaster-stain"},
      "peelH": {"type":"number","def":0,"min":0,"max":2},
      "peelCell": {"type":"number","def":0.13,"min":0.04,"max":0.4},
      "patchN": {"type":"integer","def":3,"min":0,"max":3},
      "patchY0": {"type":"number","def":0,"min":0,"max":4},
      "patchY1": {"type":"number","def":0,"min":0,"max":6},
      "patchHMin": {"type":"number","def":0.2,"min":0.05,"max":1},
      "patchHMax": {"type":"number","def":0.5,"min":0.05,"max":1.5},
      "peelSeed": {"type":"integer","def":1,"min":0,"max":999},
      "openings": {"type":"list","def":[]},
      "plasterMaterial": {"type":"string","def":"plaster"},
      "coreMaterial": {"type":"string","def":"brick-grey"},
      "baseMaterial": {"type":"string","def":"stone-blue"},
      "innerMaterial": {"type":"string","def":""}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$fold": {
            "over": {"$param":"openings"},
            "init": {"cursor":{"$expr":"-wallLen/2"}},
            "step": {
              "emit": [
                {
                  "$when": {
                    "if": {"$expr":"(x - w/2) > (cursor + 0.001)"},
                    "then": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {
                          "width": {
                            "$expr": "(((x - w/2) - (abs((x - w/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) - ((cursor) + (abs((cursor) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))"
                          },
                          "height": {"$expr":"((wallH) - (0))"},
                          "depth": {"$param":"coreTh"}
                        },
                        "material": {"$param":"coreMaterial"},
                        "transform": {
                          "position": [
                            {
                              "$expr": "((((cursor) + (abs((cursor) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) + ((x - w/2) - (abs((x - w/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))/2)"
                            },
                            {"$expr":"(((0) + (wallH))/2)"},
                            {"$expr":"-outerTh - coreTh/2"}
                          ]
                        },
                        "group": "core"
                      },
                      {
                        "$when": {
                          "if": {"$expr":"innerTh > 0.0005"},
                          "then": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"((x - w/2) - (cursor))"},"height":{"$expr":"((wallH) - (0))"},"depth":{"$param":"innerTh"}},
                            "material": {"$pick":{"on":{"$param":"innerMaterial"},"cases":{"":{"$param":"plasterMaterial"}},"default":{"$param":"innerMaterial"}}},
                            "transform": {"position":[{"$expr":"(((cursor) + (x - w/2))/2)"},{"$expr":"(((0) + (wallH))/2)"},{"$expr":"-outerTh - coreTh - innerTh/2"}]},
                            "group": "inner"
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"outerTh > 0.0005"},
                          "then": {
                            "$when": {
                              "if": {"$expr":"(peelH > 0.0005) + (patchY1 > 0.05) > 0.5"},
                              "then": {
                                "$each": {
                                  "over": {"$range":[0,{"$expr":"max(1, round(((x - w/2) - (cursor))/peelCell))"}]},
                                  "as": "k",
                                  "child": [
                                    {
                                      "$when": {
                                        "if": {
                                          "$expr": "(((((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))) - (max(0, baseH))) > 0.001"
                                        },
                                        "then": {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))"},
                                            "height": {
                                              "$expr": "((((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))) - (max(0, baseH))"
                                            },
                                            "depth": {"$param":"outerTh"}
                                          },
                                          "material": {"$param":"plasterMaterial"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell))))"},
                                              {
                                                "$expr": "((max(0, baseH)) + ((((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))))/2"
                                              },
                                              {"$expr":"-outerTh/2"}
                                            ]
                                          },
                                          "group": "skin"
                                        }
                                      }
                                    },
                                    {
                                      "$when": {
                                        "if": {
                                          "$expr": "((((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2)))>0)*((wallH) - (max(((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))) > 0.001"
                                        },
                                        "then": {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))"},
                                            "height": {
                                              "$expr": "(wallH) - (max(((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))"
                                            },
                                            "depth": {"$param":"outerTh"}
                                          },
                                          "material": {"$param":"plasterMaterial"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell))))"},
                                              {
                                                "$expr": "((max(((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((cursor) + (k + 0.5)*(((x - w/2) - (cursor))/max(1, round(((x - w/2) - (cursor))/peelCell)))) - (cursor + ((x - w/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001)))))) + (wallH))/2"
                                              },
                                              {"$expr":"-outerTh/2"}
                                            ]
                                          },
                                          "group": "skin"
                                        }
                                      }
                                    }
                                  ]
                                }
                              },
                              "else": {
                                "$when": {
                                  "if": {"$expr":"((wallH) - max(0, baseH)) > 0.001"},
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((x - w/2) - (cursor))"},"height":{"$expr":"(wallH) - max(0, baseH)"},"depth":{"$param":"outerTh"}},
                                    "material": {"$param":"plasterMaterial"},
                                    "transform": {"position":[{"$expr":"(((cursor) + (x - w/2))/2)"},{"$expr":"(max(0, baseH) + (wallH))/2"},{"$expr":"-outerTh/2"}]},
                                    "group": "skin"
                                  }
                                }
                              }
                            }
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"baseH > ((0) + 0.001)"},
                          "then": {
                            "$when": {
                              "if": {"$expr":"wetH > 0.0005"},
                              "then": {
                                "type": "merge",
                                "children": [
                                  {
                                    "$when": {
                                      "if": {"$expr":"(min(baseH, wallH) - (0) - wetH) > 0.001"},
                                      "then": {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"((x - w/2) - (cursor))"},"height":{"$expr":"min(baseH, wallH) - (0) - wetH"},"depth":{"$expr":"outerTh + baseOut"}},
                                        "material": {"$param":"baseMaterial"},
                                        "transform": {"position":[{"$expr":"(((cursor) + (x - w/2))/2)"},{"$expr":"((0) + min(baseH, wallH) - wetH)/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                        "group": "base"
                                      }
                                    }
                                  },
                                  {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((x - w/2) - (cursor))"},"height":{"$param":"wetH"},"depth":{"$param":"outerTh"}},
                                    "material": {"$param":"baseMaterial"},
                                    "transform": {"position":[{"$expr":"(((cursor) + (x - w/2))/2)"},{"$expr":"min(baseH, wallH) - wetH/2"},{"$expr":"-outerTh/2"}]},
                                    "group": "base"
                                  }
                                ]
                              },
                              "else": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"((x - w/2) - (cursor))"},"height":{"$expr":"min(baseH, wallH) - (0)"},"depth":{"$expr":"outerTh + baseOut"}},
                                "material": {"$param":"baseMaterial"},
                                "transform": {"position":[{"$expr":"(((cursor) + (x - w/2))/2)"},{"$expr":"((0) + min(baseH, wallH))/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                "group": "base"
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"y0 > 0.001"},
                    "then": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {
                          "width": {
                            "$expr": "(((x + w/2) - (abs((x + w/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) - ((x - w/2) + (abs((x - w/2) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))"
                          },
                          "height": {"$expr":"((y0) - (0))"},
                          "depth": {"$param":"coreTh"}
                        },
                        "material": {"$param":"coreMaterial"},
                        "transform": {
                          "position": [
                            {
                              "$expr": "((((x - w/2) + (abs((x - w/2) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) + ((x + w/2) - (abs((x + w/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))/2)"
                            },
                            {"$expr":"(((0) + (y0))/2)"},
                            {"$expr":"-outerTh - coreTh/2"}
                          ]
                        },
                        "group": "core"
                      },
                      {
                        "$when": {
                          "if": {"$expr":"innerTh > 0.0005"},
                          "then": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"((y0) - (0))"},"depth":{"$param":"innerTh"}},
                            "material": {"$pick":{"on":{"$param":"innerMaterial"},"cases":{"":{"$param":"plasterMaterial"}},"default":{"$param":"innerMaterial"}}},
                            "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"(((0) + (y0))/2)"},{"$expr":"-outerTh - coreTh - innerTh/2"}]},
                            "group": "inner"
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"outerTh > 0.0005"},
                          "then": {
                            "$when": {
                              "if": {"$expr":"(peelH > 0.0005) + (patchY1 > 0.05) > 0.5"},
                              "then": {
                                "$each": {
                                  "over": {"$range":[0,{"$expr":"max(1, round(((x + w/2) - (x - w/2))/peelCell))"}]},
                                  "as": "k",
                                  "child": [
                                    {
                                      "$when": {
                                        "if": {
                                          "$expr": "(((((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(y0))) - (max(0, baseH))) > 0.001"
                                        },
                                        "then": {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))"},
                                            "height": {
                                              "$expr": "((((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(y0))) - (max(0, baseH))"
                                            },
                                            "depth": {"$param":"outerTh"}
                                          },
                                          "material": {"$param":"plasterMaterial"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell))))"},
                                              {
                                                "$expr": "((max(0, baseH)) + ((((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(y0))))/2"
                                              },
                                              {"$expr":"-outerTh/2"}
                                            ]
                                          },
                                          "group": "skin"
                                        }
                                      }
                                    },
                                    {
                                      "$when": {
                                        "if": {
                                          "$expr": "((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2)))>0)*((y0) - (max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))) > 0.001"
                                        },
                                        "then": {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))"},
                                            "height": {
                                              "$expr": "(y0) - (max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))"
                                            },
                                            "depth": {"$param":"outerTh"}
                                          },
                                          "material": {"$param":"plasterMaterial"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell))))"},
                                              {
                                                "$expr": "((max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001)))))) + (y0))/2"
                                              },
                                              {"$expr":"-outerTh/2"}
                                            ]
                                          },
                                          "group": "skin"
                                        }
                                      }
                                    }
                                  ]
                                }
                              },
                              "else": {
                                "$when": {
                                  "if": {"$expr":"((y0) - max(0, baseH)) > 0.001"},
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"(y0) - max(0, baseH)"},"depth":{"$param":"outerTh"}},
                                    "material": {"$param":"plasterMaterial"},
                                    "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"(max(0, baseH) + (y0))/2"},{"$expr":"-outerTh/2"}]},
                                    "group": "skin"
                                  }
                                }
                              }
                            }
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"baseH > ((0) + 0.001)"},
                          "then": {
                            "$when": {
                              "if": {"$expr":"wetH > 0.0005"},
                              "then": {
                                "type": "merge",
                                "children": [
                                  {
                                    "$when": {
                                      "if": {"$expr":"(min(baseH, y0) - (0) - wetH) > 0.001"},
                                      "then": {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"min(baseH, y0) - (0) - wetH"},"depth":{"$expr":"outerTh + baseOut"}},
                                        "material": {"$param":"baseMaterial"},
                                        "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"((0) + min(baseH, y0) - wetH)/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                        "group": "base"
                                      }
                                    }
                                  },
                                  {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$param":"wetH"},"depth":{"$param":"outerTh"}},
                                    "material": {"$param":"baseMaterial"},
                                    "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"min(baseH, y0) - wetH/2"},{"$expr":"-outerTh/2"}]},
                                    "group": "base"
                                  }
                                ]
                              },
                              "else": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"min(baseH, y0) - (0)"},"depth":{"$expr":"outerTh + baseOut"}},
                                "material": {"$param":"baseMaterial"},
                                "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"((0) + min(baseH, y0))/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                "group": "base"
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"(y0 + h) < (wallH - 0.001)"},
                    "then": [
                      {
                        "type": "BoxGeometry",
                        "parameters": {
                          "width": {
                            "$expr": "(((x + w/2) - (abs((x + w/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) - ((x - w/2) + (abs((x - w/2) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))"
                          },
                          "height": {"$expr":"((wallH) - (y0 + h))"},
                          "depth": {"$param":"coreTh"}
                        },
                        "material": {"$param":"coreMaterial"},
                        "transform": {
                          "position": [
                            {
                              "$expr": "((((x - w/2) + (abs((x - w/2) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) + ((x + w/2) - (abs((x + w/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))/2)"
                            },
                            {"$expr":"(((y0 + h) + (wallH))/2)"},
                            {"$expr":"-outerTh - coreTh/2"}
                          ]
                        },
                        "group": "core"
                      },
                      {
                        "$when": {
                          "if": {"$expr":"innerTh > 0.0005"},
                          "then": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"((wallH) - (y0 + h))"},"depth":{"$param":"innerTh"}},
                            "material": {"$pick":{"on":{"$param":"innerMaterial"},"cases":{"":{"$param":"plasterMaterial"}},"default":{"$param":"innerMaterial"}}},
                            "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"(((y0 + h) + (wallH))/2)"},{"$expr":"-outerTh - coreTh - innerTh/2"}]},
                            "group": "inner"
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"outerTh > 0.0005"},
                          "then": {
                            "$when": {
                              "if": {"$expr":"(peelH > 0.0005) + (patchY1 > 0.05) > 0.5"},
                              "then": {
                                "$each": {
                                  "over": {"$range":[0,{"$expr":"max(1, round(((x + w/2) - (x - w/2))/peelCell))"}]},
                                  "as": "k",
                                  "child": [
                                    {
                                      "$when": {
                                        "if": {
                                          "$expr": "(((((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))) - (max(y0 + h, baseH))) > 0.001"
                                        },
                                        "then": {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))"},
                                            "height": {
                                              "$expr": "((((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))) - (max(y0 + h, baseH))"
                                            },
                                            "depth": {"$param":"outerTh"}
                                          },
                                          "material": {"$param":"plasterMaterial"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell))))"},
                                              {
                                                "$expr": "((max(y0 + h, baseH)) + ((((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))))/2"
                                              },
                                              {"$expr":"-outerTh/2"}
                                            ]
                                          },
                                          "group": "skin"
                                        }
                                      }
                                    },
                                    {
                                      "$when": {
                                        "if": {
                                          "$expr": "((((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2)))>0)*((wallH) - (max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))) > 0.001"
                                        },
                                        "then": {
                                          "type": "BoxGeometry",
                                          "parameters": {
                                            "width": {"$expr":"(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))"},
                                            "height": {
                                              "$expr": "(wallH) - (max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))"
                                            },
                                            "depth": {"$param":"outerTh"}
                                          },
                                          "material": {"$param":"plasterMaterial"},
                                          "transform": {
                                            "position": [
                                              {"$expr":"((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell))))"},
                                              {
                                                "$expr": "((max(((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((x - w/2) + (k + 0.5)*(((x + w/2) - (x - w/2))/max(1, round(((x + w/2) - (x - w/2))/peelCell)))) - (x - w/2 + ((x + w/2) - (x - w/2))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(y0 + h, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001)))))) + (wallH))/2"
                                              },
                                              {"$expr":"-outerTh/2"}
                                            ]
                                          },
                                          "group": "skin"
                                        }
                                      }
                                    }
                                  ]
                                }
                              },
                              "else": {
                                "$when": {
                                  "if": {"$expr":"((wallH) - max(y0 + h, baseH)) > 0.001"},
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"(wallH) - max(y0 + h, baseH)"},"depth":{"$param":"outerTh"}},
                                    "material": {"$param":"plasterMaterial"},
                                    "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"(max(y0 + h, baseH) + (wallH))/2"},{"$expr":"-outerTh/2"}]},
                                    "group": "skin"
                                  }
                                }
                              }
                            }
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"baseH > ((y0 + h) + 0.001)"},
                          "then": {
                            "$when": {
                              "if": {"$expr":"wetH > 0.0005"},
                              "then": {
                                "type": "merge",
                                "children": [
                                  {
                                    "$when": {
                                      "if": {"$expr":"(min(baseH, wallH) - (y0 + h) - wetH) > 0.001"},
                                      "then": {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"min(baseH, wallH) - (y0 + h) - wetH"},"depth":{"$expr":"outerTh + baseOut"}},
                                        "material": {"$param":"baseMaterial"},
                                        "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"((y0 + h) + min(baseH, wallH) - wetH)/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                        "group": "base"
                                      }
                                    }
                                  },
                                  {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$param":"wetH"},"depth":{"$param":"outerTh"}},
                                    "material": {"$param":"baseMaterial"},
                                    "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"min(baseH, wallH) - wetH/2"},{"$expr":"-outerTh/2"}]},
                                    "group": "base"
                                  }
                                ]
                              },
                              "else": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"((x + w/2) - (x - w/2))"},"height":{"$expr":"min(baseH, wallH) - (y0 + h)"},"depth":{"$expr":"outerTh + baseOut"}},
                                "material": {"$param":"baseMaterial"},
                                "transform": {"position":[{"$expr":"(((x - w/2) + (x + w/2))/2)"},{"$expr":"((y0 + h) + min(baseH, wallH))/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                "group": "base"
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                }
              ],
              "next": {"cursor":{"$when":{"if":{"$expr":"(x + w/2) > cursor"},"then":{"$expr":"x + w/2"},"else":{"$expr":"cursor"}}}}
            },
            "after": {
              "$when": {
                "if": {"$expr":"cursor < (wallLen/2 - 0.001)"},
                "then": [
                  {
                    "type": "BoxGeometry",
                    "parameters": {
                      "width": {
                        "$expr": "(((wallLen/2) - (abs((wallLen/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) - ((cursor) + (abs((cursor) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))"
                      },
                      "height": {"$expr":"((wallH) - (0))"},
                      "depth": {"$param":"coreTh"}
                    },
                    "material": {"$param":"coreMaterial"},
                    "transform": {
                      "position": [
                        {
                          "$expr": "((((cursor) + (abs((cursor) + wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)) + ((wallLen/2) - (abs((wallLen/2) - wallLen/2) < 0.0005) * ((outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001) * outerTh)))/2)"
                        },
                        {"$expr":"(((0) + (wallH))/2)"},
                        {"$expr":"-outerTh - coreTh/2"}
                      ]
                    },
                    "group": "core"
                  },
                  {
                    "$when": {
                      "if": {"$expr":"innerTh > 0.0005"},
                      "then": {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"((wallLen/2) - (cursor))"},"height":{"$expr":"((wallH) - (0))"},"depth":{"$param":"innerTh"}},
                        "material": {"$pick":{"on":{"$param":"innerMaterial"},"cases":{"":{"$param":"plasterMaterial"}},"default":{"$param":"innerMaterial"}}},
                        "transform": {"position":[{"$expr":"(((cursor) + (wallLen/2))/2)"},{"$expr":"(((0) + (wallH))/2)"},{"$expr":"-outerTh - coreTh - innerTh/2"}]},
                        "group": "inner"
                      }
                    }
                  },
                  {
                    "$when": {
                      "if": {"$expr":"outerTh > 0.0005"},
                      "then": {
                        "$when": {
                          "if": {"$expr":"(peelH > 0.0005) + (patchY1 > 0.05) > 0.5"},
                          "then": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(1, round(((wallLen/2) - (cursor))/peelCell))"}]},
                              "as": "k",
                              "child": [
                                {
                                  "$when": {
                                    "if": {
                                      "$expr": "(((((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))) - (max(0, baseH))) > 0.001"
                                    },
                                    "then": {
                                      "type": "BoxGeometry",
                                      "parameters": {
                                        "width": {"$expr":"(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))"},
                                        "height": {
                                          "$expr": "((((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))) - (max(0, baseH))"
                                        },
                                        "depth": {"$param":"outerTh"}
                                      },
                                      "material": {"$param":"plasterMaterial"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell))))"},
                                          {
                                            "$expr": "((max(0, baseH)) + ((((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0)*(max(((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*(((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))))) + (1 - ((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))) > 0))*(wallH))))/2"
                                          },
                                          {"$expr":"-outerTh/2"}
                                        ]
                                      },
                                      "group": "skin"
                                    }
                                  }
                                },
                                {
                                  "$when": {
                                    "if": {
                                      "$expr": "((((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1)) + ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2)))>0)*((wallH) - (max(((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))) > 0.001"
                                    },
                                    "then": {
                                      "type": "BoxGeometry",
                                      "parameters": {
                                        "width": {"$expr":"(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))"},
                                        "height": {
                                          "$expr": "(wallH) - (max(((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001))))))"
                                        },
                                        "depth": {"$param":"outerTh"}
                                      },
                                      "material": {"$param":"plasterMaterial"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell))))"},
                                          {
                                            "$expr": "((max(((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.16666666666666666) + 0.10*(abs(sin(peelSeed*78.233 + 1.1)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 2.3))))*(abs(sin(peelSeed*78.233 + 5.3)) > 0.22)*(patchN > 0))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 3.7))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 4.9)))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.5) + 0.10*(abs(sin(peelSeed*78.233 + 38.819)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 40.019))))*(abs(sin(peelSeed*78.233 + 43.019)) > 0.22)*(patchN > 1))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 41.419000000000004))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 42.619)))), ((abs(((cursor) + (k + 0.5)*(((wallLen/2) - (cursor))/max(1, round(((wallLen/2) - (cursor))/peelCell)))) - (cursor + ((wallLen/2) - (cursor))*(0.10 + 0.80*(0.8333333333333334) + 0.10*(abs(sin(peelSeed*78.233 + 76.538)) - 0.5)))) < (0.075 + 0.175*abs(sin(peelSeed*78.233 + 77.738))))*(abs(sin(peelSeed*78.233 + 80.738)) > 0.22)*(patchN > 2))*((((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)) + (((patchY1 > 0.05)*(patchY1) + (1 - (patchY1 > 0.05))*(baseH + peelH)) - ((patchY1 > 0.05)*(patchY0) + (1 - (patchY1 > 0.05))*max(0, baseH)))*abs(sin(peelSeed*78.233 + 79.138))) + (patchHMin + (patchHMax - patchHMin)*abs(sin(peelSeed*78.233 + 80.33800000000001)))))) + (wallH))/2"
                                          },
                                          {"$expr":"-outerTh/2"}
                                        ]
                                      },
                                      "group": "skin"
                                    }
                                  }
                                }
                              ]
                            }
                          },
                          "else": {
                            "$when": {
                              "if": {"$expr":"((wallH) - max(0, baseH)) > 0.001"},
                              "then": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"((wallLen/2) - (cursor))"},"height":{"$expr":"(wallH) - max(0, baseH)"},"depth":{"$param":"outerTh"}},
                                "material": {"$param":"plasterMaterial"},
                                "transform": {"position":[{"$expr":"(((cursor) + (wallLen/2))/2)"},{"$expr":"(max(0, baseH) + (wallH))/2"},{"$expr":"-outerTh/2"}]},
                                "group": "skin"
                              }
                            }
                          }
                        }
                      }
                    }
                  },
                  {
                    "$when": {
                      "if": {"$expr":"baseH > ((0) + 0.001)"},
                      "then": {
                        "$when": {
                          "if": {"$expr":"wetH > 0.0005"},
                          "then": {
                            "type": "merge",
                            "children": [
                              {
                                "$when": {
                                  "if": {"$expr":"(min(baseH, wallH) - (0) - wetH) > 0.001"},
                                  "then": {
                                    "type": "BoxGeometry",
                                    "parameters": {"width":{"$expr":"((wallLen/2) - (cursor))"},"height":{"$expr":"min(baseH, wallH) - (0) - wetH"},"depth":{"$expr":"outerTh + baseOut"}},
                                    "material": {"$param":"baseMaterial"},
                                    "transform": {"position":[{"$expr":"(((cursor) + (wallLen/2))/2)"},{"$expr":"((0) + min(baseH, wallH) - wetH)/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                                    "group": "base"
                                  }
                                }
                              },
                              {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"((wallLen/2) - (cursor))"},"height":{"$param":"wetH"},"depth":{"$param":"outerTh"}},
                                "material": {"$param":"baseMaterial"},
                                "transform": {"position":[{"$expr":"(((cursor) + (wallLen/2))/2)"},{"$expr":"min(baseH, wallH) - wetH/2"},{"$expr":"-outerTh/2"}]},
                                "group": "base"
                              }
                            ]
                          },
                          "else": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"((wallLen/2) - (cursor))"},"height":{"$expr":"min(baseH, wallH) - (0)"},"depth":{"$expr":"outerTh + baseOut"}},
                            "material": {"$param":"baseMaterial"},
                            "transform": {"position":[{"$expr":"(((cursor) + (wallLen/2))/2)"},{"$expr":"((0) + min(baseH, wallH))/2"},{"$expr":"(baseOut - outerTh)/2"}]},
                            "group": "base"
                          }
                        }
                      }
                    }
                  }
                ]
              }
            }
          }
        },
        {
          "$when": {
            "if": {"$expr":"runoff > 0.5"},
            "then": {
              "$each": {
                "over": {"$range":[0,{"$expr":"runoff*2"}]},
                "as": "q",
                "child": {
                  "type": "BoxGeometry",
                  "parameters": {
                    "width": {"$expr":"((0.020 + 0.030*abs(sin(peelSeed*53.3 + 3.7))))*(1 - 0.4*(q - 2*floor(q/2)))"},
                    "height": {
                      "$expr": "(((((wallH) - 0.004)) - (((((wallH) - max(0, baseH)))*(0.30 + 0.40*abs(sin(peelSeed*47.1 + 2.3)))))*(0.55*(q - 2*floor(q/2))))) - (((((wallH) - 0.004)) - (((((wallH) - max(0, baseH)))*(0.30 + 0.40*abs(sin(peelSeed*47.1 + 2.3)))))*(0.55*(q - 2*floor(q/2)) + 0.45)))"
                    },
                    "depth": {"$expr":"0.001"}
                  },
                  "material": {"$param":"stainMaterial"},
                  "transform": {
                    "position": [
                      {"$expr":"((-wallLen/2) + (((wallLen/2)) - ((-wallLen/2)))*((floor(q/2) + 0.5)/max(1, runoff) + 0.07*(abs(sin(peelSeed*31.7 + 1.1)) - 0.5)))"},
                      {
                        "$expr": "((((((wallH) - 0.004)) - (((((wallH) - max(0, baseH)))*(0.30 + 0.40*abs(sin(peelSeed*47.1 + 2.3)))))*(0.55*(q - 2*floor(q/2)) + 0.45))) + (((((wallH) - 0.004)) - (((((wallH) - max(0, baseH)))*(0.30 + 0.40*abs(sin(peelSeed*47.1 + 2.3)))))*(0.55*(q - 2*floor(q/2))))))/2"
                      },
                      {"$expr":"0.0005"}
                    ]
                  },
                  "group": "stain"
                }
              }
            }
          }
        },
        {
          "$when": {
            "if": {"$expr":"dampH > 0.0005"},
            "then": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"wallLen"},"height":{"$param":"dampH"},"depth":{"$expr":"0.001"}},
              "material": {"$param":"stainMaterial"},
              "transform": {"position":[0,{"$expr":"max(0, baseH) + dampH/2"},{"$expr":"0.0005"}]},
              "group": "stain"
            }
          }
        },
        {
          "$when": {
            "if": {"$expr":"(outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001)"},
            "then": {
              "type": "transform",
              "transform": {
                "position": [{"$expr":"-1*(wallLen/2 - outerTh/2)"},{"$expr":"(max(0, baseH) + wallH)/2"},{"$expr":"-(outerTh + coreTh + innerTh)/2"}],
                "rotation": [0,{"$expr":"-1*3.141592653589793/2"},0]
              },
              "child": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"outerTh + coreTh + innerTh"},"height":{"$expr":"wallH - max(0, baseH)"},"depth":{"$param":"outerTh"}},
                "material": {"$param":"plasterMaterial"},
                "transform": {"position":[0,0,0]},
                "group": "skin"
              }
            }
          }
        },
        {
          "$when": {
            "if": {"$expr":"(outerTh > 0.0005) * ((wallH - max(0, baseH)) > 0.001)"},
            "then": {
              "type": "transform",
              "transform": {
                "position": [{"$expr":"1*(wallLen/2 - outerTh/2)"},{"$expr":"(max(0, baseH) + wallH)/2"},{"$expr":"-(outerTh + coreTh + innerTh)/2"}],
                "rotation": [0,{"$expr":"1*3.141592653589793/2"},0]
              },
              "child": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"outerTh + coreTh + innerTh"},"height":{"$expr":"wallH - max(0, baseH)"},"depth":{"$param":"outerTh"}},
                "material": {"$param":"plasterMaterial"},
                "transform": {"position":[0,0,0]},
                "group": "skin"
              }
            }
          }
        }
      ]
    }
  },
  "G29": {
    "params": {
      "w": {"type":"number","def":6.3,"min":2,"max":14},
      "rise": {"type":"number","def":1.71,"min":0.4,"max":5},
      "peakAt": {"type":"number","def":0.5,"min":0.2,"max":0.8},
      "d": {"type":"number","def":0.36,"min":0.12,"max":0.6}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "extrudeLinear",
          "profile": [[{"$expr":"-w/2"},0],[{"$expr":"w/2"},0],[{"$expr":"-w/2 + w*peakAt"},{"$param":"rise"}]],
          "depth": {"$param":"d"},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"plaster"},"default":{"$param":"material"}}},
          "transform": {"position":[0,0,{"$expr":"-d/2"}]}
        },
        {
          "type": "extrudeLinear",
          "profile": [
            [{"$expr":"-w/2"},0],
            [{"$expr":"-w/2 + 0.06"},0],
            [{"$expr":"-w/2 + w*peakAt"},{"$expr":"rise - 0.05"}],
            [{"$expr":"w/2 - 0.06"},0],
            [{"$expr":"w/2"},0],
            [{"$expr":"-w/2 + w*peakAt"},{"$param":"rise"}]
          ],
          "depth": {"$expr":"d + 0.03"},
          "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"plaster-stain"},"default":{"$param":"capMaterial"}}},
          "transform": {"position":[0,0,{"$expr":"-(d + 0.03)/2"}]}
        }
      ]
    }
  },
  "G86": {
    "params": {
      "w": {"type":"number","def":0.45,"min":0.3,"max":0.8},
      "h": {"type":"number","def":0.45,"min":0.25,"max":0.9},
      "out": {"type":"number","def":0.12,"min":0.05,"max":0.3},
      "courses": {"type":"number","def":3,"min":2,"max":6},
      "capH": {"type":"number","def":0.06,"min":0.03,"max":0.12}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$each": {
            "over": {"$range":[0,{"$param":"courses"}]},
            "as": "i",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"w"},"height":{"$expr":"(h - capH)/courses"},"depth":{"$expr":"0.06 + out*(i + 1)/courses"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"plaster"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"(i + 0.5)*(h - capH)/courses"},{"$expr":"(out*(i + 1)/courses - 0.06)/2"}]}
            }
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"w + 0.04"},"height":{"$param":"capH"},"depth":{"$expr":"0.06 + out + 0.03"}},
          "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"tile-old"},"default":{"$param":"capMaterial"}}},
          "transform": {"position":[0,{"$expr":"h - capH/2"},{"$expr":"(out + 0.03 - 0.06)/2"}]}
        }
      ]
    }
  },
  "G27": {
    "params": {
      "w": {"type":"number","def":1.4,"min":0.6,"max":2.4},
      "h": {"type":"number","def":1.45,"min":0.6,"max":2.4},
      "frameW": {"type":"number","def":0.08,"min":0.05,"max":0.14},
      "d": {"type":"number","def":0.05,"min":0.03,"max":0.08},
      "sillOut": {"type":"number","def":0.1,"min":0.04,"max":0.16},
      "material": {"type":"string","def":"wood-dark"},
      "miter": {"type":"integer","def":0,"min":0,"max":1}
    },
    "ops": {
      "$when": {
        "if": {"$expr":"miter > 0"},
        "then": {
          "type": "merge",
          "children": [
            {
              "type": "ShapeExtrudeGeometry",
              "material": {"$param":"material"},
              "parameters": {
                "outer": [[{"$expr":"-w/2 - frameW"},{"$expr":"0"}],[{"$expr":"-w/2"},{"$expr":"0"}],[{"$expr":"-w/2"},{"$expr":"h"}],[{"$expr":"-w/2 - frameW"},{"$expr":"h + frameW"}]],
                "depth": {"$expr":"d*1.2 - 0.002"},
                "edge": "sharp"
              },
              "transform": {"position":[0,0,{"$expr":"0.005 - d*0.6"}]}
            },
            {
              "type": "ShapeExtrudeGeometry",
              "material": {"$param":"material"},
              "parameters": {
                "outer": [[{"$expr":"w/2"},{"$expr":"0"}],[{"$expr":"w/2 + frameW"},{"$expr":"0"}],[{"$expr":"w/2 + frameW"},{"$expr":"h + frameW"}],[{"$expr":"w/2"},{"$expr":"h"}]],
                "depth": {"$expr":"d*1.2 - 0.002"},
                "edge": "sharp"
              },
              "transform": {"position":[0,0,{"$expr":"0.005 - d*0.6"}]}
            },
            {
              "type": "ShapeExtrudeGeometry",
              "material": {"$param":"material"},
              "parameters": {
                "outer": [
                  [{"$expr":"-w/2 - frameW + 0.0014"},{"$expr":"h + frameW"}],
                  [{"$expr":"-w/2 + 0.0014"},{"$expr":"h"}],
                  [{"$expr":"w/2 - 0.0014"},{"$expr":"h"}],
                  [{"$expr":"w/2 + frameW - 0.0014"},{"$expr":"h + frameW"}]
                ],
                "depth": {"$expr":"d*1.2"},
                "edge": "sharp"
              },
              "transform": {"position":[0,0,{"$expr":"0.005 - d*0.6"}]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w + frameW*2 + 0.10"},"height":0.06,"depth":{"$expr":"d + sillOut"}},
              "material": {"$pick":{"on":{"$param":"sillMaterial"},"cases":{"":"stone-grey"},"default":{"$param":"sillMaterial"}}},
              "transform": {"position":[0,-0.03,{"$expr":"sillOut/2"}]}
            }
          ]
        },
        "else": {
          "type": "merge",
          "children": [
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"frameW"},"height":{"$expr":"h + frameW"},"depth":{"$param":"d"}},
              "material": {"$param":"material"},
              "transform": {"position":[{"$expr":"-w/2 - frameW + frameW/2"},{"$expr":"(h + frameW)/2"},0]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"frameW"},"height":{"$expr":"h + frameW"},"depth":{"$param":"d"}},
              "material": {"$param":"material"},
              "transform": {"position":[{"$expr":"w/2 + frameW - frameW/2"},{"$expr":"(h + frameW)/2"},0]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w + frameW*2 + 0.06"},"height":{"$expr":"frameW*1.3"},"depth":{"$expr":"d*1.2"}},
              "material": {"$param":"material"},
              "transform": {"position":[0,{"$expr":"h + frameW*0.65"},0.005]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w + frameW*2 + 0.10"},"height":0.06,"depth":{"$expr":"d + sillOut"}},
              "material": {"$pick":{"on":{"$param":"sillMaterial"},"cases":{"":"stone-grey"},"default":{"$param":"sillMaterial"}}},
              "transform": {"position":[0,-0.03,{"$expr":"sillOut/2"}]}
            }
          ]
        }
      }
    }
  },
  "G01": {
    "params": {
      "w": {"type":"number","def":1,"min":0.9,"max":1.2},
      "h": {"type":"number","def":2.1,"min":1.8,"max":2.4},
      "thickness": {"type":"number","def":0.06,"min":0.04,"max":0.08},
      "planks": {"type":"integer","def":4,"min":3,"max":5},
      "seamW": {"type":"number","def":0.004,"min":0.002,"max":0.006},
      "sillH": {"type":"number","def":0.16,"min":0.12,"max":0.2},
      "openDeg": {"type":"number","def":0,"min":0,"max":45},
      "droop": {"type":"number","def":0,"min":0,"max":0.12},
      "style": {"type":"string","def":"plank","enum":["plank","lattice","halfHang"]}
    },
    "ops": {
      "$pick": {
        "on": {"$param":"style"},
        "cases": {
          "lattice": {
            "type": "merge",
            "children": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.09,"height":{"$param":"h"},"depth":0.1},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[{"$expr":"-w/2 + 0.09/2"},{"$expr":"h/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.09,"height":{"$param":"h"},"depth":0.1},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[{"$expr":"w/2 - 0.09/2"},{"$expr":"h/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":0.1,"depth":0.1},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"h - 0.1/2"},0]}
              },
              {
                "type": "transform",
                "transform": {"position":[{"$expr":"-(w - 0.09*2)/2"},{"$expr":"sillH + (h - sillH - 0.1)/2"},0],"rotation":[0,{"$expr":"openDeg*3.141592653589793/180"},0]},
                "child": {
                  "type": "transform",
                  "transform": {"position":[{"$expr":"(w - 0.09*2)/2"},0,0]},
                  "child": {
                    "type": "merge",
                    "children": [
                      {
                        "type": "transform",
                        "transform": {"position":[0,{"$expr":"-(h - sillH - 0.1)/2"},0]},
                        "child": {
                          "type": "merge",
                          "children": [
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":0.06,"depth":{"$param":"thickness"}},
                              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                              "transform": {"position":[0,{"$expr":"(h - sillH - 0.1) - 0.03"},0]}
                            },
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":0.08,"depth":{"$param":"thickness"}},
                              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                              "transform": {"position":[0,{"$expr":"((h - sillH - 0.1)*0.40) + 0.04"},0]}
                            },
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":{"$expr":"((h - sillH - 0.1)*0.40)"},"depth":{"$param":"thickness"}},
                              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                              "transform": {"position":[0,{"$expr":"((h - sillH - 0.1)*0.40)/2"},0]}
                            },
                            {
                              "$each": {
                                "over": {"$range":[0,{"$expr":"max(3, round((w - 0.09*2)/0.16)) + 1"}]},
                                "as": "ci",
                                "child": {
                                  "type": "BoxGeometry",
                                  "parameters": {"width":0.018,"height":{"$expr":"((h - sillH - 0.1) - ((h - sillH - 0.1)*0.40) - 0.14)"},"depth":{"$expr":"thickness*0.6"}},
                                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                                  "transform": {
                                    "position": [
                                      {"$expr":"-(w - 0.09*2)/2 + ((w - 0.09*2)/max(3, round((w - 0.09*2)/0.16)))*ci"},
                                      {"$expr":"((h - sillH - 0.1)*0.40) + 0.08 + ((h - sillH - 0.1) - ((h - sillH - 0.1)*0.40) - 0.14)/2"},
                                      0
                                    ]
                                  }
                                }
                              }
                            },
                            {
                              "$each": {
                                "over": {"$range":[0,{"$expr":"max(3, round(((h - sillH - 0.1) - ((h - sillH - 0.1)*0.40) - 0.14)/0.16)) + 1"}]},
                                "as": "ri",
                                "child": {
                                  "type": "BoxGeometry",
                                  "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":0.018,"depth":{"$expr":"thickness*0.6"}},
                                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                                  "transform": {
                                    "position": [
                                      0,
                                      {"$expr":"((h - sillH - 0.1)*0.40) + 0.08 + (((h - sillH - 0.1) - ((h - sillH - 0.1)*0.40) - 0.14)/max(3, round(((h - sillH - 0.1) - ((h - sillH - 0.1)*0.40) - 0.14)/0.16)))*ri"},
                                      0
                                    ]
                                  }
                                }
                              }
                            }
                          ]
                        }
                      },
                      {
                        "type": "TorusGeometry",
                        "parameters": {"radius":0.055,"tube":0.011,"radialSegments":8,"tubularSegments":16},
                        "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                        "transform": {"position":[{"$expr":"(w - 0.09*2)/2 - 0.14"},0.02,{"$expr":"thickness/2 + 0.012"}],"rotation":[1.5707963267948966,0,0]}
                      },
                      {
                        "type": "CylinderGeometry",
                        "parameters": {"radiusTop":0.022,"radiusBottom":0.022,"height":0.1,"radialSegments":8},
                        "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                        "transform": {"position":[{"$expr":"-(w - 0.09*2)/2 + 0.03"},{"$expr":"(h - sillH - 0.1)/2 - 0.06"},0]}
                      },
                      {
                        "type": "CylinderGeometry",
                        "parameters": {"radiusTop":0.022,"radiusBottom":0.022,"height":0.1,"radialSegments":8},
                        "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                        "transform": {"position":[{"$expr":"-(w - 0.09*2)/2 + 0.03"},{"$expr":"-(h - sillH - 0.1)/2 + 0.06"},0]}
                      }
                    ]
                  }
                }
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"w + 0.06"},"height":{"$param":"sillH"},"depth":{"$expr":"thickness*1.6"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"sillH/2"},0.02]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"w + 0.06"},"height":0.02,"depth":{"$expr":"thickness*1.6 + 0.02"}},
                "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                "transform": {"position":[0,{"$expr":"sillH + 0.01"},0.02]}
              }
            ]
          },
          "halfHang": {
            "type": "merge",
            "children": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.09,"height":{"$param":"h"},"depth":0.1},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[{"$expr":"-w/2 + 0.09/2"},{"$expr":"h/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.09,"height":{"$param":"h"},"depth":0.1},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[{"$expr":"w/2 - 0.09/2"},{"$expr":"h/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":0.1,"depth":0.1},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"h - 0.1/2"},0]}
              },
              {
                "type": "transform",
                "transform": {
                  "position": [{"$expr":"-(w - 0.09*2)/2"},{"$expr":"sillH + (h - sillH - 0.1)/2"},0],
                  "rotation": [0,{"$expr":"openDeg*3.141592653589793/180"},{"$when":{"if":{"$expr":"droop > 0"},"then":{"$expr":"-(droop/max(0.5, (w - 0.09*2)))*0.9"},"else":0}}]
                },
                "child": {
                  "type": "transform",
                  "transform": {"position":[{"$expr":"(w - 0.09*2)/2"},0,0]},
                  "child": {
                    "type": "merge",
                    "children": [
                      {
                        "$each": {
                          "over": {"$range":[0,{"$expr":"round(planks)"}]},
                          "as": "i",
                          "child": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"(((w - 0.09*2) - seamW*(round(planks) - 1))/round(planks))"},"height":{"$expr":"(h - sillH - 0.1)"},"depth":{"$param":"thickness"}},
                            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                            "transform": {
                              "position": [
                                {"$expr":"-(w - 0.09*2)/2 + (((w - 0.09*2) - seamW*(round(planks) - 1))/round(planks))/2 + i*((((w - 0.09*2) - seamW*(round(planks) - 1))/round(planks)) + seamW)"},
                                0,
                                {"$when":{"if":{"$expr":"i%2"},"then":0.004,"else":-0.003}}
                              ]
                            }
                          }
                        }
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":0.07,"depth":{"$expr":"thickness + 0.012"}},
                        "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                        "transform": {"position":[0,{"$expr":"(h - sillH - 0.1)/2 - 0.18"},0]}
                      },
                      {
                        "type": "TorusGeometry",
                        "parameters": {"radius":0.055,"tube":0.011,"radialSegments":8,"tubularSegments":16},
                        "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                        "transform": {"position":[{"$expr":"(w - 0.09*2)/2 - 0.14"},0.02,{"$expr":"thickness/2 + 0.012"}],"rotation":[1.5707963267948966,0,0]}
                      },
                      {
                        "type": "CylinderGeometry",
                        "parameters": {"radiusTop":0.022,"radiusBottom":0.022,"height":0.1,"radialSegments":8},
                        "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                        "transform": {"position":[{"$expr":"-(w - 0.09*2)/2 + 0.03"},{"$expr":"(h - sillH - 0.1)/2 - 0.06"},0]}
                      },
                      {
                        "type": "CylinderGeometry",
                        "parameters": {"radiusTop":0.022,"radiusBottom":0.022,"height":0.1,"radialSegments":8},
                        "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                        "transform": {"position":[{"$expr":"-(w - 0.09*2)/2 + 0.03"},{"$expr":"-(h - sillH - 0.1)/2 + 0.06"},0]}
                      }
                    ]
                  }
                }
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"w + 0.06"},"height":{"$param":"sillH"},"depth":{"$expr":"thickness*1.6"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"sillH/2"},0.02]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"w + 0.06"},"height":0.02,"depth":{"$expr":"thickness*1.6 + 0.02"}},
                "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                "transform": {"position":[0,{"$expr":"sillH + 0.01"},0.02]}
              }
            ]
          }
        },
        "default": {
          "type": "merge",
          "children": [
            {
              "type": "BoxGeometry",
              "parameters": {"width":0.09,"height":{"$param":"h"},"depth":0.1},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"-w/2 + 0.09/2"},{"$expr":"h/2"},0]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":0.09,"height":{"$param":"h"},"depth":0.1},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"w/2 - 0.09/2"},{"$expr":"h/2"},0]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"w"},"height":0.1,"depth":0.1},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"h - 0.1/2"},0]}
            },
            {
              "type": "transform",
              "transform": {"position":[{"$expr":"-(w - 0.09*2)/2"},{"$expr":"sillH + (h - sillH - 0.1)/2"},0],"rotation":[0,{"$expr":"openDeg*3.141592653589793/180"},0]},
              "child": {
                "type": "transform",
                "transform": {"position":[{"$expr":"(w - 0.09*2)/2"},0,0]},
                "child": {
                  "type": "merge",
                  "children": [
                    {
                      "$each": {
                        "over": {"$range":[0,{"$expr":"round(planks)"}]},
                        "as": "i",
                        "child": {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$expr":"(((w - 0.09*2) - seamW*(round(planks) - 1))/round(planks))"},"height":{"$expr":"(h - sillH - 0.1)"},"depth":{"$param":"thickness"}},
                          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                          "transform": {
                            "position": [{"$expr":"-(w - 0.09*2)/2 + (((w - 0.09*2) - seamW*(round(planks) - 1))/round(planks))/2 + i*((((w - 0.09*2) - seamW*(round(planks) - 1))/round(planks)) + seamW)"},0,0]
                          }
                        }
                      }
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":0.07,"depth":{"$expr":"thickness + 0.012"}},
                      "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                      "transform": {"position":[0,{"$expr":"(h - sillH - 0.1)/2 - 0.18"},0]}
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(w - 0.09*2)"},"height":0.07,"depth":{"$expr":"thickness + 0.012"}},
                      "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                      "transform": {"position":[0,{"$expr":"-(h - sillH - 0.1)/2 + 0.18"},0]}
                    },
                    {
                      "type": "TorusGeometry",
                      "parameters": {"radius":0.055,"tube":0.011,"radialSegments":8,"tubularSegments":16},
                      "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                      "transform": {"position":[{"$expr":"(w - 0.09*2)/2 - 0.14"},0.02,{"$expr":"thickness/2 + 0.012"}],"rotation":[1.5707963267948966,0,0]}
                    },
                    {
                      "type": "CylinderGeometry",
                      "parameters": {"radiusTop":0.022,"radiusBottom":0.022,"height":0.1,"radialSegments":8},
                      "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                      "transform": {"position":[{"$expr":"-(w - 0.09*2)/2 + 0.03"},{"$expr":"(h - sillH - 0.1)/2 - 0.06"},0]}
                    },
                    {
                      "type": "CylinderGeometry",
                      "parameters": {"radiusTop":0.022,"radiusBottom":0.022,"height":0.1,"radialSegments":8},
                      "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
                      "transform": {"position":[{"$expr":"-(w - 0.09*2)/2 + 0.03"},{"$expr":"-(h - sillH - 0.1)/2 + 0.06"},0]}
                    }
                  ]
                }
              }
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w + 0.06"},"height":{"$param":"sillH"},"depth":{"$expr":"thickness*1.6"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"sillH/2"},0.02]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w + 0.06"},"height":0.02,"depth":{"$expr":"thickness*1.6 + 0.02"}},
              "material": {"$pick":{"on":{"$param":"ironMaterial"},"cases":{"":"iron-dark"},"default":{"$param":"ironMaterial"}}},
              "transform": {"position":[0,{"$expr":"sillH + 0.01"},0.02]}
            }
          ]
        }
      }
    }
  },
  "G36": {
    "params": {
      "len": {"type":"number","def":1,"min":0.4,"max":4},
      "h": {"type":"number","def":0.12,"min":0.06,"max":0.2},
      "d": {"type":"number","def":0.3,"min":0.15,"max":0.45},
      "chamfer": {"type":"number","def":0.015,"min":0,"max":0.03},
      "wear": {"type":"number","def":0.4,"min":0,"max":1}
    },
    "ops": {
      "$when": {
        "if": {"$expr":"chamfer < 0.002"},
        "then": {
          "type": "merge",
          "children": [
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"len"},"height":{"$param":"h"},"depth":{"$param":"d"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"stone-blue"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"h/2"},0]}
            },
            {
              "$when": {
                "if": {"$expr":"0.012*wear > 0.002"},
                "then": {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"len*0.5"},"height":0.004,"depth":{"$expr":"d*0.9"}},
                  "material": {"$pick":{"on":{"$param":"wornMaterial"},"cases":{"":"stone-grey"},"default":{"$param":"wornMaterial"}}},
                  "transform": {"position":[0,{"$expr":"h - 0.002"},0]}
                }
              }
            },
            {
              "$each": {
                "over": [-1,1],
                "as": "s",
                "child": {
                  "type": "BoxGeometry",
                  "parameters": {"width":0.06,"height":0.004,"depth":0.06},
                  "material": {"$pick":{"on":{"$param":"wornMaterial"},"cases":{"":"stone-grey"},"default":{"$param":"wornMaterial"}}},
                  "transform": {"position":[{"$expr":"s*(len/2 - 0.05)"},{"$expr":"h - 0.002"},0]}
                }
              }
            }
          ]
        },
        "else": {
          "type": "merge",
          "children": [
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"len"},"height":{"$expr":"h - chamfer"},"depth":{"$param":"d"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"stone-blue"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"(h - chamfer)/2"},0]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"(len - len*0.5)/2"},"height":{"$param":"chamfer"},"depth":{"$expr":"d - chamfer*2"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"stone-blue"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"-len/2 + (len - len*0.5)/2/2"},{"$expr":"h - chamfer/2"},0]}
            },
            {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"(len - len*0.5)/2"},"height":{"$param":"chamfer"},"depth":{"$expr":"d - chamfer*2"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"stone-blue"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"len/2 - (len - len*0.5)/2/2"},{"$expr":"h - chamfer/2"},0]}
            },
            {
              "$when": {
                "if": {"$expr":"chamfer - 0.012*wear > 0.002"},
                "then": {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"len*0.5"},"height":{"$expr":"chamfer - 0.012*wear"},"depth":{"$expr":"d - chamfer*2"}},
                  "material": {"$pick":{"on":{"$param":"wornMaterial"},"cases":{"":"stone-grey"},"default":{"$param":"wornMaterial"}}},
                  "transform": {"position":[0,{"$expr":"h - chamfer/2 - 0.012*wear/2"},0]}
                }
              }
            },
            {
              "$each": {
                "over": [-1,1],
                "as": "s",
                "child": {
                  "type": "BoxGeometry",
                  "parameters": {"width":0.06,"height":0.004,"depth":0.06},
                  "material": {"$pick":{"on":{"$param":"wornMaterial"},"cases":{"":"stone-grey"},"default":{"$param":"wornMaterial"}}},
                  "transform": {"position":[{"$expr":"s*(len/2 - 0.05)"},{"$expr":"h + 0.002 - chamfer"},0]}
                }
              }
            }
          ]
        }
      }
    }
  },
  "G37": {
    "params": {
      "len": {"type":"number","def":1,"min":0.4,"max":4.5},
      "h": {"type":"number","def":0.24,"min":0.12,"max":0.4},
      "d": {"type":"number","def":0.12,"min":0.06,"max":0.25},
      "padH": {"type":"number","def":0.06,"min":0,"max":0.12}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"len"},"height":{"$param":"h"},"depth":{"$param":"d"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"h/2"},0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"len"},"height":0.018,"depth":{"$expr":"d + 0.012"}},
          "material": {"$pick":{"on":{"$param":"padMaterial"},"cases":{"":"wood-old"},"default":{"$param":"padMaterial"}}},
          "transform": {"position":[0,0.009,0]}
        },
        {
          "$when": {
            "if": {"$expr":"padH > 0.004"},
            "then": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"len"},"height":{"$param":"padH"},"depth":{"$expr":"d*0.6"}},
              "material": {"$pick":{"on":{"$param":"padMaterial"},"cases":{"":"wood-old"},"default":{"$param":"padMaterial"}}},
              "transform": {"position":[0,{"$expr":"h + padH/2"},{"$expr":"-d*0.1"}]}
            }
          }
        }
      ]
    }
  },
  "G59": {
    "params": {
      "span": {"type":"number","def":6,"min":1,"max":24},
      "slopeLen": {"type":"number","def":2.4,"min":1,"max":8},
      "slopeDeg": {"type":"number","def":26,"min":15,"max":40},
      "tileW": {"type":"number","def":0.18,"min":0.12,"max":0.26},
      "tileLen": {"type":"number","def":0.22,"min":0.16,"max":0.32},
      "lapPct": {"type":"number","def":0.35,"min":0.25,"max":0.55},
      "moss": {"type":"number","def":0.3,"min":0,"max":1},
      "dripH": {"type":"number","def":0.06,"min":0.02,"max":0.15},
      "ridgeLap": {"type":"number","def":0.04,"min":0,"max":0.1}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "type": "transform",
            "transform": {"position":[0,0,0],"rotation":[{"$expr":"-(slopeDeg*3.141592653589793/180)"},0,0]},
            "child": {
              "type": "transform",
              "transform": {"position":[0,{"$expr":"(0.023*cos(0.06) + ((max(0.09, tileLen*(1 - lapPct)))*1.62)/2*sin(0.06))"},0]},
              "child": {
                "$chunk": {
                  "size": 100,
                  "of": [
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"span"},"height":0.02,"depth":{"$param":"slopeLen"}},
                      "material": {"$pick":{"on":{"$param":"darkMaterial"},"cases":{"":"tile-dark"},"default":{"$param":"darkMaterial"}}},
                      "transform": {"position":[0,-0.012,{"$expr":"slopeLen/2"}]},
                      "group": "bed"
                    },
                    {
                      "group": "covering",
                      "type": "array",
                      "count": {"$expr":"max(2, round((slopeLen + ridgeLap - ((max(0.09, tileLen*(1 - lapPct)))*1.62))/(max(0.09, tileLen*(1 - lapPct)))) + 1)"},
                      "step": [
                        0,
                        0,
                        {
                          "$expr": "((slopeLen + ridgeLap - ((max(0.09, tileLen*(1 - lapPct)))*1.62))/(max(2, round((slopeLen + ridgeLap - ((max(0.09, tileLen*(1 - lapPct)))*1.62))/(max(0.09, tileLen*(1 - lapPct)))) + 1) - 1))"
                        }
                      ],
                      "child": {
                        "type": "array",
                        "count": {"$expr":"max(4, round(span/tileW))"},
                        "step": [{"$expr":"(span/max(4, round(span/tileW)))"},0,0],
                        "child": {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$expr":"(span/max(4, round(span/tileW)))*0.90"},"height":0.046,"depth":{"$expr":"((max(0.09, tileLen*(1 - lapPct)))*1.62)"}},
                          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}},
                          "transform": {"position":[{"$expr":"-span/2 + (span/max(4, round(span/tileW)))/2"},0,{"$expr":"((max(0.09, tileLen*(1 - lapPct)))*1.62)/2"}],"rotation":[0.06,0,0]}
                        }
                      }
                    },
                    {
                      "group": "caps",
                      "type": "array",
                      "count": {"$expr":"max(2, round((slopeLen + ridgeLap - ((max(0.09, tileLen*(1 - lapPct)))*1.62))/(max(0.09, tileLen*(1 - lapPct)))) + 1)"},
                      "step": [
                        0,
                        0,
                        {
                          "$expr": "((slopeLen + ridgeLap - ((max(0.09, tileLen*(1 - lapPct)))*1.62))/(max(2, round((slopeLen + ridgeLap - ((max(0.09, tileLen*(1 - lapPct)))*1.62))/(max(0.09, tileLen*(1 - lapPct)))) + 1) - 1))"
                        }
                      ],
                      "child": {
                        "type": "array",
                        "count": {"$expr":"max(4, round(span/tileW)) - 1"},
                        "step": [{"$expr":"(span/max(4, round(span/tileW)))"},0,0],
                        "child": {
                          "type": "CylinderGeometry",
                          "parameters": {
                            "radiusTop": {"$expr":"(span/max(4, round(span/tileW)))*0.36"},
                            "radiusBottom": {"$expr":"(span/max(4, round(span/tileW)))*0.36"},
                            "height": {"$expr":"((max(0.09, tileLen*(1 - lapPct)))*1.62)"},
                            "radialSegments": 6,
                            "heightSegments": 1,
                            "openEnded": true,
                            "thetaStart": 1.5707963267948966,
                            "thetaLength": 3.141592653589793
                          },
                          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}},
                          "transform": {
                            "position": [{"$expr":"-span/2 + (span/max(4, round(span/tileW)))"},{"$expr":"(span/max(4, round(span/tileW)))*0.06"},{"$expr":"((max(0.09, tileLen*(1 - lapPct)))*1.62)/2"}],
                            "rotation": [{"$expr":"1.5707963267948966 + 0.06"},0,0]
                          }
                        }
                      }
                    },
                    {
                      "$each": {
                        "over": {"$range":[0,{"$expr":"max(4, round(span/tileW)) - 1"}]},
                        "as": "k",
                        "child": {
                          "group": "eaves",
                          "type": "CylinderGeometry",
                          "parameters": {
                            "radiusTop": {"$expr":"(span/max(4, round(span/tileW)))*0.40"},
                            "radiusBottom": {"$expr":"(span/max(4, round(span/tileW)))*0.40"},
                            "height": 0.03,
                            "radialSegments": 10,
                            "thetaStart": 1.5707963267948966,
                            "thetaLength": 3.141592653589793
                          },
                          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}},
                          "transform": {"position":[{"$expr":"(-span/2 + (span/max(4, round(span/tileW)))*(k + 1))"},{"$expr":"(span/max(4, round(span/tileW)))*0.06"},0.015],"rotation":[1.5707963267948966,0,0]}
                        }
                      }
                    },
                    {
                      "$when": {
                        "if": {"$expr":"moss > 0"},
                        "then": [
                          {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"span*0.10"},"height":0.012,"depth":{"$expr":"slopeLen*0.09"}},
                            "material": {"$pick":{"on":{"$param":"mossMaterial"},"cases":{"":"tile-moss"},"default":{"$param":"mossMaterial"}}},
                            "transform": {"position":[{"$expr":"-span*0.26"},0.034,{"$expr":"slopeLen*0.82"}]},
                            "group": "moss"
                          },
                          {
                            "$when": {
                              "if": {"$expr":"moss >= 0.25"},
                              "then": [
                                {
                                  "type": "BoxGeometry",
                                  "parameters": {"width":{"$expr":"span*0.06"},"height":0.012,"depth":{"$expr":"slopeLen*0.06"}},
                                  "material": {"$pick":{"on":{"$param":"mossMaterial"},"cases":{"":"tile-moss"},"default":{"$param":"mossMaterial"}}},
                                  "transform": {"position":[{"$expr":"-span*0.08"},0.034,{"$expr":"slopeLen*0.66"}]},
                                  "group": "moss"
                                },
                                {
                                  "type": "BoxGeometry",
                                  "parameters": {"width":{"$expr":"span*0.05"},"height":0.012,"depth":{"$expr":"slopeLen*0.05"}},
                                  "material": {"$pick":{"on":{"$param":"mossMaterial"},"cases":{"":"tile-moss"},"default":{"$param":"mossMaterial"}}},
                                  "transform": {"position":[{"$expr":"span*0.22"},0.034,{"$expr":"slopeLen*0.74"}]},
                                  "group": "moss"
                                }
                              ]
                            }
                          }
                        ]
                      }
                    }
                  ]
                }
              }
            }
          },
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(4, round(span/tileW))"}]},
              "as": "k",
              "child": {
                "type": "transform",
                "transform": {"position":[0,0,-0.015]},
                "child": {
                  "type": "extrudeLinear",
                  "profile": [
                    [{"$expr":"(-span/2 + (span/max(4, round(span/tileW)))*(k + 0.5)) - (span/max(4, round(span/tileW)))*0.4"},0],
                    [{"$expr":"(-span/2 + (span/max(4, round(span/tileW)))*(k + 0.5))"},{"$expr":"-dripH"}],
                    [{"$expr":"(-span/2 + (span/max(4, round(span/tileW)))*(k + 0.5)) + (span/max(4, round(span/tileW)))*0.4"},0]
                  ],
                  "depth": 0.015,
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}}
                }
              }
            }
          }
        ]
      }
    }
  },
  "G38": {
    "params": {
      "w": {"type":"number","def":1,"min":0.3,"max":3.6},
      "h": {"type":"number","def":1,"min":0.2,"max":2.4},
      "d": {"type":"number","def":0.04,"min":0.02,"max":0.08},
      "boardW": {"type":"number","def":0.15,"min":0.08,"max":0.4},
      "batten": {"type":"number","def":0.06,"min":0.03,"max":0.12},
      "battens": {"type":"number","def":1,"min":0,"max":1},
      "gap": {"type":"number","def":0.004,"min":0,"max":0.015},
      "seamBack": {"type":"number","def":0,"min":0,"max":0.03}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "$op": {
              "name": "splitRun",
              "args": {
                "axis": "x",
                "fit": "round",
                "len": {"$param":"w"},
                "unit": {"$param":"boardW"},
                "seam": {"$param":"gap"},
                "w": 0,
                "h": {"$param":"h"},
                "d": {"$param":"d"},
                "x": {"$expr":"-w/2"},
                "y": {"$expr":"h/2"},
                "z": 0,
                "mat": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"seamBack > 0.0005"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$param":"h"},"depth":{"$param":"seamBack"}},
                "material": {"$pick":{"on":{"$param":"backMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"backMaterial"}}},
                "transform": {"position":[0,{"$expr":"h/2"},{"$expr":"-d/2 - seamBack/2"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"battens > 0.5"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$expr":"min(batten, h/4)"},"depth":0.016},
                "material": {"$pick":{"on":{"$param":"battenMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"battenMaterial"}}},
                "transform": {"position":[0,{"$expr":"min(batten, h/4)/2"},{"$expr":"d/2 + 0.008"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"battens > 0.5"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$expr":"min(batten, h/4)"},"depth":0.016},
                "material": {"$pick":{"on":{"$param":"battenMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"battenMaterial"}}},
                "transform": {"position":[0,{"$expr":"h - min(batten, h/4)/2"},{"$expr":"d/2 + 0.008"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"battens > 0.5"},
              "then": {
                "$when": {
                  "if": {"$expr":"h > 1.2"},
                  "then": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"w"},"height":{"$expr":"min(batten, h/4)"},"depth":0.016},
                    "material": {"$pick":{"on":{"$param":"battenMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"battenMaterial"}}},
                    "transform": {"position":[0,{"$expr":"h/2"},{"$expr":"d/2 + 0.008"}]}
                  }
                }
              }
            }
          }
        ]
      }
    }
  },
  "G46": {
    "params": {
      "w": {"type":"number","def":1,"min":0.4,"max":12},
      "h": {"type":"number","def":0.55,"min":0.25,"max":1.2},
      "railH": {"type":"number","def":0.055,"min":0.03,"max":0.12},
      "d": {"type":"number","def":0.065,"min":0.04,"max":0.12},
      "stileW": {"type":"number","def":0.045,"min":0.03,"max":0.08},
      "cellW": {"type":"number","def":0.24,"min":0.16,"max":0.4},
      "frameW": {"type":"number","def":0.026,"min":0.012,"max":0.05},
      "style": {"type":"string","def":"frame","enum":["frame","lattice"]},
      "sillH": {"type":"number","def":0.055,"min":0.03,"max":0.15},
      "barW": {"type":"number","def":0.022,"min":0.012,"max":0.05},
      "fill": {"type":"string","def":"dim","enum":["dim","paper","board"]}
    },
    "ops": {
      "$pick": {
        "on": {"$param":"style"},
        "cases": {
          "lattice": {
            "type": "merge",
            "children": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$param":"railH"},"depth":{"$param":"d"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"h - railH/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$param":"sillH"},"depth":{"$param":"d"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"sillH/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"stileW"},"height":{"$expr":"(h - railH - sillH)"},"depth":{"$param":"d"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {"position":[{"$expr":"-w/2 + stileW/2"},{"$expr":"(sillH + (h - railH - sillH)/2)"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"stileW"},"height":{"$expr":"(h - railH - sillH)"},"depth":{"$param":"d"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {"position":[{"$expr":"w/2 - stileW/2"},{"$expr":"(sillH + (h - railH - sillH)/2)"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"(w - 2*stileW)"},"height":{"$expr":"(h - railH - sillH)"},"depth":0.008},
                "material": {"$pick":{"on":{"$param":"fill"},"cases":{"paper":"paper-warm","board":"wood-dark"},"default":"paper-dim"}},
                "transform": {"position":[0,{"$expr":"(sillH + (h - railH - sillH)/2)"},{"$expr":"-d*0.3"}]}
              },
              {
                "$each": {
                  "over": {"$range":[1,{"$expr":"max(2, round((w - 2*stileW)/cellW))"}]},
                  "as": "i",
                  "child": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - railH - sillH)"},"depth":{"$expr":"d*0.6"}},
                    "material": {"$pick":{"on":{"$param":"frameMaterial"},"cases":{"":"wood-old"},"default":{"$param":"frameMaterial"}}},
                    "transform": {"position":[{"$expr":"-(w - 2*stileW)/2 + i*(w - 2*stileW)/max(2, round((w - 2*stileW)/cellW))"},{"$expr":"(sillH + (h - railH - sillH)/2)"},{"$expr":"-d*0.1"}]}
                  }
                }
              },
              {
                "$each": {
                  "over": {"$range":[1,{"$expr":"max(2, round((h - railH - sillH)/cellW))"}]},
                  "as": "j",
                  "child": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$expr":"(w - 2*stileW)"},"height":{"$expr":"barW*0.8"},"depth":{"$expr":"d*0.5"}},
                    "material": {"$pick":{"on":{"$param":"frameMaterial"},"cases":{"":"wood-old"},"default":{"$param":"frameMaterial"}}},
                    "transform": {"position":[0,{"$expr":"sillH + j*(h - railH - sillH)/max(2, round((h - railH - sillH)/cellW))"},{"$expr":"-d*0.1"}]}
                  }
                }
              }
            ]
          }
        },
        "default": {
          "$chunk": {
            "size": 100,
            "of": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$param":"railH"},"depth":{"$param":"d"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"railH/2"},0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"w"},"height":{"$param":"railH"},"depth":{"$param":"d"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"h - railH/2"},0]}
              },
              {
                "$each": {
                  "over": {"$range":[0,{"$expr":"max(2, round(w/cellW) + 1)"}]},
                  "as": "i",
                  "child": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"stileW"},"height":{"$expr":"h - 2*railH"},"depth":{"$param":"d"}},
                    "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                    "transform": {"position":[{"$expr":"-w/2 + i*(w/(max(2, round(w/cellW) + 1) - 1))"},{"$expr":"(h/2)"},0]}
                  }
                }
              },
              {
                "$each": {
                  "over": {"$range":[0,{"$expr":"max(2, round(w/cellW) + 1) - 1"}]},
                  "as": "k",
                  "child": [
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)"},"height":{"$param":"frameW"},"depth":{"$expr":"d*0.8"}},
                      "material": {"$pick":{"on":{"$param":"frameMaterial"},"cases":{"":"wood-old"},"default":{"$param":"frameMaterial"}}},
                      "transform": {"position":[{"$expr":"(-w/2 + (k + 0.5)*(w/(max(2, round(w/cellW) + 1) - 1)))"},{"$expr":"(h/2) + min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)/2"},0]}
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)"},"height":{"$param":"frameW"},"depth":{"$expr":"d*0.8"}},
                      "material": {"$pick":{"on":{"$param":"frameMaterial"},"cases":{"":"wood-old"},"default":{"$param":"frameMaterial"}}},
                      "transform": {"position":[{"$expr":"(-w/2 + (k + 0.5)*(w/(max(2, round(w/cellW) + 1) - 1)))"},{"$expr":"(h/2) - min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)/2"},0]}
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"frameW"},"height":{"$expr":"min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)"},"depth":{"$expr":"d*0.8"}},
                      "material": {"$pick":{"on":{"$param":"frameMaterial"},"cases":{"":"wood-old"},"default":{"$param":"frameMaterial"}}},
                      "transform": {"position":[{"$expr":"(-w/2 + (k + 0.5)*(w/(max(2, round(w/cellW) + 1) - 1))) - min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)/2"},{"$expr":"(h/2)"},0]}
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"frameW"},"height":{"$expr":"min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)"},"depth":{"$expr":"d*0.8"}},
                      "material": {"$pick":{"on":{"$param":"frameMaterial"},"cases":{"":"wood-old"},"default":{"$param":"frameMaterial"}}},
                      "transform": {"position":[{"$expr":"(-w/2 + (k + 0.5)*(w/(max(2, round(w/cellW) + 1) - 1))) + min((w/(max(2, round(w/cellW) + 1) - 1))*0.46, (h - 2*railH)*0.55)/2"},{"$expr":"(h/2)"},0]}
                    }
                  ]
                }
              }
            ]
          }
        }
      }
    }
  },
  "G28": {
    "params": {"h":{"type":"number","def":4.2,"min":1.2,"max":6},"sect":{"type":"number","def":0.2,"min":0.14,"max":0.28},"topTaper":{"type":"number","def":0.02,"min":0,"max":0.04}},
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"sect"},"height":{"$expr":"h - (min(0.18, h*0.05))"},"depth":{"$param":"sect"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"(h - (min(0.18, h*0.05)))/2"},0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"sect - topTaper*2"},"height":{"$expr":"(min(0.18, h*0.05))"},"depth":{"$expr":"sect - topTaper*2"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"h - (min(0.18, h*0.05))/2"},0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"sect + 0.04"},"height":0.04,"depth":{"$expr":"sect + 0.04"}},
          "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"wood-old"},"default":{"$param":"capMaterial"}}},
          "transform": {"position":[0,{"$expr":"h - 0.02"},0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"sect + 0.01"},"height":0.12,"depth":{"$expr":"sect + 0.01"}},
          "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"wood-old"},"default":{"$param":"capMaterial"}}},
          "transform": {"position":[0,0.06,0]}
        }
      ]
    }
  },
  "G15": {
    "params": {
      "h": {"type":"number","def":0.25,"min":0.12,"max":0.4},
      "baseW": {"type":"number","def":0.4,"min":0.24,"max":0.6},
      "topW": {"type":"number","def":0.3,"min":0.18,"max":0.45},
      "profile": {"type":"string","def":"bowl","enum":["bowl","drum","box","plain"]},
      "carve": {"type":"string","def":"plain","enum":["plain","lotus"]},
      "chamfer": {"type":"number","def":0.02,"min":0,"max":0.04},
      "postFitD": {"type":"number","def":0.18,"min":0.1,"max":0.3},
      "postSect": {"type":"string","def":"round","enum":["round","square"]},
      "wear": {"type":"number","def":0.2,"min":0,"max":1},
      "moss": {"type":"number","def":0.3,"min":0,"max":1},
      "material": {"type":"string","def":"stone-grey"},
      "wetMaterial": {"type":"string","def":"stone-wet"},
      "mossMaterial": {"type":"string","def":"stone-moss"}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "$pick": {
              "on": {"$param":"profile"},
              "cases": {
                "box": [
                  {
                    "type": "BoxGeometry",
                    "parameters": {
                      "$pick": {
                        "on": {"$expr":"chamfer > 0"},
                        "cases": {
                          "0": {"width":{"$param":"baseW"},"height":{"$expr":"h*0.55"},"depth":{"$param":"baseW"}},
                          "1": {"width":{"$param":"baseW"},"height":{"$expr":"h*0.55"},"depth":{"$param":"baseW"},"edge":"chamfer","edgeSize":{"$param":"chamfer"}}
                        }
                      }
                    },
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h*0.275"},0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$expr":"baseW*0.92"},"height":{"$expr":"h*0.22"},"depth":{"$expr":"baseW*0.92"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h*0.66"},0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$expr":"topW*1.06"},"height":{"$expr":"h*0.23"},"depth":{"$expr":"topW*1.06"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h*0.885"},0]}
                  },
                  {
                    "$pick": {
                      "on": {"$param":"carve"},
                      "cases": {
                        "lotus": [
                          {
                            "type": "BoxGeometry",
                            "parameters": {"width":0.06,"height":{"$expr":"h*0.18"},"depth":0.02},
                            "material": {"$param":"material"},
                            "transform": {"position":[{"$expr":"-baseW*0.42"},{"$expr":"h*0.5"},{"$expr":"baseW*0.5"}]}
                          },
                          {
                            "type": "BoxGeometry",
                            "parameters": {"width":0.06,"height":{"$expr":"h*0.18"},"depth":0.02},
                            "material": {"$param":"material"},
                            "transform": {"position":[{"$expr":"baseW*0.42"},{"$expr":"h*0.5"},{"$expr":"baseW*0.5"}]}
                          },
                          {
                            "type": "BoxGeometry",
                            "parameters": {"width":0.06,"height":{"$expr":"h*0.18"},"depth":0.02},
                            "material": {"$param":"material"},
                            "transform": {"position":[{"$expr":"baseW*0.5"},{"$expr":"h*0.5"},{"$expr":"-baseW*0.42"}]}
                          },
                          {
                            "type": "BoxGeometry",
                            "parameters": {"width":0.06,"height":{"$expr":"h*0.18"},"depth":0.02},
                            "material": {"$param":"material"},
                            "transform": {"position":[{"$expr":"baseW*0.5"},{"$expr":"h*0.5"},{"$expr":"baseW*0.42"}]}
                          }
                        ]
                      },
                      "default": null
                    }
                  }
                ],
                "drum": [
                  {
                    "type": "LatheGeometry",
                    "parameters": {
                      "points": [
                        [{"$expr":"baseW/2"},0],
                        [{"$expr":"baseW/2*0.99"},{"$expr":"h*0.12"}],
                        [{"$expr":"baseW/2*0.97"},{"$expr":"h*0.35"}],
                        [{"$expr":"baseW/2*0.90"},{"$expr":"h*0.68"}],
                        [{"$expr":"topW/2"},{"$expr":"h*0.88"}],
                        [{"$expr":"topW/2"},{"$expr":"h"}]
                      ],
                      "segments": 20
                    },
                    "material": {"$param":"material"},
                    "transform": {"position":[0,0,0]}
                  },
                  {
                    "$pick": {
                      "on": {"$param":"carve"},
                      "cases": {
                        "lotus": [
                          {
                            "$each": {
                              "over": {"$range":[0,8]},
                              "as": "k",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":0.03,"height":{"$expr":"h*0.22"},"depth":0.02},
                                "material": {"$param":"material"},
                                "transform": {
                                  "position": [{"$expr":"cos(k*0.7853981633974483)*baseW/2*0.92"},{"$expr":"h*0.5"},{"$expr":"sin(k*0.7853981633974483)*baseW/2*0.92"}],
                                  "rotation": [0,{"$expr":"-k*0.7853981633974483"},0]
                                }
                              }
                            }
                          }
                        ]
                      },
                      "default": null
                    }
                  }
                ],
                "plain": [
                  {
                    "type": "LatheGeometry",
                    "parameters": {"points":[[{"$expr":"baseW/2"},0],[{"$expr":"baseW/2"},{"$expr":"h*0.35"}],[{"$expr":"topW/2"},{"$expr":"h*0.9"}],[{"$expr":"topW/2"},{"$expr":"h"}]],"segments":20},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,0,0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"baseW"},"height":{"$expr":"h*0.55"},"depth":{"$param":"baseW"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h*0.28"},0]}
                  },
                  {
                    "type": "LatheGeometry",
                    "parameters": {"points":[[{"$expr":"topW/2"},0],[{"$expr":"topW/2"},{"$expr":"h*0.45"}]],"segments":16},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h*0.55"},0]}
                  }
                ]
              },
              "default": [
                {
                  "type": "LatheGeometry",
                  "parameters": {
                    "points": [
                      [{"$expr":"baseW/2"},0],
                      [{"$expr":"baseW/2*0.98"},{"$expr":"h*0.18"}],
                      [{"$expr":"baseW/2*0.80"},{"$expr":"h*0.45"}],
                      [{"$expr":"topW/2*1.12"},{"$expr":"h*0.72"}],
                      [{"$expr":"topW/2"},{"$expr":"h*0.9"}],
                      [{"$expr":"topW/2"},{"$expr":"h"}]
                    ],
                    "segments": 20
                  },
                  "material": {"$param":"material"},
                  "transform": {"position":[0,0,0]}
                }
              ]
            }
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$expr":"baseW*1.35"},"height":0.02,"depth":{"$expr":"baseW*1.35"}},
            "material": {"$param":"wetMaterial"},
            "transform": {"position":[0,0.01,0]}
          },
          {
            "$when": {
              "if": {"$expr":"moss > 0"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"baseW*(0.3 + moss*0.3)"},"height":0.012,"depth":0.03},
                "material": {"$param":"mossMaterial"},
                "transform": {"position":[{"$expr":"baseW*0.22"},0.02,{"$expr":"baseW*0.62"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"wear > 0.5"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":0.05,"height":0.03,"depth":0.02},
                "material": {"$param":"wetMaterial"},
                "transform": {"position":[{"$expr":"-baseW*0.46"},{"$expr":"h*0.3"},{"$expr":"baseW*0.5"}]}
              }
            }
          },
          {
            "$pick": {
              "on": {"$param":"postSect"},
              "cases": {
                "square": {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$param":"postFitD"},"height":0.02,"depth":{"$param":"postFitD"}},
                  "material": {"$param":"material"},
                  "transform": {"position":[0,{"$expr":"h + 0.01"},0]}
                }
              },
              "default": null
            }
          }
        ]
      }
    }
  },
  "G02": {
    "params": {
      "w": {"type":"number","def":1,"min":0.6,"max":1.8},
      "h": {"type":"number","def":1,"min":0.6,"max":1.6},
      "frameTh": {"type":"number","def":0.08,"min":0.04,"max":0.12},
      "barW": {"type":"number","def":0.06,"min":0.02,"max":0.06},
      "barD": {"type":"number","def":0.06,"min":0.02,"max":0.06},
      "barGap": {"type":"number","def":0.12,"min":0.06,"max":0.16},
      "cols": {"type":"integer","def":2,"min":2,"max":6},
      "rows": {"type":"integer","def":3,"min":1,"max":4},
      "pattern": {"type":"string","def":"step"},
      "sillTh": {"type":"number","def":0.08,"min":0.04,"max":0.12},
      "sillOut": {"type":"number","def":0.14,"min":0.06,"max":0.2},
      "fill": {"type":"string","def":"paper"},
      "openDeg": {"type":"number","def":0,"min":0,"max":60},
      "style": {"type":"string","def":"grid","enum":["straight","grid","prop"]},
      "material": {"type":"string","def":"wood-old"},
      "sillMaterial": {"type":"string","def":"stone-blue"},
      "miter": {"type":"integer","def":0,"min":0,"max":1},
      "lap": {"type":"integer","def":0,"min":0,"max":1}
    },
    "ops": {
      "$pick": {
        "on": {"$param":"style"},
        "cases": {
          "prop": {
            "$when": {
              "if": {"$expr":"openDeg > 0"},
              "then": {
                "type": "merge",
                "children": [
                  {
                    "type": "transform",
                    "transform": {"position":[0,{"$expr":"h/2"},0],"rotation":[{"$expr":"-(openDeg)*3.141592653589793/180"},0,0]},
                    "child": {
                      "type": "transform",
                      "transform": {"position":[0,{"$expr":"-h/2"},0]},
                      "child": {
                        "type": "merge",
                        "children": [
                          [
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                              "material": {"$param":"material"},
                              "transform": {"position":[0,{"$expr":"h/2 - frameTh/2"},0]}
                            },
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                              "material": {"$param":"material"},
                              "transform": {"position":[0,{"$expr":"-h/2 + frameTh/2"},0]}
                            },
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                              "material": {"$param":"material"},
                              "transform": {"position":[{"$expr":"-w/2 + frameTh/2"},0,0]}
                            },
                            {
                              "type": "BoxGeometry",
                              "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                              "material": {"$param":"material"},
                              "transform": {"position":[{"$expr":"w/2 - frameTh/2"},0,0]}
                            }
                          ],
                          {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"(h - frameTh*2)"},"depth":0.008},
                            "material": {"$pick":{"on":{"$param":"fill"},"cases":{"shell":"shell-amber","dim":"paper-dim"},"default":"paper-warm"}},
                            "transform": {"position":[0,0,{"$expr":"-barD*0.25"}]}
                          },
                          {
                            "$pick": {
                              "on": {"$param":"style"},
                              "cases": {
                                "straight": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                    "as": "i",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*i"},0,0]}
                                    }
                                  }
                                }
                              },
                              "default": [
                                {
                                  "$when": {
                                    "if": {"$expr":"lap > 0"},
                                    "then": {
                                      "$each": {
                                        "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                        "as": "ci",
                                        "child": {
                                          "type": "BoxGeometry",
                                          "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$expr":"barD*0.5"}},
                                          "material": {"$param":"material"},
                                          "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,{"$expr":"barD*0.25"}]}
                                        }
                                      }
                                    },
                                    "else": {
                                      "$each": {
                                        "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                        "as": "ci",
                                        "child": {
                                          "type": "BoxGeometry",
                                          "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                          "material": {"$param":"material"},
                                          "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,0]}
                                        }
                                      }
                                    }
                                  }
                                },
                                {
                                  "$when": {
                                    "if": {"$expr":"lap > 0"},
                                    "then": {
                                      "$each": {
                                        "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                                        "as": "ri",
                                        "child": {
                                          "type": "BoxGeometry",
                                          "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.5"}},
                                          "material": {"$param":"material"},
                                          "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},{"$expr":"-barD*0.25"}]}
                                        }
                                      }
                                    },
                                    "else": {
                                      "$each": {
                                        "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                                        "as": "ri",
                                        "child": {
                                          "type": "BoxGeometry",
                                          "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.8"}},
                                          "material": {"$param":"material"},
                                          "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},0]}
                                        }
                                      }
                                    }
                                  }
                                },
                                {
                                  "$pick": {
                                    "on": {"$param":"pattern"},
                                    "cases": {
                                      "ice": {
                                        "$each": {
                                          "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                          "as": "cx",
                                          "child": {
                                            "$each": {
                                              "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                              "as": "cy",
                                              "child": [
                                                {
                                                  "type": "BoxGeometry",
                                                  "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32*1.2"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                                  "material": {"$param":"material"},
                                                  "transform": {
                                                    "position": [{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},0],
                                                    "rotation": [0,0,{"$expr":"3.141592653589793/6"}]
                                                  }
                                                }
                                              ]
                                            }
                                          }
                                        }
                                      },
                                      "swastika": {
                                        "$each": {
                                          "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                          "as": "cx",
                                          "child": {
                                            "$each": {
                                              "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                              "as": "cy",
                                              "child": [
                                                {
                                                  "type": "BoxGeometry",
                                                  "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                                  "material": {"$param":"material"},
                                                  "transform": {
                                                    "position": [
                                                      {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                                      {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                      0
                                                    ]
                                                  }
                                                },
                                                {
                                                  "type": "BoxGeometry",
                                                  "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                                  "material": {"$param":"material"},
                                                  "transform": {
                                                    "position": [
                                                      {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                                      {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                      0
                                                    ]
                                                  }
                                                },
                                                {
                                                  "type": "BoxGeometry",
                                                  "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                                  "material": {"$param":"material"},
                                                  "transform": {
                                                    "position": [
                                                      {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                      {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                      0
                                                    ]
                                                  }
                                                },
                                                {
                                                  "type": "BoxGeometry",
                                                  "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                                  "material": {"$param":"material"},
                                                  "transform": {
                                                    "position": [
                                                      {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                      {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                      0
                                                    ]
                                                  }
                                                }
                                              ]
                                            }
                                          }
                                        }
                                      }
                                    },
                                    "default": {
                                      "$each": {
                                        "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                        "as": "cx",
                                        "child": {
                                          "$each": {
                                            "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                            "as": "cy",
                                            "child": [
                                              {
                                                "type": "BoxGeometry",
                                                "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                                "material": {"$param":"material"},
                                                "transform": {
                                                  "position": [
                                                    {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                    {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                    0
                                                  ]
                                                }
                                              },
                                              {
                                                "type": "BoxGeometry",
                                                "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                                "material": {"$param":"material"},
                                                "transform": {
                                                  "position": [
                                                    {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32 + barW*0.3"},
                                                    {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                    0
                                                  ]
                                                }
                                              }
                                            ]
                                          }
                                        }
                                      }
                                    }
                                  }
                                }
                              ]
                            }
                          }
                        ]
                      }
                    }
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":0.03,"height":{"$expr":"max(0.4, w*0.55)"},"depth":0.03},
                    "material": {"$param":"material"},
                    "transform": {"position":[{"$expr":"w*0.28"},{"$expr":"-h*0.1"},{"$expr":"max(0.4, w*0.55)*0.45"}],"rotation":[0.6,0,0]}
                  }
                ]
              },
              "else": {
                "$when": {
                  "if": {"$expr":"miter > 0"},
                  "then": {
                    "type": "merge",
                    "children": [
                      [
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[0,{"$expr":"h/2 - frameTh/2"},0]}
                        },
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[0,{"$expr":"-h/2 + frameTh/2"},0]}
                        },
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[{"$expr":"-w/2 + frameTh/2"},0,0]}
                        },
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[{"$expr":"w/2 - frameTh/2"},0,0]}
                        }
                      ],
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"(h - frameTh*2)"},"depth":0.008},
                        "material": {"$pick":{"on":{"$param":"fill"},"cases":{"shell":"shell-amber","dim":"paper-dim"},"default":"paper-warm"}},
                        "transform": {"position":[0,0,{"$expr":"-barD*0.25"}]}
                      },
                      {
                        "$pick": {
                          "on": {"$param":"style"},
                          "cases": {
                            "straight": {
                              "$each": {
                                "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                "as": "i",
                                "child": {
                                  "type": "BoxGeometry",
                                  "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                  "material": {"$param":"material"},
                                  "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*i"},0,0]}
                                }
                              }
                            }
                          },
                          "default": [
                            {
                              "$when": {
                                "if": {"$expr":"lap > 0"},
                                "then": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                    "as": "ci",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$expr":"barD*0.5"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,{"$expr":"barD*0.25"}]}
                                    }
                                  }
                                },
                                "else": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                    "as": "ci",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,0]}
                                    }
                                  }
                                }
                              }
                            },
                            {
                              "$when": {
                                "if": {"$expr":"lap > 0"},
                                "then": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                                    "as": "ri",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.5"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},{"$expr":"-barD*0.25"}]}
                                    }
                                  }
                                },
                                "else": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                                    "as": "ri",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.8"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},0]}
                                    }
                                  }
                                }
                              }
                            },
                            {
                              "$pick": {
                                "on": {"$param":"pattern"},
                                "cases": {
                                  "ice": {
                                    "$each": {
                                      "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                      "as": "cx",
                                      "child": {
                                        "$each": {
                                          "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                          "as": "cy",
                                          "child": [
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32*1.2"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},0],
                                                "rotation": [0,0,{"$expr":"3.141592653589793/6"}]
                                              }
                                            }
                                          ]
                                        }
                                      }
                                    }
                                  },
                                  "swastika": {
                                    "$each": {
                                      "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                      "as": "cx",
                                      "child": {
                                        "$each": {
                                          "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                          "as": "cy",
                                          "child": [
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  0
                                                ]
                                              }
                                            },
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  0
                                                ]
                                              }
                                            },
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                  0
                                                ]
                                              }
                                            },
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                  0
                                                ]
                                              }
                                            }
                                          ]
                                        }
                                      }
                                    }
                                  }
                                },
                                "default": {
                                  "$each": {
                                    "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                    "as": "cx",
                                    "child": {
                                      "$each": {
                                        "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                        "as": "cy",
                                        "child": [
                                          {
                                            "type": "BoxGeometry",
                                            "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                            "material": {"$param":"material"},
                                            "transform": {
                                              "position": [
                                                {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                0
                                              ]
                                            }
                                          },
                                          {
                                            "type": "BoxGeometry",
                                            "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                            "material": {"$param":"material"},
                                            "transform": {
                                              "position": [
                                                {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32 + barW*0.3"},
                                                {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                0
                                              ]
                                            }
                                          }
                                        ]
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          ]
                        }
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"w + sillOut*2"},"height":{"$param":"sillTh"},"depth":{"$expr":"sillOut*2"}},
                        "material": {"$param":"sillMaterial"},
                        "transform": {"position":[0,{"$expr":"-h/2 - sillTh/2"},{"$expr":"sillOut/2"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"w + sillOut*2 - 0.02"},"height":0.012,"depth":0.02},
                        "material": {"$param":"sillMaterial"},
                        "transform": {"position":[0,{"$expr":"-h/2 - sillTh - 0.004"},{"$param":"sillOut"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"-1*(w/2)"},{"$expr":"-1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"1*(w/2)"},{"$expr":"-1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"-1*(w/2)"},{"$expr":"1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                        "material": {"$param":"material"},
                        "transform": {"position":[{"$expr":"1*(w/2)"},{"$expr":"1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                      }
                    ]
                  },
                  "else": {
                    "type": "merge",
                    "children": [
                      [
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[0,{"$expr":"h/2 - frameTh/2"},0]}
                        },
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[0,{"$expr":"-h/2 + frameTh/2"},0]}
                        },
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[{"$expr":"-w/2 + frameTh/2"},0,0]}
                        },
                        {
                          "type": "BoxGeometry",
                          "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                          "material": {"$param":"material"},
                          "transform": {"position":[{"$expr":"w/2 - frameTh/2"},0,0]}
                        }
                      ],
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"(h - frameTh*2)"},"depth":0.008},
                        "material": {"$pick":{"on":{"$param":"fill"},"cases":{"shell":"shell-amber","dim":"paper-dim"},"default":"paper-warm"}},
                        "transform": {"position":[0,0,{"$expr":"-barD*0.25"}]}
                      },
                      {
                        "$pick": {
                          "on": {"$param":"style"},
                          "cases": {
                            "straight": {
                              "$each": {
                                "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                "as": "i",
                                "child": {
                                  "type": "BoxGeometry",
                                  "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                  "material": {"$param":"material"},
                                  "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*i"},0,0]}
                                }
                              }
                            }
                          },
                          "default": [
                            {
                              "$when": {
                                "if": {"$expr":"lap > 0"},
                                "then": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                    "as": "ci",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$expr":"barD*0.5"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,{"$expr":"barD*0.25"}]}
                                    }
                                  }
                                },
                                "else": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                                    "as": "ci",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,0]}
                                    }
                                  }
                                }
                              }
                            },
                            {
                              "$when": {
                                "if": {"$expr":"lap > 0"},
                                "then": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                                    "as": "ri",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.5"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},{"$expr":"-barD*0.25"}]}
                                    }
                                  }
                                },
                                "else": {
                                  "$each": {
                                    "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                                    "as": "ri",
                                    "child": {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.8"}},
                                      "material": {"$param":"material"},
                                      "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},0]}
                                    }
                                  }
                                }
                              }
                            },
                            {
                              "$pick": {
                                "on": {"$param":"pattern"},
                                "cases": {
                                  "ice": {
                                    "$each": {
                                      "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                      "as": "cx",
                                      "child": {
                                        "$each": {
                                          "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                          "as": "cy",
                                          "child": [
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32*1.2"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},0],
                                                "rotation": [0,0,{"$expr":"3.141592653589793/6"}]
                                              }
                                            }
                                          ]
                                        }
                                      }
                                    }
                                  },
                                  "swastika": {
                                    "$each": {
                                      "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                      "as": "cx",
                                      "child": {
                                        "$each": {
                                          "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                          "as": "cy",
                                          "child": [
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  0
                                                ]
                                              }
                                            },
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  0
                                                ]
                                              }
                                            },
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                  0
                                                ]
                                              }
                                            },
                                            {
                                              "type": "BoxGeometry",
                                              "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                              "material": {"$param":"material"},
                                              "transform": {
                                                "position": [
                                                  {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                  {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                  0
                                                ]
                                              }
                                            }
                                          ]
                                        }
                                      }
                                    }
                                  }
                                },
                                "default": {
                                  "$each": {
                                    "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                    "as": "cx",
                                    "child": {
                                      "$each": {
                                        "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                        "as": "cy",
                                        "child": [
                                          {
                                            "type": "BoxGeometry",
                                            "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                            "material": {"$param":"material"},
                                            "transform": {
                                              "position": [
                                                {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                                0
                                              ]
                                            }
                                          },
                                          {
                                            "type": "BoxGeometry",
                                            "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                            "material": {"$param":"material"},
                                            "transform": {
                                              "position": [
                                                {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32 + barW*0.3"},
                                                {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                                0
                                              ]
                                            }
                                          }
                                        ]
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          ]
                        }
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"w + sillOut*2"},"height":{"$param":"sillTh"},"depth":{"$expr":"sillOut*2"}},
                        "material": {"$param":"sillMaterial"},
                        "transform": {"position":[0,{"$expr":"-h/2 - sillTh/2"},{"$expr":"sillOut/2"}]}
                      },
                      {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"w + sillOut*2 - 0.02"},"height":0.012,"depth":0.02},
                        "material": {"$param":"sillMaterial"},
                        "transform": {"position":[0,{"$expr":"-h/2 - sillTh - 0.004"},{"$param":"sillOut"}]}
                      }
                    ]
                  }
                }
              }
            }
          }
        },
        "default": {
          "$when": {
            "if": {"$expr":"miter > 0"},
            "then": {
              "type": "merge",
              "children": [
                [
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h/2 - frameTh/2"},0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"-h/2 + frameTh/2"},0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[{"$expr":"-w/2 + frameTh/2"},0,0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[{"$expr":"w/2 - frameTh/2"},0,0]}
                  }
                ],
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"(h - frameTh*2)"},"depth":0.008},
                  "material": {"$pick":{"on":{"$param":"fill"},"cases":{"shell":"shell-amber","dim":"paper-dim"},"default":"paper-warm"}},
                  "transform": {"position":[0,0,{"$expr":"-barD*0.25"}]}
                },
                {
                  "$pick": {
                    "on": {"$param":"style"},
                    "cases": {
                      "straight": {
                        "$each": {
                          "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                          "as": "i",
                          "child": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                            "material": {"$param":"material"},
                            "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*i"},0,0]}
                          }
                        }
                      }
                    },
                    "default": [
                      {
                        "$when": {
                          "if": {"$expr":"lap > 0"},
                          "then": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                              "as": "ci",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$expr":"barD*0.5"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,{"$expr":"barD*0.25"}]}
                              }
                            }
                          },
                          "else": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                              "as": "ci",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,0]}
                              }
                            }
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"lap > 0"},
                          "then": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                              "as": "ri",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.5"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},{"$expr":"-barD*0.25"}]}
                              }
                            }
                          },
                          "else": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                              "as": "ri",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.8"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},0]}
                              }
                            }
                          }
                        }
                      },
                      {
                        "$pick": {
                          "on": {"$param":"pattern"},
                          "cases": {
                            "ice": {
                              "$each": {
                                "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                "as": "cx",
                                "child": {
                                  "$each": {
                                    "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                    "as": "cy",
                                    "child": [
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32*1.2"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},0],
                                          "rotation": [0,0,{"$expr":"3.141592653589793/6"}]
                                        }
                                      }
                                    ]
                                  }
                                }
                              }
                            },
                            "swastika": {
                              "$each": {
                                "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                "as": "cx",
                                "child": {
                                  "$each": {
                                    "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                    "as": "cy",
                                    "child": [
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            0
                                          ]
                                        }
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            0
                                          ]
                                        }
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                            0
                                          ]
                                        }
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                            0
                                          ]
                                        }
                                      }
                                    ]
                                  }
                                }
                              }
                            }
                          },
                          "default": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                              "as": "cx",
                              "child": {
                                "$each": {
                                  "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                  "as": "cy",
                                  "child": [
                                    {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                      "material": {"$param":"material"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                          {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                          0
                                        ]
                                      }
                                    },
                                    {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                      "material": {"$param":"material"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32 + barW*0.3"},
                                          {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                          0
                                        ]
                                      }
                                    }
                                  ]
                                }
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"w + sillOut*2"},"height":{"$param":"sillTh"},"depth":{"$expr":"sillOut*2"}},
                  "material": {"$param":"sillMaterial"},
                  "transform": {"position":[0,{"$expr":"-h/2 - sillTh/2"},{"$expr":"sillOut/2"}]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"w + sillOut*2 - 0.02"},"height":0.012,"depth":0.02},
                  "material": {"$param":"sillMaterial"},
                  "transform": {"position":[0,{"$expr":"-h/2 - sillTh - 0.004"},{"$param":"sillOut"}]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                  "material": {"$param":"material"},
                  "transform": {"position":[{"$expr":"-1*(w/2)"},{"$expr":"-1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                  "material": {"$param":"material"},
                  "transform": {"position":[{"$expr":"1*(w/2)"},{"$expr":"-1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                  "material": {"$param":"material"},
                  "transform": {"position":[{"$expr":"-1*(w/2)"},{"$expr":"1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"frameTh * 1.4142135623730951"},"height":0.004,"depth":{"$expr":"barD + 0.04"}},
                  "material": {"$param":"material"},
                  "transform": {"position":[{"$expr":"1*(w/2)"},{"$expr":"1*(h/2)"},0],"rotation":[0,0,0.7853981633974483]}
                }
              ]
            },
            "else": {
              "type": "merge",
              "children": [
                [
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"h/2 - frameTh/2"},0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"w"},"height":{"$param":"frameTh"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[0,{"$expr":"-h/2 + frameTh/2"},0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[{"$expr":"-w/2 + frameTh/2"},0,0]}
                  },
                  {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"frameTh"},"height":{"$param":"h"},"depth":{"$expr":"barD + 0.02"}},
                    "material": {"$param":"material"},
                    "transform": {"position":[{"$expr":"w/2 - frameTh/2"},0,0]}
                  }
                ],
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"(h - frameTh*2)"},"depth":0.008},
                  "material": {"$pick":{"on":{"$param":"fill"},"cases":{"shell":"shell-amber","dim":"paper-dim"},"default":"paper-warm"}},
                  "transform": {"position":[0,0,{"$expr":"-barD*0.25"}]}
                },
                {
                  "$pick": {
                    "on": {"$param":"style"},
                    "cases": {
                      "straight": {
                        "$each": {
                          "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                          "as": "i",
                          "child": {
                            "type": "BoxGeometry",
                            "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                            "material": {"$param":"material"},
                            "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*i"},0,0]}
                          }
                        }
                      }
                    },
                    "default": [
                      {
                        "$when": {
                          "if": {"$expr":"lap > 0"},
                          "then": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                              "as": "ci",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$expr":"barD*0.5"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,{"$expr":"barD*0.25"}]}
                              }
                            }
                          },
                          "else": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(2, cols)"}]},
                              "as": "ci",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$param":"barW"},"height":{"$expr":"(h - frameTh*2)"},"depth":{"$param":"barD"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*ci"},0,0]}
                              }
                            }
                          }
                        }
                      },
                      {
                        "$when": {
                          "if": {"$expr":"lap > 0"},
                          "then": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                              "as": "ri",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.5"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},{"$expr":"-barD*0.25"}]}
                              }
                            }
                          },
                          "else": {
                            "$each": {
                              "over": {"$range":[1,{"$expr":"max(1, rows)"}]},
                              "as": "ri",
                              "child": {
                                "type": "BoxGeometry",
                                "parameters": {"width":{"$expr":"(w - frameTh*2)"},"height":{"$expr":"barW*0.5"},"depth":{"$expr":"barD*0.8"}},
                                "material": {"$param":"material"},
                                "transform": {"position":[0,{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*ri"},0]}
                              }
                            }
                          }
                        }
                      },
                      {
                        "$pick": {
                          "on": {"$param":"pattern"},
                          "cases": {
                            "ice": {
                              "$each": {
                                "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                "as": "cx",
                                "child": {
                                  "$each": {
                                    "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                    "as": "cy",
                                    "child": [
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32*1.2"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [{"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},{"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},0],
                                          "rotation": [0,0,{"$expr":"3.141592653589793/6"}]
                                        }
                                      }
                                    ]
                                  }
                                }
                              }
                            },
                            "swastika": {
                              "$each": {
                                "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                                "as": "cx",
                                "child": {
                                  "$each": {
                                    "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                    "as": "cy",
                                    "child": [
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            0
                                          ]
                                        }
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5)"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            0
                                          ]
                                        }
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                            0
                                          ]
                                        }
                                      },
                                      {
                                        "type": "BoxGeometry",
                                        "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                        "material": {"$param":"material"},
                                        "transform": {
                                          "position": [
                                            {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                            {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                            0
                                          ]
                                        }
                                      }
                                    ]
                                  }
                                }
                              }
                            }
                          },
                          "default": {
                            "$each": {
                              "over": {"$range":[0,{"$expr":"max(2, cols)"}]},
                              "as": "cx",
                              "child": {
                                "$each": {
                                  "over": {"$range":[0,{"$expr":"max(1, rows)"}]},
                                  "as": "cy",
                                  "child": [
                                    {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"height":{"$expr":"barW*0.6"},"depth":{"$expr":"barD*0.7"}},
                                      "material": {"$param":"material"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                          {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5)"},
                                          0
                                        ]
                                      }
                                    },
                                    {
                                      "type": "BoxGeometry",
                                      "parameters": {"width":{"$expr":"barW*0.6"},"height":{"$expr":"min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32"},"depth":{"$expr":"barD*0.7"}},
                                      "material": {"$param":"material"},
                                      "transform": {
                                        "position": [
                                          {"$expr":"-(w - frameTh*2)/2 + ((w - frameTh*2)/max(2, cols))*(cx + 0.5) - min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32 + barW*0.3"},
                                          {"$expr":"-(h - frameTh*2)/2 + ((h - frameTh*2)/max(1, rows))*(cy + 0.5) + min(((w - frameTh*2)/max(2, cols)), ((h - frameTh*2)/max(1, rows)))*0.32/2"},
                                          0
                                        ]
                                      }
                                    }
                                  ]
                                }
                              }
                            }
                          }
                        }
                      }
                    ]
                  }
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"w + sillOut*2"},"height":{"$param":"sillTh"},"depth":{"$expr":"sillOut*2"}},
                  "material": {"$param":"sillMaterial"},
                  "transform": {"position":[0,{"$expr":"-h/2 - sillTh/2"},{"$expr":"sillOut/2"}]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"w + sillOut*2 - 0.02"},"height":0.012,"depth":0.02},
                  "material": {"$param":"sillMaterial"},
                  "transform": {"position":[0,{"$expr":"-h/2 - sillTh - 0.004"},{"$param":"sillOut"}]}
                }
              ]
            }
          }
        }
      }
    }
  },
  "G40": {
    "params": {
      "span": {"type":"number","def":8,"min":1,"max":24},
      "deckD": {"type":"number","def":6.3,"min":1,"max":24},
      "th": {"type":"number","def":0.12,"min":0.08,"max":0.2},
      "joistGap": {"type":"number","def":0.4,"min":0.3,"max":0.6},
      "joistSect": {"type":"number","def":0.16,"min":0.1,"max":0.22},
      "boardW": {"type":"number","def":0.2,"min":0.12,"max":0.3},
      "boardTh": {"type":"number","def":0.04,"min":0.03,"max":0.06},
      "holW": {"type":"number","def":0,"min":0,"max":6},
      "holD": {"type":"number","def":1.6,"min":0.6,"max":6},
      "holX": {"type":"number","def":3,"min":-12,"max":12},
      "holZ": {"type":"number","def":-1.2,"min":-12,"max":12},
      "edgeW": {"type":"number","def":0.14,"min":0.08,"max":0.2},
      "edgeH": {"type":"number","def":0.2,"min":0.12,"max":0.3},
      "boardVary": {"type":"number","def":0,"min":0,"max":1},
      "gap": {"type":"number","def":0.006,"min":0,"max":0.02}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(4, round(deckD/boardW))"}]},
              "as": "i",
              "child": [
                {
                  "$when": {
                    "if": {"$expr":"((holW <= 0.001) + (holW > 0.001)*(abs(((-deckD/2 + (deckD/max(4, round(deckD/boardW)))*(i + 0.5))) - holZ) >= holD/2 - 0.001))"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"span"},"height":{"$param":"boardTh"},"depth":{"$expr":"(deckD/max(4, round(deckD/boardW))) - gap"}},
                      "material": {"$pick":{"on":{"$param":"boardMaterial"},"cases":{"":"wood-new"},"default":{"$param":"boardMaterial"}}},
                      "transform": {"position":[0,{"$expr":"(-boardTh/2)"},{"$expr":"(-deckD/2 + (deckD/max(4, round(deckD/boardW)))*(i + 0.5))"}]},
                      "attrs": {"fire":{"$expr":"0.5 + (((i*37 - (i*37/11)*11)/11) - 0.5) * 0.9 * boardVary"}}
                    }
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"(holW > 0.001)*(abs(((-deckD/2 + (deckD/max(4, round(deckD/boardW)))*(i + 0.5))) - holZ) < holD/2 - 0.001)*(holX - holW/2 > -span/2 + edgeW + 0.05)"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(holX - holW/2 + span/2 - edgeW)"},"height":{"$param":"boardTh"},"depth":{"$expr":"(deckD/max(4, round(deckD/boardW))) - gap"}},
                      "material": {"$pick":{"on":{"$param":"boardMaterial"},"cases":{"":"wood-new"},"default":{"$param":"boardMaterial"}}},
                      "transform": {"position":[{"$expr":"(-span/2 + (holX - holW/2 - edgeW))/2"},{"$expr":"(-boardTh/2)"},{"$expr":"(-deckD/2 + (deckD/max(4, round(deckD/boardW)))*(i + 0.5))"}]},
                      "attrs": {"fire":{"$expr":"0.5 + (((i*37 - (i*37/11)*11)/11) - 0.5) * 0.9 * boardVary"}}
                    }
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"(holW > 0.001)*(abs(((-deckD/2 + (deckD/max(4, round(deckD/boardW)))*(i + 0.5))) - holZ) < holD/2 - 0.001)*(holX + holW/2 < span/2 - edgeW - 0.05)"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(span/2 - holX - holW/2 - edgeW)"},"height":{"$param":"boardTh"},"depth":{"$expr":"(deckD/max(4, round(deckD/boardW))) - gap"}},
                      "material": {"$pick":{"on":{"$param":"boardMaterial"},"cases":{"":"wood-new"},"default":{"$param":"boardMaterial"}}},
                      "transform": {"position":[{"$expr":"((holX + holW/2 + edgeW) + span/2)/2"},{"$expr":"(-boardTh/2)"},{"$expr":"(-deckD/2 + (deckD/max(4, round(deckD/boardW)))*(i + 0.5))"}]},
                      "attrs": {"fire":{"$expr":"0.5 + (((i*37 - (i*37/11)*11)/11) - 0.5) * 0.9 * boardVary"}}
                    }
                  }
                }
              ]
            }
          },
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(3, round(deckD/joistGap) + 1)"}]},
              "as": "j",
              "child": [
                {
                  "$when": {
                    "if": {"$expr":"((holW <= 0.001) + (holW > 0.001)*(abs(((-deckD/2 + (deckD/(max(3, round(deckD/joistGap) + 1) - 1))*j)) - holZ) >= holD/2 - 0.001))"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"span"},"height":{"$param":"joistSect"},"depth":0.08},
                      "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                      "transform": {"position":[0,{"$expr":"(-boardTh - joistSect/2)"},{"$expr":"(-deckD/2 + (deckD/(max(3, round(deckD/joistGap) + 1) - 1))*j)"}]}
                    }
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"(holW > 0.001)*(abs(((-deckD/2 + (deckD/(max(3, round(deckD/joistGap) + 1) - 1))*j)) - holZ) < holD/2 - 0.001)*(holX - holW/2 > -span/2 + edgeW + 0.05)"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(holX - holW/2 + span/2 - edgeW)"},"height":{"$param":"joistSect"},"depth":0.08},
                      "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                      "transform": {"position":[{"$expr":"(-span/2 + (holX - holW/2 - edgeW))/2"},{"$expr":"(-boardTh - joistSect/2)"},{"$expr":"(-deckD/2 + (deckD/(max(3, round(deckD/joistGap) + 1) - 1))*j)"}]}
                    }
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"(holW > 0.001)*(abs(((-deckD/2 + (deckD/(max(3, round(deckD/joistGap) + 1) - 1))*j)) - holZ) < holD/2 - 0.001)*(holX + holW/2 < span/2 - edgeW - 0.05)"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(span/2 - holX - holW/2 - edgeW)"},"height":{"$param":"joistSect"},"depth":0.08},
                      "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                      "transform": {"position":[{"$expr":"((holX + holW/2 + edgeW) + span/2)/2"},{"$expr":"(-boardTh - joistSect/2)"},{"$expr":"(-deckD/2 + (deckD/(max(3, round(deckD/joistGap) + 1) - 1))*j)"}]}
                    }
                  }
                }
              ]
            }
          },
          {
            "$when": {
              "if": {"$expr":"holW > 0.001"},
              "then": [
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"min(holX + holW/2 + edgeW, span/2) - max(holX - holW/2 - edgeW, -span/2)"},"height":{"$param":"edgeH"},"depth":{"$param":"edgeW"}},
                  "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                  "transform": {"position":[{"$expr":"(max(holX - holW/2 - edgeW, -span/2) + min(holX + holW/2 + edgeW, span/2))/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"holZ - holD/2 - edgeW/2"}]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"min(holX + holW/2 + edgeW, span/2) - max(holX - holW/2 - edgeW, -span/2)"},"height":{"$param":"edgeH"},"depth":{"$param":"edgeW"}},
                  "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                  "transform": {"position":[{"$expr":"(max(holX - holW/2 - edgeW, -span/2) + min(holX + holW/2 + edgeW, span/2))/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"holZ + holD/2 + edgeW/2"}]}
                },
                {
                  "$when": {
                    "if": {"$expr":"holX - holW/2 >= -span/2 + edgeW + 0.001"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"holD"}},
                      "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                      "transform": {"position":[{"$expr":"holX - holW/2 - edgeW/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"holZ"}]}
                    }
                  }
                },
                {
                  "$when": {
                    "if": {"$expr":"holX + holW/2 <= span/2 - edgeW - 0.001"},
                    "then": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"holD"}},
                      "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                      "transform": {"position":[{"$expr":"holX + holW/2 + edgeW/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"holZ"}]}
                    }
                  }
                }
              ]
            }
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"edgeH"},"depth":{"$param":"edgeW"}},
            "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
            "transform": {"position":[0,{"$expr":"-boardTh - edgeH/2"},{"$expr":"deckD/2 - edgeW/2"}]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"edgeH"},"depth":{"$param":"edgeW"}},
            "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
            "transform": {"position":[0,{"$expr":"-boardTh - edgeH/2"},{"$expr":"-deckD/2 + edgeW/2"}]}
          },
          {
            "$when": {
              "if": {"$expr":"1 - ((holW > 0.001)*(holX - holW/2 < -span/2 + edgeW - 0.001))"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"deckD - 2*edgeW"}},
                "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                "transform": {"position":[{"$expr":"-span/2 + edgeW/2"},{"$expr":"-boardTh - edgeH/2"},0]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"1 - ((holW > 0.001)*(holX + holW/2 > span/2 - edgeW + 0.001))"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"deckD - 2*edgeW"}},
                "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                "transform": {"position":[{"$expr":"span/2 - edgeW/2"},{"$expr":"-boardTh - edgeH/2"},0]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"((holW > 0.001)*(holX - holW/2 < -span/2 + edgeW - 0.001))*((holZ - holD/2 - edgeW - (-deckD/2 + edgeW)) > 0.01)"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"(holZ - holD/2 - edgeW - (-deckD/2 + edgeW))"}},
                "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                "transform": {"position":[{"$expr":"-span/2 + edgeW/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"-deckD/2 + edgeW + (holZ - holD/2 - edgeW - (-deckD/2 + edgeW))/2"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"((holW > 0.001)*(holX - holW/2 < -span/2 + edgeW - 0.001))*((deckD/2 - edgeW - (holZ + holD/2 + edgeW)) > 0.01)"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"(deckD/2 - edgeW - (holZ + holD/2 + edgeW))"}},
                "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                "transform": {"position":[{"$expr":"-span/2 + edgeW/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"deckD/2 - edgeW - (deckD/2 - edgeW - (holZ + holD/2 + edgeW))/2"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"((holW > 0.001)*(holX + holW/2 > span/2 - edgeW + 0.001))*((holZ - holD/2 - edgeW - (-deckD/2 + edgeW)) > 0.01)"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"(holZ - holD/2 - edgeW - (-deckD/2 + edgeW))"}},
                "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                "transform": {"position":[{"$expr":"span/2 - edgeW/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"-deckD/2 + edgeW + (holZ - holD/2 - edgeW - (-deckD/2 + edgeW))/2"}]}
              }
            }
          },
          {
            "$when": {
              "if": {"$expr":"((holW > 0.001)*(holX + holW/2 > span/2 - edgeW + 0.001))*((deckD/2 - edgeW - (holZ + holD/2 + edgeW)) > 0.01)"},
              "then": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"edgeW"},"height":{"$param":"edgeH"},"depth":{"$expr":"(deckD/2 - edgeW - (holZ + holD/2 + edgeW))"}},
                "material": {"$pick":{"on":{"$param":"beamMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"beamMaterial"}}},
                "transform": {"position":[{"$expr":"span/2 - edgeW/2"},{"$expr":"-boardTh - edgeH/2"},{"$expr":"deckD/2 - edgeW - (deckD/2 - edgeW - (holZ + holD/2 + edgeW))/2"}]}
              }
            }
          }
        ]
      }
    }
  },
  "G53": {
    "params": {
      "stepN": {"type":"integer","def":16,"min":3,"max":24},
      "stepH": {"type":"number","def":0.2,"min":0.12,"max":0.24},
      "treadD": {"type":"number","def":0.23,"min":0.18,"max":0.34},
      "flightW": {"type":"number","def":0.85,"min":0.6,"max":1.4},
      "stringerW": {"type":"number","def":0.06,"min":0.04,"max":0.1},
      "stringerH": {"type":"number","def":0.25,"min":0.15,"max":0.4},
      "treadTh": {"type":"number","def":0.04,"min":0.02,"max":0.06},
      "riserTh": {"type":"number","def":0.02,"min":0.01,"max":0.04},
      "balW": {"type":"number","def":0.025,"min":0.02,"max":0.06},
      "balJitter": {"type":"number","def":0,"min":0,"max":0.05},
      "railW": {"type":"number","def":0.06,"min":0.04,"max":0.1},
      "railT": {"type":"number","def":0.06,"min":0.03,"max":0.09},
      "railH": {"type":"number","def":0.9,"min":0.8,"max":1.1},
      "balGap": {"type":"number","def":0.11,"min":0.08,"max":0.16},
      "wallSide": {"type":"integer","def":1,"min":-1,"max":1}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"stepN - 1"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"flightW"},"height":{"$expr":"(k + 1)*stepH"},"depth":{"$expr":"treadD"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"(k + 1)*stepH/2"},{"$expr":"k*treadD + treadD/2"}]}
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"stepN"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"flightW"},"height":{"$param":"stepH"},"depth":{"$param":"riserTh"}},
              "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
              "transform": {"position":[0,{"$expr":"(k + 0.5)*stepH"},{"$expr":"k*treadD + riserTh/2"}]},
              "group": "risers"
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"stepN - 1"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"flightW"},"height":{"$param":"treadTh"},"depth":{"$expr":"treadD + riserTh"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"(k + 1)*stepH - treadTh/2"},{"$expr":"k*treadD + treadD/2 + riserTh/2"}]}
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,2]},
            "as": "s",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"stringerW"},"height":{"$param":"stringerH"},"depth":{"$expr":"sqrt(((stepN - 1)*treadD)*((stepN - 1)*treadD) + ((stepN - 1)*stepH)*((stepN - 1)*stepH))"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {
                "position": [
                  {"$expr":"(2*s - 1)*(flightW/2 + stringerW/2)"},
                  {"$expr":"(stepN*stepH)/2 - stringerH*0.3*cos(atan2(stepH, treadD))"},
                  {"$expr":"((stepN - 2)*treadD)/2 + stringerH*0.3*sin(atan2(stepH, treadD))"}
                ],
                "rotation": [{"$expr":"-atan2(stepH, treadD)"},0,0]
              }
            }
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":0.05,"height":{"$param":"railT"},"depth":{"$expr":"sqrt(((stepN - 1)*treadD)*((stepN - 1)*treadD) + ((stepN - 1)*stepH)*((stepN - 1)*stepH))"}},
          "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
          "transform": {
            "position": [{"$expr":"(wallSide)*(flightW/2 + stringerW/2)"},{"$expr":"(stepH + (((stepN - 1)*treadD)/2)*stepH/treadD) + railH"},{"$expr":"((stepN - 1)*treadD)/2"}],
            "rotation": [{"$expr":"-atan2(stepH, treadD)"},0,0]
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"railW"},"height":{"$param":"railT"},"depth":{"$expr":"sqrt(((stepN - 1)*treadD)*((stepN - 1)*treadD) + ((stepN - 1)*stepH)*((stepN - 1)*stepH))"}},
          "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
          "transform": {
            "position": [{"$expr":"(-wallSide)*(flightW/2 + stringerW/2)"},{"$expr":"(stepH + (((stepN - 1)*treadD)/2)*stepH/treadD) + railH"},{"$expr":"((stepN - 1)*treadD)/2"}],
            "rotation": [{"$expr":"-atan2(stepH, treadD)"},0,0]
          }
        },
        {
          "$each": {
            "over": {"$range":[1,{"$expr":"floor(((stepN - 1)*treadD)/balGap)"}]},
            "as": "j",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"balW"},"height":{"$expr":"railH + 0.05"},"depth":{"$param":"balW"}},
              "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
              "transform": {
                "position": [
                  {"$expr":"(-wallSide)*(flightW/2 + stringerW/2)"},
                  {"$expr":"(stepH + (j*balGap + ((j*7919 - j*7919/13*13)/13 - 0.5)*balJitter)*stepH/treadD) + railH/2 - 0.025"},
                  {"$expr":"j*balGap + ((j*7919 - j*7919/13*13)/13 - 0.5)*balJitter"}
                ]
              },
              "group": "balusters"
            }
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":0.09,"height":{"$expr":"railH + stepH"},"depth":0.09},
          "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
          "transform": {"position":[{"$expr":"(-wallSide)*(flightW/2 + stringerW/2)"},{"$expr":"(railH + stepH)/2"},0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":0.09,"height":{"$expr":"railH"},"depth":0.09},
          "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
          "transform": {"position":[{"$expr":"(-wallSide)*(flightW/2 + stringerW/2)"},{"$expr":"stepN*stepH + railH/2"},{"$expr":"((stepN - 1)*treadD)"}]}
        }
      ]
    }
  },
  "G34": {
    "params": {
      "span": {"type":"number","def":9.5,"min":1,"max":30},
      "railH": {"type":"number","def":0.9,"min":0.8,"max":1.2},
      "postGap": {"type":"number","def":1.2,"min":0.8,"max":1.6},
      "postSect": {"type":"number","def":0.12,"min":0.08,"max":0.16},
      "rail": {"type":"number","def":0.08,"min":0.06,"max":0.12},
      "railTh": {"type":"number","def":0.06,"min":0.04,"max":0.1},
      "barH": {"type":"number","def":0.06,"min":0.04,"max":0.08},
      "barTh": {"type":"number","def":0.04,"min":0.03,"max":0.06},
      "slatW": {"type":"number","def":0.03,"min":0.02,"max":0.05},
      "slatD": {"type":"number","def":0.05,"min":0.03,"max":0.07},
      "slatClear": {"type":"number","def":0.1,"min":0.06,"max":0.12}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(2, round(span/postGap) + 1)"}]},
              "as": "i",
              "child": [
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$param":"postSect"},"height":{"$expr":"railH + 0.06"},"depth":{"$param":"postSect"}},
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                  "transform": {"position":[{"$expr":"-span/2 + i*(span/(max(2, round(span/postGap) + 1) - 1))"},{"$expr":"(railH + 0.06)/2"},0]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"postSect + 0.03"},"height":0.04,"depth":{"$expr":"postSect + 0.03"}},
                  "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"wood-old"},"default":{"$param":"capMaterial"}}},
                  "transform": {"position":[{"$expr":"-span/2 + i*(span/(max(2, round(span/postGap) + 1) - 1))"},{"$expr":"railH + 0.08"},0]}
                }
              ]
            }
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"rail"},"depth":{"$param":"railTh"}},
            "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"wood-old"},"default":{"$param":"capMaterial"}}},
            "transform": {"position":[0,{"$expr":"railH - rail/2"},0]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"barH"},"depth":{"$param":"barTh"}},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
            "transform": {"position":[0,{"$expr":"0.12 + barH/2"},0]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"barH"},"depth":{"$param":"barTh"}},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
            "transform": {"position":[0,{"$expr":"(railH - rail - 0.1) - barH/2"},0]}
          },
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(2, round(span/postGap) + 1) - 1"}]},
              "as": "k",
              "child": {
                "$each": {
                  "over": {
                    "$range": [
                      1,
                      {
                        "$expr": "max(1, floor((((-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2) + (span/(max(2, round(span/postGap) + 1) - 1)) - postSect) - (-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2) - slatClear)/(slatW + slatClear))) + 1"
                      }
                    ]
                  },
                  "as": "m",
                  "child": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"slatW"},"height":{"$expr":"(((railH - rail - 0.1) - barH) - (0.12 + barH))"},"depth":{"$param":"slatD"}},
                    "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                    "transform": {
                      "position": [
                        {
                          "$expr": "(-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2) + m*((((-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2) + (span/(max(2, round(span/postGap) + 1) - 1)) - postSect) - (-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2))/(max(1, floor((((-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2) + (span/(max(2, round(span/postGap) + 1) - 1)) - postSect) - (-span/2 + k*(span/(max(2, round(span/postGap) + 1) - 1)) + postSect/2) - slatClear)/(slatW + slatClear))) + 1))"
                        },
                        {"$expr":"(0.12 + barH) + (((railH - rail - 0.1) - barH) - (0.12 + barH))/2"},
                        0
                      ]
                    }
                  }
                }
              }
            }
          }
        ]
      }
    }
  },
  "G60": {
    "params": {
      "span": {"type":"number","def":8.9,"min":1,"max":24},
      "over": {"type":"number","def":0.6,"min":0.2,"max":2},
      "inner": {"type":"number","def":0.38,"min":0.05,"max":1.2},
      "pitchDeg": {"type":"number","def":26.565,"min":10,"max":45},
      "rafterW": {"type":"number","def":0.06,"min":0.04,"max":0.12},
      "rafterH": {"type":"number","def":0.08,"min":0.05,"max":0.14},
      "gap": {"type":"number","def":0.32,"min":0.18,"max":0.5},
      "boardTh": {"type":"number","def":0.02,"min":0.012,"max":0.04},
      "fasciaH": {"type":"number","def":0.12,"min":0.06,"max":0.25},
      "tailH": {"type":"number","def":0.06,"min":0.03,"max":0.12}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"fasciaH"},"depth":0.035},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
            "transform": {"position":[0,{"$expr":"-fasciaH/2"},{"$expr":"-0.0175"}]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"tailH"},"depth":{"$param":"tailH"}},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
            "transform": {"position":[0,{"$expr":"-fasciaH - tailH/2 + 0.01"},{"$expr":"-tailH/2 - 0.04"}]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$param":"span"},"height":{"$param":"boardTh"},"depth":{"$expr":"((over + inner)/cos((pitchDeg*3.141592653589793/180)))"}},
            "material": {"$pick":{"on":{"$param":"boardMaterial"},"cases":{"":"wood-old"},"default":{"$param":"boardMaterial"}}},
            "transform": {
              "position": [
                0,
                {"$expr":"((over + inner)*tan((pitchDeg*3.141592653589793/180))/2) - (boardTh/2)*cos((pitchDeg*3.141592653589793/180))"},
                {"$expr":"(-(over + inner)/2) - (boardTh/2)*sin((pitchDeg*3.141592653589793/180))"}
              ],
              "rotation": [{"$expr":"(pitchDeg*3.141592653589793/180)"},0,0]
            }
          },
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(4, round(span/gap) + 1)"}]},
              "as": "i",
              "child": {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"rafterW"},"height":{"$param":"rafterH"},"depth":{"$expr":"((over + inner)/cos((pitchDeg*3.141592653589793/180)))"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-dark"},"default":{"$param":"material"}}},
                "transform": {
                  "position": [
                    {"$expr":"-span/2 + i*(span/(max(4, round(span/gap) + 1) - 1))"},
                    {"$expr":"((over + inner)*tan((pitchDeg*3.141592653589793/180))/2) - (boardTh + rafterH/2)*cos((pitchDeg*3.141592653589793/180))"},
                    {"$expr":"(-(over + inner)/2) - (boardTh + rafterH/2)*sin((pitchDeg*3.141592653589793/180))"}
                  ],
                  "rotation": [{"$expr":"(pitchDeg*3.141592653589793/180)"},0,0]
                }
              }
            }
          }
        ]
      }
    }
  },
  "G39": {
    "params": {
      "runLen": {"type":"number","def":6,"min":2,"max":14},
      "ridgeH": {"type":"number","def":0.28,"min":0.18,"max":0.42},
      "ridgeW": {"type":"number","def":0.3,"min":0.18,"max":0.42},
      "bandH": {"type":"number","def":0.1,"min":0.05,"max":0.18},
      "cellW": {"type":"number","def":0.12,"min":0.08,"max":0.22},
      "endW": {"type":"number","def":0.26,"min":0.12,"max":0.45},
      "endRise": {"type":"number","def":0.05,"min":0,"max":0.15}
    },
    "ops": {
      "$chunk": {
        "size": 100,
        "of": [
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$expr":"(runLen - endW*2)"},"height":{"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55)*0.5"},"depth":{"$param":"ridgeW"}},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
            "transform": {"position":[0,{"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55)*0.25"},0]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$expr":"(runLen - endW*2)"},"height":{"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55)*0.5"},"depth":{"$expr":"ridgeW*0.9"}},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
            "transform": {"position":[0,{"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55)*0.75"},0]}
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$expr":"(runLen - endW*2)"},"height":0.012,"depth":{"$expr":"ridgeW*0.92"}},
            "material": {"$pick":{"on":{"$param":"plasterMaterial"},"cases":{"":"plaster"},"default":{"$param":"plasterMaterial"}}},
            "transform": {"position":[0,{"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55)"},0]},
            "group": "trim"
          },
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(2, round((runLen - endW*2)/cellW))"}]},
              "as": "i",
              "child": [
                {
                  "type": "BoxGeometry",
                  "parameters": {
                    "width": {
                      "$expr": "sqrt(((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW)))*((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92"
                    },
                    "height": 0.016,
                    "depth": {"$expr":"ridgeW*0.55"}
                  },
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
                  "transform": {
                    "position": [
                      {"$expr":"-(runLen - endW*2)/2 + (i + 0.5)*((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW)))"},
                      {"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55) + (min(bandH, ridgeH*0.6))/2"},
                      0
                    ],
                    "rotation": [0,0,{"$expr":"atan2((min(bandH, ridgeH*0.6)), ((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW))))"}]
                  },
                  "group": "lattice"
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {
                    "width": {
                      "$expr": "sqrt(((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW)))*((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92"
                    },
                    "height": 0.016,
                    "depth": {"$expr":"ridgeW*0.55"}
                  },
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
                  "transform": {
                    "position": [
                      {"$expr":"-(runLen - endW*2)/2 + (i + 0.5)*((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW)))"},
                      {"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55) + (min(bandH, ridgeH*0.6))/2"},
                      0
                    ],
                    "rotation": [0,0,{"$expr":"-atan2((min(bandH, ridgeH*0.6)), ((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW))))"}]
                  },
                  "group": "lattice"
                }
              ]
            }
          },
          {
            "type": "BoxGeometry",
            "parameters": {"width":{"$expr":"(runLen - endW*2)"},"height":{"$expr":"(ridgeH - (min(bandH, ridgeH*0.6)) - ((ridgeH - (min(bandH, ridgeH*0.6)))*0.55))*0.6"},"depth":{"$expr":"ridgeW*0.9"}},
            "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
            "transform": {
              "position": [0,{"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55) + (min(bandH, ridgeH*0.6)) + (ridgeH - (min(bandH, ridgeH*0.6)) - ((ridgeH - (min(bandH, ridgeH*0.6)))*0.55))*0.3"},0]
            }
          },
          {
            "type": "BoxGeometry",
            "parameters": {
              "width": {"$expr":"(runLen - endW*2) + 0.02"},
              "height": {"$expr":"(ridgeH - (min(bandH, ridgeH*0.6)) - ((ridgeH - (min(bandH, ridgeH*0.6)))*0.55))*0.4"},
              "depth": {"$expr":"ridgeW + 0.02"}
            },
            "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"tile-blue"},"default":{"$param":"capMaterial"}}},
            "transform": {"position":[0,{"$expr":"ridgeH - (ridgeH - (min(bandH, ridgeH*0.6)) - ((ridgeH - (min(bandH, ridgeH*0.6)))*0.55))*0.2"},0]}
          },
          {
            "$each": {
              "over": [-1,1],
              "as": "sg",
              "child": [
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$param":"endW"},"height":{"$expr":"ridgeH + endRise"},"depth":{"$expr":"ridgeW + 0.02"}},
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
                  "transform": {"position":[{"$expr":"sg*(runLen/2 - endW/2)"},{"$expr":"(ridgeH + endRise)/2"},0]}
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$expr":"endW + 0.02"},"height":0.03,"depth":{"$expr":"ridgeW + 0.05"}},
                  "material": {"$pick":{"on":{"$param":"capMaterial"},"cases":{"":"tile-blue"},"default":{"$param":"capMaterial"}}},
                  "transform": {"position":[{"$expr":"sg*(runLen/2 - endW/2)"},{"$expr":"ridgeH + endRise + 0.015"},0]}
                }
              ]
            }
          },
          {
            "$each": {
              "over": {"$range":[0,{"$expr":"max(2, round(max(2, round((runLen - endW*2)/cellW))/4))"}]},
              "as": "j",
              "child": [
                {
                  "type": "BoxGeometry",
                  "parameters": {
                    "width": {
                      "$expr": "sqrt(((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))*((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92"
                    },
                    "height": {
                      "$expr": "(0.016*(max(2, round((runLen - endW*2)/cellW)))*(sqrt(((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW)))*((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92)/((max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))*(sqrt(((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))*((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92)))"
                    },
                    "depth": {"$expr":"ridgeW*0.55"}
                  },
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
                  "transform": {
                    "position": [
                      {"$expr":"-(runLen - endW*2)/2 + (j + 0.5)*((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))"},
                      {"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55) + (min(bandH, ridgeH*0.6))/2"},
                      0
                    ],
                    "rotation": [0,0,{"$expr":"atan2((min(bandH, ridgeH*0.6)), ((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4))))"}]
                  },
                  "group": "bandFar"
                },
                {
                  "type": "BoxGeometry",
                  "parameters": {
                    "width": {
                      "$expr": "sqrt(((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))*((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92"
                    },
                    "height": {
                      "$expr": "(0.016*(max(2, round((runLen - endW*2)/cellW)))*(sqrt(((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW)))*((runLen - endW*2)/max(2, round((runLen - endW*2)/cellW))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92)/((max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))*(sqrt(((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))*((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4))) + (min(bandH, ridgeH*0.6))*(min(bandH, ridgeH*0.6)))*0.92)))"
                    },
                    "depth": {"$expr":"ridgeW*0.55"}
                  },
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-dark"},"default":{"$param":"material"}}},
                  "transform": {
                    "position": [
                      {"$expr":"-(runLen - endW*2)/2 + (j + 0.5)*((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4)))"},
                      {"$expr":"((ridgeH - (min(bandH, ridgeH*0.6)))*0.55) + (min(bandH, ridgeH*0.6))/2"},
                      0
                    ],
                    "rotation": [0,0,{"$expr":"-atan2((min(bandH, ridgeH*0.6)), ((runLen - endW*2)/max(2, round(max(2, round((runLen - endW*2)/cellW))/4))))"}]
                  },
                  "group": "bandFar"
                }
              ]
            }
          }
        ]
      }
    }
  },
  "G88": {
    "params": {
      "len": {"type":"number","def":3.6,"min":0.8,"max":12},
      "w": {"type":"number","def":0.38,"min":0.2,"max":0.6},
      "bedH": {"type":"number","def":0.06,"min":0.04,"max":0.16},
      "tileLen": {"type":"number","def":0.22,"min":0.16,"max":0.32},
      "rise": {"type":"number","def":0.06,"min":0,"max":0.2},
      "wallUp": {"type":"number","def":0,"min":0,"max":0.6},
      "riseLen": {"type":"number","def":0.3,"min":0.2,"max":1},
      "capOver": {"type":"number","def":0,"min":0,"max":0.12},
      "drip": {"type":"number","def":0,"min":0,"max":0.04}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"min(1, ceil(wallUp*100))"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"w"},"height":{"$param":"wallUp"},"depth":{"$param":"len"}},
              "material": {"$pick":{"on":{"$param":"wallMaterial"},"cases":{"":"plaster"},"default":{"$param":"wallMaterial"}}},
              "transform": {"position":[0,{"$expr":"wallUp/2"},{"$expr":"-len/2"}]}
            }
          }
        },
        {
          "type": "transform",
          "transform": {"position":[0,{"$param":"wallUp"},0]},
          "child": {
            "type": "merge",
            "children": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"(w + 2*capOver)"},"height":{"$param":"bedH"},"depth":{"$expr":"(len - riseLen)"}},
                "material": {"$pick":{"on":{"$param":"bedMaterial"},"cases":{"":"mortar-lime"},"default":{"$param":"bedMaterial"}}},
                "transform": {"position":[0,{"$expr":"bedH/2"},{"$expr":"-(len + riseLen)/2"}]}
              },
              {
                "$each": {
                  "over": {"$range":[0,2]},
                  "as": "q",
                  "child": {
                    "$when": {
                      "if": {"$expr":"drip > 0.0005"},
                      "then": {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$expr":"0.02"},"height":{"$param":"drip"},"depth":{"$expr":"(len - riseLen)"}},
                        "material": {"$pick":{"on":{"$param":"bedMaterial"},"cases":{"":"mortar-lime"},"default":{"$param":"bedMaterial"}}},
                        "transform": {"position":[{"$expr":"(q*2 - 1)*(w/2 + capOver - 0.01)"},{"$expr":"-drip/2"},{"$expr":"-(len + riseLen)/2"}]}
                      }
                    }
                  }
                }
              },
              {
                "$each": {
                  "over": {"$range":[0,{"$expr":"max(1, round((len - riseLen)/tileLen))"}]},
                  "as": "i",
                  "child": {
                    "type": "CylinderGeometry",
                    "parameters": {"radiusTop":{"$expr":"w*0.3"},"radiusBottom":{"$expr":"w*0.3"},"height":{"$expr":"((len - riseLen)/max(1, round((len - riseLen)/tileLen))) + 0.02"},"radialSegments":10},
                    "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}},
                    "transform": {"position":[0,{"$param":"bedH"},{"$expr":"-riseLen - (i + 0.5)*((len - riseLen)/max(1, round((len - riseLen)/tileLen)))"}],"rotation":[1.5707963267948966,0,0]}
                  }
                }
              },
              {
                "type": "transform",
                "transform": {"position":[0,{"$expr":"rise/2"},{"$expr":"-riseLen/2"}],"rotation":[{"$expr":"atan2(rise, riseLen)"},0,0]},
                "child": {
                  "type": "merge",
                  "children": [
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"(w + 2*capOver)*0.6"},"height":{"$param":"bedH"},"depth":{"$expr":"sqrt(riseLen*riseLen + rise*rise)"}},
                      "material": {"$pick":{"on":{"$param":"bedMaterial"},"cases":{"":"mortar-lime"},"default":{"$param":"bedMaterial"}}},
                      "transform": {"position":[0,{"$expr":"bedH/2"},0]}
                    },
                    {
                      "type": "CylinderGeometry",
                      "parameters": {"radiusTop":{"$expr":"w*0.3"},"radiusBottom":{"$expr":"w*0.3"},"height":{"$expr":"sqrt(riseLen*riseLen + rise*rise) + 0.02"},"radialSegments":10},
                      "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}},
                      "transform": {"position":[0,{"$param":"bedH"},0],"rotation":[1.5707963267948966,0,0]}
                    }
                  ]
                }
              },
              {
                "type": "CylinderGeometry",
                "parameters": {"radiusTop":{"$expr":"w*0.3 + 0.01"},"radiusBottom":{"$expr":"w*0.3 + 0.01"},"height":0.02,"radialSegments":12},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"tile-old"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"rise + bedH"},0.01],"rotation":[1.5707963267948966,0,0]}
              }
            ]
          }
        }
      ]
    }
  },
  "G57": {
    "params": {
      "lenA": {"type":"number","def":3,"min":0.8,"max":8},
      "lenB": {"type":"number","def":1.2,"min":0.35,"max":4},
      "d": {"type":"number","def":0.6,"min":0.35,"max":1},
      "h": {"type":"number","def":1,"min":0.7,"max":1.3},
      "topTh": {"type":"number","def":0.04,"min":0.02,"max":0.08},
      "topOver": {"type":"number","def":0.03,"min":0,"max":0.1},
      "plinthH": {"type":"number","def":0.1,"min":0,"max":0.2},
      "plinthIn": {"type":"number","def":0.03,"min":0,"max":0.08},
      "stileGap": {"type":"number","def":0.5,"min":0.25,"max":1.2},
      "stileW": {"type":"number","def":0.05,"min":0.02,"max":0.1},
      "stileTh": {"type":"number","def":0.015,"min":0.005,"max":0.04}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$when": {
            "if": {"$expr":"plinthH > 0.001"},
            "then": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"d - 2*plinthIn"},"height":{"$param":"plinthH"},"depth":{"$expr":"lenA - d"}},
                "material": "wood-dark",
                "transform": {"position":[{"$expr":"d/2"},{"$expr":"plinthH/2"},{"$expr":"-d + plinthIn - (lenA - d)/2"}]},
                "group": "plinth"
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"lenB - 2*plinthIn"},"height":{"$param":"plinthH"},"depth":{"$expr":"d - 2*plinthIn"}},
                "material": "wood-dark",
                "transform": {"position":[{"$expr":"lenB/2"},{"$expr":"plinthH/2"},{"$expr":"-d/2"}]},
                "group": "plinth"
              }
            ]
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"d"},"height":{"$expr":"(h - topTh - plinthH)"},"depth":{"$expr":"lenA - d"}},
          "material": {"$param":"material"},
          "transform": {"position":[{"$expr":"d/2"},{"$expr":"(plinthH + (h - topTh - plinthH)/2)"},{"$expr":"-d - (lenA - d)/2"}]},
          "group": "body"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"lenB"},"height":{"$expr":"(h - topTh - plinthH)"},"depth":{"$param":"d"}},
          "material": {"$param":"material"},
          "transform": {"position":[{"$expr":"lenB/2"},{"$expr":"(plinthH + (h - topTh - plinthH)/2)"},{"$expr":"-d/2"}]},
          "group": "body"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"lenB + topOver"},"height":{"$param":"topTh"},"depth":{"$expr":"d + 2*topOver"}},
          "material": "wood-dark",
          "transform": {"position":[{"$expr":"(lenB + topOver)/2"},{"$expr":"h - topTh/2"},{"$expr":"-d/2"}]},
          "group": "top"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"d + topOver"},"height":{"$param":"topTh"},"depth":{"$expr":"lenA - d - topOver"}},
          "material": "wood-dark",
          "transform": {"position":[{"$expr":"(d + topOver)/2"},{"$expr":"h - topTh/2"},{"$expr":"-d - topOver - (lenA - d - topOver)/2"}]},
          "group": "top"
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"max(2, round((lenA - d)/stileGap) + 1)"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"stileTh"},"height":{"$expr":"(h - topTh - plinthH)"},"depth":{"$param":"stileW"}},
              "material": "wood-dark",
              "transform": {
                "position": [{"$expr":"d + stileTh/2"},{"$expr":"(plinthH + (h - topTh - plinthH)/2)"},{"$expr":"-d - stileW/2 - k*((lenA - d - stileW)/(max(2, round((lenA - d)/stileGap) + 1) - 1))"}]
              },
              "group": "stiles"
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"max(2, round(lenB/stileGap) + 1)"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"stileW"},"height":{"$expr":"(h - topTh - plinthH)"},"depth":{"$param":"stileTh"}},
              "material": "wood-dark",
              "transform": {"position":[{"$expr":"stileW/2 + k*((lenB - stileW)/(max(2, round(lenB/stileGap) + 1) - 1))"},{"$expr":"(plinthH + (h - topTh - plinthH)/2)"},{"$expr":"stileTh/2"}]},
              "group": "stiles"
            }
          }
        }
      ]
    }
  },
  "G58": {
    "params": {
      "len": {"type":"number","def":3,"min":0.6,"max":8},
      "d": {"type":"number","def":0.45,"min":0.2,"max":0.8},
      "h": {"type":"number","def":2.6,"min":0.8,"max":3.2},
      "shelves": {"type":"integer","def":5,"min":1,"max":10},
      "drawerH": {"type":"number","def":0.5,"min":0.2,"max":1},
      "bayW": {"type":"number","def":0.6,"min":0.3,"max":1.5},
      "boardTh": {"type":"number","def":0.03,"min":0.015,"max":0.05},
      "sag": {"type":"number","def":0,"min":0,"max":0.006},
      "boardVar": {"type":"number","def":0,"min":0,"max":0.4},
      "tenon": {"type":"integer","def":0,"min":0,"max":1},
      "drawerMaterial": {"type":"string","def":"wood-dark"},
      "pegN": {"type":"integer","def":0,"min":0,"max":1},
      "backTh": {"type":"number","def":0.015,"min":0.008,"max":0.03},
      "drawerGap": {"type":"number","def":0.01,"min":0.004,"max":0.03}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"boardTh"},"height":{"$param":"h"},"depth":{"$param":"d"}},
          "material": "wood-old",
          "transform": {"position":[{"$expr":"-len/2 + boardTh/2"},{"$expr":"h/2"},{"$expr":"d/2"}]},
          "group": "frame"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"boardTh"},"height":{"$param":"h"},"depth":{"$param":"d"}},
          "material": "wood-old",
          "transform": {"position":[{"$expr":"len/2 - boardTh/2"},{"$expr":"h/2"},{"$expr":"d/2"}]},
          "group": "frame"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"(len - 2*boardTh)"},"height":{"$param":"h"},"depth":{"$param":"backTh"}},
          "material": "wood-old",
          "transform": {"position":[0,{"$expr":"h/2"},{"$expr":"backTh/2"}]},
          "group": "frame"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"(len - 2*boardTh)"},"height":{"$param":"boardTh"},"depth":{"$expr":"(d - backTh)"}},
          "material": "wood-old",
          "transform": {"position":[0,{"$expr":"h - boardTh/2"},{"$expr":"backTh + (d - backTh)/2"}]},
          "group": "frame"
        },
        {
          "$each": {
            "over": {"$range":[0,{"$param":"shelves"}]},
            "as": "j",
            "child": [
              {
                "$when": {
                  "if": {"$expr":"sag > 0.0002"},
                  "then": [
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"((len - 2*boardTh))/2"},"height":{"$expr":"boardTh*(1 + ((j*7 - (j*7/5)*5)/5 - 0.5)*1.0*boardVar)"},"depth":{"$expr":"(d - backTh)"}},
                      "material": "wood-old",
                      "transform": {
                        "position": [{"$expr":"-((len - 2*boardTh))/4"},{"$expr":"drawerH - boardTh/2 + j*((h - boardTh - drawerH)/shelves) - sag/2"},{"$expr":"backTh + (d - backTh)/2"}],
                        "rotation": [0,0,{"$expr":"-(2*sag)/(len - 2*boardTh)"}]
                      },
                      "group": "shelf"
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"((len - 2*boardTh))/2"},"height":{"$expr":"boardTh*(1 + ((j*7 - (j*7/5)*5)/5 - 0.5)*1.0*boardVar)"},"depth":{"$expr":"(d - backTh)"}},
                      "material": "wood-old",
                      "transform": {
                        "position": [{"$expr":"((len - 2*boardTh))/4"},{"$expr":"drawerH - boardTh/2 + j*((h - boardTh - drawerH)/shelves) - sag/2"},{"$expr":"backTh + (d - backTh)/2"}],
                        "rotation": [0,0,{"$expr":"(2*sag)/(len - 2*boardTh)"}]
                      },
                      "group": "shelf"
                    }
                  ],
                  "else": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$expr":"(len - 2*boardTh)"},"height":{"$expr":"boardTh*(1 + ((j*7 - (j*7/5)*5)/5 - 0.5)*1.0*boardVar)"},"depth":{"$expr":"(d - backTh)"}},
                    "material": "wood-old",
                    "transform": {"position":[0,{"$expr":"drawerH - boardTh/2 + j*((h - boardTh - drawerH)/shelves)"},{"$expr":"backTh + (d - backTh)/2"}]}
                  }
                }
              },
              {
                "$when": {
                  "if": {"$expr":"pegN > 0"},
                  "then": [
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":0.012,"height":0.012,"depth":0.012},
                      "material": "wood-dark",
                      "transform": {"position":[{"$expr":"((len - 2*boardTh))/2 - 0.045"},{"$expr":"drawerH - boardTh + 0.006 + j*((h - boardTh - drawerH)/shelves)"},{"$expr":"backTh + (d - backTh) - 0.01"}]},
                      "group": "shelf"
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":0.012,"height":0.012,"depth":0.012},
                      "material": "wood-dark",
                      "transform": {"position":[{"$expr":"-((len - 2*boardTh))/2 + 0.045"},{"$expr":"drawerH - boardTh + 0.006 + j*((h - boardTh - drawerH)/shelves)"},{"$expr":"backTh + (d - backTh) - 0.01"}]},
                      "group": "shelf"
                    }
                  ]
                }
              },
              {
                "$when": {
                  "if": {"$expr":"tenon > 0"},
                  "then": [
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":0.016,"height":{"$expr":"boardTh*0.7"},"depth":{"$expr":"((d - backTh))*0.6"}},
                      "material": "wood-old",
                      "transform": {"position":[{"$expr":"((len - 2*boardTh))/2 + boardTh - 0.003"},{"$expr":"drawerH - boardTh/2 + j*((h - boardTh - drawerH)/shelves)"},{"$expr":"backTh + (d - backTh)/2"}]},
                      "group": "shelf"
                    },
                    {
                      "type": "BoxGeometry",
                      "parameters": {"width":0.016,"height":{"$expr":"boardTh*0.7"},"depth":{"$expr":"((d - backTh))*0.6"}},
                      "material": "wood-old",
                      "transform": {"position":[{"$expr":"-((len - 2*boardTh))/2 - boardTh + 0.003"},{"$expr":"drawerH - boardTh/2 + j*((h - boardTh - drawerH)/shelves)"},{"$expr":"backTh + (d - backTh)/2"}]},
                      "group": "shelf"
                    }
                  ]
                }
              }
            ]
          }
        },
        {
          "$each": {
            "over": {"$range":[1,{"$expr":"max(1, round(len/bayW))"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"boardTh"},"height":{"$expr":"h - boardTh"},"depth":{"$expr":"(d - backTh)"}},
              "material": "wood-old",
              "transform": {
                "position": [{"$expr":"(-len/2 + boardTh + (k)*((len - 2*boardTh) + boardTh)/max(1, round(len/bayW))) - boardTh/2"},{"$expr":"(h - boardTh)/2"},{"$expr":"backTh + (d - backTh)/2"}]
              },
              "group": "frame"
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"max(1, round(len/bayW))"}]},
            "as": "k",
            "child": [
              {
                "type": "BoxGeometry",
                "parameters": {
                  "width": {"$expr":"(((len - 2*boardTh) - (max(1, round(len/bayW)) - 1)*boardTh)/max(1, round(len/bayW))) - 2*drawerGap"},
                  "height": {"$expr":"drawerH - boardTh - 2*drawerGap"},
                  "depth": 0.02
                },
                "material": {"$param":"drawerMaterial"},
                "transform": {
                  "position": [
                    {
                      "$expr": "(-len/2 + boardTh + (k)*((len - 2*boardTh) + boardTh)/max(1, round(len/bayW))) + (((len - 2*boardTh) - (max(1, round(len/bayW)) - 1)*boardTh)/max(1, round(len/bayW)))/2"
                    },
                    {"$expr":"(drawerH - boardTh)/2"},
                    {"$expr":"d - 0.01"}
                  ]
                },
                "group": "drawers"
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.08,"height":0.02,"depth":0.02},
                "material": {"$param":"drawerMaterial"},
                "transform": {
                  "position": [
                    {
                      "$expr": "(-len/2 + boardTh + (k)*((len - 2*boardTh) + boardTh)/max(1, round(len/bayW))) + (((len - 2*boardTh) - (max(1, round(len/bayW)) - 1)*boardTh)/max(1, round(len/bayW)))/2"
                    },
                    {"$expr":"(drawerH - boardTh)/2"},
                    {"$expr":"d + 0.01"}
                  ]
                },
                "group": "handle"
              }
            ]
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"(len - 2*boardTh)"},"height":{"$expr":"drawerH - boardTh"},"depth":0.02},
          "material": "wood-dark",
          "transform": {"position":[0,{"$expr":"(drawerH - boardTh)/2"},{"$expr":"d - 0.01"}]},
          "group": "drawerBand"
        }
      ]
    }
  },
  "G81": {
    "params": {
      "w": {"type":"number","def":7.62,"min":0.6,"max":16},
      "d": {"type":"number","def":5.76,"min":0.3,"max":16},
      "slabL": {"type":"number","def":0.9,"min":0.3,"max":1.5},
      "slabW": {"type":"number","def":0.45,"min":0.2,"max":0.9},
      "gap": {"type":"number","def":0.006,"min":0.002,"max":0.02},
      "jointD": {"type":"number","def":0.012,"min":0.004,"max":0.03},
      "h": {"type":"number","def":0.06,"min":0.03,"max":0.12},
      "sink": {"type":"number","def":0.004,"min":0,"max":0.01},
      "bedMaterial": {"type":"string","def":"soil"},
      "material": {"type":"string","def":"stone-floor"},
      "stagger": {"type":"integer","def":1,"min":0,"max":1},
      "fireLo": {"type":"number","def":0,"min":0,"max":1},
      "fireHi": {"type":"number","def":0,"min":0,"max":1},
      "wearMid": {"type":"number","def":0,"min":0,"max":1},
      "dustEdge": {"type":"number","def":0,"min":0,"max":1},
      "seed": {"type":"integer","def":3,"min":0,"max":999}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"w"},"height":{"$expr":"h - jointD"},"depth":{"$param":"d"}},
          "material": {"$param":"bedMaterial"},
          "transform": {"position":[0,{"$expr":"-(h + jointD)/2"},0]},
          "group": "bed"
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"ceil((d - 0.05)/slabW)"}]},
            "as": "r",
            "child": {
              "type": "merge",
              "children": [
                {
                  "$each": {
                    "over": {"$range":[0,{"$expr":"(ceil(w/slabL) + 1)"}]},
                    "as": "k",
                    "child": {
                      "$when": {
                        "if": {
                          "$expr": "((min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) - (max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) > 0.05) * ((min(slabW, d - r*slabW)) > 0.05)"
                        },
                        "then": {
                          "$when": {
                            "if": {"$expr":"(fireHi + wearMid + dustEdge) > 0"},
                            "then": {
                              "type": "BoxGeometry",
                              "parameters": {
                                "width": {"$expr":"(min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) - (max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) - gap"},
                                "height": {"$expr":"h - (sink*(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585 - floor(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585)))"},
                                "depth": {"$expr":"(min(slabW, d - r*slabW)) - gap"}
                              },
                              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"stone-floor"},"default":{"$param":"material"}}},
                              "transform": {
                                "position": [
                                  {"$expr":"((max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) + (min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)))/2"},
                                  {"$expr":"-(h + (sink*(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585 - floor(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585))))/2"},
                                  {"$expr":"(-d/2 + r*slabW) + (min(slabW, d - r*slabW))/2"}
                                ]
                              },
                              "group": "slabs",
                              "attrs": {
                                "fire": {"$expr":"fireLo + (fireHi - fireLo)*(abs(sin(r*7.131 + k*91.73 + seed*1.37))*9437.585 - floor(abs(sin(r*7.131 + k*91.73 + seed*1.37))*9437.585))"},
                                "wear": {
                                  "$expr": "wearMid*max(0, 1 - abs((((max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) + (min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)))/2))/(w*0.3))"
                                },
                                "dust": {
                                  "$expr": "dustEdge*max(0, 1 - min(w/2 - abs((((max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) + (min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)))/2)), d/2 - abs(((-d/2 + r*slabW) + (min(slabW, d - r*slabW))/2)))/0.7)"
                                }
                              }
                            },
                            "else": {
                              "type": "BoxGeometry",
                              "parameters": {
                                "width": {"$expr":"(min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) - (max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) - gap"},
                                "height": {"$expr":"h - (sink*(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585 - floor(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585)))"},
                                "depth": {"$expr":"(min(slabW, d - r*slabW)) - gap"}
                              },
                              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"stone-floor"},"default":{"$param":"material"}}},
                              "transform": {
                                "position": [
                                  {"$expr":"((max(-w/2, -w/2 + (k - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)) + (min(w/2, -w/2 + (k + 1 - 0.5*(stagger*(r - 2*floor(r/2))))*slabL)))/2"},
                                  {"$expr":"-(h + (sink*(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585 - floor(abs(sin(r*12.9898 + k*78.233 + seed*3.71))*437.585))))/2"},
                                  {"$expr":"(-d/2 + r*slabW) + (min(slabW, d - r*slabW))/2"}
                                ]
                              },
                              "group": "slabs"
                            }
                          }
                        }
                      }
                    }
                  }
                }
              ]
            }
          }
        }
      ]
    }
  },
  "G91": {
    "params": {
      "w": {"type":"number","def":0.44,"min":0.35,"max":0.6},
      "d": {"type":"number","def":0.4,"min":0.3,"max":0.55},
      "seatH": {"type":"number","def":0.38,"min":0.25,"max":0.5},
      "backH": {"type":"number","def":0.4,"min":0,"max":0.6},
      "tube": {"type":"number","def":0.025,"min":0.015,"max":0.04}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$each": {
            "over": {"$range":[0,2]},
            "as": "i",
            "child": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$param":"tube"},"radiusBottom":{"$param":"tube"},"height":{"$expr":"seatH + backH"},"radialSegments":8},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"bamboo-green"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"(w/2 - tube)*(2*i - 1)"},{"$expr":"(seatH + backH)/2"},{"$expr":"-(d/2 - tube)"}]}
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,2]},
            "as": "i",
            "child": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$param":"tube"},"radiusBottom":{"$param":"tube"},"height":{"$param":"seatH"},"radialSegments":8},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"bamboo-green"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"(w/2 - tube)*(2*i - 1)"},{"$expr":"seatH/2"},{"$expr":"d/2 - tube"}]}
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,6]},
            "as": "i",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w - 0.02"},"height":0.015,"depth":{"$expr":"(d - 0.04)/6 - 0.006"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"bamboo-green"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"seatH - 0.008"},{"$expr":"-d/2 + 0.02 + (i + 0.5)*(d - 0.04)/6"}]}
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,{"$expr":"2*min(1, floor(backH/0.05))"}]},
            "as": "i",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"w - 0.04"},"height":0.04,"depth":0.015},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"bamboo-green"},"default":{"$param":"material"}}},
              "transform": {"position":[0,{"$expr":"seatH + backH*(0.5 + 0.45*i)"},{"$expr":"-d/2 + tube"}]}
            }
          }
        },
        {
          "$each": {
            "over": {"$range":[0,2]},
            "as": "i",
            "child": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$expr":"tube*0.7"},"radiusBottom":{"$expr":"tube*0.7"},"height":{"$expr":"w - 0.04"},"radialSegments":8},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"bamboo-green"},"default":{"$param":"material"}}},
              "transform": {"position":[0,0.12,{"$expr":"(d/2 - tube)*(2*i - 1)"}],"rotation":[0,0,1.5707963267948966]}
            }
          }
        }
      ]
    }
  },
  "G94": {
    "params": {
      "d": {"type":"number","def":1.1,"min":0.6,"max":1.6},
      "h": {"type":"number","def":0.9,"min":0.5,"max":1.3},
      "th": {"type":"number","def":0.05,"min":0.03,"max":0.1},
      "seatH": {"type":"number","def":0.16,"min":0,"max":0.3},
      "lid": {"type":"integer","def":1,"min":0,"max":1},
      "seg": {"type":"integer","def":20,"min":12,"max":32}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$when": {
            "if": {"$expr":"seatH > 0"},
            "then": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$expr":"d*0.66"},"radiusBottom":{"$expr":"d*0.70"},"height":{"$expr":"seatH"},"radialSegments":{"$param":"seg"}},
              "material": "stone-grey",
              "transform": {"position":[0,{"$expr":"seatH/2"},0]}
            }
          }
        },
        {
          "type": "LatheGeometry",
          "parameters": {
            "points": [
              [{"$expr":"d*0.30"},0],
              [{"$expr":"d*0.42"},{"$expr":"h*0.15"}],
              [{"$expr":"d*0.50"},{"$expr":"h*0.62"}],
              [{"$expr":"d*0.48"},{"$expr":"h*0.84"}],
              [{"$expr":"d*0.43"},{"$expr":"h*0.97"}],
              [{"$expr":"d*0.44"},{"$expr":"h"}]
            ],
            "segments": {"$param":"seg"}
          },
          "material": "clay-glaze",
          "transform": {"position":[0,{"$param":"seatH"},0]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":{"$expr":"d*0.44 + th/2"},"radiusBottom":{"$expr":"d*0.44 + th/2"},"height":{"$expr":"th"},"radialSegments":{"$param":"seg"}},
          "material": "clay-glaze",
          "transform": {"position":[0,{"$expr":"seatH + h - th/2"},0]}
        },
        {
          "$when": {
            "if": {"$expr":"lid > 0"},
            "then": {
              "type": "merge",
              "children": [
                {
                  "$each": {
                    "over": {"$range":[0,6]},
                    "as": "i",
                    "child": {
                      "type": "BoxGeometry",
                      "parameters": {"width":{"$expr":"d*0.86"},"height":0.03,"depth":{"$expr":"d*0.14"}},
                      "material": "wood-old",
                      "transform": {"position":[0,{"$expr":"seatH + h + 0.015"},{"$expr":"-d*0.36 + d*0.144*i"}]}
                    }
                  }
                },
                {"type":"BoxGeometry","parameters":{"width":0.05,"height":0.05,"depth":{"$expr":"d*0.6"}},"material":"wood-old","transform":{"position":[0,{"$expr":"seatH + h + 0.055"},0]}}
              ]
            }
          }
        }
      ]
    }
  },
  "G101": {
    "params": {
      "d": {"type":"number","def":0.32,"min":0.2,"max":0.5},
      "h": {"type":"number","def":0.4,"min":0.24,"max":0.62},
      "th": {"type":"number","def":0.018,"min":0.01,"max":0.03},
      "seal": {"type":"integer","def":1,"min":0,"max":4},
      "seg": {"type":"integer","def":16,"min":8,"max":32},
      "chip": {"type":"integer","def":0,"min":0,"max":1}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "LatheGeometry",
          "parameters": {
            "points": [
              [{"$expr":"d*0.17"},0],
              [{"$expr":"d*0.34"},{"$expr":"h*0.06"}],
              [{"$expr":"d*0.48"},{"$expr":"h*0.26"}],
              [{"$expr":"d*0.50"},{"$expr":"h*0.48"}],
              [{"$expr":"d*0.42"},{"$expr":"h*0.70"}],
              [{"$expr":"d*0.26"},{"$expr":"h*0.86"}],
              [{"$expr":"d*0.17"},{"$expr":"h*0.94"}],
              [{"$expr":"d*0.17"},{"$expr":"h"}]
            ],
            "segments": {"$param":"seg"}
          },
          "material": {"$param":"material"},
          "transform": {"position":[0,0,0]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {
            "radiusTop": {"$expr":"d*0.19 + th"},
            "radiusBottom": {"$expr":"d*0.19 + th"},
            "height": {"$expr":"th"},
            "radialSegments": {"$param":"seg"},
            "thetaStart": 0,
            "thetaLength": {"$expr":"5.236 + (1 - chip) * 1.0471"}
          },
          "material": {"$param":"material"},
          "transform": {"position":[0,{"$expr":"h - th/2"},0]}
        },
        {
          "$when": {
            "if": {"$expr":"seal == 1"},
            "then": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$expr":"d*0.21"},"radiusBottom":{"$expr":"d*0.20"},"height":{"$expr":"0.014"},"radialSegments":{"$param":"seg"}},
              "material": {"$param":"material"},
              "transform": {"position":[0,{"$expr":"h + 0.007"},0]}
            }
          }
        },
        {
          "$when": {
            "if": {"$expr":"seal == 2"},
            "then": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"d*0.44"},"height":{"$expr":"0.010"},"depth":{"$expr":"0.016"}},
                "material": "bamboo-old",
                "transform": {"position":[0,{"$expr":"h + 0.008"},{"$expr":"0"}],"rotation":[0,0,0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"d*0.44"},"height":{"$expr":"0.010"},"depth":{"$expr":"0.016"}},
                "material": "bamboo-old",
                "transform": {"position":[0,{"$expr":"h + 0.008"},{"$expr":"0"}],"rotation":[0,1.5708,0]}
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"0.012"},"height":{"$expr":"0.05"},"depth":{"$expr":"0.012"}},
                "material": "bamboo-old",
                "transform": {"position":[0,{"$expr":"h - 0.02"},{"$expr":"d*0.18"}],"rotation":[0.12,0,0]}
              }
            ]
          }
        },
        {
          "$when": {
            "if": {"$expr":"seal == 3"},
            "then": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$expr":"d*0.46"},"height":{"$expr":"0.005"},"depth":{"$expr":"d*0.46"}},
              "material": "lacquer-red",
              "transform": {"position":[0,{"$expr":"h + 0.006"},{"$expr":"0"}],"rotation":[0,0.35,0]}
            }
          }
        },
        {
          "$when": {
            "if": {"$expr":"seal == 4"},
            "then": [
              {
                "type": "CylinderGeometry",
                "parameters": {"radiusTop":{"$expr":"d*0.16"},"radiusBottom":{"$expr":"d*0.30"},"height":{"$expr":"0.05"},"radialSegments":{"$param":"seg"}},
                "material": "bamboo-old",
                "transform": {"position":[0,{"$expr":"h + 0.026"},0]}
              },
              {
                "type": "CylinderGeometry",
                "parameters": {"radiusTop":{"$expr":"d*0.30"},"radiusBottom":{"$expr":"d*0.33"},"height":{"$expr":"0.012"},"radialSegments":{"$param":"seg"}},
                "material": "bamboo-old",
                "transform": {"position":[0,{"$expr":"h + 0.004"},0]}
              }
            ]
          }
        }
      ]
    }
  },
  "G102": {
    "params": {
      "d": {"type":"number","def":0.085,"min":0.05,"max":0.12},
      "h": {"type":"number","def":0.26,"min":0.16,"max":0.34},
      "handleL": {"type":"number","def":0.34,"min":0.15,"max":0.5},
      "handleW": {"type":"number","def":0.028,"min":0.018,"max":0.045},
      "tilt": {"type":"number","def":0.5,"min":0,"max":1},
      "seg": {"type":"integer","def":12,"min":6,"max":20}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":{"$expr":"d/2"},"radiusBottom":{"$expr":"d/2"},"height":{"$expr":"h"},"radialSegments":{"$param":"seg"}},
          "material": "bamboo-old",
          "transform": {"position":[0,{"$expr":"h/2"},0]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":{"$expr":"d/2 - 0.004"},"radiusBottom":{"$expr":"d/2 - 0.004"},"height":0.01,"radialSegments":{"$param":"seg"}},
          "material": "bamboo-old",
          "transform": {"position":[0,0.006,0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"handleW"},"height":{"$expr":"handleW*0.55"},"depth":{"$expr":"handleL"}},
          "material": "bamboo-old",
          "transform": {"position":[0,{"$expr":"h*0.92"},{"$expr":"handleL/2"}],"rotation":[{"$expr":"-0.18 - tilt*0.35"},0,0]}
        }
      ]
    }
  },
  "G103": {
    "params": {
      "d": {"type":"number","def":0.22,"min":0.14,"max":0.34},
      "h": {"type":"number","def":0.16,"min":0.1,"max":0.26},
      "leaf": {"type":"integer","def":1,"min":0,"max":1},
      "seg": {"type":"integer","def":14,"min":8,"max":24}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "LatheGeometry",
          "parameters": {
            "points": [
              [{"$expr":"d*0.18"},0],
              [{"$expr":"d*0.34"},{"$expr":"h*0.12"}],
              [{"$expr":"d*0.46"},{"$expr":"h*0.34"}],
              [{"$expr":"d*0.50"},{"$expr":"h*0.55"}],
              [{"$expr":"d*0.42"},{"$expr":"h*0.78"}],
              [{"$expr":"d*0.24"},{"$expr":"h*0.94"}],
              [{"$expr":"d*0.10"},{"$expr":"h*1.02"}]
            ],
            "segments": {"$param":"seg"}
          },
          "material": "bamboo-old",
          "transform": {"position":[0,0,0]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":0.004,"radiusBottom":{"$expr":"d*0.09"},"height":{"$expr":"h*0.16"},"radialSegments":{"$param":"seg"}},
          "material": "bamboo-old",
          "transform": {"position":[0,{"$expr":"h*1.08"},0]}
        },
        {
          "$when": {
            "if": {"$expr":"leaf > 0"},
            "then": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$expr":"d*0.62"},"radiusBottom":{"$expr":"d*0.58"},"height":0.008,"radialSegments":18},
              "material": "bamboo-old",
              "transform": {"position":[0,0.004,0]}
            }
          }
        }
      ]
    }
  },
  "G104": {
    "params": {
      "d": {"type":"number","def":0.32,"min":0.2,"max":0.5},
      "h": {"type":"number","def":0.4,"min":0.24,"max":0.62},
      "th": {"type":"number","def":0.018,"min":0.01,"max":0.03},
      "lid": {"type":"integer","def":1,"min":0,"max":1},
      "seg": {"type":"integer","def":16,"min":8,"max":32}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "LatheGeometry",
          "parameters": {
            "points": [
              [{"$expr":"d*0.17"},0],
              [{"$expr":"d*0.34"},{"$expr":"h*0.06"}],
              [{"$expr":"d*0.48"},{"$expr":"h*0.26"}],
              [{"$expr":"d*0.50"},{"$expr":"h*0.48"}],
              [{"$expr":"d*0.42"},{"$expr":"h*0.70"}],
              [{"$expr":"d*0.26"},{"$expr":"h*0.86"}],
              [{"$expr":"d*0.17"},{"$expr":"h*0.94"}],
              [{"$expr":"d*0.17"},{"$expr":"h"}]
            ],
            "segments": {"$param":"seg"}
          },
          "material": "porcelain-white",
          "transform": {"position":[0,0,0]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":{"$expr":"d*0.19 + th"},"radiusBottom":{"$expr":"d*0.19 + th"},"height":{"$expr":"th"},"radialSegments":{"$param":"seg"}},
          "material": "porcelain-white",
          "transform": {"position":[0,{"$expr":"h - th/2"},0]}
        },
        {
          "$when": {
            "if": {"$expr":"lid > 0"},
            "then": {
              "type": "CylinderGeometry",
              "parameters": {"radiusTop":{"$expr":"d*0.20"},"radiusBottom":{"$expr":"d*0.20"},"height":{"$expr":"0.012"},"radialSegments":{"$param":"seg"}},
              "material": "porcelain-white",
              "transform": {"position":[0,{"$expr":"h + 0.006"},0]}
            }
          }
        }
      ]
    }
  },
  "G105": {
    "params": {
      "rodL": {"type":"number","def":0.56,"min":0.35,"max":0.8},
      "panD": {"type":"number","def":0.16,"min":0.1,"max":0.26},
      "weightD": {"type":"number","def":0.055,"min":0.03,"max":0.09},
      "scale": {"type":"number","def":1,"min":0.8,"max":1.2}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"rodL"},"height":{"$expr":"0.018*scale"},"depth":{"$expr":"0.014*scale"}},
          "material": "wood-dark",
          "transform": {"position":[0,{"$expr":"0.030*scale"},0],"rotation":[0,0,{"$expr":"0.05"}]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"rodL*0.18"},"height":{"$expr":"0.019*scale"},"depth":{"$expr":"0.015*scale"}},
          "material": "iron-dark",
          "transform": {"position":[{"$expr":"-rodL*0.32"},{"$expr":"0.031*scale"},0],"rotation":[0,0,{"$expr":"0.05"}]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":{"$expr":"panD/2"},"radiusBottom":{"$expr":"panD/2*0.92"},"height":{"$expr":"0.012*scale"},"radialSegments":16},
          "material": "iron-dark",
          "transform": {"position":[{"$expr":"rodL*0.42"},{"$expr":"0.012*scale"},0]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"0.004*scale"},"height":{"$expr":"0.075*scale"},"depth":{"$expr":"0.004*scale"}},
          "material": "iron-dark",
          "transform": {"position":[{"$expr":"rodL*0.30"},{"$expr":"0.048*scale"},{"$expr":"panD*0.30"}]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"0.004*scale"},"height":{"$expr":"0.075*scale"},"depth":{"$expr":"0.004*scale"}},
          "material": "iron-dark",
          "transform": {"position":[{"$expr":"rodL*0.30"},{"$expr":"0.048*scale"},{"$expr":"-panD*0.30"}]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":{"$expr":"weightD/2"},"radiusBottom":{"$expr":"weightD/2"},"height":{"$expr":"0.055*scale"},"radialSegments":12},
          "material": "iron-dark",
          "transform": {"position":[{"$expr":"-rodL*0.10"},{"$expr":"-0.010*scale"},0]}
        }
      ]
    }
  },
  "G106": {
    "params": {"w":{"type":"number","def":0.26,"min":0.16,"max":0.4},"d":{"type":"number","def":0.18,"min":0.12,"max":0.3},"open":{"type":"number","def":0.5,"min":0.2,"max":0.9}},
    "ops": {
      "type": "merge",
      "children": [
        {"type":"BoxGeometry","parameters":{"width":{"$expr":"w*1.04"},"height":0.006,"depth":{"$expr":"d*1.04"}},"material":"lacquer-red","transform":{"position":[0,0.004,0]}},
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"w*0.49"},"height":0.0035,"depth":{"$expr":"d*0.96"}},
          "material": "paper-warm",
          "transform": {"position":[{"$expr":"-w*0.25"},{"$expr":"0.010 + open*0.004"},0],"rotation":[0,{"$expr":"open*0.06"},{"$expr":"open*0.05"}]}
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"w*0.49"},"height":0.0035,"depth":{"$expr":"d*0.96"}},
          "material": "paper-warm",
          "transform": {"position":[{"$expr":"w*0.25"},{"$expr":"0.010 + open*0.004"},0],"rotation":[0,{"$expr":"-open*0.06"},{"$expr":"-open*0.05"}]}
        },
        {
          "type": "CylinderGeometry",
          "parameters": {"radiusTop":0.004,"radiusBottom":0.0035,"height":{"$expr":"w*0.62"},"radialSegments":8},
          "material": "bamboo-old",
          "transform": {"position":[{"$expr":"w*0.10"},{"$expr":"0.014 + open*0.004"},{"$expr":"d*0.34"}],"rotation":[0,{"$expr":"0.12"},1.5707963267948966]}
        }
      ]
    }
  },
  "G87": {
    "params": {
      "w": {"type":"number","def":2,"min":1.2,"max":2.6},
      "d": {"type":"number","def":1.5,"min":0.8,"max":2},
      "h": {"type":"number","def":2.1,"min":1.6,"max":2.5},
      "seatH": {"type":"number","def":0.5,"min":0.35,"max":0.7},
      "frameH": {"type":"number","def":0.1,"min":0.05,"max":0.16},
      "frameW": {"type":"number","def":0.07,"min":0.04,"max":0.12},
      "postW": {"type":"number","def":0.07,"min":0.04,"max":0.12},
      "apronH": {"type":"number","def":0.08,"min":0,"max":0.16},
      "apronIn": {"type":"number","def":0.02,"min":0,"max":0.05},
      "trayIn": {"type":"number","def":0.015,"min":0,"max":0.05},
      "railH": {"type":"number","def":0.38,"min":0.2,"max":0.6},
      "railW": {"type":"number","def":0.04,"min":0.02,"max":0.08},
      "slatW": {"type":"number","def":0.022,"min":0.01,"max":0.05},
      "pitch": {"type":"number","def":0.13,"min":0.06,"max":0.3},
      "topH": {"type":"number","def":0.07,"min":0.04,"max":0.12},
      "friezeH": {"type":"number","def":0.16,"min":0,"max":0.3},
      "friezeTh": {"type":"number","def":0.018,"min":0.01,"max":0.04},
      "stepH": {"type":"number","def":0.16,"min":0,"max":0.25},
      "stepD": {"type":"number","def":0.4,"min":0.2,"max":0.6},
      "stepIn": {"type":"number","def":0.15,"min":0,"max":0.5}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "$each": {
            "over": [-1,1],
            "as": "sx",
            "child": {
              "$each": {
                "over": [-1,1],
                "as": "sz",
                "child": {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$param":"postW"},"height":{"$expr":"(h - topH)"},"depth":{"$param":"postW"}},
                  "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                  "transform": {"position":[{"$expr":"sx*(w - postW)/2"},{"$expr":"(h - topH)/2"},{"$expr":"sz*(d - postW)/2"}]},
                  "group": "posts"
                }
              }
            }
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"(w - 2*postW)"},"height":{"$param":"frameH"},"depth":{"$param":"frameW"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"(seatH - frameH/2)"},{"$expr":"d/2 - frameW/2"}]},
          "group": "frame"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"(w - 2*postW)"},"height":{"$param":"frameH"},"depth":{"$param":"frameW"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"(seatH - frameH/2)"},{"$expr":"-d/2 + frameW/2"}]},
          "group": "frame"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"frameW"},"height":{"$param":"frameH"},"depth":{"$expr":"(d - 2*postW)"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[{"$expr":"-w/2 + frameW/2"},{"$expr":"(seatH - frameH/2)"},0]},
          "group": "frame"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"frameW"},"height":{"$param":"frameH"},"depth":{"$expr":"(d - 2*postW)"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[{"$expr":"w/2 - frameW/2"},{"$expr":"(seatH - frameH/2)"},0]},
          "group": "frame"
        },
        {
          "$when": {
            "if": {"$expr":"apronH > 0.001"},
            "then": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"(w - 2*postW)"},"height":{"$param":"apronH"},"depth":0.02},
                "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                "transform": {"position":[0,{"$expr":"seatH - frameH - apronH/2"},{"$expr":"d/2 - apronIn - 0.01"}]},
                "group": "apron"
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.02,"height":{"$param":"apronH"},"depth":{"$expr":"(d - 2*postW)"}},
                "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                "transform": {"position":[{"$expr":"-w/2 + apronIn + 0.01"},{"$expr":"seatH - frameH - apronH/2"},0]},
                "group": "apron"
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":0.02,"height":{"$param":"apronH"},"depth":{"$expr":"(d - 2*postW)"}},
                "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                "transform": {"position":[{"$expr":"w/2 - apronIn - 0.01"},{"$expr":"seatH - frameH - apronH/2"},0]},
                "group": "apron"
              }
            ]
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"w - 2*frameW"},"height":{"$expr":"frameH/2"},"depth":{"$expr":"d - 2*frameW"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"seatH - trayIn - frameH/4"},0]},
          "group": "bed-board"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$expr":"(w - 2*postW)"},"height":{"$param":"railW"},"depth":{"$param":"railW"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"(seatH + railH) - railW/2"},{"$expr":"-d/2 + postW/2"}]},
          "group": "rail"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"railW"},"height":{"$param":"railW"},"depth":{"$expr":"(d - 2*postW)"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[{"$expr":"-w/2 + postW/2"},{"$expr":"(seatH + railH) - railW/2"},0]},
          "group": "rail"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"railW"},"height":{"$param":"railW"},"depth":{"$expr":"(d - 2*postW)"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[{"$expr":"w/2 - postW/2"},{"$expr":"(seatH + railH) - railW/2"},0]},
          "group": "rail"
        },
        {
          "$each": {
            "over": {"$range":[1,{"$expr":"max(2, round((w - 2*postW)/pitch))"}]},
            "as": "k",
            "child": {
              "type": "BoxGeometry",
              "parameters": {"width":{"$param":"slatW"},"height":{"$expr":"railH - railW"},"depth":{"$param":"slatW"}},
              "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
              "transform": {"position":[{"$expr":"-w/2 + postW + k*(w - 2*postW)/max(2, round((w - 2*postW)/pitch))"},{"$expr":"seatH + (railH - railW)/2"},{"$expr":"-d/2 + postW/2"}]},
              "group": "slats"
            }
          }
        },
        {
          "$each": {
            "over": [-1,1],
            "as": "s",
            "child": {
              "$each": {
                "over": {"$range":[1,{"$expr":"max(2, round((d - 2*postW)/pitch))"}]},
                "as": "k",
                "child": {
                  "type": "BoxGeometry",
                  "parameters": {"width":{"$param":"slatW"},"height":{"$expr":"railH - railW"},"depth":{"$param":"slatW"}},
                  "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                  "transform": {"position":[{"$expr":"s*(w/2 - postW/2)"},{"$expr":"seatH + (railH - railW)/2"},{"$expr":"-d/2 + postW + k*(d - 2*postW)/max(2, round((d - 2*postW)/pitch))"}]},
                  "group": "slats"
                }
              }
            }
          }
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"w"},"height":{"$param":"topH"},"depth":{"$param":"postW"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"h - topH/2"},{"$expr":"d/2 - postW/2"}]},
          "group": "canopy"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"w"},"height":{"$param":"topH"},"depth":{"$param":"postW"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[0,{"$expr":"h - topH/2"},{"$expr":"-d/2 + postW/2"}]},
          "group": "canopy"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"postW"},"height":{"$param":"topH"},"depth":{"$expr":"(d - 2*postW)"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[{"$expr":"-w/2 + postW/2"},{"$expr":"h - topH/2"},0]},
          "group": "canopy"
        },
        {
          "type": "BoxGeometry",
          "parameters": {"width":{"$param":"postW"},"height":{"$param":"topH"},"depth":{"$expr":"(d - 2*postW)"}},
          "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
          "transform": {"position":[{"$expr":"w/2 - postW/2"},{"$expr":"h - topH/2"},0]},
          "group": "canopy"
        },
        {
          "$when": {
            "if": {"$expr":"friezeH > 0.001"},
            "then": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"(w - 2*postW)"},"height":{"$param":"friezeH"},"depth":{"$param":"friezeTh"}},
                "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                "transform": {"position":[0,{"$expr":"(h - topH) - friezeH/2"},{"$expr":"d/2 - friezeTh/2"}]},
                "group": "frieze"
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"friezeTh"},"height":{"$param":"friezeH"},"depth":{"$expr":"(d - 2*postW)"}},
                "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                "transform": {"position":[{"$expr":"-w/2 + friezeTh/2"},{"$expr":"(h - topH) - friezeH/2"},0]},
                "group": "frieze"
              },
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$param":"friezeTh"},"height":{"$param":"friezeH"},"depth":{"$expr":"(d - 2*postW)"}},
                "material": {"$pick":{"on":{"$param":"accentMaterial"},"cases":{"":"wood-dark"},"default":{"$param":"accentMaterial"}}},
                "transform": {"position":[{"$expr":"w/2 - friezeTh/2"},{"$expr":"(h - topH) - friezeH/2"},0]},
                "group": "frieze"
              }
            ]
          }
        },
        {
          "$when": {
            "if": {"$expr":"stepH > 0.001"},
            "then": [
              {
                "type": "BoxGeometry",
                "parameters": {"width":{"$expr":"w - 2*stepIn"},"height":{"$param":"stepH"},"depth":{"$param":"stepD"}},
                "material": {"$pick":{"on":{"$param":"material"},"cases":{"":"wood-old"},"default":{"$param":"material"}}},
                "transform": {"position":[0,{"$expr":"stepH/2"},{"$expr":"d/2 + stepD/2"}]},
                "group": "step"
              }
            ]
          }
        }
      ]
    }
  },
  "G107": {
    "params": {"w":{"type":"number","def":1,"min":0.02,"max":12},"h":{"type":"number","def":0.05,"min":0.005,"max":0.5},"d":{"type":"number","def":0.05,"min":0.005,"max":0.5}},
    "ops": {"type":"BoxGeometry","parameters":{"width":{"$expr":"w"},"height":{"$expr":"h"},"depth":{"$expr":"d"}},"material":{"$param":"material"}}
  },
  "G52": {
    "params": {
      "arms": {"type":"integer","def":2,"min":1,"max":2},
      "seatDepth": {"type":"number","def":0,"min":0,"max":0.06},
      "armLen": {"type":"number","def":0.6,"min":0.3,"max":0.9},
      "armHgt": {"type":"number","def":0.4,"min":0.2,"max":0.6},
      "d": {"type":"number","def":0.06,"min":0.03,"max":0.1},
      "colW": {"type":"number","def":0.2,"min":0.12,"max":0.4}
    },
    "ops": {
      "type": "merge",
      "children": [
        {
          "type": "transform",
          "transform": {"position":[{"$expr":"colW/2"},0,0]},
          "child": {
            "type": "merge",
            "children": [
              {
                "$when": {
                  "if": {"$expr":"seatDepth > 0"},
                  "then": {
                    "type": "BoxGeometry",
                    "parameters": {"width":{"$param":"seatDepth"},"height":{"$expr":"armHgt/2"},"depth":{"$param":"d"}},
                    "material": "wood-dark",
                    "transform": {"position":[{"$expr":"-seatDepth/2"},{"$expr":"-armHgt/2"},0]}
                  }
                }
              },
              {
                "type": "extrudeLinear",
                "profile": [
                  [0,0],
                  [{"$expr":"armLen"},0],
                  [{"$expr":"armLen"},{"$expr":"-armHgt*0.14"}],
                  [{"$expr":"armLen*0.86"},{"$expr":"-armHgt*0.22"}],
                  [{"$expr":"armLen*0.70"},{"$expr":"-armHgt*0.30"}],
                  [{"$expr":"armLen*0.52"},{"$expr":"-armHgt*0.42"}],
                  [{"$expr":"armLen*0.34"},{"$expr":"-armHgt*0.58"}],
                  [{"$expr":"armLen*0.18"},{"$expr":"-armHgt*0.78"}],
                  [{"$expr":"armLen*0.06"},{"$expr":"-armHgt*0.95"}],
                  [0,{"$expr":"-armHgt"}]
                ],
                "depth": {"$param":"d"},
                "material": "wood-dark",
                "transform": {"position":[0,0,{"$expr":"-d/2"}]}
              },
              {
                "type": "CylinderGeometry",
                "parameters": {"radiusTop":{"$expr":"armHgt*0.13"},"radiusBottom":{"$expr":"armHgt*0.13"},"height":{"$expr":"d*1.3"},"radialSegments":12},
                "material": "wood-dark",
                "transform": {"position":[{"$expr":"armLen*0.62"},{"$expr":"-armHgt*0.16"},0],"rotation":[1.5707963267948966,0,0]}
              },
              {
                "type": "CylinderGeometry",
                "parameters": {"radiusTop":{"$expr":"armHgt*0.09"},"radiusBottom":{"$expr":"armHgt*0.09"},"height":{"$expr":"d*1.3"},"radialSegments":12},
                "material": "wood-dark",
                "transform": {"position":[{"$expr":"armLen*0.28"},{"$expr":"-armHgt*0.40"},0],"rotation":[1.5707963267948966,0,0]}
              }
            ]
          }
        },
        {
          "$when": {
            "if": {"$expr":"arms > 1"},
            "then": {
              "type": "transform",
              "transform": {"position":[{"$expr":"-colW/2"},0,0],"rotation":[0,3.141592653589793,0]},
              "child": {
                "type": "merge",
                "children": [
                  {
                    "$when": {
                      "if": {"$expr":"seatDepth > 0"},
                      "then": {
                        "type": "BoxGeometry",
                        "parameters": {"width":{"$param":"seatDepth"},"height":{"$expr":"armHgt/2"},"depth":{"$param":"d"}},
                        "material": "wood-dark",
                        "transform": {"position":[{"$expr":"-seatDepth/2"},{"$expr":"-armHgt/2"},0]}
                      }
                    }
                  },
                  {
                    "type": "extrudeLinear",
                    "profile": [
                      [0,0],
                      [{"$expr":"armLen"},0],
                      [{"$expr":"armLen"},{"$expr":"-armHgt*0.14"}],
                      [{"$expr":"armLen*0.86"},{"$expr":"-armHgt*0.22"}],
                      [{"$expr":"armLen*0.70"},{"$expr":"-armHgt*0.30"}],
                      [{"$expr":"armLen*0.52"},{"$expr":"-armHgt*0.42"}],
                      [{"$expr":"armLen*0.34"},{"$expr":"-armHgt*0.58"}],
                      [{"$expr":"armLen*0.18"},{"$expr":"-armHgt*0.78"}],
                      [{"$expr":"armLen*0.06"},{"$expr":"-armHgt*0.95"}],
                      [0,{"$expr":"-armHgt"}]
                    ],
                    "depth": {"$param":"d"},
                    "material": "wood-dark",
                    "transform": {"position":[0,0,{"$expr":"-d/2"}]}
                  },
                  {
                    "type": "CylinderGeometry",
                    "parameters": {"radiusTop":{"$expr":"armHgt*0.13"},"radiusBottom":{"$expr":"armHgt*0.13"},"height":{"$expr":"d*1.3"},"radialSegments":12},
                    "material": "wood-dark",
                    "transform": {"position":[{"$expr":"armLen*0.62"},{"$expr":"-armHgt*0.16"},0],"rotation":[1.5707963267948966,0,0]}
                  },
                  {
                    "type": "CylinderGeometry",
                    "parameters": {"radiusTop":{"$expr":"armHgt*0.09"},"radiusBottom":{"$expr":"armHgt*0.09"},"height":{"$expr":"d*1.3"},"radialSegments":12},
                    "material": "wood-dark",
                    "transform": {"position":[{"$expr":"armLen*0.28"},{"$expr":"-armHgt*0.40"},0],"rotation":[1.5707963267948966,0,0]}
                  }
                ]
              }
            }
          }
        }
      ]
    }
  }
};
