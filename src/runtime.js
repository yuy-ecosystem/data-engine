import { createModelRuntime } from './model.js';

const ID = /^[A-Za-z][a-zA-Z0-9._-]{0,63}$/;

// 分批构建只需预查依赖，避免预先执行全场值算子或重复生成几何。
export function sceneDependencyError(spec, check) {
  if (spec.dependencies !== undefined) {
    const result = check(spec.dependencies);
    if (!result.ok) return result.error;
  }
  for (const [index, item] of spec.objects.entries()) {
    if (item?.dependencies === undefined) continue;
    const result = check(item.dependencies);
    if (!result.ok) return { ...result.error, path: `objects[${index}].${result.error.path}` };
  }
}

export function createEngineRuntime({ THREE, kernel, materials, builder, expressions, lexicon }) {
  const valueOperators = new Map();

  // 只记成功登记的版本描述，执行仍由原有十类登记表负责。
  const registrations = new Map();
  const keyOf = (kind, id) => `${kind === 'layeredTexture' ? 'texture' : kind}:${id}`;

  function register(kind, definition, owner = 'extension') {
    const version = definition?.version === undefined ? 1 : definition.version;
    if (!Number.isSafeInteger(version) || version < 1) return failure('extension-version', kind, '登记版本应为正整数。');
    if (typeof owner !== 'string' || !owner.trim()) return failure('extension-owner', kind, '登记需要有效的归属标识。');
    let entry = definition;
    // 材质描述只接收渲染属性，版本属于登记元数据。
    if (kind === 'material' && definition && Object.hasOwn(definition, 'version')) {
      const { version: ignored, ...description } = definition;
      entry = description;
    }
    const result = registerDefinition(kind, entry, owner);
    if (result?.ok) {
      const id = result.id || result.name || entry.id || entry.name;
      registrations.set(keyOf(kind, id), { kind, id, owner, version: result.version ?? version });
    }
    return result;
  }

  function registration(kind, id) {
    const item = registrations.get(keyOf(kind, id));
    return item && item.kind === kind ? { ...item } : null;
  }

  function checkDependencies(dependencies = []) {
    if (!Array.isArray(dependencies)) return failure('dependency-list', 'dependencies', '依赖需要按数组声明。');
    for (const [index, dep] of dependencies.entries()) {
      const path = `dependencies[${index}]`;
      if (!isObject(dep) || typeof dep.kind !== 'string' || typeof dep.id !== 'string' || !ID.test(dep.id) ||
          !Number.isSafeInteger(dep.version) || dep.version < 1 ||
          (dep.owner !== undefined && (typeof dep.owner !== 'string' || !dep.owner.trim()))) {
        return failure('dependency-invalid', path, '依赖需要类别、标识和正整数版本。');
      }
      const actual = registration(dep.kind, dep.id);
      if (!actual) return failure('dependency-missing', path, `缺少登记 ${dep.kind}/${dep.id}。`);
      if (dep.owner !== undefined && dep.owner !== actual.owner) return failure('dependency-owner', path, `${dep.id} 的登记归属不匹配。`);
      if (actual.version !== dep.version) return failure('dependency-version', path, `${dep.id} 需要版本 ${dep.version}，当前为 ${actual.version}。`);
    }
    return { ok: true };
  }

  function registerDefinition(kind, definition, owner) {
    const id = definition && String(definition.id || definition.name || '');
    if (!definition || !ID.test(id)) {
      return failure('extension-id', kind, '登记标识需要以英文字母开头，最多 64 个字符。');
    }
    if (kind === 'primitive') return normalizeResult(kernel.registerPrimitive(definition, owner));
    if (kind === 'operator') return normalizeResult(kernel.registerOperator(definition, owner));
    if (kind === 'macro') return normalizeResult(kernel.registerMacro(definition, owner));
    if (kind === 'materialBase') return normalizeResult(kernel.registerMaterialBase(definition, owner));
    if (kind === 'materialFinish') return normalizeResult(kernel.registerMaterialFinish(definition, owner));
    if (kind === 'texture' || kind === 'layeredTexture') return registerTexture(kind, definition, owner);
    if (kind === 'expressionFunction') return normalizeResult(expressions.registerFunction(definition, owner));
    if (kind === 'material') {
      try {
        const result = materials.register(definition, owner);
        return normalizeResult(result);
      } catch (error) {
        return failure(error.code || 'material-registration', kind, error.message || String(error));
      }
    }
    if (kind === 'valueOperator') {
      const run = definition.run || definition.evaluate;
      if (typeof run !== 'function') return failure('value-operator-function', kind, 'Value operators require a run(state) function.');
      const existing = valueOperators.get(id);
      if (existing && existing.owner !== owner) return failure('extension-conflict', kind, `Extension ${id} belongs to ${existing.owner}.`);
      valueOperators.set(id, { ...definition, id, run, owner });
      return { ok: true, id, owner };
    }
    return failure('extension-kind', kind, `Unknown extension kind: ${kind}.`);
  }

  function registerTexture(kind, definition, owner) {
    try {
      const result = kind === 'texture' ? kernel.registerTexture(definition, owner) : kernel.registerLayeredTexture(definition, owner);
      return normalizeResult(result && typeof result === 'object' ? { ok: result.ok !== false, ...result } : result);
    } catch (error) {
      return failure(error.code || 'texture-registration', kind, error.message || String(error));
    }
  }

  function unregister(kind, id, owner) {
    const result = removeDefinition(kind, id, owner);
    if (result?.ok) registrations.delete(keyOf(kind, id));
    return result;
  }

  function removeDefinition(kind, id, owner) {
    const fn = kind === 'primitive' ? kernel.unregisterPrimitive
      : kind === 'operator' ? kernel.unregisterOperator
        : kind === 'macro' ? kernel.unregisterMacro
        : kind === 'materialBase' ? kernel.unregisterMaterialBase
          : kind === 'materialFinish' ? kernel.unregisterMaterialFinish
            : kind === 'texture' || kind === 'layeredTexture' ? kernel.unregisterTexture
        : kind === 'expressionFunction' ? expressions.unregisterFunction
          : kind === 'material' ? materials.unregister : null;
    if (kind === 'valueOperator') {
      const item = valueOperators.get(id);
      if (!item) return failure('extension-missing', kind, `No ${kind} extension named ${id}.`);
      if (owner && item.owner !== owner) return failure('extension-owner', kind, `Extension ${id} belongs to ${item.owner}.`);
      valueOperators.delete(id);
      return { ok: true, id };
    }
    if (!fn) return failure('extension-kind', kind, `Unknown extension kind: ${kind}.`);
    let result;
    try { result = fn(id, owner); }
    catch (error) { return failure(error.code || 'extension-registration', kind, error.message || String(error)); }
    if (typeof result === 'boolean') return { ok: result, id, ...(result ? {} : { error: issue('extension-owner', kind, `Could not remove ${kind} extension ${id}.`) }) };
    return normalizeResult(result);
  }

  function runValueOperators(ids, spec = {}) {
    const state = { family: null, spec: structuredClone(spec), v: {} };
    for (const id of ids) {
      const entry = valueOperators.get(id);
      if (!entry) return failure('value-operator-missing', id, `No value operator is registered as ${id}.`);
      try {
        const value = entry.run(state);
        if (value !== undefined) state.v[id] = value;
      } catch (error) {
        return failure('value-operator-threw', id, error?.message || String(error));
      }
    }
    return { ok: true, values: state.v };
  }

  function evaluateValue(id, inputs, context = {}) {
    const entry = valueOperators.get(id);
    if (!entry) return failure('value-operator-missing', id, `No value operator is registered as ${id}.`);
    try {
      const state = { family: context.family || null, spec: structuredClone(inputs), v: {} };
      const value = entry.run(state);
      const output = value === undefined ? state.v[id] : value;
      if (typeof output !== 'number' || !Number.isFinite(output)) return failure('value-operator-output', id, `Value operator ${id} must return a finite number.`);
      return { ok: true, id, value: output };
    } catch (error) {
      return failure('value-operator-threw', id, error.message || String(error));
    }
  }

  function prepareRecipe(recipe, options = {}) {
    if (!isObject(options)) return failure('recipe-options', 'options', '构建选项需要普通对象。');
    const { valueOperators: steps = [], parameters = {}, dependencies } = options;
    const check = checkDependencies(dependencies);
    if (!check.ok) return check;
    if (!Array.isArray(steps) || !steps.every(id => typeof id === 'string')) return failure('recipe-value-operators', 'valueOperators', '值算子列表应为字符串数组。');
    if (!recipe || typeof recipe !== 'object' || !recipe.root) return failure('recipe-root', 'root', 'Recipe root is required.');
    const computed = runValueOperators(steps, parameters);
    if (!computed.ok) return computed;
    const expanded = kernel.substituteParams(recipe.root, { ...parameters, ...computed.values });
    if (!expanded.ok) return { ok: false, errors: expanded.errors };
    const prepared = { ...structuredClone(recipe), root: expanded.node };
    return { ok: true, recipe: prepared };
  }

  function validateRecipe(recipe, options) {
    const prepared = prepareRecipe(recipe, options);
    return normalizeResult(prepared.ok ? kernel.validate(prepared.recipe) : prepared);
  }

  function buildRecipe(recipe, options) {
    const preparedResult = prepareRecipe(recipe, options);
    if (!preparedResult.ok) return normalizeResult(preparedResult.errors ? preparedResult : { ok: false, error: preparedResult.error });
    const prepared = preparedResult.recipe;
    const validation = kernel.validate(prepared);
    if (!validation.ok) return normalizeResult({ ok: false, errors: validation.errors, stats: validation.stats });
    const buildOptions = options && typeof options === 'object' ? options : {};
    const result = builder.build(prepared, { THREE, assets: buildOptions.assets, textures: buildOptions.textures });
    return normalizeResult({ ...result, validation });
  }

  function validateScene(spec) {
    const errors = [];
    if (!isObject(spec) || spec.format !== 'data-engine-scene' || spec.version !== 1 || !Array.isArray(spec.objects)) {
      errors.push(issue('scene-format', '$', 'Scene must use data-engine-scene version 1 and contain an objects array.'));
      return { ok: false, errors };
    }
    const dependencyError = sceneDependencyError(spec, checkDependencies);
    if (dependencyError) return { ok: false, errors: [dependencyError] };
    const seen = new Set();
    spec.objects.forEach((object, index) => {
      const path = `objects[${index}]`;
      if (!isObject(object) || !ID.test(String(object.id || ''))) {
        errors.push(issue('scene-object-id', `${path}.id`, 'Each scene object needs a unique id.'));
        return;
      }
      if (seen.has(object.id)) errors.push(issue('scene-object-duplicate', `${path}.id`, `Duplicate object id ${object.id}.`));
      seen.add(object.id);
      if (!isObject(object.recipe)) errors.push(issue('scene-recipe-missing', `${path}.recipe`, `Object ${object.id} has no recipe.`));
      else {
        if (object.valueOperators !== undefined && (!Array.isArray(object.valueOperators) || !object.valueOperators.every(id => typeof id === 'string'))) {
          errors.push(issue('scene-value-operators', `${path}.valueOperators`, 'valueOperators must be an array of registered operator ids.'));
        } else {
          const check = validateRecipe(object.recipe, { valueOperators: object.valueOperators || [], parameters: object.parameters || {}, dependencies: object.dependencies });
          const recipeErrors = check.errors || (check.error ? [check.error] : []);
          for (const error of recipeErrors) {
            const base = error.code?.startsWith('dependency-') ? path : path + '.recipe';
            errors.push(issue(error.code, base + '.' + (error.path || error.nodePath || ''), error.message));
          }
        }
      }
      for (const field of ['position', 'rotation', 'scale']) {
        if (object[field] !== undefined && (!Array.isArray(object[field]) || object[field].length !== 3 || object[field].some(n => !Number.isFinite(n)))) {
          errors.push(issue('scene-transform', `${path}.${field}`, `${field} must contain three finite numbers.`));
        }
      }
    });
    return { ok: errors.length === 0, errors };
  }

  function assemble(spec) {
    const check = validateScene(spec);
    return check.ok ? { ok: true, scene: structuredClone(spec) } : { ok: false, errors: check.errors };
  }

  return Object.freeze({
    THREE,
    register,
    registerPrimitive: (definition, owner) => register('primitive', definition, owner),
    registerOperator: (definition, owner) => register('operator', definition, owner),
    registerMacro: (definition, owner) => register('macro', definition, owner),
    registerMaterialBase: (definition, owner) => register('materialBase', definition, owner),
    registerMaterialFinish: (definition, owner) => register('materialFinish', definition, owner),
    registerTexture: (definition, owner) => register('texture', definition, owner),
    registerLayeredTexture: (definition, owner) => register('layeredTexture', definition, owner),
    registerExpressionFunction: (definition, owner) => register('expressionFunction', definition, owner),
    registerValueOperator: (definition, owner) => register('valueOperator', definition, owner),
    registerMaterial: (definition, owner) => register('material', definition, owner),
    unregister,
    list(kind) {
      if (kind === 'primitive') return normalizeList(kernel.primitiveIds());
      if (kind === 'operator') return normalizeList(kernel.listOperators());
      if (kind === 'macro') return normalizeList(kernel.macroIds());
      if (kind === 'expressionFunction') return normalizeList(expressions.listFunctions());
      if (kind === 'materialBase') return normalizeList(kernel.materialBaseIds());
      if (kind === 'materialFinish') return normalizeList(kernel.materialFinishIds());
      if (kind === 'texture' || kind === 'layeredTexture') return normalizeList(kernel.textureIds());
      if (kind === 'material') return normalizeList(materials.tokens());
      if (kind === 'valueOperator') return normalizeList([...valueOperators.keys()].sort());
      return normalizeList([]);
    },
    ...createModelRuntime({ expressions, rngFor: builder.rngFor, checkDependencies, registration, runValueOperators }),
    registration,
    checkDependencies,
    validateRecipe,
    evaluateValue,
    runValueOperators,
    buildRecipe,
    materialFor(token) { return materials.material(token, THREE); },
    validateScene,
    assemble,
  });
}

function isObject(value) { return value !== null && typeof value === 'object' && !Array.isArray(value); }
function normalizeResult(value) { return normalizeData(value); }
function normalizeList(values) { return Array.from(values || [], normalizeData); }
function normalizeData(value) {
  if (Array.isArray(value)) return Array.from(value, normalizeData);
  if (!value || typeof value !== 'object') return value;
  if (value.isObject3D || value.isBufferGeometry || value.isMaterial || value.isTexture || value.isTexture === true) return value;
  const output = {};
  for (const key of Object.keys(value)) output[key] = normalizeData(value[key]);
  return output;
}
function issue(code, path, message) { return { code, path, message }; }
function failure(code, path, message) { return { ok: false, error: issue(code, path, message) }; }
