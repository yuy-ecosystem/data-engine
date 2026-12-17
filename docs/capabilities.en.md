# Data Engine capability map

[Project home](../README.en.md) · [中文](capabilities.md) · [B003 case notes](../examples/b003/README.md)

[Registration](#registration) · [Recipes and nodes](#recipe) · [Leaf parameters](#leaves) · [Materials and seeds](#materials) · [Building and close-up](#browser) · [Other five kinds](#api) · [Checks](#checks)

Trace an object to its recipe, component parameters and material before editing an instance, changing a shared definition or registering an extension. Registration means the engine accepted a definition. Check geometry, texture binding, the visible change at the intended viewpoint and reconstruction in a new engine separately.

Run `npm ci` and `npm run demo`. Open `http://127.0.0.1:4173/` in a WebGL browser and compare the full shop and close-up with the [complete B003 model](../examples/b003/model.js). Compare the [browser overview](../examples/b003/assets/overview.png) and [unmodified close-up](../examples/b003/assets/detail-before.png). The [original experiment render](b003/shop.jpg) and [detail](b003/detail.jpg) illustrate construction. The public port uses its own lighting, materials and camera.

## From registration to reconstruction

The [Node entry](../src/index.js) loads the kernel in a separate context for each `createEngine()`. The [browser entry](../src/browser.js) shares one engine per module instance. Both export `THREE`, `createEngine` and the module functions below. Package entries are `data-engine` and `data-engine/browser`. The source examples use relative paths and the browser must resolve the bare import `three`. Load trusted extensions only. Separate registries do not sandbox code.

| Stage | Input, execution and evidence |
| --- | --- |
| Discovery | [discoverAssets](../src/discovery.js)`(engine, spec, { query, kind, limit })` searches `object / material / primitive / operator / valueOperator` statically. Default 20, range 1–100. Inspect `items`, `uses`, `dependencies`, `total` and `truncated`, then `scanTruncated / totalExact` for partial results. No template expansion, extension execution or remote lookup. `available` cannot establish buildability. Use `engine.list(kind)` for other kinds. |
| Evaluation | In the [runtime](../src/runtime.js), `prepareRecipe` calls `runValueOperators` in `valueOperators` order. Computed values override matching `parameters`. Only `recipe.root` goes through `substituteParams`. Supply concrete values for `materials`, budgets and scene transforms. |
| Validation and assembly | `engine.validateScene(spec)` checks the envelope, objects and transforms, prepares each recipe and calls [kernel](../src/vendor/recipe-kernel.cjs) `validate`. Inside it, `expandMacros` expands macros and `walk` counts nodes and triangles. `engine.assemble(spec)` validates and clones the original data. Both can run user functions. Neither produces meshes. |
| Build | `engine.buildRecipe(recipe, { parameters, valueOperators, assets, textures })` prepares and validates, then [build](../src/vendor/recipe-build.cjs) expands macros again and validates with assets. `walkNode → leafGeometry → build` produces geometry. After grouping and merging, [material](../src/materials.js) and `applyTexture` assign surfaces. Check `meshes`, `stats`, `validation`, `warnings`, `textureErrors` and each group’s `effectReports`. A direct build can still return meshes with texture fallbacks in `textureErrors`, which callers must inspect. |
| Scene and rendering | [createSceneGraph](../src/scene.js)`(engine, spec, options)` validates and builds each object, indexes each `Group` by ID and adds `Mesh` instances, hemisphere and directional lights. Missing build details, empty geometry and synchronous texture fallbacks fail immediately with an object path. After asynchronous image decoding, inspect `await graph.ready`. It returns `{ ok: true }` on success or object and material paths on failure. `createScene(engine, spec, { canvas, width, height, pixelRatio, ...options })` also creates a perspective camera and `WebGLRenderer`. Call `view.render()` and inspect `await view.ready` for the current scene's final image readiness. The host manages the canvas, `resize`, redraws and `dispose`. The existing synchronous build entry points remain available. |
| Observation and picking | [createObserver](../src/observation.js)`(view).capture({ revision, focusId })` renders and returns a PNG data URL, dimensions and `frameRef`. Omit `focusId` for the current view. Call `pick({ frameRef, revision, x, y })` on the same observer, using coordinates normalized to 0–1 from the image’s top left. Results include `objectId`, world point, distance, face and material indices. |
| Editing | [createAuthoring](../src/authoring.js)`(engine, spec, { brief })` exposes `context() / query(id)`. Pass the current `revision` to `preview({ revision, ops })`. Each operation targets a distinct `id` with `add + object`, `update + patch` or `remove`. Display the draft, then `accept / discard` with the new revision. Use `undo` without a pending draft. `snapshot()` returns accepted data only. |
| Persistence | [serializeScene](../src/serialization.js)`(spec)` returns a string on success. The host writes it to disk or browser storage. `deserializeScene(text)` parses and checks the envelope only. Supply registrations and assets again, validate, build, render and recapture. A scene does not bundle registries, cameras, GPU resources, images of the view, edit history or external bytes. |

An observer retains up to eight frames for 120 seconds each. Snapshots allow 512 meshes and 32 MiB of geometry. Recapture after a revision, scene or camera change. Ray hits describe snapshot geometry and cannot interpret transparent pixels or business meaning. Skinned, instanced and morph meshes have restrictions. Dispose the observer before the view.

Authoring checks a JSON round trip, assembly and scene graph creation. The host synchronizes the view. `view.updateObject(id, patch)` shallowly merges and rebuilds the whole graph. Supply complete nested fields and render again. Recreate the view for additions and removals. `view.spec()` reflects displayed data, possibly a preview. Serialization alone can silently omit fields or convert non-finite numbers to `null`.

Connect [capture and picking](observation.md) to [authoring](authoring.md). Use the revision from `context()` for both the screenshot and hit. Pass `hit.objectId` to `query` and target it in `preview`. Render `draft.preview` and capture with `draft.revision`. Synchronize the returned `spec` and revision after acceptance or discard. Persist `snapshot()` after acceptance.

<a id="registration"></a>

## Ten registration kinds and their consumers

Count the methods returned by [createEngineRuntime](../src/runtime.js) and compare the [declarations](../src/index.d.ts). **Ten named methods plus one dispatcher give 11 entry points for 10 kinds.** Each `registerX(definition, owner)` below routes to `register(kind, definition, owner)`. For example, choose either `engine.register('material', { id: 'oak' }, owner)` or `registerMaterial` with that definition. Both modules share this routing. `list` and `unregister` manage entries. Kernel helpers `registerAttribute / registerEdgeProfile / registerTextureChannel` have no public engine methods or routes.

B003 registers five kinds. It also uses a preinstalled template, built-in functions and local materials. The last column gives duplicate behavior for the same `owner` and what a new engine needs. A different owner cannot replace an entry. Store portable definitions separately too.

| Method and `kind` | Definition fields | B003 and consumer | Duplicate / reload |
| --- | --- | --- | --- |
| `registerPrimitive` · `primitive` | `id`, `params`, `triangles(p)`, `build?`, `label?`, `open?`, `external?`, `size?` | [Registered](../examples/b003/model.js#L17) and built. `place` changes boxes without an explicit edge to `ShopBoxGeometry`. After `checkParameters` and triangle estimation, `leafGeometry` calls `build({ THREE, G, p, edgeProfile })` for a `BufferGeometry`. Without `build`, a registered custom leaf still lacks geometry. | Replace / JS |
| `registerOperator` · `operator` | `name`, `template`, `params?`, `label?` | Uses a preinstalled template only. `substitute` expands `splitRun` via `$op` in [G38](../examples/b003/model.js#L4074). `params` lists up to 16 names without enforcing the argument set. | Replace / template |
| `registerMacro` · `macro` | `id`, `root`, `params?`, `label?` | Unused. `expandMacros` validates `type: 'macro', macro, params` and substitutes a subtree. It can wrap a `transform` and supply `material` if absent on the expanded root. | Reject / macro data |
| `registerValueOperator` · `valueOperator` | `id`, `run(state)` | Unused. `evaluateValue` runs one. `runValueOperators` follows `valueOperators` order and passes results to `$param / $expr`. | Replace / JS |
| `registerExpressionFunction` · `expressionFunction` | `name, params?, expr` or `name, fn, arity?` | Uses built-ins from the [evaluator](../src/vendor/expr-eval.cjs), e.g. `max` in `$expr`. Data functions take up to eight parameters. JS receives positional arguments and returns a finite number. | Replace / expression or JS |
| `registerMaterial` · `material` | `id`, `label?`, `color?`, `roughness?`, `metalness?`, `opacity?`, `transparent?`, `emissive?`, `emissiveIntensity?`, `texture?` | B003 does not register materials. General builds merge registered descriptions and local overrides. `material` creates a `MeshStandardMaterial`. A registered `texture` is consumed by `applyTexture` and accepts a procedural texture ID or image asset hash. | Reject / re-register description and dependencies |
| `registerMaterialBase` · `materialBase` | `id`, `paint(S,p)`, `params?`, `family?`, `families?`, `label?`, `say?` | Eight registered. `layeredGenerate` calls `base.paint` first, e.g. for sand and pores in [clay](../examples/b003/model.js#L1648). | Replace / JS |
| `registerMaterialFinish` · `materialFinish` | `id`, `paint(S,p)`, `params?`, `family?`, `families?`, `label?`, `say?` | Seven registered. When enabled, `finish.paint` adds detail over the base, e.g. [wheel](../examples/b003/model.js#L1729) ridges. | Replace / JS |
| `registerTexture` · `texture` | `id`, `generate(ctx)`, `version?`, `desc?`, `params?`, `worker?`, `sourceExtra?` | Three registered. `plaster-wall` selects [plaster.wall](../examples/b003/model.js#L1262). `generateTexture` runs the generator and `applyTexture` binds a `DataTexture`. | Reject / JS |
| `registerLayeredTexture` · `layeredTexture` | `id`, `base`, `finish?`, `defaults?`, `layers?`, `version?`, `desc?` | Eight registered. `clay-glaze` selects [clay.glazed](../examples/b003/model.js#L1747). Registration merges parameters and wraps a texture generator. Generation looks up the painters. | Reject / painters then composition |

- `owner` defaults to `extension`. Always pass the same explicit nonempty value to `unregister(kind, id, owner)` in reverse dependency order, using `name` for named entries. Bases, finishes and both texture kinds require an owner match. Omitting it can skip ownership checks for the other six. Avoid `builtin` and leave preinstalled entries alone. Removal does not cascade, destroy meshes or flush all caches.
- Both texture kinds share IDs, listing and removal. `list('operator')` and `list('expressionFunction')` return descriptors. Other known kinds return IDs. `portable` describes portability. Scenes still carry references only. `materialFor(token)` retrieves a registered material and descriptor without binding maps.

### Core build consumers and extension boundary

The personal model loop can use registered primitives, data-template operators, macros, value operators, expression functions, materials and textures. A primitive's `build` must return Three.js geometry. An operator registration expands only its `template` data and does not provide an arbitrary JavaScript geometry operator. Material bases and finishes are consumed by layered texture generators. Reserved `union / subtract / csg / sdf / terrain / tree / lsystem / simplify / decimate` nodes have no default geometry consumer. Register a custom geometry leaf with `registerPrimitive`, then compose supported nodes with a template operator. Effects report their fallback when the effect library is absent. Light, particle and animation nodes carry metadata only. LOD is validated as data and does not switch or simplify built geometry. Host services, accounts, cloud storage, MCP hosts and community orchestration are outside this engine API. The complete build, save and re-registration example is in the [extension API sample](#api).
- The public gate checks `id` or `name` for a leading ASCII letter and up to 64 characters including letters, digits, dots, underscores and hyphens. Primitive IDs allow letters, digits and underscores up to 48, template names up to 24. Macros start lowercase, up to 48. Function names allow dots but no hyphens, up to 48. Material IDs start lowercase and use lowercase letters, digits, underscores and hyphens up to 32. Layer IDs start lowercase and use lowercase letters, digits, dots and hyphens up to 48. Texture IDs use lowercase alphanumeric dot-separated segments starting with a letter.
- Omit `external: true` for regular parts because it selects external model validation. Primitive `params` use per-key `kind, def` and numeric `min, max, int?`. The kernel also handles `boolean / string / points / points3 / loops / path / edgeMask / hash` and special `edge`. Macro parameters use `type, def?, min?, max?` with `number / integer / boolean / string / color`. `evaluateValue(id, inputs, { family })` requires a finite number. `runValueOperators(ids, spec)` shares `{ family: null, spec, v }` in order, cloning inputs and writing non-`undefined` returns to `v[id]`. Direct writes to `v` also work. Use pure functions because validation can run them again.

<a id="recipe"></a>

## Recipes, parameters and scene fields

- Scene envelope `{ format: 'data-engine-scene', version: 1, objects: [...] }`. Each object requires a unique `id` and inline `recipe`. Optional fields are `parameters`, ordered `valueOperators` and `position / rotation / scale`. Transforms use triples of finite numbers with angles in radians. Scene IDs follow the public 64-character rule. No public route loads another recipe by name.
- A recipe requires `format: 'qpet-recipe'`, `recipeVersion: 1`, `generator`, `seed`, `budget` and `root`. Use `name@x.y.z` for `generator`. The builder compares it with `qpet-recipe-build@1.0.0` and can warn on mismatch without downloading or selecting versions. Optional fields include `materials, name, description, tags, rationale`. Limit `rationale` to 600 characters. `stand` accepts `groundY / waterY` without automatically grounding the object.
- `budget` accepts three positive integers capped at `nodes: 512, depth: 16, triangles: 300000`. Root depth is zero. Counts for `array` and `scatter` each accumulate up to 4096. Validation estimates triangles, with an additional post-build check for external `mesh`. Supply an accurate `triangles(p)` and check actual costs. `lods` recognizes one to four levels of `{ at, drop?, keep?, show?, cell? }` (choose one of `drop / keep`) referencing node `group` names. It validates metadata only. The full recipe remains subject to its triangle budget, and the builder does not select or simplify LOD geometry.
- Keep recipes as JSON trees. `checkForbidden` checks the substituted data for remaining `$` keys, code-like strings and reserved fields. Keep callbacks outside the recipe.

### Substitution forms

Use a single-key object for each form. Put multi-node expansions inside the `merge.children` array so that an internal splice marker does not become the root.

| Key | Value and behavior |
| --- | --- |
| `$param` | A parameter name. Copies the value by exact key. Check required inputs first since missing keys can yield `undefined`. |
| `$expr` | Finite numbers, variables, parentheses, calls, `+ - * / %` and `< <= > >= == !=`. Comparisons give 0 or 1. |
| `$when` / `$pick` | `{ if, then, else? }` branches on a condition. `{ on, cases, default? }` selects a string key. |
| `$hash` | Array or `{ of, seed? }`. Stable encoding yields a 31-bit integer. |
| `$range` | `[from,to,step?]` or `{ from?, to, step? }`. Nonzero step, `floor((to-from)/step)` items, at most 512. |
| `$each` | `{ over, as?, child }`, up to 512 items. `__i / __n` give index and length. Scalars bind to `__v` or the alias. Object items bind scalar fields directly. |
| `$fold` | `{ over, init, step: { emit, next }, after? }`, up to 512 items. Emit before advancing state. |
| `$chunk` | `{ of, size? }` groups nodes into nested merges. Default 100. Use 2–128 to respect the child limit. |
| `$op` | `{ name, args? }` evaluates arguments in the outer scope and overrides matching bindings, up to 16 levels. |
| `$pathFrames` | `{ path, count?, spacing?, start?, end? }` samples a path into `x,y,z,rx,ry,rz,t,s` for `$each`. |

The 15 built-in functions are `abs, atan2, ceil, clamp, cos, floor, lerp, max, min, pow, round, sin, smoothstep, sqrt, tan`. Two built-in templates handle evenly spaced boxes and tangent-oriented parts. `splitRun(axis,len,unit,seam,fit,w,h,d,x,y,z,mat)` and `alongPath(path,count,spacing,start,end,child)` show the named `args` keys. Use path `kind` values `polyline / catmull / bezier` with `points`, `arc` with `radius,start,end`, or `catenary` with `span,sag`. Optional settings include `tol, up`.

### Nodes and references

See `NODE_FIELDS / walkInner` in the [kernel](../src/vendor/recipe-kernel.cjs) for validation and `walkNode` in the [builder](../src/vendor/recipe-build.cjs) for construction. The browser has corresponding [kernel](../src/vendor/recipe-kernel.browser.js), [evaluator](../src/vendor/expr-eval.browser.js) and [builder](../src/vendor/recipe-build.browser.js) modules. Its [scope](../src/vendor/browser-scope.js) includes Three.js and the browser image APIs used for image textures.

| `type` | Fields and current outcome |
| --- | --- |
| `macro` | See inventory. Expansion follows `child / children` up to depth 4 and 64 expansions. Do not rely on expansion inside `split.parts`. |
| `transform / merge` | `transform: { position?, rotation?, scale? }, child` transforms a subtree with optional material override and positive node scale. `merge` combines 1–128 nodes in `children`. |
| `array / scatter` | Both use `child` and accept `material` but retain the child token when built. Arrays use `count, step?` or `rows, columns, spacing?` with `[x,z]` spacing. All three components of a linear array's `step` affect placement. Grid arrays remain at Y=0. Scatter uses `count, area?: [x,z], seed?, rotation?: boolean, scale?: [min,max]`. |
| `split` | `axis, length, parts: [{ size, child, fit? }]`. Override the child token with `material`. Use meters, `'1fr'` or `'~1.2'`. Do not mix fractions with repeats. Maximum length 500, 32 parts, 256 cells. |
| `noise` | `child, amplitude?, frequency?, octaves?, seed?` displaces vertices. The builder retains the child token even when `material` is given. |
| `extrudeLinear / extrudeRotate / lathe` | `profile` contains 2–64 2D points. Linear extrusion takes `depth, steps, bevel`. Rotation also accepts `points` with `segments, phiStart, phiLength`. Fields include `material, transform, edge, edgeSize, edgeDensity, edgeSeed`. These operations reject rounded profiles for edges. |
| `effect / particle / anim` | Wrap `child` and use a matching field with `{ id, params? }`. Without the effects library, `effect` keeps the default material and reports `effect-lib-unavailable`. Particles and animation only add mesh metadata for the host to consume. |
| `light / primitive` | Wrap `child` with `light: { color?, intensity?, range? }` or `primitive: { kind, id, params? }`. Inspect `meshes[].nodes`. The graph does not create point lights or execute behaviors from these records. Use the registered ID directly as `type` for a geometry primitive. |
| `union, subtract, intersect, csg.union, csg.subtract, csg.intersect, sdf, lsystem, terrain, tree, simplify, decimate` | Reserved names. Validation can record `stats.unavailable`. The default builder lacks these geometry operations. `registerOperator` only expands templates. |

Leaves, transforms, merges, arrays, scatter, split, light and behavior wrappers that allow `role` accept `floor / wall / roof`. Node `group` enables statistics. `attrs` can carry `age` (0–300 years) and `char, damp, dust, fire, moss, soak, wear, weather, wet` (0–1) into metadata. Public material fields exclude `attrMix`. Edge profiles `sharp, chamfer, round, chipped` depend on the geometry implementation.

[Reserved fields](../src/vendor/recipe-kernel.cjs#L2316) share `type, material, transform, parameters`. Boolean operations accept `children` and reduction accepts `child, ratio, triangles, error`. Fields for `terrain` are `generator, seed, resolution, size, minHeight, maxHeight, frequency, steps, turbulent`, for `lsystem` they are `axiom, rules, iterations, angle, length, radius, seed`, for `tree` just `seed`, and for `sdf` they are `children, child, profile, depth, axiom, rules, iterations, generator, seed`. These lists describe validation only.

<a id="leaves"></a>

### The 28 preinstalled leaves and their parameter keys

`engine.list('primitive')` returns type names. Supply these keys under `parameters` and add `material, transform, role` as needed. This table follows `primitiveIds / primitiveOf`. In Node, both entries produced meshes for 27 types with `materials: { wood: {} }`, default parameters and maximum budgets. `RoundedBoxGeometry` uses an internal rounded-box implementation. `mesh` requires an asset. Inspect the output shape too. Without a convex hull library `PolyhedronGeometry` falls back to a box, and `TextGeometry` uses built-in bitmap glyphs.

| `type` | `parameters` |
| --- | --- |
| `BoxGeometry` | `width, height, depth, widthSegments, heightSegments, depthSegments, edge, edgeSize, edgeDensity, edgeSeed, edgeMask` |
| `CapsuleGeometry` | `radius, length, capSegments, radialSegments` |
| `CircleGeometry` | `radius, segments, thetaStart, thetaLength` |
| `ConeGeometry` | `radius, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength` |
| `CylinderGeometry` | `radiusTop, radiusBottom, height, radialSegments, heightSegments, openEnded, thetaStart, thetaLength` |
| `DodecahedronGeometry` | `radius, detail` |
| `HelixGeometry` | `radius, tube, pitch, turns, radialSegments, tubularSegments` |
| `IcosahedronGeometry` | `radius, detail` |
| `LatheGeometry` | `points, segments, phiStart, phiLength, edge, edgeSize, edgeDensity, edgeSeed, edgeMask` |
| `LoftGeometry` | `path, sections, caps, twist, edge, edgeSize, edgeMask, edgeDensity, edgeSeed` |
| `MirrorGeometry` | `half, depth` |
| `OctahedronGeometry` | `radius, detail` |
| `PlaneGeometry` | `width, height, widthSegments, heightSegments` |
| `PolyhedronGeometry` | `points` |
| `RingGeometry` | `innerRadius, outerRadius, thetaSegments, phiSegments, thetaStart, thetaLength` |
| `RockGeometry` | `width, height, depth, angular, weather, bump, detail, seed` |
| `RoundedBoxGeometry` | `width, height, depth, segments, radius` |
| `ShapeExtrudeGeometry` | `outer, holes, depth, edge, edgeSize, edgeDensity, edgeSeed` |
| `ShellGeometry` | `width, height, depth, thickness` |
| `SphereGeometry` | `radius, widthSegments, heightSegments, phiStart, phiLength, thetaStart, thetaLength` |
| `SubdivisionGeometry` | `size, levels` |
| `SweepGeometry` | `path, profile, holes, caps, scaleStart, scaleEnd, twist, edge, edgeSize, edgeMask, edgeDensity, edgeSeed` |
| `TetrahedronGeometry` | `radius, detail` |
| `TextGeometry` | `text, size, depth` |
| `TorusGeometry` | `radius, tube, radialSegments, tubularSegments, arc` |
| `TorusKnotGeometry` | `radius, tube, tubularSegments, radialSegments, p, q` |
| `TwistBoxGeometry` | `width, height, depth, twist, taper, segments` |
| `mesh` | `hash, lod` |

`mesh.parameters.hash` uses 16–128 hexadecimal digits. Supply synchronous `assets(hash)` or an adapter with `resolve / pick` returning `{ kind: 'model', bytes }` (GLB 2.0 bytes without Draco compression) or `{ ok: true, entry }`. A first pass without the adapter can warn after checking only the hash. Building still requires real assets. Only `lod: 0` is supported. Higher levels lack derived bytes. `createSceneGraph` forwards `options.assets`. Authoring builds its internal graph without an asset adapter.

<a id="box-edges"></a>

**Rounded edges.** Add `edge: 'round'` and `edgeSize` to an existing `BoxGeometry` for two segments and a radius capped at 45% of the shortest side. To set the radius and segment count yourself, use `RoundedBoxGeometry`. Its radius cannot exceed half the shortest side. Both forms generate rounded geometry with the built-in implementation. From the repository root, pipe this code to `node --input-type=module`.

```js
import { createEngine } from './src/index.js';

const engine = createEngine();
for (const root of [
  { type: 'BoxGeometry', parameters: { edge: 'round', edgeSize: 0.02 } },
  { type: 'RoundedBoxGeometry', parameters: { radius: 0.02, segments: 3 } },
]) {
  const result = engine.buildRecipe({
    format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
    seed: 0, budget: { nodes: 1, depth: 1, triangles: 600 }, materials: { wood: {} }, root,
  });
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  console.log(root.type, result.validation.stats.triangles, result.warnings);
}
```

**Legacy recipes.** Without the optional external `RoundedBoxGeometry` constructor, the built-in `edge: 'chamfer'` on a v1 `BoxGeometry` preserves the original straight edges. After a successful `const result = engine.buildRecipe(recipe)`, both `result.warnings` and `result.validation.warnings` include `legacy-box-chamfer`. Use its `path` to locate the node. `validateScene()` omits these warnings. The bottom boxes of both G15 column bases in [B003](../examples/b003/README.md) keep their straight edges. `buildB003()` returns only `{ root }` and drops the warnings.

**Precision limits.** Tiny radii, extreme aspect ratios or closely spaced tangent points can leave details too small for Float32 coordinates to resolve. Even on a closed mesh, the [topology check](../src/vendor/recipe-kernel.cjs#L782) rounds coordinates to a grid spaced at one millionth of the bounding box diagonal. This can weld distinct vertices together and flag degenerate faces or non-manifold edges. The grid spacing gives no safe minimum radius. Check the silhouette and mesh closure using the target tool’s weld tolerance before export.

<a id="materials"></a>

## Material, base, finish and seed

The “quartet” is a **conceptual mapping**. There is no four-field schema. A solid material needs neither a base nor a finish. Seeds also affect geometry.

| Concept | [First G101 jar in the building](../examples/b003/model.js#L835) |
| --- | --- |
| Material | The [jar body](../examples/b003/model.js#L7263) selects `clay-glaze` with `material: { $param: 'material' }`. Its [local material](../examples/b003/model.js#L1198) sets `color: '#625340'` and `roughness: 0.4`. The `texture.id` is `clay.glazed`. |
| Base | `base: 'jiangnan.clay'` provides the clay surface. The texture reference supplies `sand: 0.6` and `pores: 0.5` in `params`. |
| Finish | `finish: 'wheel'` paints wheel ridges with `wheel: 0.45`. The built-in `aging` pass follows with no separate registrar. The component tree uses `seal` and `chip` to change geometry. |
| Seed | `shop-goods-jars` has `recipe.seed` 3047 and `clay-glaze` has `texture.seed` 13. Both affect generation. `size: 256` sets pixel dimensions and `repeat: 3` sets repetition. |

### From token to pixels

1. **Resolve the token.** A recipe allows 32 local material tokens. Leaves without `material` look up `wood`, which a fresh engine lacks. Local definitions stand alone or override registered fields. `label` is registration-only. Use `#rrggbb` for `color / emissive`, a boolean for `transparent` and 0–1 for `roughness / metalness / opacity / emissiveIntensity`. `opacity < 1` also enables transparency. Kernel validation accepts local `emissiveIntensity` up to 8, but material resolution rejects values above 1.
2. **Bind explicitly.** `textureDefOf` merges the registered material and local overrides before reading `texture`. Both can refer to a procedural texture as `{ id }` or an image asset as `{ asset }`, choosing exactly one source. A missing generator in a local reference fails recipe validation. Missing dependencies on a registered description are reported during construction. `textures: false` in `buildRecipe` skips application but still validates local references. `createSceneGraph` does not forward this switch and rejects synchronous texture fallbacks.
3. **Define the generator.** Texture `version` belongs to registration, default 1, range 1–9999. `worker` and `sourceExtra` have internal uses. The synchronous API offers no background execution guarantee. Generator, base and finish `params` are rule maps with up to 20 entries after merging. Use alphanumeric names starting lowercase, at most 32 characters. Give each rule `type, def`. Add `min, max` for `number / int` or `values` (1–16 choices) for `enum`. Other types are `boolean / color`. Reference `params` carry actual values only.
4. **Ordinary texture.** `generate(ctx)` reads `size, color, params, seed, layoutSeed, channels`. Helpers include `rand, noise, fbm, voronoi, mix, rgb`. Write pixels via `set / shade / setHeight / setRough / writeRow / writeTransRow`. `plaster.wall` writes shading, height and roughness.
5. **Layered texture.** Register the base and optional finish first. A restricted finish’s `families` must include the base’s `family`. Layer parameter names must be disjoint. `defaults` can override known keys only. Processing follows `base.paint → coarse / swirl → finish.paint → agingPaint → writeRow`. `layers.finish: false` skips the finish. `layers.aging: false` disables aging intensity while retaining final output. Built-in `age, chips, streaks, grime, damp, moss` use 0–1. `age` is independent of `attrs.age` in years. Other controls are `coarse, swirl` (0–1) and `fade` (0–2). `S` is kernel working state defined in `texSurface` without its own stable public type.

### References, channels and budgets

- Generated maps take `id` with optional `params, seed, size`. Side lengths are 32, 64, 128, 256 (default) and 512. `normal / rough / ao / trans` accept booleans or strengths from 0 to 4. `bump` supplies the input when `normal` is absent. Color, normals, roughness and occlusion bind to `map / normalMap / roughnessMap / aoMap`. `transMap` maps to custom `jzTransMap`, which does not establish standard material transmission. Limit a recipe to eight texture references and 1,572,864 generated pixels counted by deduplicated channel sheets times squared side length.
- `repeat` takes a scalar or pair (0.01–64). `rotate` uses degrees. `align` accepts only `long`. `vary` takes `offset, rotate, tint, seed`. `detile` passes shape checks but the material module lacks its shader. `bundled` is rejected.
- Asset images and generated maps are mutually exclusive. Images use a 16–128 digit hash in `texture.asset`, with optional `tint, normalAsset, roughAsset, aoAsset`. The browser entry passes native `Image / document` to the builder. It binds an image after browser decoding. Check `material.userData.jzTexture.state` and redraw after it becomes ready. Node cannot decode image assets and reports `texture-no-dom`. Missing assets, wrong kinds or unreadable content appear in `textureErrors`, and `createSceneGraph` fails with an object path. An image can still fail during asynchronous decoding, which changes the state to `failed`.

### Reproducibility

The recipe seed is an integer from 0 to 2147483647. For `scatter / noise`, `nodeSeed` XORs the path hash, recipe seed and node seed. Reordering nodes can change results. `RockGeometry.parameters.seed`, chipped `edgeSeed`, the seed in `$hash` and `vary.seed` have separate paths. Regular arrays use spacing.

`generateTexture` XORs recipe and reference seeds with a hash of texture ID, version and normalized parameters excluding `fade`. The hash in `layoutSeed` uses only ID and version. Reproduction depends on stable inputs, implementations, assets, execution order and deterministic functions. The host must track dependency versions. A seed cannot constrain arbitrary JS or guarantee identical screenshots across devices.

### Runtime and declaration differences

Declarations omit `materialFor`, the value operator alias `evaluate` and some build reports. `list('expressionFunction')` returns objects. Template registration can return `name` on success or just `why` on failure alongside its status. Inspect `ok`, `error / errors / why` and warnings. The runtime now preserves the builder's complete `errors` and paths. Direct `buildRecipe` calls also need a check of `textureErrors`.

**Check objects after loading.** A missing `mesh` asset or geometry build failure retains the object ID and recipe path. `createSceneGraph` cannot return success after dropping an input from a nonempty scene. Check `graph.objects.size === spec.objects.length`, test `graph.objects.has(item.id)` for each input and inspect vertices, texture state and the visible frame.

<a id="browser"></a>

## Trace the building to its components and surfaces

1. The [page](../examples/b003/index.html) loads [viewer.js](../examples/b003/viewer.js#L78). `show(false) → buildB003 → prepare` registers once on the shared browser engine under `b003-example`. The port reads box construction and parameter substitution from internal `scope.DataEngineRecipeKernel`. Keep matching source versions together. A normal host can pass an unexpanded `root` and `parameters` to `buildRecipe`.
2. The [assembly](../examples/b003/model.js#L103) uses 126 calls across 34 component types in 45 groups. [buildGroup](../examples/b003/model.js#L46) reads `seed, budget, tokens, items` per group. `place` applies defaults, `item.args` and variant overrides in order, substitutes `parts[id].ops`, adds a 2 mm bevel to boxes without an explicit edge and applies rotation, translation and attributes. Each group gets a separate `merge` recipe, so the building can exceed a single recipe’s budget.
3. The [G04 base](../examples/b003/model.js#L1935) branches with `$pick`, groups children with `$chunk` and iterates a `$range` with `$each`. [G49](../examples/b003/model.js#L2499) uses `$fold` to advance a `cursor` over `openings` and `$when` to emit wall sections. G38 in `shopfront` and `front-2f` calls `splitRun` via `$op`, mapping `w, boardW, gap` to `len, unit, seam`. G101 uses `$expr` for the lathe profile and `$param` for segment count. The trees also contain `array, transform, extrudeLinear, BoxGeometry, DodecahedronGeometry, ShapeExtrudeGeometry, TorusGeometry, CylinderGeometry, LatheGeometry`. Branches can remain inactive. The base selects `ashlar` by default. The `rammed` branch mentions `atan`, which is unavailable by default. No component uses `$hash / $pathFrames`.
4. After `buildRecipe → validate → build → walkNode → leafGeometry`, inspect `textureErrors`. Each `Mesh` takes its material token as its name and each `Group` takes its assembly key. Following `mesh.name → palette[token].texture.id` on mapped building meshes finds all three ordinary textures `plaster.wall, stone.wall, tile` and eight layered ones `stone.dressed, fir.planed, tile.roof, porcelain.ware, clay.glazed, brick.grey, plaster.lime, iron.forged`. `tile-blue` uses `tile` and `tile-b003` uses `tile.roof`. Identify the surface before comparing [tiles](b003/tiles.jpg), [posts and counter](b003/shop-floor.jpg), [stairs](b003/stairs.jpg) and [floorboards](b003/planks.jpg).
5. Switch from the full shop to the material close-up. On first use `show(true)` builds and caches a variant changing only G02 to `style: 'straight', cols: 5`. Only `sash, sash-e, sash-3` change geometry. Compare at a fixed camera, restore and save a PNG. [capture](../examples/b003/viewer.js#L113) uses `renderer.render` and `canvas.toDataURL`. The viewer manages its own Three.js scene. It does not use `createSceneGraph / createScene / createObserver / createAuthoring` or save editable scenes.
6. [buildB003Part](../examples/b003/model.js#L83) exposes selected parameters of G02, G52, G58, G101 and G105, reusing the first assembly inputs without placement. Run this Node ES module from the repository root to build the shop and two options up to the mesh stage.

```js
import * as THREE from 'three';
import { buildB003, buildB003Part } from './examples/b003/model.js';

const shop = await buildB003(THREE);
const bracket = await buildB003Part(THREE, 'G52', { arms: 1 });
const scale = await buildB003Part(THREE, 'G105', { rodL: 0.72 });
const mapped = new Set();
shop.root.traverse(m => { if (m.isMesh && m.material.map) mapped.add(m.name); });
console.log(shop.root.children.length, bracket.args.arms, scale.args.rodL, [...mapped]);
```

Expect `45 1 0.72` followed by tokens including `clay-glaze` and `plaster-wall`. Inspect a group with `shop.root.getObjectByName('shop-goods-jars')`. Object picking needs a separate mapping from IDs to recipes. A merged mesh’s material name cannot identify its source component.

<a id="api"></a>

## Check editing and reloading with personal registrations

From the repository root, pipe this code to `node --input-type=module`. It registers a custom geometry primitive, material, value operator, expression function, macro and template operator, builds two instances, edits one, saves, then registers the dependencies in a fresh engine and rebuilds the loaded scene.

```js
import assert from 'node:assert/strict';
import { createEngine, createSceneGraph, createAuthoring, serializeScene, deserializeScene } from './src/index.js';

function install(e) {
  const owner = 'api-check';
  assert.ok(e.registerMaterial({ id: 'rod', color: '#625340' }, owner).ok);
  assert.ok(e.registerPrimitive({
    id: 'ApiRodGeometry',
    params: { width: { kind: 'number', def: 0.35, min: 0.35, max: 0.8 } },
    triangles: () => 12,
    build: ({ THREE, p }) => new THREE.BoxGeometry(p.width, 0.018, 0.014),
  }, owner).ok);
  assert.ok(e.registerValueOperator({ id: 'mm', run: ({ spec }) => spec.lengthMM }, owner).ok);
  assert.ok(e.registerExpressionFunction({ name: 'metres', params: ['x'], expr: 'x/1000' }, owner).ok);
  assert.ok(e.registerMacro({ id: 'shaft', params: { w: { type: 'number', min: 0.35, max: 0.8 } },
    root: { type: 'ApiRodGeometry', material: 'rod', parameters: { width: { $param: 'w' } } } }, owner).ok);
  assert.ok(e.registerOperator({ name: 'rodPart', params: ['len'],
    template: { type: 'macro', macro: 'shaft', params: { w: { $param: 'len' } } } }, owner).ok);
}
const e = createEngine();
install(e);
const recipe = {
  format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0',
  seed: 0, budget: { nodes: 10, depth: 4, triangles: 100 },
  root: { $op: { name: 'rodPart', args: { len: { $expr: 'metres(mm)' } } } },
};
const item = { id: 'rod', recipe, parameters: { lengthMM: 560 }, valueOperators: ['mm'] };
const side = { ...structuredClone(item), id: 'rod-side', parameters: { lengthMM: 430 }, position: [0, 0.2, 0] };
const session = createAuthoring(e, { format: 'data-engine-scene', version: 1, objects: [item, side] });
const draft = session.preview({ revision: session.context().revision,
  ops: [{ op: 'update', id: item.id, patch: { parameters: { lengthMM: 720 } } }] });
assert.ok(draft.ok && session.accept({ revision: draft.revision }).ok);
const saved = serializeScene(session.snapshot());
const restored = deserializeScene(saved);
assert.ok(restored.ok);
const fresh = createEngine();
assert.equal(fresh.validateScene(restored.scene).ok, false);
install(fresh);
assert.ok(fresh.validateScene(restored.scene).ok);
const graph = createSceneGraph(fresh, restored.scene);
assert.ok(graph.ok, JSON.stringify(graph.errors));
assert.equal(graph.objects.size, 2);
for (const [id, width] of [['rod', 0.72], ['rod-side', 0.43]]) {
  const mesh = graph.objects.get(id).children[0];
  mesh.geometry.computeBoundingBox();
  assert.ok(Math.abs(mesh.geometry.boundingBox.max.x - mesh.geometry.boundingBox.min.x - width) < 1e-6);
  assert.equal(mesh.material.color.getHexString(), '625340');
}
graph.scene.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
```

In a browser host, import `data-engine/browser`, run the same registration function after each page load, then call `createScene(engine, scene, { canvas })` and `view.render()`. Image assets decode only in a real browser. The [personal model demo](../examples/browser-demo/README.md) checks WebGL rendering, picking, edits, save, reload and continued editing. The browser entry shares one engine within a module instance. Each Node `createEngine()` call creates an isolated engine.

<a id="checks"></a>

## Verification

```sh
node --test test/b003-model.test.js
node --test test/engine.test.js test/engine-public-api.test.js test/engine-browser.test.js test/texture-registration.test.js
node --test test/engine-core-closure.test.js
node --test test/discovery.test.js test/authoring.test.js test/authoring-exports.test.js test/observation.test.js test/demo-entry.test.js
RUN_TEXTURE_BROWSER_TEST=1 node --test test/texture-asset.browser.mjs
node tools/browser-demo-regression.mjs
node tools/b003-browser.mjs
```

Node checks cover assembly, registration, recipe building, saving and re-registration, discovery, editing and observation. Browser imports and HTTP success alone do not establish rendering. The optional image browser test is skipped by default, so `npm test` does not require Playwright or a browser. Run it separately with Playwright and a WebGL-capable browser using the command above. `PLAYWRIGHT_MODULE` selects the Playwright package or module URL. `B003_PLAYWRIGHT_MODULE` and `B003_BROWSER_EXECUTABLE` can set the module URL and browser path for the B003 run. `DEMO_ARTIFACT_DIR` selects the evidence directory. The image test checks real WebGL pixels, final readiness for a valid image and object-path failure for a corrupt image, plus synchronous failure for a missing image. The personal model regression checks picking, edits, save, reload and continued editing. The B003 regression checks the complete shop, materials, fixed-camera edits and restoration, rotation, zoom, portrait view and PNG download. These checks do not establish hardware performance or a human visual review.
