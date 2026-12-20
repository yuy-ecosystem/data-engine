import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeEntry from 'data-engine';
import * as browserEntry from 'data-engine/browser';

const model = (overrides = {}) => ({
  format: 'data-engine-model', version: 1, seed: 821, revision: 0,
  domain: { id: 'stock-flow', version: 1 },
  objects: [
    { id: 'source', state: { amount: 4, labels: ['甲'] } },
    { id: 'target', state: { amount: 1, noise: 0 } },
  ],
  relations: [{ id: 'flows-to', from: 'source', to: 'target', state: { share: 0.5 } }],
  rules: [
    { id: 'out', target: 'source', field: 'amount', expr: 'to.amount/2' },
    { id: 'in', relation: 'flows-to', field: 'amount', when: 'from.amount > 0', expr: 'to.amount+from.amount*edge.share' },
    { id: 'jitter', target: 'target', field: 'noise', expr: 'random' },
  ],
  ...overrides,
});

for (const [label, entry] of [['Node', nodeEntry], ['浏览器模块', browserEntry]]) {
  test(label + ' 同一快照读写，规则重排、存盘续算与变更种子', () => {
    const engine = entry.createEngine();
    const input = model();
    const before = structuredClone(input);
    const first = engine.stepModel(input);
    assert.equal(first.ok, true, JSON.stringify(first));
    assert.deepEqual(input, before);
    assert.equal(first.model.revision, 1);
    const [source, target] = first.model.objects;
    assert.equal(source.state.amount, 2);
    assert.equal(target.state.amount, 3);
    assert.ok(target.state.noise >= 0 && target.state.noise < 1);
    assert.deepEqual(engine.stepModel(input), first);
    assert.deepEqual(engine.stepModel(model({ rules: model().rules.reverse() })).model.objects, first.model.objects);
    assert.notEqual(engine.stepModel(model({ seed: 822 })).model.objects[1].state.noise, target.state.noise);
    const saved = engine.serializeModel(first.model);
    assert.equal(typeof saved, 'string');
    const restored = engine.deserializeModel(saved);
    assert.deepEqual(restored, first);
    const next = engine.stepModel(restored.model);
    assert.deepEqual(next, engine.stepModel(first.model));
    assert.notEqual(next.model.objects[1].state.noise, target.state.noise);
    restored.model.objects[0].state.labels.push('乙');
    assert.deepEqual(source.state.labels, ['甲']);
  });

  test(label + ' 公式检查不调用扩展，条件关闭时不求值，运行失败不提交半步', () => {
    const engine = entry.createEngine();
    let calls = 0;
    assert.equal(engine.registerExpressionFunction({ name: 'model.increment', fn: x => { calls++; return x + 1; }, arity: 1 }, 'model-test').ok, true);
    const rule = { id: 'increase', target: 'target', field: 'amount', expr: 'model.increment(to.amount)' };
    const input = model({ rules: [rule] });
    assert.equal(engine.validateModel(input).ok, true);
    assert.equal(typeof engine.serializeModel(input), 'string');
    assert.equal(calls, 0);
    assert.equal(engine.stepModel(input).model.objects[1].state.amount, 2);
    assert.equal(calls, 1);
    assert.equal(engine.evaluateExpression('model.increment(2)').value, 3);
    assert.equal(calls, 2);
    rule.when = '0';
    assert.equal(engine.stepModel(input).model.objects[1].state.amount, 1);
    assert.equal(calls, 2);
    rule.expr = 'model.increment()';
    assert.equal(engine.validateModel(input).error.path, 'rules[0].expr');
    rule.expr = '1/0';
    assert.equal(engine.stepModel(input).ok, true);
    rule.when = '1';
    input.rules.unshift(model().rules[0]);
    const before = structuredClone(input);
    assert.equal(engine.stepModel(input).error.path, 'rules[1].expr');
    assert.deepEqual(input, before);
    assert.equal(engine.evaluateExpression('pow(10,999)').ok, false);
    assert.equal(engine.evaluateExpression('missing').error.code, 'unbound-name');
    assert.equal(engine.unregister('expressionFunction', 'model.increment', 'model-test').ok, true);
  });

  test(label + ' 拒绝悬空关系、写入冲突、无损往返失败和非法版本', () => {
    const engine = entry.createEngine();
    const cyclic = model();
    cyclic.loop = cyclic;
    const accessor = {};
    Object.defineProperty(accessor, 'format', { enumerable: true, get() { throw new Error('不应执行'); } });
    for (const bad of [cyclic, accessor, model({ more: new Date() }), model({ more: [undefined] }),
      model({ more: Array(4) }), model({ more: NaN }), model({ more: () => 1 })]) {
      assert.equal(engine.serializeModel(bad).error.code, 'model-data');
      assert.equal(engine.deserializeModel(bad).error.code, 'model-data');
    }
    assert.equal(engine.deserializeModel('{bad').error.code, 'model-parse');
    assert.equal(engine.deserializeModel(model({ version: 2 })).error.code, 'model-format');
    assert.equal(engine.deserializeModel(model({ revision: -1 })).error.code, 'model-revision');
    assert.equal(engine.stepModel(model({ revision: Number.MAX_SAFE_INTEGER })).error.code, 'model-revision');
    assert.equal(engine.validateModel(model({ seed: 1.5 })).error.code, 'model-seed');
    assert.equal(engine.validateModel(model({ relations: [{ id: 'flows-to', from: 'missing', to: 'target' }] })).error.path, 'relations[0].from');
    assert.equal(engine.validateModel(model({ relations: [] })).error.code, 'model-target');
    assert.equal(engine.validateModel(model({ rules: [model().rules[1], { id: 'again', target: 'target', field: 'amount', expr: '1' }] })).error.code, 'model-conflict');
    assert.equal(engine.validateModel(model({ dependencies: [{ kind: 'material', id: 'absent', version: 1 }] })).error.code, 'dependency-missing');
  });

  test(label + ' 模型与配方共享有序值算子，单步只运行一次并隔离输入', () => {
    const engine = entry.createEngine();
    let calls = 0;
    engine.registerValueOperator({ id: 'stock.total', version: 3, run({ spec }) {
      calls++;
      const sum = spec.objects.reduce((n, item) => n + item.state.amount, 0);
      spec.objects.length = 0;
      return sum;
    } }, 'official');
    engine.registerValueOperator({ id: 'twice', run: ({ v }) => v['stock.total'] * 2 }, 'plugin');
    const spec = model({
      valueOperators: ['stock.total', 'twice'],
      dependencies: [engine.registration('valueOperator', 'stock.total')],
      rules: [
        { id: 'a', target: 'source', field: 'amount', expr: 'value.stock.total' },
        { id: 'b', target: 'target', field: 'amount', expr: 'value.twice' },
      ],
    });
    assert.equal(engine.validateModel(spec).ok, true);
    const restored = engine.deserializeModel(engine.serializeModel(spec));
    assert.equal(restored.ok, true);
    assert.equal(calls, 0);
    const result = engine.stepModel(restored.model);
    assert.deepEqual(result.model.objects.map(item => item.state.amount), [5, 10]);
    assert.deepEqual(restored.model, spec);
    assert.equal(calls, 1);
    assert.equal(engine.stepModel({ ...spec, valueOperators: ['twice', 'stock.total'] }).error.code, 'value-operator-output');
    assert.equal(engine.validateModel({ ...spec, valueOperators: ['twice', 'twice'] }).error.code, 'model-operator-id');
    assert.equal(engine.unregister('valueOperator', 'twice', 'plugin').ok, true);
    assert.equal(engine.stepModel(spec).error.code, 'value-operator-missing');
    assert.equal(engine.unregister('valueOperator', 'stock.total', 'official').ok, true);
    assert.equal(engine.stepModel(spec).error.code, 'dependency-missing');
  });

  test(label + ' 版本化消费者只能修改副本，并对缺失或异常返回错误', () => {
    const engine = entry.createEngine();
    const input = model();
    const consumer = { ...input.domain, consume(value) { value.objects.pop(); return value.objects.length; } };
    assert.deepEqual(engine.consumeModel(input, consumer), { ok: true, output: 1 });
    assert.equal(input.objects.length, 2);
    assert.equal(engine.consumeModel(input, { ...consumer, version: 2 }).error.code, 'model-consumer');
    assert.equal(engine.consumeModel(input, { ...consumer, consume() { throw new Error('拒绝'); } }).error.code, 'model-consumer-failed');
    delete input.domain;
    assert.equal(engine.consumeModel(input, consumer).error.code, 'model-consumer');
  });
}

test('两端的表达式登记、确定性随机序列与跨引擎存档一致', () => {
  const a = nodeEntry.createEngine();
  const b = browserEntry.createEngine();
  const spec = model();
  const fn = { name: 'model.twice', params: ['x'], expr: '2*x', version: 4 };
  a.registerExpressionFunction(fn, 'plugin');
  const dep = a.registration('expressionFunction', fn.name);
  spec.dependencies = [dep];
  spec.rules[0].expr = 'model.twice(to.amount)';
  const saved = a.serializeModel(spec);
  assert.equal(b.deserializeModel(saved).error.code, 'dependency-missing');
  b.registerExpressionFunction({ ...fn, version: 3 }, 'plugin');
  assert.equal(b.deserializeModel(saved).error.code, 'dependency-version');
  b.registerExpressionFunction(fn, 'plugin');
  let left = spec;
  let right = b.deserializeModel(saved).model;
  for (let i = 0; i < 8; i++) {
    left = a.stepModel(left).model;
    right = b.stepModel(right).model;
    assert.equal(left.objects[0].state.amount, 4 * 2 ** (i + 1));
    assert.deepEqual(left, right);
  }
  b.unregister('expressionFunction', fn.name, 'plugin');
});
