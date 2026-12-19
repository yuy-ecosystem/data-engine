# Data Engine

**Data Engine is a programmable storage and construction engine designed by YuanYou for large language models (LLMs). It preserves how a work was made for the next creator and their AI.**

[中文](README.md) · [English](README.en.md) · [Source](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

[Contribute](#contributing) · [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud) · Yuanyou QQ group `1138467596`

Imagine asking your AI, “Turn this riverside shop into a tea house. Keep the woodwork and leave a clear route for a wheelchair.” The AI tries different seating layouts and shows you the results. You choose one, and the next creator can pick up where you left off, even with a different model.

| B003 riverside shop · full browser render | B003 · lattice, wood grain and roof tiles |
| --- | --- |
| ![B003 full shop in the browser](examples/b003/assets/overview.png) | ![B003 original lattice, wood grain and tiles](examples/b003/assets/detail-before.png) |

**Runnable example** · [B003 riverside shop: full render, material close-ups and five reusable components](examples/b003/README.md) · [Complete model](examples/b003/model.js)

## Quickstart

Requires Node.js 22 or later. From the repository root, run:

```sh
npm ci
npm run demo
```

Open `http://127.0.0.1:4173/` in a WebGL-capable browser. Explore the runnable B003 building and its material close-up, change the lattice from the same viewpoint, restore the original or save a PNG. This repository runs the B003 building demo. The AI conversation above illustrates a possible workflow.

## YuanYou: Getting work done through play

YUY Jiezi features Liuqiao Ferry, an early technical demo of a streaming world. Nearby areas become interactive first, and details load as you explore.

We envision a personal AI companion that remembers your preferences and a workshop where creators share both their work and the methods behind it. With your permission, the companion could connect to external tools and workflows through MCP. While renovating the tea house in Jiezi, you could reuse another creator’s woodwork from the workshop. A proposed plugin could then export a bill of materials for your chosen layout.

[Civ](https://github.com/YIncg03/yuy-civ) is a separate project for collecting, testing and improving reusable methods.

## How it works

Data Engine stores structure, parameters, component relationships, material techniques and generation rules as editable recipes. Hosts can register [ten kinds of definitions](docs/capabilities.en.md#registration) — primitives, template operators, macros, value operators, expression functions, materials, material bases, material finishes, textures and layered textures. Creators combine these definitions into components and assemblies. Hosts can add importers, converters, plugins, MCP integrations and gameplay.

Recipes store parameters and references. They do not embed generator implementations or version packages. Rebuilding requires compatible registered dependencies and referenced assets. Serialization preserves recipes, instances and references.

B003’s pottery jars use the `clay-glaze` material. Its `clay.glazed` texture combines a `jiangnan.clay` base with a `wheel` finish that draws throwing rings. To make a matching tea caddy, reuse the material and keep the recipe seed (`3047`) and texture seed (`13`) along with the same parameters and compatible dependencies. Change the texture seed to try a different pattern while keeping the clay and finish.

A host can capture a frame, pick a jar and use its object ID to preview a change. Once the user accepts the draft, the host saves the accepted `snapshot()` with `serializeScene`. On reload, `deserializeScene` checks only the outer structure. Restore compatible registrations and assets, then validate, rebuild and render.

## Reusable construction

Named parameters let a model or person revise a recipe and rebuild it from rules. Components and assemblies combine parts such as columns, lattice, counters and tiles. Materials can refer to procedural textures and image assets. Observation and picking let a host capture frames and identify objects. Draft editing supports `preview`, `accept`, `discard` and `undo`. Asynchronous scene construction can prioritize visible objects and cancel later batches.

## Token equity

**Token equity** means the next creator can spend their inference budget on new decisions without paying for the same trial and error again. Our vision is to advance token equity, build an AI-native ecosystem and gradually reshape the physical world. A shopkeeper could measure a real storefront, try layouts in a digital space, choose one for a builder to implement and share improvements from the build with the community.

An LLM interprets the request. Data Engine rebuilds the layout from the recipe, so the host can calculate clear aisle width from dimensions. We are exploring whether an approach inspired by [V-JEPA 2-AC](https://arxiv.org/abs/2506.09985) could predict where people might crowd after tables move. Such predictions need to be checked against actual use. This repository includes no trained JEPA model.

## Storage comparison

A rule array containing 120 torus knots has a complete recipe of **353 B**, an indexed prototype plus instance translations of **20,160 B**, and expanded geometry buffers of **8,847,360 B**. The figures compare uncompressed payloads for this example. They exclude the engine, registered generator code, shared material definitions, textures and packaging. A simple plane is smaller as a mesh. Run `node tools/compare-storage.js` to reproduce the figures. [Method and limits](docs/storage-comparison.md)

| Example | Recipe JSON | Expanded geometry | Indexed prototype and translations |
| --- | ---: | ---: | ---: |
| 1 × 1 plane, 2 triangles | 227 B | 144 B | 108 B |
| 10 × 12 torus knots, 92,160 triangles | 353 B | 8,847,360 B | 20,160 B |

## Contributing

Start with a small, useful contribution: add a recipe with a before-and-after image, or document a failure with steps another person can reproduce. Building components, materials, textures, tests, adapters, examples and domain rules are also welcome. See the [contribution guide](CONTRIBUTING.md), browse [Issues](https://github.com/YIncg03/data-engine/issues) and [Pull Requests](https://github.com/YIncg03/data-engine/pulls), or email [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud). We warmly invite you to join us as a long-term contributor or maintainer.

Email is the best way to reach us: [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud). You can also find us here:

| Platform | Account or link |
| --- | --- |
| Email | [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud) |
| X | [@YIncg03](https://x.com/YIncg03) |
| Xiaohongshu | `qingxian_dev` |
| Bilibili | 轻弦_dev |
| QQ group | `1138467596` |
| Contribute | [Issues](https://github.com/YIncg03/data-engine/issues) · [Pull Requests](https://github.com/YIncg03/data-engine/pulls) |

Search for group ID `1138467596` in QQ, or scan the QR code below to join the Yuanyou (元悠) group.

<a href="docs/assets/yuanyou-qq-group-1138467596.jpg"><img src="docs/assets/yuanyou-qq-group-1138467596.jpg" alt="Yuanyou QQ group 1138467596 QR code" width="280"></a>

## API and safety

The [Node entry](src/index.js) `createEngine()` creates an isolated instance. The [browser entry](src/browser.js) uses a module-scoped shared instance. The lockfile pins Three.js 0.160.0. Large scenes can use `createSceneGraphAsync(engine, spec, { signal, objectsPerFrame, visibleIds, onBatch })`; synchronous `createSceneGraph` remains available.

Extensions run in the host environment. The engine does not provide permission isolation, a sandbox or asset license checks for the host. Load trusted extensions and confirm your rights to use input assets, textures and external code. Image assets are decoded in the browser and cannot be decoded directly in Node. Reopening serialized work requires compatible extensions and external assets.

[Capability map](docs/capabilities.en.md) · [Architecture](docs/architecture.md) · [Authoring](docs/authoring.md) · [Discovery](docs/discovery.md) · [Observation and picking](docs/observation.md) · [Extensions](docs/extend/README.md) · [Security](SECURITY.md) · [Contributing guide](CONTRIBUTING.md)

## License

Code is licensed under the [Apache License 2.0](LICENSE). See [third-party licenses](THIRD_PARTY_NOTICES.md), [NOTICE](NOTICE) and [trademarks](TRADEMARK.md). The license grants no rights to the Yuanyou trademark. Confirm your rights to use input assets, textures and extension code.
