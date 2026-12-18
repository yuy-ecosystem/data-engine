import * as THREE from 'three';
import { scope } from './vendor/browser-scope.js';
import { createEngineRuntime } from './runtime.js';
import { createMaterialRegistry } from './materials.js';
import { createScene, createSceneGraph, createSceneGraphAsync } from './scene.js';
import { deserializeScene, serializeScene } from './serialization.js';

await import('./vendor/expr-eval.browser.js');
await import('./vendor/recipe-kernel.browser.js');
scope.DataEngineMaterialRegistry = createMaterialRegistry();
await import('./vendor/recipe-build.browser.js');

const kernel = scope.DataEngineRecipeKernel;
const materials = scope.DataEngineMaterialRegistry;
const builder = scope.DataEngineRecipeBuilder;
const expressions = scope.DataEngineExpressionEvaluator;
if (!kernel || !materials || !builder || !expressions) throw new Error('The recipe runtime modules did not initialize.');

export { THREE, createScene, createSceneGraph, createSceneGraphAsync, serializeScene, deserializeScene };
export { createAuthoring } from './authoring.js';
export { discoverAssets } from './discovery.js';
export { createObserver } from './observation.js';
const browserEngine = createEngineRuntime({ THREE, kernel, materials, builder, expressions });
export const createEngine = () => browserEngine;
