# Data Engine

**YuanYou is a global, AI-powered open creation and content platform.** People choose their own models and create with AI companions. Its data engine provides programmable storage and construction for 3D content, with the same recipe API in Node.js and browsers. Recipes preserve structure, parameters, component relationships, material techniques and generation rules so work can be inspected, revised and continued.

[简体中文](README.md) · [Source](https://github.com/YIncg03/data-engine) · [yuy](https://github.com/YIncg03/yuy-harness) · [Civ](https://github.com/YIncg03/yuy-civ) · [Contribute](#contributing)

```text
Intent → host presents candidates → person selects/revises → adopted recipe → next person or model continues
                  ↑ One registration path for official content, users, plugins and MCP integrations
```

| Provided by the engine | How YuanYou uses it | What developers can extend |
| --- | --- | --- |
| 3D recipes, parameters, components and assemblies, materials and textures, validation and construction, observation and picking, preview/adopt/undo, serialization | Jiezi presents an early streaming-world demo; companions take part in creation, and the workshop helps people discover and reuse authorized methods | Developers can register primitives, operators, materials and textures. Hosts can add import conversion, plugins, MCP tools, gameplay and community services |

People can edit directly or invite their chosen model to propose changes. Recipes preserve editable structure and references. Reopening work uses compatible registrations and assets, followed by validation and construction. Personal methods and community methods shared with permission can both be continued. Within YuanYou, Data Engine stores and builds scene recipes. [yuy](https://github.com/YIncg03/yuy-harness) offers early Harness interfaces for connecting models, tools and host previews. [yuy-civ](https://github.com/YIncg03/yuy-civ) provides a protocol for recording alternatives, outcomes and reasons for revisions so others can test and reuse a method.

## A parameter change with a measured result

This multiline example builds a window lintel from a `span` parameter and measures the generated geometry’s bounding-box width. The readings before and after are `0.9` and `1.2` units.

```js
import { Vector3 } from 'three';
import { createEngine } from './src/index.js';

const engine = createEngine();
engine.registerMaterial({ id: 'window-stone', color: '#778899' });

const recipe = {
  format: 'qpet-recipe',
  recipeVersion: 1,
  generator: 'qpet-recipe-build@1.0.0',
  seed: 9,
  budget: { nodes: 32, depth: 6, triangles: 5000 },
  root: {
    type: 'BoxGeometry',
    material: 'window-stone',
    parameters: { width: { $param: 'span' }, height: 0.12, depth: 0.18 },
  },
};

function measure(span) {
  const result = engine.buildRecipe(recipe, { parameters: { span } });
  if (!result.ok) throw new Error(JSON.stringify(result.validation));
  const geometry = result.meshes[0].geometry;
  geometry.computeBoundingBox();
  return geometry.boundingBox.getSize(new Vector3()).x;
}

console.log({ before: measure(0.9), after: measure(1.2) });
```

Start with the [capability map](docs/capabilities.en.md) and [authoring sessions](docs/authoring.md) to explore value operators, node composition, preview and adoption.

## Keep the recipe behind the result

Recipes can combine columns, lattice, counters and roof tiles, or refer to procedural textures and image assets. Named parameters let people and models rebuild by rule instead of saving a separate expanded mesh for every attempt. A host authoring session supports `preview`, `accept`, `discard` and `undo`. Asynchronous scene construction can prioritize visible objects and cancel later batches.

## How YuanYou connects it to creative work

Jiezi is an early technical demo of a continuously streaming world, where nearby areas become interactive first and details load as people explore. The product direction is direct selection and editing, companions that work with user-authorized memory and tools, and a workshop for discovering works and methods shared with permission. MCP connects external tools through the host. YuanYou’s Yuan Fragments and plugins are product extension forms managed by the host.

Accounts, memory, the workshop, MCP Host, plugins and community collaboration belong to the host product. The engine API provides recipes and registration capabilities. MCP is not an engine registration type. Official and user extensions follow the same relevant registration, validation and construction rules.

## Token equity and a longer horizon

Our goal is to build an AI-native ecosystem through the Data Engine and the YuanYou platform. We want less capable or lower-cost models to reuse the methods, components, workflows and evaluation criteria developed by more powerful models, human creators and the community, and to improve them with each project.

Take the window lintel above. If the community shares a tested recipe and criteria for checking its dimensions, the next creator can spend a limited inference budget on new design decisions. By reusing and refining shared work, we aim to narrow the gaps in creative capability and cost across models and advance **token equity**.

Our long-term vision is to **gradually rewrite the real world** by bringing designs refined and tested in digital worlds to life.

The longer-term direction is for an LLM to interpret a goal and propose actions, a JEPA-style world model to research their predicted consequences, and the runtime to execute, with real feedback and criteria checking the result.

## Experimental example: B003 riverside shop

Requires Node.js 22 or later. From the repository root, run `npm ci`, then `npm run demo`, and open `http://127.0.0.1:4173/` in a WebGL-capable browser. The example shows the full render, material close-ups, object picking, lattice edits, restore and PNG export.

| B003 full browser render | B003 lattice, wood grain and roof tiles |
| --- | --- |
| ![B003 full shop in the browser](examples/b003/assets/overview.png) | ![B003 lattice, wood grain and tiles](examples/b003/assets/detail-before.png) |

[Example guide](examples/b003/README.md) · [Complete model](examples/b003/model.js)

The pottery uses four reusable elements: `clay-glaze` material, `jiangnan.clay` base, `wheel` finish and recipe seed `3047` (texture seed `13`). Keep the material and recipe, then change the texture seed to explore another throwing-ring pattern.

## Reproducible storage comparison

A rule-based array contains 120 torus knots. Its complete recipe is **353 B**, an indexed prototype plus 120 translations is **20,160 B**, and expanded geometry buffers are **8,847,360 B**. These figures compare uncompressed payloads for this example. They exclude the engine, registered generator code, shared material definitions, textures and packaging. A simple plane is smaller as a mesh. After installing dependencies, run `node tools/compare-storage.js` to reproduce the figures. [Measurement method and boundaries](docs/storage-comparison.md) explains the scope.

| Example | Recipe JSON | Expanded geometry | Indexed prototype and translations |
| --- | ---: | ---: | ---: |
| 1 × 1 plane, 2 triangles | 227 B | 144 B | 108 B |
| 10 × 12 torus knots, 92,160 triangles | 353 B | 8,847,360 B | 20,160 B |

## Contributing

Start with a concrete, reproducible contribution. Submit a recipe with before-and-after images, document a failure others can reproduce, or add components, materials, textures, tests, adapters, examples or domain rules. Read the [contribution guide](CONTRIBUTING.md), browse [Issues](https://github.com/YIncg03/data-engine/issues) and [Pull Requests](https://github.com/YIncg03/data-engine/pulls), or email [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud).

Join the co-creation effort. We welcome long-term contributors who want to help maintain the engine and its ecosystem.

| Platform | Contact |
| --- | --- |
| Email | [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud) |
| X | [@YIncg03](https://x.com/YIncg03) |
| Xiaohongshu | `qingxian_dev` |
| Bilibili | 轻弦_dev |
| QQ group | `1138467596` |
| Code collaboration | [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls) |

Search QQ for group `1138467596`, or scan to join the YuanYou group.

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="YuanYou QQ group 1138467596 QR code" width="280"></a>

## API, safety and boundaries

The Node entry’s `createEngine()` creates isolated registration state. The browser entry uses a module-scoped shared instance. The lockfile pins Three.js 0.160.0. Large scenes can use `createSceneGraphAsync(engine, spec, { signal, objectsPerFrame, visibleIds, onBatch })`; synchronous `createSceneGraph` is also available.

Extensions execute in the host JavaScript environment. The engine does not isolate permissions or sandbox untrusted code, and does not decide whether assets are licensed for the host. Load trusted extensions and confirm you have rights to use input assets, textures and external code. Browsers decode image assets. Node cannot decode them directly. Reopening serialized work requires compatible extensions and external assets from the host.

[Capability map](docs/capabilities.en.md) · [Architecture and data flow](docs/architecture.md) · [Authoring sessions](docs/authoring.md) · [Discovery](docs/discovery.md) · [Observation and picking](docs/observation.md) · [Extension guide](docs/extend/README.md) · [Security](SECURITY.md) · [Contributing guide](CONTRIBUTING.md)

## License

Code is licensed under the [Apache License 2.0](LICENSE). See [third-party licenses](THIRD_PARTY_NOTICES.md), [NOTICE](NOTICE) and [trademarks](TRADEMARK.md). The license grants no rights to the YuanYou trademark. Confirm your rights to use input assets, textures and extension code.
