import { createEngine, createSceneGraph, serializeScene, deserializeScene } from 'data-engine';
import { installStockFlow } from './stock-flow.js';

function requireSuccess(result) {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}

const engine = createEngine();
const { model, report } = installStockFlow(engine);
const first = requireSuccess(engine.stepModel(model)).model;
console.log('第一步', requireSuccess(engine.consumeModel(first, report)).output);
const saved = engine.serializeModel(first);
if (typeof saved !== 'string') throw new Error(saved.error.message);

// 只传递数据。换一个实例时，宿主重新登记兼容实现。
const fresh = createEngine();
const { chart } = installStockFlow(fresh);
const restored = requireSuccess(fresh.deserializeModel(saved)).model;
const next = requireSuccess(fresh.stepModel(restored)).model;
console.log('重建后第二步', requireSuccess(fresh.consumeModel(next, report)).output);
const spec = requireSuccess(fresh.consumeModel(next, chart)).output;
const scene = requireSuccess(deserializeScene(serializeScene(spec))).scene;
const graph = requireSuccess(createSceneGraph(fresh, scene));
requireSuccess(await graph.ready);
console.log('柱图对象', [...graph.objects.keys()]);
graph.scene.traverse(item => {
  item.geometry?.dispose();
  item.material?.dispose();
});
