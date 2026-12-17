# Data Engine

[中文说明](README.md) · [English](README.en.md)

Data Engine is a JavaScript runtime for describing and building parameterized geometry and scenes. It keeps **asset data**—primitives, recipes, parameters, instances, and scenes—separate from **execution rules** such as operators, expression functions, and geometry builders. Extensions enter through the same registration API, so applications can add capabilities and use them while validating and building recipes.

This model gives independent developers and tool builders a stable way to edit structured assets: multiple instances can share a recipe while carrying different parameters; scene data can be serialized, reloaded, validated against the current registrations, and built again. A saved recipe preserves editable intent and structure. A one-off mesh or final export usually preserves its output without the same structured editing path. This is useful when an application or an authorized AI client needs to propose and compare parameter changes. The engine itself does not interpret prompts or decide which changes are appropriate.

## Quick start

Use Node.js 22 or later with npm. From the repository root:

~~~sh
npm ci
npm run check:notice
npm test
~~~

The following example uses the public Node entry point to register and run a value operator, then serialize and reload an empty scene. Save it as `quickstart.mjs` in the repository root and run `node quickstart.mjs`.

~~~js
import { createEngine, serializeScene, deserializeScene } from './src/index.js';

function requireOk(result) {
  if (!result.ok) throw new Error(JSON.stringify(result.errors ?? result.error));
  return result;
}

const engine = createEngine();
requireOk(engine.registerValueOperator({
  id: 'window.spacing',
  run: ({ spec }) => (spec.width - spec.count * spec.bar) / (spec.count + 1),
}, 'example'));
console.log(requireOk(engine.evaluateValue('window.spacing', {
  width: 0.92, count: 4, bar: 0.02,
})).value);

const scene = { format: 'data-engine-scene', version: 1, objects: [] };
requireOk(engine.assemble(scene));
const text = serializeScene(scene);
if (typeof text !== 'string') throw new Error(JSON.stringify(text.error));
const loaded = requireOk(deserializeScene(text));
requireOk(engine.assemble(loaded.scene));
console.log(loaded.scene.format);
~~~

It prints `0.168` and `data-engine-scene`. Scene JSON does not include JavaScript extension functions, GPU resources, or application storage. Restore required extensions after loading before validating and building recipes. This example does not register geometry primitives.

## Architecture and data flow

- **Data:** a recipe declares its format and version, generator identifier, seed, budget, and root node. Nodes describe primitive geometry and composition. Scene objects point to recipes and carry instance parameters and transforms.
- **Rules:** registered primitives build geometry; registered operators expand reusable templates; value operators and expression functions compute values. Registration owner labels support ownership checks in the registry API. They are identifiers, not a security boundary.
- **Execution:** the engine prepares and validates a recipe, runs its builder, and can assemble scene data or construct a Three.js scene graph. The browser entry exposes a module-scoped engine instance. Each Node `createEngine()` call creates an isolated runtime.
- **Persistence:** `serializeScene()` produces JSON text and `deserializeScene()` checks the outer scene format. Applications must restore needed extensions, validate the loaded data, and choose their own storage and migration policy.

## What the project provides

- A JavaScript API for registering primitives, operators, value operators, expression functions, and material-related extensions.
- Parameter substitution, recipe validation, geometry building, scene validation and assembly, and Three.js scene construction.
- JSON serialization and parsing for versioned scene data.
- Node and browser module entry points, with Three.js 0.160.0 as the pinned runtime dependency.
- An interactive local browser example served by `node tools/serve-browser-demo.js` at [http://127.0.0.1:4173/](http://127.0.0.1:4173/), after `npm ci`.

These capabilities make structured geometry available to applications that use editors, automation, or AI clients. They do not provide those applications or models.

## Scope and limits

- The project does not include JEPA or another predictive world model, autonomous creation, self-evolving training, or model execution.
- It does not train models or supply training data. Any future external memory, authorized post-training, or community feedback workflow is a platform direction, not functionality in this repository.
- It does not claim arbitrary 3D authoring or automatic conversion of arbitrary files into editable recipes. Callers supply compatible recipes, extensions, assets, and constraints.
- JavaScript extensions execute as code. The runtime does not sandbox untrusted extensions. Apply input limits and resource controls in the host application.
- JSON parsing checks the outer format. Validate recipes and dependencies after loading. Applications manage persistence, extension distribution, and version migration.
- `updateObject()` rebuilds the scene graph. The API does not promise partial geometry rebuild performance.
- Static checks and Node tests do not establish WebGL output quality across GPUs and browsers.

## Documentation

- [Architecture and data flow](docs/architecture.md)
- [Extension guide](docs/extend/README.md)
- [Interactive browser example](examples/browser-demo/index.html)
- [Contribution guide](CONTRIBUTING.md)
- [Security notes](SECURITY.md)
- [Apache License 2.0](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md)

The English companion ships in the npm package. The repository's primary [README.md](README.md) is in Chinese and contains the same core facts.

## Support

- **Runtime:** Node.js 22 or later.
- **Development checks:** the CI matrix covers Node.js 22, 24, and 26.
- **Dependency:** Three.js 0.160.0, locked in the npm lockfile.
- **License:** Apache License 2.0. Third-party license text is recorded in `THIRD_PARTY_NOTICES.md`.
