// 一个库存转移规则和两个消费者。模型可独立保存，只有柱图需要 3D 配方。
export function installStockFlow(engine) {
  const owner = 'stock-example';
  const fn = { name: 'stock.move', version: 2, params: ['amount', 'rate'], expr: 'floor(amount * rate)' };
  const checked = engine.registerExpressionFunction(fn, owner);
  if (!checked.ok) throw new Error(JSON.stringify(checked));
  const domain = { id: 'stock', version: 1 };
  const model = {
    format: 'data-engine-model', version: 1, revision: 0, seed: 78,
    domain, dependencies: [engine.registration('expressionFunction', fn.name)],
    objects: [
      { id: 'reserve', state: { units: 12, rate: 0.25 } },
      { id: 'shelf', state: { units: 3 } },
    ],
    relations: [
      { id: 'supply', from: 'reserve', to: 'shelf' },
    ],
    rules: [
      { id: 'deposit', relation: 'supply', field: 'units', expr: 'to.units + stock.move(from.units, from.rate)' },
      { id: 'withdraw', target: 'reserve', field: 'units', expr: 'to.units - stock.move(to.units, to.rate)' },
    ],
  };
  const report = {
    ...domain,
    consume({ objects }) {
      return { counts: objects.map(item => item.state.units), total: objects.reduce((sum, item) => sum + item.state.units, 0) };
    },
  };
  const chart = {
    ...domain,
    consume({ objects, seed }) {
      return {
        format: 'data-engine-scene', version: 1,
        objects: objects.map(({ id, state }, i) => {
          const height = state.units / 5;
          return {
            id, position: [i * 1.3 - 0.65, height / 2, 0], parameters: { height },
            recipe: {
              format: 'qpet-recipe', recipeVersion: 1, generator: 'qpet-recipe-build@1.0.0', seed,
              budget: { nodes: 8, depth: 4, triangles: 100 },
              materials: { bar: { color: i === 0 ? '#3779ac' : '#e58540' } },
              root: { type: 'BoxGeometry', material: 'bar', parameters: { width: 1, height: { $param: 'height' }, depth: 0.6 } },
            },
          };
        }),
      };
    },
  };
  return { model, report, chart };
}
