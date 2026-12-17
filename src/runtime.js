const ID = /^[A-Za-z][a-zA-Z0-9._-]{0,63}$/;

export function createEngineRuntime({ THREE, kernel, materials, builder, expressions, lexicon }) {
  const valueOperators = new Map();

  function register(kind, definition, owner = 'extension') {
    const id = definition && String(definition.id || definition.name || '');
    if (!definition || !ID.test(id)) {
      return failure('extension-id', kind, 'Extension id must start with a lowercase letter and contain at most 64 safe characters.');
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
        return failure('value-operator-threw', id, error.message || String(error));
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

  function prepareRecipe(recipe, { valueOperators: steps = [], parameters = {} } = {}) {
    if (!recipe || typeof recipe !== 'object' || !recipe.root) return failure('recipe-root', 'root', 'Recipe root is required.');
    const computed = runValueOperators(steps, parameters);
    if (!computed.ok) return computed;
    const expanded = kernel.substituteParams(recipe.root, { ...parameters, ...computed.values });
    if (!expanded.ok) return { ok: false, errors: expanded.errors };
    const prepared = { ...structuredClone(recipe), root: expanded.node };
    return { ok: true, recipe: prepared };
  }

  function buildRecipe(recipe, options) {
    const preparedResult = prepareRecipe(recipe, options);
    if (!preparedResult.ok) return normalizeResult(preparedResult.errors ? preparedResult : { ok: false, error: preparedResult.error });
    const prepared = preparedResult.recipe;
    const validation = kernel.validate(prepared);
    if (!validation.ok) return normalizeResult({ ok: false, errors: validation.errors, stats: validation.stats });
    const buildOptions = options && typeof options === 'object' ? options : {};
    const result = builder.build(prepared, { THREE, assets: buildOptions.assets, textures: buildOptions.textures });
    return normalizeResult(result.ok ? { ...result, validation } : { ok: false, error: result.error, validation });
  }

  function validateScene(spec) {
    const errors = [];
    if (!isObject(spec) || spec.format !== 'data-engine-scene' || spec.version !== 1 || !Array.isArray(spec.objects)) {
      errors.push(issue('scene-format', '$', 'Scene must use data-engine-scene version 1 and contain an objects array.'));
      return { ok: false, errors };
    }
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
          const prepared = prepareRecipe(object.recipe, { valueOperators: object.valueOperators || [], parameters: object.parameters || {} });
          const check = prepared.ok ? kernel.validate(prepared.recipe) : prepared;
          const recipeErrors = check.errors || (check.error ? [check.error] : []);
          for (const error of recipeErrors) errors.push(issue(error.code, `${path}.recipe.${error.path || error.nodePath || ''}`, error.message));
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
