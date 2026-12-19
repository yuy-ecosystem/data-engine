# Data Engine · Construction Recipes for 3D Work

[简体中文](README.md) · [Capability map](docs/capabilities.en.md) · [Contributing](#contributing)

You reopen a 3D scene to add a shelf to the left rack. The spacing must stay the same, and the right rack should stay exactly as it was. **A recipe preserves the layout rule. Each rack carries its own shelf count.** Change that count by object ID and measure the result on the rebuilt geometry.

[yuy (YuanYou)](https://github.com/YIncg03/yuy-harness) is the main open-source project and the place to explore the product and help shape its ecosystem, with [data-engine](https://github.com/YIncg03/data-engine) as a standalone library for building 3D scenes and [yuy-civ](https://github.com/YIncg03/yuy-civ) as an optional protocol for sharing experience.

## Reopen two racks and add a shelf to one

Use Node.js 22 or later. From the repository root, run `npm ci`. Save the code below as `shelves.mjs` in the repository root, then run `node shelves.mjs`. The example reads and writes scene JSON in memory and uses Three.js to measure each rack’s bounding box. It needs no browser.

```js
import {
  THREE, createEngine, createSceneGraph, serializeScene, deserializeScene,
} from './src/index.js';

function checked(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const recipe = {
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
  seed: 9, budget: { nodes: 16, depth: 4, triangles: 96 },
  materials: { oak: { color: '#a47750' } },
  root: {
    type: 'array', count: { $param: 'count' }, step: [0, 0.32, 0],
    child: {
      type: 'BoxGeometry', material: 'oak',
      parameters: { width: 0.8, height: 0.02, depth: 0.3 },
    },
  },
};
const rack = (id, x) => ({ id, position: [x, 0, 0], recipe, parameters: { count: 3 } });
const scene = {
  format: 'data-engine-scene', version: 1,
  objects: [rack('left', -0.5), rack('right', 0.5)],
};

function heights(spec) {
  const graph = checked(createSceneGraph(createEngine(), spec));
  return ['left', 'right'].map(id => {
    const box = new THREE.Box3().setFromObject(graph.objects.get(id));
    return Number((box.max.y - box.min.y).toFixed(2));
  });
}

const saved = serializeScene(scene);
if (typeof saved !== 'string') throw new Error(saved.error.message);
const reopened = checked(deserializeScene(saved)).scene;
console.log(heights(reopened));
reopened.objects.find(item => item.id === 'left').parameters.count = 4;
console.log(heights(reopened));
```

The heights are `[ 0.66, 0.66 ]` and then `[ 0.98, 0.66 ]`, in left-to-right order. Each board is 0.02 units thick, and adjacent board centers are 0.32 units apart. Four boards span three intervals, so the total height is `3 × 0.32 + 0.02`. Another rack can reuse the recipe with its own ID, position and shelf count.

Change the final `4` to `9`. At 12 triangles per board, nine boards require 108 triangles, above the recipe’s 96-triangle budget. The kernel returns `triangles-limit` at `objects[0].recipe.root`, the array on the left rack.

## From recipe to geometry

| Stage | What happens to the rack |
| --- | --- |
| [Evaluation](src/runtime.js#L99) | The runtime executes the object’s value operators in order, then substitutes computed values and instance parameters into `recipe.root`. Here, `$param` supplies this rack’s `count`. |
| [Validation](src/vendor/recipe-kernel.cjs#L5189) | The kernel expands macros, checks node types, parameters and texture references, and traverses the node tree to count nodes, depth and estimated triangles. Budgets apply to each recipe. |
| [Construction](src/vendor/recipe-build.cjs#L1270) | `buildRecipe` spaces `BoxGeometry` children with `array`, resolves the `oak` material and returns geometry and material. Direct callers should also inspect `textureErrors`. |
| [Assembly and display](src/scene.js) | `createSceneGraph` organizes Three.js meshes and transforms by object ID. In a browser, `createScene` sets up a camera and WebGL renderer. Call `render()` to draw. |

Regular arrays use their declared spacing. For scatter or noise, the [builder](src/vendor/recipe-build.cjs#L82) combines the recipe seed, node seed and node path into a random seed. Reordering nodes can change the distribution. To repeat a build, keep the same parameters, seeds and node order, and use the same versions of deterministic generators and the same assets.

Each call to `createEngine()` from the [Node entry](src/index.js) creates an isolated registration table. The [browser entry](src/browser.js) shares one engine instance per module. The browser must be able to resolve `three`. See the [browser example](examples/browser-demo/index.html). The lockfile pins Three.js 0.160.0. For large scenes, `createSceneGraphAsync` builds in batches. Set `visibleIds` to prioritize visible objects and use `signal` to cancel later batches.

## Pick an object, preview an edit and save the result

**Pick an object in the view.** [Discovery](docs/discovery.md) statically searches objects, materials and dependencies. To identify an object in the rendered view, use [`createObserver(view)`](docs/observation.md). `capture({ revision })` returns a PNG and `frameRef`. Pass that frame and version to `pick({ frameRef, revision, x, y })`. Coordinates start at the image’s top-left and range from 0 to 1. A ray cast against the saved frame geometry returns `objectId`. Capture a new frame after the revision changes or the camera or geometry moves.

**Preview and adopt.** Start an [authoring session](docs/authoring.md) with `createAuthoring(engine, spec)` and target edits by object ID. Pass the current `revision` and an `ops` list to `preview`, then display the returned scene as a candidate. Use the new revision returned by each successful operation. `accept` groups preview rounds into one change. `discard` clears a preview. After handling any pending preview, `undo` reverses an adopted change. Updating `parameters` requires the complete replacement value for that field.

**Save and rebuild.** Pass `session.snapshot()` to [`serializeScene`](src/serialization.js). The host persists the adopted scene as JSON. Preview state and undo history stay in the authoring session. `deserializeScene` checks the outer format. In the example, the material is defined in the recipe, so the scene can be rebuilt with a fresh engine. If the work references external dependencies, restore compatible registrations and assets before validation and construction. Browsers decode image assets. Check `await graph.ready` before rendering.

## Reuse generators and surface finishes

Make board width or spacing a `$param` to generate several rack sizes from the same node tree. Use `registerPrimitive` to define a shape’s parameter constraints, triangle estimator and build function. Register a common composition as a `registerOperator` template so multiple recipes can call it by name.

A material token can point to a recipe-local definition or a shared `registerMaterial` entry. There are two patterns for procedural textures. Register a generator with `registerTexture` to write pixels directly, or register a base and finish with `registerMaterialBase` and `registerMaterialFinish`, then combine them with `registerLayeredTexture`. One base can then use different finishes, and a finish can serve compatible bases. See the [extension guide](docs/extend/README.md) and [architecture and data flow](docs/architecture.md).

## Construction experiment · B003 riverside shop

From the repository root, run `npm run demo` and open `http://127.0.0.1:4173/` in a WebGL-capable browser. Switch the lattice in the material close-up, restore the original and save a PNG. To try same-frame picking, adoption, undo and scene loading, open the [two-window example](examples/browser-demo/README.md) at `http://127.0.0.1:4173/examples/browser-demo/`.

| Full assembly | Lattice, wood grain and roof tiles |
| --- | --- |
| ![Full riverside shop render](examples/b003/assets/overview.png) | ![Material close-up before lattice edit](examples/b003/assets/detail-before.png) |

The [complete model](examples/b003/model.js) builds groups with their own seeds and budgets. The [lattice variant](examples/b003/model.js#L32) changes only G02’s `style: 'straight'` and `cols: 5`. The [standalone viewer](examples/b003/viewer.js) caches both versions for comparison from the same camera position.

Trace the surface recipe through the first G101 item in the [pottery group](examples/b003/model.js#L835). Its group recipe uses `seed: 3047`, and the component selects `material: 'clay-glaze'`. The [material definition](examples/b003/model.js#L1198) uses `texture.id` to reference the procedural texture `clay.glazed`, whose own seed is `13`. The [layered registration](examples/b003/model.js#L1747) combines the clay base `base: 'jiangnan.clay'` with the throwing technique `finish: 'wheel'`.

To tighten the wheel rings, increase `wheelPitch` in `texture.params` (default 14). The `wheel` parameter controls their strength. Change `texture.seed` to vary the random surface details. The [texture generator](src/vendor/recipe-kernel.cjs#L3465) derives a seed from the recipe and texture seeds, texture ID, version and parameters. A shared material definition affects every component that uses it. To change one pot alone, copy the material definition in the palette, give the pot its own token and add the token to the group’s `tokens` list.

[Experiment guide](examples/b003/README.md) · [Assembly and component tests](test/b003-model.test.js) · [Storage measurement method](docs/storage-comparison.md) (run `node tools/compare-storage.js` to compare recipe payloads, expanded geometry and indexed prototypes with instance translations)

## Contributing

Bring a reproducible recipe and expected dimensions to discuss. Contributions to generators, materials, adapters and regression tests are welcome. Join us if you’d like to help maintain the engine and its examples over the long term.

[Contribution guide](CONTRIBUTING.md) · [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls) · [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)

[X @YIncg03](https://x.com/YIncg03) · Xiaohongshu `qingxian_dev` · Bilibili `轻弦_dev` · QQ group `1138467596` (scan to join)

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="YuanYou QQ group 1138467596 QR code" width="280"></a>

## License and extension safety

Code is licensed under the [Apache License 2.0](LICENSE), which grants no rights to the YuanYou trademark. Extensions execute in the host JavaScript environment. The engine does not provide a code sandbox. Load trusted extensions only, and confirm your rights to input assets, textures and external code.

[Security](SECURITY.md) · [Third-party licenses](THIRD_PARTY_NOTICES.md) · [Notice](NOTICE) · [Trademark](TRADEMARK.md)
