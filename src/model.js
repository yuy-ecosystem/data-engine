const ID = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/;
const FIELD = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
const validId = value => typeof value === 'string' && ID.test(value);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const failure = (code, path, message) => ({ ok: false, error: { code, path, message } });

// 只接收可无损往返的 JSON 数据。拒绝访问器、循环引用和会被 JSON 静默丢弃的字段。
function checkData(value, path = '$', parents = new Set()) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string' ||
      (Number.isFinite(value) && !Object.is(value, -0))) return;
  const invalid = () => failure('model-data', path, '模型需要可无损保存的 JSON 数据。');
  if (typeof value !== 'object' || parents.has(value) || parents.size >= 128) return invalid();
  const array = Array.isArray(value);
  const proto = Object.getPrototypeOf(value);
  if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) return invalid();
  const keys = Reflect.ownKeys(value);
  if (array && keys.length !== value.length + 1) return invalid();
  parents.add(value);
  for (const key of keys) {
    if (array && key === 'length') continue;
    if (typeof key !== 'string' || (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length))) return invalid();
    const desc = Object.getOwnPropertyDescriptor(value, key);
    if (!desc.enumerable || !Object.hasOwn(desc, 'value')) return invalid();
    const error = checkData(desc.value, array ? `${path}[${key}]` : `${path}.${key}`, parents);
    if (error) return error;
  }
  parents.delete(value);
}

