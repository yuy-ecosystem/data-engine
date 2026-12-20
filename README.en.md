# data-engine

An editable construction-data engine for Three.js.

[简体中文](README.md) · [Capability map](docs/capabilities.md) · [Architecture](docs/architecture.md) · [Extension guide](docs/extend/README.md) · [yuy](https://github.com/YIncg03/yuy) · [yuy-civ](https://github.com/YIncg03/yuy-civ)

## Preserve how a work is constructed

data-engine represents a work as editable, verifiable and rebuildable construction recipes. Recipes preserve objects, components, parameters, material references, seeds and composition rules; runtime registrations provide the executable behavior. On reload, the host restores the required registrations and assets, reevaluates and validates the recipe, rebuilds it, and renders through Three.js.

The construction model brings four parts together:

| Part | Responsibility |
| --- | --- |
| **Primitive / value** | Geometry leaves and reusable inputs such as BoxGeometry, LatheGeometry, dimensions, paths and seeds. |
| **Operation** | Composition, transforms, arrays, scatter, splitting, extrusion, branches and template expansion. |
| **Evaluator** | Runs value operators, substitutes parameters and expressions, expands macros and templates, and produces data for a specific build. |
| **Criteria / validation** | Checks format, parameters, dependencies, node/depth/triangle budgets and build results. Hosts can add dimensional, visual and product-specific acceptance rules. |

Data describes what to construct and how its parts relate. Registrations define how those rules execute. This separation makes recipes reusable across instances and gives product examples and user extensions the same way to add components, materials and computation rules.

## From recipe to editable scene

1. **Design the overall structure:** represent the scene as data-engine-scene v1 objects with IDs, recipes, instance parameters and transforms.
2. **Register components and surfaces:** add geometry primitives, composition templates, value computations, materials, textures and layered surface rules.
3. **Discover dependencies:** discoverAssets(engine, spec, options) inspects referenced objects, materials, primitives, operators and value operators; engine.list(kind) reports the runtime registry.
4. **Evaluate and validate:** `engine.buildRecipe()` runs value operators in order, substitutes parameters and expressions, expands macros and checks nodes, parameters, budgets and texture references. `engine.validateScene()` checks the scene.
5. **Build and assemble:** the builder converts recipe trees into Three.js BufferGeometry and materials. createSceneGraph() organizes Group and Mesh objects by ID. createSceneGraphAsync() supports batches, visible-object priority and cancellation.
6. **Render and observe:** createScene() creates a camera, WebGL renderer and baseline lights. createObserver(view) captures a versioned PNG and picks objects, intersections, faces and material indices from that frame.
7. **Preview and adopt edits:** createAuthoring() manages add, update and remove by object ID. The host presents a preview to accept or discard. With no pending draft, undo reverts an accepted change. Revisions prevent stale proposals from replacing newer state.
8. **Serialize and rebuild:** serializeScene() writes adopted scene JSON; deserializeScene() reads it and checks the outer format. Restore compatible registrations and assets before validating and rebuilding.

~~~text
overall design → component/material registration → dependency discovery
→ evaluation and validation → geometry/material construction
→ Three.js scene graph → observation and picking
→ preview → accept / discard / undo → serialize → rebuild
~~~

## Recipe syntax example

One recipe can be reused by multiple scene objects, each with its own parameters and transform.

~~~js
import {
  createEngine, createSceneGraph, serializeScene, deserializeScene,
} from './src/index.js';

const recipe = {
  format: 'qpet-recipe',
  recipeVersion: 1,
  generator: 'qpet-recipe-build@1.0.0',
  seed: 9,
  budget: { nodes: 16, depth: 4, triangles: 96 },
  materials: { oak: { color: '#a47750', roughness: 0.72 } },
  root: {
    type: 'merge',
    children: [
      {
        type: 'array',
        count: { $param: 'count' },
        step: [0, 0.32, 0],
        child: {
          type: 'BoxGeometry',
          material: 'oak',
          parameters: { width: 0.8, height: 0.02, depth: 0.3 },
        },
      },
      {
        type: 'transform',
        transform: { position: [0, 0.8, 0] },
        child: {
          type: 'BoxGeometry',
          material: 'oak',
          parameters: {
            width: { $expr: 'width' },
            height: 0.04,
            depth: 0.34,
          },
        },
      },
    ],
  },
};

const scene = {
  format: 'data-engine-scene',
  version: 1,
  objects: [{
    id: 'rack',
    recipe,
    parameters: { count: 3, width: 0.9 },
  }],
};

function checked(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const saved = serializeScene(scene);
if (typeof saved !== 'string') throw new Error(saved.error.message);
const reopened = checked(deserializeScene(saved)).scene;
const graph = checked(createSceneGraph(createEngine(), reopened));
console.log(graph.objects.has('rack'));
~~~

BoxGeometry is the primitive, merge, transform and array are composition operations, $param binds the instance shelf count, $expr reads a dimension parameter, oak is a material token, and seed and budget are traceable build inputs. Recipes also support $when, $pick, $range, $each, $fold, $chunk, $op and $pathFrames. Built-in splitRun and alongPath templates support equal partitioning and path-based assembly.

The repository provides 28 built-in leaf types. See the [capability map](docs/capabilities.md) for the primitive parameters, node types and budget rules.

## Ten registration hooks

Product examples and user extensions can add capabilities through the same registration hooks. The owner value records provenance and removal ownership.

| Hook | Definition and consumer |
| --- | --- |
| registerPrimitive | Geometry leaf, parameter constraints, triangle estimate and build({ THREE, p }); consumed by validation and the recipe builder. |
| registerOperator | Reusable template data; expanded through $op. |
| registerMacro | Parameterized reusable subtree; expanded and validated by the kernel. |
| registerValueOperator | Computes derived values with run(state); used by evaluateValue, runValueOperators and buildRecipe. |
| registerExpressionFunction | Adds an expression or host function for $expr; called by the expression evaluator. |
| registerMaterial | Registers color, roughness, metalness, opacity, emissive and texture references; consumed by material resolution and texture application. |
| registerMaterialBase | Registers a base surface through paint(S, p); consumed by the layered texture composer. |
| registerMaterialFinish | Registers a process or finish through paint(S, p), such as wheel marks, planing or glaze; consumed by the layered texture composer. |
| registerTexture | Registers a procedural generator through generate(ctx); consumed by generateTexture and applyTexture. |
| registerLayeredTexture | Combines bases, finishes, defaults and optional layers; consumed by layered texture generation. |

The ten kinds are primitive, operator, macro, valueOperator, expressionFunction, material, materialBase, materialFinish, texture and layeredTexture. The generic register(kind, definition, owner) routes to the same registry. Use list(kind) to inspect it and unregister(kind, id, owner) to remove an owned entry. See the [extension guide](docs/extend/README.md) for fields and runnable examples.

### Custom primitives, operators and value operators

`registerPrimitive({ id, params, triangles, build }, owner)` defines a geometry leaf; `registerOperator({ name, template, params }, owner)` registers a data template; `registerValueOperator({ id, run }, owner)` computes derived values. See the [capability map's runnable registration and reload example](docs/capabilities.md#api) for the actual definitions and round-trip check.

## Materials, processes and seeds

Material definitions express color, roughness, metalness, opacity, emissive values and texture references. The layered texture composer calls `base.paint(S, p)` to create grain, pores and color variation. When enabled, `finish.paint(S, p)` adds process marks such as turning, planing or glazing. A regular texture uses generate(ctx) to write pixels. A layered texture composes registered bases and finishes and can output color, normal, roughness and occlusion channels.

Seeds participate in scatter, noise, edge damage and texture generation. Scatter and noise derive their random values from the node path, recipe seed and node seed, so reordering nodes can change the result. Texture generation also uses the reference seed, texture ID, the texture definition’s `version` (default 1) and normalized parameters. Reproduction requires the same inputs, implementation, assets and execution order, with deterministic functions; the host should preserve dependency versions. The B003 clay.glazed surface combines the jiangnan.clay base with the wheel finish, showing how material identity, substrate and process work together. See the [material reference](docs/capabilities.md#materials).

## Three.js and project roles

`createSceneGraph` builds the scene graph synchronously, organizing Three.js Groups and Meshes by object ID and adding hemisphere and directional lights. `createScene` adds a perspective camera and a WebGLRenderer. Procedural textures produce DataTexture instances; browser image assets decode asynchronously. Check the result of `await graph.ready` or `await view.ready` and redraw after decoding succeeds.

Three.js provides the rendering foundation. data-engine focuses on construction data, registration, evaluation, validation, scene assembly, observation and authoring interfaces. Product-level camera policy, post-processing, asset delivery, user interaction, accounts and cloud services belong to the host application.

yuy is the AI-native creation product and ecosystem entry point. data-engine focuses on construction data and scene runtime. yuy-civ focuses on process assets, feedback and social collaboration protocols. The projects can compose while retaining distinct responsibilities.

## Observation, preview and revision control

Create an observer with `createObserver(view)` and call `capture({ revision, focusId })` to get a PNG and a `frameRef`. Call `pick({ frameRef, revision, x, y })` on the same observer to get the object ID, world intersection, distance, face index and material index. Coordinates start at the top left of the image and range from 0 to 1 along each axis. Capture again after the camera, scene or revision changes.

Continuing the rack example, preview a change from three shelves to four, then save the accepted scene:

~~~js
import { createAuthoring } from './src/index.js';

const session = createAuthoring(createEngine(), reopened);
const draft = checked(session.preview({
  revision: session.context().revision,
  ops: [{
    op: 'update',
    id: 'rack',
    patch: { parameters: { count: 4, width: 0.9 } },
  }],
}));

// Show draft.preview and accept after confirmation.
checked(session.accept({ revision: draft.revision }));
const updated = serializeScene(session.snapshot());
~~~

`preview` supports adding, updating and removing objects by ID. Pass the latest `revision` to `accept` or `discard`. With no pending draft, `undo` reverts an accepted change. The session rejects stale revisions. `snapshot()` returns only the accepted scene. The host updates the view and restores registrations and assets before rebuilding.

## B003 case study: Riverside shop

The riverside shop uses 126 calls to 34 component types across 45 assembly groups. It shows how component recipes, an assembly table and procedural surfaces form a complete building.

~~~sh
npm ci
npm run demo
~~~

Open http://127.0.0.1:4173/ in a WebGL-capable browser. See the [B003 guide](examples/b003/README.md), [assembly model](examples/b003/model.js) and [B003 test](test/b003-model.test.js).

## Recipe and mesh representations

The [storage comparison tool](tools/compare-storage.js) and [methodology](docs/storage-comparison.md) compare recipes, expanded geometry and indexed prototypes with instance translations. Regular arrays and procedural components preserve editable counts, spacing, dimensions, materials and seeds in compact recipes. Irregular objects or independently edited parts can be represented as separate objects or variants. The methodology documents measurements for the included cases.

### Storage and transport comparison

These measurements show the payload difference created by editable construction rules. Each cell is **raw bytes / gzip bytes** and counts content payload only.

| Sample | Recipe | Expanded geometry | Indexed prototype + translations |
| --- | ---: | ---: | ---: |
| 1 × 1 plane | 227 B / 179 B | 144 B / 46 B | 108 B / 56 B |
| 120 torus knots | 353 B / 249 B | 8,847,360 B / 714,200 B | 20,160 B / 12,691 B |

For 120 torus knots, the recipe is about **25,063× smaller in raw volume** and about **2,868× smaller in gzip volume** than expanded geometry. Indexed prototype plus translations reduces raw volume by about **99.77%** and gzip volume by about **98.22%** relative to expanded geometry. Gzip bytes are a useful reference for network payloads, while actual transfer also depends on protocol and link conditions.

The following theoretical lower bounds use payload bits only. They exclude HTTP, TLS and round-trip latency.

| Payload | 10 Mbps | 100 Mbps | 1 Gbps |
| --- | ---: | ---: | ---: |
| 353 B recipe | 0.282 ms | 0.028 ms | 0.003 ms |
| 249 B gzip recipe | 0.199 ms | 0.020 ms | 0.002 ms |
| 8,847,360 B expanded geometry | 7.078 s | 0.708 s | 0.071 s |
| 714,200 B gzip geometry | 0.571 s | 0.057 s | 0.006 s |

The same recipe can be referenced by multiple scene objects, with each object holding its own parameters and transform. Component, material and texture registrations can also be reused across scenes. Arrays are rebuilt from `rows`, `columns`, `spacing` and `seed`, so changing those parameters can update the whole array. When one part needs independent editing, split it into a separate object or variant. This describes the current recipe, registration and rebuild model. It does not claim general-purpose CDN delivery, an incremental network protocol or automatic quantization compression.

Compared with Blender or Unity, data-engine focuses on preserving editable construction rules and rebuilding them across instances. Mesh export, full DCC capabilities and the game-editor ecosystem remain provided by the host.

## Current scope

The public runtime supports the full editing workflow: evaluate and validate a recipe, build a scene, pick an object, preview edits, save the result and rebuild it. The general model runtime also supports objects, state, relationships, conditional rules, deterministic evaluation, versions and cross-instance continuation. It checks explicit dependencies before and after construction and avoids returning a partial build when a dependency becomes invalid. Use custom primitives for geometry, template operators to compose parts, value operators to compute parameters, and material and texture registrations to define surfaces.

Extension callbacks run in the host’s JavaScript environment, so load only trusted code. See the [capability map](docs/capabilities.md) for how the runtime uses each field.

## Development and collaboration

Node.js 22 or later is required.

~~~sh
npm ci
npm test
~~~

Tests cover registration, recipe validation and construction, materials and textures, scene lifecycle, asynchronous batches, observation and picking, authoring revisions, dependency discovery, storage comparison and B003 instances. Browser and WebGL paths use the repository's browser environment.

Contributions to recipes, primitives, operators, materials, texture generators, host adapters and regression tests are welcome.

[Contributing](CONTRIBUTING.md) · [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull requests](https://github.com/YIncg03/data-engine/pulls)

## Contact

Email: [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud). Join QQ group **1138467596** by searching for the Yuanyou co-creation group or scanning the QR code.

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="Yuanyou QQ group 1138467596 QR code" width="280"></a>

## License

Licensed under the [Apache License 2.0](LICENSE). Third-party licenses for Three.js and other dependencies are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
