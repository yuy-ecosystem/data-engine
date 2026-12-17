# Data Engine

[中文](README.md) · [English](README.en.md) · [Source](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

**Data Engine is a storage and construction system designed for large language models.** It stores how an object is made, how the parts fit and what can change in a recipe that people and models can edit. A runtime turns the recipe into something you can see and interact with.

Imagine asking your AI to turn a shop into a tea room, keep the woodwork and leave room for a wheelchair. With the original recipe, it can identify individual tables and aisles, reuse the timber finish and joinery, change the layout and inspect the entrance again. A different model can pick up the same shop, with its dimensions, materials and assembly relationships intact.

**The design goal is to express any mathematically describable structure, relationship or change as a construction rule.** This repository starts with a working 3D implementation: JSON recipes, JavaScript extensions and Three.js rendering. A personal model can author a part, assemble it, inspect the render and revise it without a YUY account or service.

## Quickstart

Requires Node.js 22 or newer. From the repository root, run:

```sh
npm ci
npm run demo
```

Open `http://127.0.0.1:4173/` in a WebGL-capable browser. Switch from the full B003 shop to the material close-up, change the lattice from the same viewpoint, restore the original or save a PNG.

The [engine capability map](docs/capabilities.en.md) traces ten extension kinds through recipes, construction and rendering. It also shows how a host can pick objects, edit parameters, save and reload.

## How it works

- **Named parameters** let a model adjust roof width (`span`) and roof pitch in degrees (`slopeDeg`). The runtime generates geometry from the rules.
- **Extensions and composition** let applications generate geometry with primitives, compose parts with template operators and macros, and compute parameters with value operators and expression functions. Materials can use generated textures. Layered textures combine a base, a finish and aging. Applications can register trusted extensions without changing the engine core.
- **Recipes and instances**: recipes reference generators, while scene instances keep separate IDs, recipes and transforms. Changing a shared generator affects dependent objects when rebuilt. Override parameters to edit one instance. Serialization stores recipes and references. Compatible extensions and external assets must be supplied again when loading.
- **Reuse and feedback across models**: different models can use the same generators and recipes. A model can inspect dependencies, propose a local edit, recalculate constraints, inspect the actual render and refine the result. Running an existing rule does not require another model call.

## Why keep the construction process?

An editor driven by a model can also make a change. The difference is **what the next author receives**. The saved recipe is itself input that another model can read, compare, combine and edit locally. Generators expand repetitive detail. If a technique is missing, a developer can register a primitive or operator for later authors to use. Rebuilding a work requires its references, compatible generators and any necessary assets as well as the recipe.

A hundred shops can share one joinery system. Running an existing generator consumes no model tokens. New design work, inference, rendering and distribution still cost resources. Reuse lets users spend more of their budget on what is new. The comparison below also shows when storing the result directly is cheaper.

## Reproducible storage comparison

The same rule array contains 120 torus knots. Its full recipe is **353 B**, one indexed prototype plus 120 translations is **20,160 B**, and expanded geometry buffers are **8,847,360 B**. For this example, the recipe uses about **98.25%** and **99.996%** fewer bytes, respectively. These figures compare uncompressed content payloads only, excluding the engine, generator registration code, shared material definitions, textures and container overhead.

| Example | Recipe JSON | Expanded geometry | Indexed prototype and instance translations |
| --- | ---: | ---: | ---: |
| 1 × 1 plane, 2 triangles | 227 B | 144 B | 108 B |
| 10 × 12 torus knots, 92,160 triangles | 353 B | 8,847,360 B | 20,160 B |

A mesh is smaller for the small plane. The torus-knot representations use the same construction rule, and the indexed version is expanded and checked byte for byte. The recipe preserves rows, columns, spacing and tube radius. Changing the radius rebuilds the array, while editing one knot requires a separate exception. These figures do not imply a general compression rate or predict total disk use, game size or GPU memory. Run `node tools/compare-storage.js` after installing dependencies to reproduce the measurements. [Method, byte breakdown and limits](docs/storage-comparison.md)

## Choosing a delivery approach

Choose based on what you need to preserve and edit. glTF supports interchange of nodes, meshes and transforms. Three.js `InstancedMesh` shares geometry and materials with per-instance transforms. Unity Prefab manages object hierarchies and instance overrides. Unreal Blueprint packages construction logic in graphs with exposed variables. Data Engine stores editable recipes and instances, while the application supplies extensions, migrations and persistence. Their use cases overlap, so the format alone does not establish an overall advantage.

- [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)
- [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)
- [Unity Prefab](https://docs.unity3d.com/cn/6000.0/Manual/prefab-instance-inspector-reference.html)
- [Unreal Engine Blueprints](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprints-visual-scripting-in-unreal-engine)

**Working example** · [B003 shop: full render, material close-ups and five reusable components](examples/b003/README.md) · [Full model](examples/b003/model.js)

| Full shop in the browser | Original lattice, wood grain and tiles |
| --- | --- |
| ![B003 Full shop in the browser](examples/b003/assets/overview.png) | ![B003 Original lattice, wood grain and tiles](examples/b003/assets/detail-before.png) |

## How language and world models can work on the same object

YUY aims to let people get work done with a personal AI in a world where they also play, create and build lasting relationships. They can edit a work themselves, delegate it or switch models partway through. For that to work, participants need to refer to **the same version, object and action**.

Consider the entrance to the tea room:

| Role | Question | Basis |
|---|---|---|
| Language model | What does “easy to enter” mean? Move a table, rotate it or reduce seating? | User intent, constraints and alternative actions |
| Data Engine and domain rules | Which table moves? How wide is the resulting aisle? | Object identifiers, dimensions, transforms and checkable constraints |
| World model research | Where might customers and servers get in each other's way under different layouts? | Predict a future representation given the state and action, then compare with observations |
| Decision and verification | Which trade-off fits the user? What actually changed? | Authorization, execution, measured clearances, images and observed use |

The explicit recipe is editable. A learned latent representation could help anticipate change. Actions and verifiable outcomes connect them. Measure clearance directly; keep a congestion forecast separate from evidence of people using the space. The action-conditioned prediction idea draws on [V-JEPA 2-AC](https://arxiv.org/abs/2506.09985).

This repository provides construction, editing and observation. YUY separately implements state recording, shadow predictions and result readback. Its built-in strategy is marked untrained. Foot traffic prediction is a research example; neither repository ships a trained world model.

[**Civ**](https://github.com/YIncg03/yuy-civ) can pass on why a change was chosen, where it fails and how to test it. Authors can share methods under a license. Others can contribute counterexamples and improvements. Data Engine preserves work others can build on; Civ preserves methods others can test.

## API and limits

The [Node entry](src/index.js) `createEngine()` creates an isolated instance. The [browser entry](src/browser.js) uses a module-scoped shared instance. Both provide authoring, asset discovery, frame observation, scene serialization and loading APIs. The lockfile pins Three.js 0.160.0. The engine cannot recover an original recipe from an arbitrary mesh. Extensions run in the host environment, and the `owner` label does not provide permission isolation. Load trusted code only.

[Architecture](docs/architecture.md) · [Authoring](docs/authoring.md) · [Discovery](docs/discovery.md) · [Frame capture and picking](docs/observation.md) · [Extensions](docs/extend/README.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)

Code is licensed under the [Apache License 2.0](LICENSE). See [third-party licenses](THIRD_PARTY_NOTICES.md), [NOTICE](NOTICE) and [trademarks](TRADEMARK.md). The license grants no rights to the Yuanyou trademark. Check your rights to use input assets, textures and extension code.
