# Data Engine

[中文](README.md) · [English](README.en.md) · [Source](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

**Save the rules for building a world as data so different models can keep creating it.**

Data Engine stores the rules for building objects as editable data. A model can change a dimension, rebuild the geometry and inspect the result without describing every vertex.

## B003 · A shop in a Jiangnan canal town

![The B003 shop built by DeepSeek, rendered in the original experiment](docs/b003/shop.jpg)

*Original experiment: front elevation (Dec 11, 2026, left) and an earlier corner view (Dec 9, right). These are different revisions.*

**DeepSeek V4.1 Flash built this shop with Data Engine.** It reused construction techniques and some component generators developed by Claude, assembled the building from drawings, rendered it and revised it after feedback. DeepSeek brought in no additional art assets and used no external modeling tools such as Blender. Photographs served only as visual references.

Three bays span a 9.5 m frontage, with a shop below and living quarters above. Look closely at the eaves: the ridge of each tile run is curved, and the round end tiles and drip tiles have their own dimensions and placement. On the next building a model can reuse the tiling method and choose new spacing, overlap and projection.

![Detail of the original B003 render showing construction and materials](docs/b003/detail.jpg)

[Tile ends and drip tiles](docs/b003/tiles.jpg) · [Timber posts and the shop counter](docs/b003/shop-floor.jpg) · [Stairs and joists](docs/b003/stairs.jpg) · [Floorboards](docs/b003/planks.jpg)

**Run the example.** From a clone of this repository, use Node.js 22 or newer:

~~~sh
npm ci
npm run demo
~~~

Open the [local shop](http://127.0.0.1:4173/) in a WebGL browser. [Example source](examples/b003/) · [Component and assembly entry](examples/b003/model.js) · [The same experiment in Civ](https://github.com/YIncg03/yuy-civ)

Select the material close-up, then switch variants to compare the lattice and eaves from the same camera. Drag to orbit, scroll to zoom and right-drag to pan. Restore the original or save a PNG at any point.

**Images and reproduction.** The panels above are crops of the original DeepSeek renders, with no repainting or color grading. The lab’s brick configuration could reference Poly Haven textures bundled with the engine. This standalone port uses `brick.grey` to generate the brick surface. It needs no external art assets, platform account or model service. Materials, lighting and cameras differ from the experiment.

**Five reusable components:** [carved brackets, wooden shelves, pickle jars, steelyard scales and window lattice](examples/b003/README.md).

**Use a shop shelf in your own scene.** Run this in the demo page’s browser console. It builds a six-tier shelf with the original timber and assembly rules. Replace `6` with `4` and run it again to create a different, independent object.

~~~js
{
  const THREE = await import("three");
  const { buildB003Part } = await import("/examples/b003/model.js");
  const { root, args } = await buildB003Part(THREE, "G58", { shelves: 6 });
  console.log(root, args.shelves);
}
~~~

`root` is a Three.js object you can pass to `scene.add(root)`. This snippet builds an object without changing the displayed shop.

## LLM-native programmable data storage and transformation

The design applies to any structure, change or relationship that can be described mathematically and implemented as executable rules. Data can represent, override and reconstruct it. A curve and a cross section can define geometry. Frequency and an amplitude envelope can define sound. **This repository implements the 3D workflow in Three.js**, building meshes and scenes from JSON recipes and rendering and capturing frames in a browser.

LLMs work directly with named objects and explicit constraints.

- **Generators capture methods.** Primitives build geometry, operators compose primitives and value operators compute parameters. Register a new JavaScript primitive or operator in your application to add a component without changing the engine core.
- **Instances preserve differences.** A recipe references generators. Each scene object has its own ID, recipe and transform. Changing a shared rule affects dependent objects when rebuilt. Override one instance’s parameters to edit just that object.
- **Tools provide feedback.** Even a less capable model with tools can look up components, check recipe dependencies, propose a local edit, recalculate dimensional constraints and inspect a PNG of the actual render. It can discard or correct a poor edit while the runtime generates the individual vertices.

A personal model can also devise a new method and contribute the rule once tested. Stronger models can accelerate exploration. Running an existing rule requires no model call. How much reuse narrows performance gaps between models remains a question for controlled comparisons on specific tasks.

## Reusing both the work and the reasoning

[Data Engine](https://github.com/YIncg03/data-engine) keeps construction rules and editable works outside the model. [Civ](https://github.com/YIncg03/yuy-civ) preserves the reasons for choosing among approaches, including where each applies, failures, counterexamples, feedback and sources. Yuanyou puts this approach into practice. Users create, test and correct their work, then choose which components and lessons to share. Others can reuse them, adapt them and return feedback that improves both collections.

DeepSeek initially linked the indistinct tile ends to color. Tracing the generator revealed that `darkMaterial` controlled the bed under the tiles. DeepSeek increased the end caps from 10 to 16 radial segments and moved them 15 mm outward. A reviewer could then distinguish individual round ends in a close-up. Another model can reuse the component and the diagnostic method: identify which parameter actually affects the visible feature before editing it.

Both libraries run independently without Yuanyou. Optional local file exchange checks only structure and before/after differences. Civ does not call the engine. Its `--export-civ` exports only the built-in example even when given an external file. This workflow neither shares personal data automatically nor trains models.

For the minimal authoring API example, open the [two-window test scene](http://127.0.0.1:4173/examples/browser-demo/). It covers picking, preview, undo, save and reload. [Guide](examples/browser-demo/README.md) · [Register a custom component](examples/browser-demo/personal-model.js)

## Storage measurements

**For the same regular array of 120 torus knots**, the full recipe measured **353 B**. That is about **99.996%** less than **8,847,360 B** of expanded geometry buffers and **98.25%** less than **20,160 B** for one indexed prototype and 120 translations. These figures compare uncompressed geometry payloads for this example. [Reproduce the comparison and see a counterexample](docs/storage-comparison.md)

After installing dependencies, run `node tools/compare-storage.js`. Each cell gives **raw bytes / gzip bytes** at compression level 9. The script expands the indexed representation and compares geometry attributes byte for byte. Compressed sizes may vary by environment.

| Example | Triangles | Recipe JSON | Expanded geometry | Indexed reuse |
| --- | ---: | ---: | ---: | ---: |
| 1 × 1 plane | 2 | 227 / 179 | 144 / 46 | 108 / 56 |
| 10 × 12 torus knots | 92,160 | 353 / 249 | 8,847,360 / 714,200 | 20,160 / 12,691 |

The small plane takes fewer bytes as a mesh. The array recipe preserves rows, columns, spacing and tube radius. Changing the radius affects the entire array. An exception for one knot costs extra bytes. A shared mesh lets you edit one translation directly. Generating the translation table from a rule could shrink that representation further.

**Historical estimate.** Assembly and appearance data for a 159,090-triangle reference building measured 62,057 B. An average of about 41.65 B per triangle across 30 assets with texture bytes excluded puts uncompressed geometry at that triangle count at roughly 6,626,099 B. The estimated ratio is about 107 to 1, or 99.06% fewer bytes for assembly and appearance. This extrapolation used historical samples, with no paired exports of the same building. The repository script reproduces only the table above.

The comparison covers content payloads only, excluding the engine, registration code, textures and container overhead. The figures do not generalize to total disk usage, game size, GPU memory or meshes compressed with Draco or meshopt. Building meshes still takes runtime work. [Measurement details](docs/storage-comparison.md)

## Choosing a delivery format

To reopen a scene and edit an individual component, consider which controls you need to preserve.

| Approach | What you can reuse | What the project supplies |
| --- | --- | --- |
| [glTF](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html) | Nodes can share meshes with independent transforms for interchange. | Extra data or modeling sources to retain bar generation parameters. |
| [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) | Shared geometry and materials with per-instance transforms reduce draw calls. | Custom parametric generators and a save format. |
| [Unity Prefab](https://docs.unity3d.com/cn/6000.0/Manual/prefab-instance-inspector-reference.html) | Reusable hierarchies with instance overrides you can keep, apply or revert. | Components and scripts for construction parameters and runtime saves. |
| [Unreal Blueprint](https://dev.epicgames.com/documentation/en-us/unreal-engine/blueprints-visual-scripting-in-unreal-engine) | Graphs encapsulate behavior and construction logic with variables exposed to instances. | Generation and persistence rules. |
| Data Engine | Editable recipes, separate instances and transforms for rebuilding from rules. | Trusted extensions, migrations and persistence. |

## API and reconstruction

The [Node entry](src/index.js) `data-engine` creates an isolated instance on each `createEngine()` call. The [browser entry](src/browser.js) `data-engine/browser` returns a module-scoped shared instance. Both export `createAuthoring`, `discoverAssets`, `createObserver`, `serializeScene` and `deserializeScene`. The lockfile pins Three.js 0.160.0.

Scene JSON stores recipes and references. Supply extension functions and external assets separately. Load compatible registrations before validating and rebuilding a saved scene. The engine cannot automatically recover the original recipe from an arbitrary mesh. Currently `updateObject()` rebuilds the scene graph. Extensions run in the host environment. Load only trusted code, as the `owner` label provides no permission isolation.

[Architecture](docs/architecture.md) · [Authoring](docs/authoring.md) · [Discovery](docs/discovery.md) · [Frame capture and picking](docs/observation.md) · [Extensions](docs/extend/README.md) · [Security](SECURITY.md)

Code is licensed under the [Apache License 2.0](LICENSE). See [third-party licenses](THIRD_PARTY_NOTICES.md), [NOTICE](NOTICE) and [trademarks](TRADEMARK.md). The license grants no rights to the Yuanyou trademark. Check your rights to use input assets, textures and extension code.
