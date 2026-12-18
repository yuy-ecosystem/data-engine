import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import * as THREE from 'three';
import { createEngineRuntime } from './runtime.js';
import { createMaterialRegistry } from './materials.js';

function createIsolatedRuntime() {
  const context = createContext({
    console,
    Buffer,
    TextEncoder,
    TextDecoder,
    setTimeout,
    clearTimeout,
    structuredClone,
    THREE,
    module: { exports: {} },
  });
  context.require = name => {
    if (name === './expr-eval.cjs') return context.DataEngineExpressionEvaluator;
    throw new Error(`Unavailable runtime module: ${name}`);
  };
  const materials = createMaterialRegistry();
  context.DataEngineMaterialRegistry = materials;
  let exports;
  for (const file of ['expr-eval.cjs', 'recipe-kernel.cjs', 'recipe-build.cjs']) {
    context.module = { exports: {} };
    context.exports = context.module.exports;
    const source = readFileSync(new URL(`./vendor/${file}`, import.meta.url), 'utf8');
    runInContext(source, context, { filename: file });
    exports = context.module.exports;
    if (file === 'expr-eval.cjs') context.DataEngineExpressionEvaluator = exports;
    if (file === 'recipe-kernel.cjs') context.DataEngineRecipeKernel = exports;
    if (file === 'recipe-build.cjs') context.DataEngineRecipeBuilder = exports;
  }
  return createEngineRuntime({
    THREE,
    kernel: context.DataEngineRecipeKernel,
    materials,
    builder: context.DataEngineRecipeBuilder,
    expressions: context.DataEngineExpressionEvaluator,
  });
}

export { THREE };
export const createEngine = createIsolatedRuntime;
export { createScene, createSceneGraph, createSceneGraphAsync } from './scene.js';
export { serializeScene, deserializeScene } from './serialization.js';
export { createAuthoring } from './authoring.js';
export { discoverAssets } from './discovery.js';
export { createObserver } from './observation.js';