export function createModelRuntime({ expressions, rngFor, checkDependencies, registration, runValueOperators }) {
  function formula(expr, values, path, checkOnly = false) {
    if (typeof expr !== 'string' || !expr.trim() || expr.length > 4096 || !record(values)) {
      return failure('expression-input', path, '请输入 1 至 4096 字符的表达式和变量表。');
    }
    try {
      const result = checkOnly ? expressions.check(expr, values) : expressions.evaluate(expr, values);
      if (!result.ok) return failure(result.code || 'expression-invalid', path, result.why);
      if (checkOnly) return { ok: true };
      if (!Number.isFinite(result.v)) return failure('expression-output', path, '表达式结果必须是有限数值。');
      return { ok: true, value: result.v === 0 ? 0 : result.v };
    } catch (error) {
      return failure('expression-invalid', path, error.message || String(error));
    }
  }

  function prepare(model) {
    const invalid = checkData(model);
    if (invalid) return invalid;
    if (!record(model) || model.format !== 'data-engine-model' || model.version !== 1 ||
        !Array.isArray(model.objects) || !Array.isArray(model.relations) || !Array.isArray(model.rules)) {
      return failure('model-format', '$', '需要第 1 版模型及对象、关系、规则数组。');
    }
    if (!Number.isSafeInteger(model.seed)) return failure('model-seed', 'seed', '种子必须是安全整数。');
    if (!Number.isSafeInteger(model.revision) || model.revision < 0) return failure('model-revision', 'revision', '修订号必须是非负安全整数。');
    if (model.domain !== undefined && (!record(model.domain) || !validId(model.domain.id) ||
        !Number.isSafeInteger(model.domain.version) || model.domain.version < 1)) {
      return failure('model-domain', 'domain', '领域需要标识和正整数版本。');
    }
    const check = checkDependencies(model.dependencies);
    if (!check.ok) return check;
    const steps = model.valueOperators === undefined ? [] : model.valueOperators;
    if (!Array.isArray(steps)) return failure('model-operators', 'valueOperators', '模型值算子需要使用数组。');
    const bindings = new Set();
    for (const [index, id] of steps.entries()) {
      const path = `valueOperators[${index}]`;
      if (!validId(id) || id.includes('-') || bindings.has(id)) return failure('model-operator-id', path, '值算子标识必须可用作变量，且不能重复。');
      if (!registration('valueOperator', id)) return failure('value-operator-missing', path, `值算子 ${id} 尚未登记。`);
      bindings.add(id);
    }
    const objects = new Map();
    const relations = new Map();
    const rules = new Set();
    const writes = new Set();
    const plan = [];
    for (const [i, item] of model.objects.entries()) {
      if (!record(item) || !validId(item.id) || objects.has(item.id)) return failure('model-object', `objects[${i}].id`, '对象标识无效或重复。');
      if (!record(item.state)) return failure('model-state', `objects[${i}].state`, '对象需要状态表。');
      objects.set(item.id, i);
    }
    for (const [i, link] of model.relations.entries()) {
      const path = `relations[${i}]`;
      if (!record(link) || !validId(link.id) || relations.has(link.id)) return failure('model-relation', path + '.id', '关系标识无效或重复。');
      for (const end of ['from', 'to']) {
        if (!objects.has(link[end])) return failure('model-endpoint', path + '.' + end, '关系端点没有对应对象。');
      }
      if (link.state !== undefined && !record(link.state)) return failure('model-state', path + '.state', '关系状态需要使用对象。');
      relations.set(link.id, link);
    }
    for (const [i, rule] of model.rules.entries()) {
      const path = `rules[${i}]`;
      if (!record(rule) || !validId(rule.id) || rules.has(rule.id)) return failure('model-rule', path + '.id', '规则标识无效或重复。');
      rules.add(rule.id);
      const link = relations.get(rule.relation);
      if (rule.relation !== undefined ? !link || rule.target !== undefined : !objects.has(rule.target)) {
        return failure('model-target', path, '规则应指定一个有效关系或一个目标对象。');
      }
      const index = objects.get(link ? link.to : rule.target);
      const target = model.objects[index].state;
      if (typeof rule.field !== 'string' || !FIELD.test(rule.field) || !Object.hasOwn(target, rule.field) ||
          !Number.isFinite(target[rule.field])) return failure('model-field', path + '.field', '写入目标应为已有数值字段。');
      const key = index + ':' + rule.field;
      if (writes.has(key)) return failure('model-conflict', path + '.field', '每个状态字段每步只允许一条规则写入。');
      writes.add(key);
      // 每条规则的随机数只依赖种子、修订号和规则标识，重排不改变结果。
      const values = Object.create(null);
      for (const id of steps) values['value.' + id] = 0;
      values.seed = model.seed;
      values.revision = model.revision;
      values.random = rngFor(`model:${model.seed}:${model.revision}:${rule.id}`)();
      const source = link ? model.objects[objects.get(link.from)].state : target;
      for (const [prefix, state] of [['from', source], ['to', target], ['edge', link?.state || {}]]) {
        for (const [name, value] of Object.entries(state)) {
          if (FIELD.test(name) && Number.isFinite(value)) values[prefix + '.' + name] = value;
        }
      }
      for (const name of rule.when === undefined ? ['expr'] : ['when', 'expr']) {
        const checked = formula(rule[name], values, path + '.' + name, true);
        if (!checked.ok) return checked;
      }
      plan.push({ index, rule, values, path });
    }
    return { ok: true, plan, steps };
  }

  function validateModel(model) {
    const result = prepare(model);
    return result.ok ? { ok: true } : result;
  }

  function stepModel(model) {
    const prepared = prepare(model);
    if (!prepared.ok) return prepared;
    if (model.revision === Number.MAX_SAFE_INTEGER) return failure('model-revision', 'revision', '修订号已达到安全整数上限。');
    // 先读同一份快照，再提交整步。JSON 复制展开共享引用，与存盘再读的行为一致。
    const next = JSON.parse(JSON.stringify(model));
    const computed = prepared.steps.length ? runValueOperators(prepared.steps, next) : { ok: true, values: {} };
    if (!computed.ok) return computed;
    for (const [i, id] of prepared.steps.entries()) {
      if (!Number.isFinite(computed.values[id])) return failure('value-operator-output', `valueOperators[${i}]`, `值算子 ${id} 必须产生有限数值。`);
    }
    for (const { index, rule, values, path } of prepared.plan) {
      for (const id of prepared.steps) values['value.' + id] = computed.values[id];
      if (rule.when !== undefined) {
        const condition = formula(rule.when, values, path + '.when');
        if (!condition.ok) return condition;
        if (condition.value === 0) continue;
      }
      const result = formula(rule.expr, values, path + '.expr');
      if (!result.ok) return result;
      next.objects[index].state[rule.field] = result.value;
    }
    next.revision++;
    return { ok: true, model: next };
  }

  function consumeModel(model, consumer) {
    const check = validateModel(model);
    if (!check.ok) return check;
    if (!model.domain || consumer?.id !== model.domain.id || consumer.version !== model.domain.version ||
        typeof consumer.consume !== 'function') return failure('model-consumer', 'domain', '缺少匹配领域标识和版本的消费者。');
    try {
      return { ok: true, output: consumer.consume(JSON.parse(JSON.stringify(model))) };
    } catch (error) {
      return failure('model-consumer-failed', 'domain', error?.message || String(error));
    }
  }

  function serializeModel(model) {
    const check = validateModel(model);
    return check.ok ? JSON.stringify(model) : check;
  }

  function deserializeModel(input) {
    try {
      const model = typeof input === 'string' ? JSON.parse(input) : input;
      const checked = validateModel(model);
      if (!checked.ok) return checked;
      return { ok: true, model: typeof input === 'string' ? model : JSON.parse(JSON.stringify(model)) };
    } catch (error) {
      return failure('model-parse', '$', error.message || String(error));
    }
  }

  return {
    evaluateExpression: (expr, values = {}) => formula(expr, values, 'expr'),
    validateModel, stepModel, consumeModel, serializeModel, deserializeModel,
  };
}
