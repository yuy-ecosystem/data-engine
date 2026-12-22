# Data Engine

**Data Engine gives AI an executable mapping from reality to a machine world.**

Reality observations provide calibration; primitives and operators express objects, relations, state and rules as machine language; recipes preserve construction so AI can read, edit, rebuild and verify it. Data Engine connects this representation to YuanYou's native runtime: rendering and simulation turn the machine world into a continuous experience that people can observe, operate and correct, while models can read, reason over, edit and write back world state directly.

[中文](README.md) · [English](README.en.md) · [Contribute](#contributing) · [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud)

**Completed capabilities** · Data Engine registers definitions, composes primitives and operators, builds recipes, represents materials and textures, assembles scenes, evaluates locally, previews edits, saves accepted work, supports undo and readback, and builds large scenes in asynchronous batches. YuanYou's native runtime uses the same structured representation for context, inference state, low-rank factors, sparse residuals, cache reuse, recomputation, offload and world-state writeback.

## The three projects

| Project | Role |
| --- | --- |
| `yuy` | YuanYou's product capabilities, ecosystem entry point and host orchestration layer |
| `yuy-engine` | Executable data mapping and native runtime foundation between reality and machine worlds |
| `yuy-civ` | AI self-evolution, metacognition, collaboration and social-evolution mechanisms |

The three libraries cooperate through shared content, capability, state and runtime boundaries: YUY handles product coordination, Data Engine handles world expression, and CIV handles AI growth.

## Quickstart

Requires Node.js 22 or later. From the repository root, run:

```sh
npm ci
npm run demo
```

Open `http://127.0.0.1:4173/` in a WebGL-capable browser. Change the window lattice, restore the original or save a PNG from the same viewpoint.

## From reality observations to editable worlds

YuanYou Jiezi uses the same data representation for god-game creation and immersive exploration. Store shop dimensions, object relationships, material practices and behavior rules in primitives and recipes; AI can rebuild layouts, compare revisions, check constraints and write verification back into the data world. People can observe and operate the world, then extend, revise or rebuild it.

Data Engine preserves each object's structure, dependencies and generation relationships. The native runtime resolves and evaluates only what the task needs instead of repeatedly transmitting fully expanded content. Scenes, assets, world state and model context therefore share references, parameters, low-rank factors and sparse differences.

## How it works

Data Engine stores structure, parameters, component relationships, material techniques and generation rules as editable recipes. Hosts can register [ten kinds of definitions](docs/capabilities.en.md#registration) — primitives, template operators, macros, value operators, expression functions, materials, material bases, material finishes, textures and layered textures. These are extension protocols, not a fixed content list; creators and plugins can add definitions under the same contract. Creators combine them into components and assemblies, while importers, converters, plugins, MCP integrations and gameplay enter the same world representation.

A rebuildable work combines primitive values, operators for structure and change, evaluators that execute construction, recipes that record objects and dependencies, and host-side criteria for checking results. AI can work with what an object is, how it is built, which rules it depends on and what changed, not only with its final image.

Recipes store parameters and references. They do not embed generator implementations or version packages. Rebuilding requires compatible registered dependencies and referenced assets. Serialization preserves recipes, instances and references.

## Reusable construction

Named parameters let a model or person revise a recipe and rebuild it from rules. Components and assemblies combine parts such as columns, lattice, counters and tiles; materials can refer to procedural textures and image assets; observation and picking let the runtime capture frames and identify objects. Draft editing supports `preview`, `accept`, `discard` and `undo`, while asynchronous scene construction evaluates visible and dependency-critical batches first and supports cancellation, reuse and partial rebuilds.

## Example: B003 riverside shop

The [runnable B003 example](examples/b003/README.md) shows a full building render, material close-ups and five reusable components.

| B003 riverside shop · full browser render | B003 · lattice, wood grain and roof tiles |
| --- | --- |
| ![B003 full shop in the browser](examples/b003/assets/overview.png) | ![B003 original lattice, wood grain and tiles](examples/b003/assets/detail-before.png) |

[Complete model](examples/b003/model.js)

B003’s pottery jars use the `clay-glaze` material. Its `clay.glazed` texture combines a `jiangnan.clay` base with a `wheel` finish that draws throwing rings. To make a matching tea caddy, reuse the material and keep the recipe seed (`3047`) and texture seed (`13`) along with the same parameters and compatible dependencies. Change the texture seed to try a different pattern while keeping the clay and finish.

A host can capture a frame, pick a jar and use its object ID to preview a change. Once the user accepts the draft, the host saves the accepted `snapshot()` with `serializeScene`. On reload, `deserializeScene` checks only the outer structure. Restore compatible registrations and assets, then validate, rebuild and render.

## Token equity

**Token equity** means the next creator can spend inference budget on new decisions instead of paying again for the same trial and error. Data Engine preserves validated construction relationships, parameters and dependencies as rebuildable expressions, allowing people and AI to reuse experience, keep calibrating mappings to reality and connect digital plans to physical workflows.

An LLM interprets the request. Data Engine rebuilds the layout from the recipe, so the host can calculate aisle width from dimensions and compare predictions with observed use. Vectors and predictive models can be tools within a mapping; executable data still carries the objects, relations, constraints, operations and evidence.

## Storage comparison

A rule array containing 120 torus knots has a complete recipe of **353 B**, an indexed prototype plus instance translations of **20,160 B**, and expanded geometry buffers of **8,847,360 B**. For this repeated-structure sample, the recipe is about **25,000 times smaller** than expanded geometry, reducing payload by about **99.996%**. The figures compare uncompressed payloads and exclude the engine, registered generator code, shared materials, textures and packaging. A simple plane is smaller as a mesh. Run `node tools/compare-storage.js` to reproduce the figures. [Method and limits](docs/storage-comparison.md)

| Example | Recipe JSON | Expanded geometry | Indexed prototype and translations |
| --- | ---: | ---: | ---: |
| 1 × 1 plane, 2 triangles | 227 B | 144 B | 108 B |
| 10 × 12 torus knots, 92,160 triangles | 353 B | 8,847,360 B | 20,160 B |

## Native runtime and resource reuse

Data Engine's low-rank structure is not a post-hoc approximation of fully expanded data. Shared primitives, parameterized instances, operator composition, recipe references and sparse differences express it directly. YuanYou's native runtime compiles structured context, reuses KV and activation state, schedules low-rank factors and sparse residuals, recomputes or offloads when appropriate, evaluates locally and writes world-state changes back through the same representation.

The mechanism acts on three resource classes at once: scenes, assets and world state use fewer disk, object-storage and transfer bytes; repeated context and intermediate state use less cache; KV, activations and unnecessary full materialization use less peak memory and GPU memory. The runtime chooses full, factorized, sparse, quantized, offloaded or recomputed paths from model, task, state-version and hardware capabilities, with reproducible byte, latency, throughput and accuracy measurements.

## Contributing

Send a recipe with before-and-after images or a reproducible failure to [contact@yuanyou.cloud](mailto:contact@yuanyou.cloud). We also welcome components, materials, textures, tests, adapters, examples and domain rules. See the [contribution guide](CONTRIBUTING.md) for details.

## API and safety

The [Node entry](src/index.js) `createEngine()` creates an isolated instance. The [browser entry](src/browser.js) uses a module-scoped shared instance. The lockfile pins Three.js 0.160.0. Large scenes can use `createSceneGraphAsync(engine, spec, { signal, objectsPerFrame, visibleIds, onBatch })`; synchronous `createSceneGraph` remains available.

Extensions run within the host's permission, sandbox and source-license boundaries. Data Engine preserves definitions, recipes, references, versions and evaluation relationships so the host can authorize assets and runtime connections. Image assets are decoded in the browser; the Node entry handles structured data and scene construction. On readback, the runtime resolves registered dependencies by version and restores the work as an editable state.

[Capability map](docs/capabilities.en.md) · [Architecture](docs/architecture.md) · [Authoring](docs/authoring.md) · [Discovery](docs/discovery.md) · [Observation and picking](docs/observation.md) · [Extensions](docs/extend/README.md) · [Security](SECURITY.md) · [Contributing guide](CONTRIBUTING.md)

## License

Code is licensed under the [Apache License 2.0](LICENSE). See [third-party licenses](THIRD_PARTY_NOTICES.md), [NOTICE](NOTICE) and [trademarks](TRADEMARK.md). The license grants no rights to the Yuanyou trademark. Confirm your rights to use input assets, textures and extension code.
