# Data Engine

[中文](README.md) · [English](README.en.md) · [Source](https://github.com/YIncg03/data-engine) · [Civ](https://github.com/YIncg03/yuy-civ)

**Save the rules for building a world as data so different models can keep creating it.**

The hard part of building complex geometry is often figuring out how dimensions, layout and shape fit together. Data Engine captures those relationships in reusable operators and stores a work as a recipe with a few named parameters. The next creator or model can pick up where the last one left off, changing tube radius, spacing or layout while keeping a proven construction method. Each reuse spreads the cost of solving the original problem.

**For the same regular array of 120 torus knots**, the full recipe measured **353 B**. That is about **99.996%** less than **8,847,360 B** of expanded geometry buffers and **98.25%** less than **20,160 B** for one indexed prototype and 120 translations. These figures compare uncompressed geometry payloads for this example. [Reproduce the comparison and see a counterexample](docs/storage-comparison.md)

## LLM-native programmable data storage and transformation

The design applies to any structure, change or relationship that can be described mathematically and implemented as executable rules. Data can represent, override and reconstruct it. A curve and a cross section can define geometry. Frequency and an amplitude envelope can define sound. **This repository implements the 3D workflow in Three.js**, building meshes and scenes from JSON recipes and rendering and capturing frames in a browser.

LLMs work directly with named objects and explicit constraints.

- **Generators capture methods.** Primitives build geometry, operators compose primitives and value operators compute parameters. Register a new JavaScript primitive or operator in your application to add a component without changing the engine core.
- **Instances preserve differences.** A recipe references generators. Each scene object has its own ID, recipe and transform. Changing a shared rule affects dependent objects when rebuilt. Override one instance’s parameters to edit just that object.
- **Tools provide feedback.** Even a less capable model with tools can look up components, check recipe dependencies, propose a local edit, recalculate dimensional constraints and inspect a PNG of the actual render. It can discard or correct a poor edit while the runtime generates the individual vertices.

A personal model can also devise a new method and contribute the rule once tested. Stronger models can accelerate exploration. Running an existing rule requires no model call. How much reuse narrows performance gaps between models remains a question for controlled comparisons on specific tasks.

## Reusing both the work and the reasoning

[Data Engine](https://github.com/YIncg03/data-engine) keeps construction rules and editable works outside the model. [Civ](https://github.com/YIncg03/yuy-civ) preserves the reasons for choosing among approaches, including where each applies, failures, counterexamples, feedback and sources. Yuanyou puts this approach into practice. Users create, test and correct their work, then choose which components and lessons to share. Others can reuse them, adapt them and return feedback that improves both collections.

Consider a railing with fixed endpoints and post widths. Predict that adding one evenly spaced post will reduce the largest clear gap. Add just one, then measure every gap and both endpoints. If an endpoint moved, check the placement rule before revising the method. Now try a drum loop of fixed duration. Predict that adding one evenly spaced hit will shorten the longest interval between onsets. Render a short clip and measure the intervals, including the one across the loop boundary. If a long pause remains, inspect the wraparound. The transferable skill is defining constraints, making a falsifiable prediction, running a small experiment, comparing observations and tracing errors before updating the rule. Onset detection and perceptual thresholds need audio expertise and fresh tests.

Both libraries run independently without Yuanyou. Optional local file exchange checks only structure and before/after differences. Civ does not call the engine. Its `--export-civ` exports only the built-in example even when given an external file. This workflow neither shares personal data automatically nor trains models.

## Edit one window

With Node.js 22 or later, run these commands from the repository root.

~~~sh
npm ci
npm run demo
~~~

Open the [local demo](http://127.0.0.1:4173/) in a WebGL browser and run this in the developer console. Both windows share construction rules. The demo allows edits only to the main window.

~~~js
const app = window.demo;
const side = () => JSON.stringify(app.query('window-side'));
const original = side();
console.log(await app.discover({ query: 'personal', limit: 10 }));
const draft = app.setMainParameters({ mainWidth: 1.5, barCount: 4 });
if (!draft.ok) throw new Error(JSON.stringify(draft.error));
console.log(app.context().parameters, side() === original);
app.capture({ focusId: 'window-main' });
~~~

Expect `mainWidth: 1.5`, `barCount: 4` and `true`. The main window is 1.5 m wide, its bar count parameter is 4 and the side window query is unchanged. Inspect the close-up on the page. To keep the edit, click “采用预览” (accept), “保存场景” (save), then “重载并继续改” (reload and continue). Otherwise click “撤销预览” (discard). Saves use `localStorage` in the same browser and origin.

In [personal-model.js](examples/browser-demo/personal-model.js), `model.register(engine)` registers materials, `PersonalBlock` and `personalVerticalBars`. The wall and windows come from `model.scene()`. Edit the defaults or component definitions and refresh to try them. [studio.js](examples/browser-demo/studio.js) gives the controls and scripts the same version-checked preview, acceptance and reload workflow. [Picking, scripting and local export](examples/browser-demo/README.md)

## Storage measurements

After installing dependencies, run `node tools/compare-storage.js`. Each cell gives **raw bytes / gzip bytes** at compression level 9. The script expands the indexed representation and compares geometry attributes byte for byte. Compressed sizes may vary by environment.

| Example | Triangles | Recipe JSON | Expanded geometry | Indexed reuse |
| --- | ---: | ---: | ---: | ---: |
| 1 × 1 plane | 2 | 227 / 179 | 144 / 46 | 108 / 56 |
| 10 × 12 torus knots | 92,160 | 353 / 249 | 8,847,360 / 714,200 | 20,160 / 12,691 |

The small plane takes fewer bytes as a mesh. The array recipe preserves rows, columns, spacing and tube radius. Changing the radius affects the entire array. An exception for one knot costs extra bytes. A shared mesh lets you edit one translation directly. Generating the translation table from a rule could shrink that representation further.

**Historical estimate.** Assembly and appearance data for a 159,090-triangle reference building measured 62,057 B. An average of about 41.65 B per triangle across 30 assets with texture bytes excluded puts uncompressed geometry at that triangle count at roughly 6,626,099 B. The estimated ratio is about 107 to 1, or 99.06% fewer bytes for assembly and appearance. This extrapolation used historical samples, with no paired exports of the same building. The repository script reproduces only the table above.

The comparison covers content payloads only, excluding the engine, registration code, textures and container overhead. The figures do not generalize to total disk usage, game size, GPU memory or meshes compressed with Draco or meshopt. Building meshes still takes runtime work. [Measurement details](docs/storage-comparison.md)

## Choosing a delivery format

To reopen a scene and edit one window independently, consider which controls you need to preserve.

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
