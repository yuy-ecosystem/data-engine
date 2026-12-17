const KINDS = ['object', 'material', 'primitive', 'operator', 'valueOperator'];
const REGISTRY_KINDS = ['material', 'primitive', 'operator', 'valueOperator', 'texture', 'macro'];
// 这些名称来自配方语法，只用于识别组合节点，不登记任何能力。
const STRUCTURAL_TYPES = new Set(['merge', 'transform', 'array', 'scatter', 'extrudeLinear', 'extrudeRotate', 'lathe', 'noise', 'split', 'light', 'effect', 'primitive', 'particle', 'anim', 'macro', 'mesh']);
const MAX_SCAN = 10000;
const MAX_DEPTH = 64;
const MAX_DETAILS = 24;
const MAX_TEXT = 240;
const ID = /^[A-Za-z][A-Za-z0-9._-]{0,63}$/;

/** 只读查询当前登记和场景数据，不执行扩展、展开模板或创建渲染资源。 */
export function discoverAssets(engine, spec, options = {}) {
  try {
    if (!engine || typeof engine.list !== 'function') fail('engine-required', 'engine', '需要提供具有 list(kind) 方法的引擎。');
    if (!record(options)) fail('options-type', 'options', '查询选项必须是对象。');
    const { query = '', kind, limit = 20 } = options;
    if (typeof query !== 'string' || query.length > 256) fail('query-type', 'query', 'query 必须是不超过 256 字符的字符串。');
    if (kind !== undefined && !KINDS.includes(kind)) fail('kind-unknown', 'kind', 'kind 必须是 object、material、primitive、operator 或 valueOperator。');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail('limit-range', 'limit', 'limit 必须是 1 到 100 之间的整数。');
    if (!record(spec) || spec.format !== 'data-engine-scene' || spec.version !== 1 || !Array.isArray(spec.objects)) fail('scene-format', 'spec', '场景必须使用 data-engine-scene v1 格式并包含 objects 数组。');

    const state = { remaining: MAX_SCAN, scanTruncated: false };
    const registries = new Map();
    for (const registryKind of REGISTRY_KINDS) {
      const list = engine.list(registryKind);
      if (!Array.isArray(list)) fail('registry-list', 'engine.list.' + registryKind, '登记查询必须返回数组。');
      const map = new Map();
      for (const row of list) {
        const id = typeof row === 'string' ? row : record(row) ? row.id || row.name : null;
        if (typeof id !== 'string' || !id || !enabled(row)) continue;
        map.set(id, row);
      }
      registries.set(registryKind, map);
    }

    const items = [];
    const usages = new Map();
    const observed = new Map();
    const seenIds = new Set();
    const status = (type, id) => registries.has(type) ? registries.get(type).has(id) : null;
    const addUse = (type, id, path) => {
      const key = type + ':' + id;
      if (!usages.has(key)) usages.set(key, new Set());
      usages.get(key).add(path);
    };

    for (let index = 0; index < spec.objects.length; index += 1) {
      if (!take(state)) break;
      const object = spec.objects[index];
      const path = 'objects[' + index + ']';
      if (!record(object) || typeof object.id !== 'string' || !ID.test(object.id)) fail('scene-object-id', path + '.id', '对象必须有合法的字符串标识。');
      if (seenIds.has(object.id)) fail('scene-object-duplicate', path + '.id', '对象标识重复。');
      seenIds.add(object.id);
      if (!enabled(object)) continue;
      if (!record(object.recipe) || !record(object.recipe.root)) fail('scene-recipe', path + '.recipe.root', '对象需要带 root 的配方。');
      if (object.parameters !== undefined && !record(object.parameters)) fail('scene-parameters', path + '.parameters', 'parameters 必须是对象。');
      if (object.valueOperators !== undefined && (!Array.isArray(object.valueOperators) || object.valueOperators.some(id => typeof id !== 'string'))) fail('scene-value-operators', path + '.valueOperators', 'valueOperators 必须是字符串数组。');
      const recipe = object.recipe;
      if (recipe.materials !== undefined && !record(recipe.materials)) fail('scene-materials', path + '.recipe.materials', 'materials 必须是对象。');
      const local = recipe.materials || {};
      const deps = new Map();
      const localItems = new Map();
      const parameterNames = new Set(Object.keys(object.parameters || {}));
      const mark = (type, id, at, available = status(type, id), scope) => {
        if (typeof id !== 'string' || !id) return;
        const key = type + ':' + id + ':' + (scope || '');
        if (!deps.has(key)) deps.set(key, { id, kind: type, available, ...(scope ? { scope } : {}), uses: [] });
        deps.get(key).uses.push(at);
        if (!scope) addUse(type, id, at);
      };

      for (const id of Object.keys(local)) {
        if (!take(state)) break;
        const definition = local[id];
        if (!record(definition)) fail('scene-material', path + '.recipe.materials.' + id, '内联材料定义必须是对象。');
        if (!enabled(definition)) continue;
        const at = path + '.recipe.materials.' + id;
        const dependencies = [];
        const texture = definition.texture;
        if (record(texture)) {
          for (const key of ['id', 'asset', 'normalAsset', 'roughAsset', 'aoAsset']) {
            if (typeof texture[key] !== 'string') continue;
            const depKind = key === 'id' ? 'texture' : 'asset';
            const dep = { id: texture[key], kind: depKind, available: status(depKind, texture[key]), uses: [at + '.texture.' + key] };
            dependencies.push(dep);
            mark(dep.kind, dep.id, dep.uses[0], dep.available);
          }
        }
        localItems.set(id, {
          ...base(id, 'material'), scope: path, inline: true,
          available: dependencies.some(dep => dep.available === false) ? false : null, validated: false,
          parameters: Object.keys(definition).filter(key => !['source', 'license', 'enabled', 'disabled', 'status'].includes(key)),
          parameterGuide: '在此对象 recipe.materials 中按令牌定义或覆盖材料，不能直接复用到其他对象。',
          // 配方材料字段不包含来源或许可，不能信任未通过配方校验的附加字段。
          dependencies, uses: [at],
        });
      }

      walk(recipe.root, path + '.recipe.root', state, (node, at) => {
        if (!record(node)) return;
        if (typeof node.$param === 'string') parameterNames.add(node.$param);
        if (typeof node.type === 'string' && (registries.get('primitive').has(node.type) || !STRUCTURAL_TYPES.has(node.type))) {
          mark('primitive', node.type, at + '.type');
          if (record(node.parameters)) {
            if (!observed.has(node.type)) observed.set(node.type, new Set());
            for (const name of Object.keys(node.parameters)) observed.get(node.type).add(name);
          }
        }
        if (typeof node.$op?.name === 'string') mark('operator', node.$op.name, at + '.$op.name');
        if (node.type === 'macro' && typeof node.macro === 'string') mark('macro', node.macro, at + '.macro');
        if (node.type === 'mesh' && typeof node.parameters?.hash === 'string') mark('asset', node.parameters.hash, at + '.parameters.hash', null);
        if (typeof node.material === 'string') {
          const id = node.material;
          if (Object.hasOwn(local, id)) {
            const material = localItems.get(id);
            mark('material', id, at + '.material', material ? material.available : false, path);
            if (material) material.uses.push(at + '.material');
          } else mark('material', id, at + '.material');
        }
      });
      for (let step = 0; step < (object.valueOperators || []).length; step += 1) {
        if (!take(state)) break;
        mark('valueOperator', object.valueOperators[step], path + '.valueOperators[' + step + ']');
      }
      const missing = [...deps.values()].some(dep => dep.available === false);
      items.push({
        ...base(object.id, 'object'),
        label: text(object.name) || text(recipe.name) || object.id,
        description: text(recipe.description),
        source: text(object.source), license: text(object.license),
        // 静态读取无法验证参数、模板内部依赖和执行结果。
        available: missing ? false : null, validated: false,
        parameters: [...parameterNames],
        parameterGuide: '通过对象 parameters 传入参数；名称来自当前参数键及配方的 $param 引用，不推测范围或默认值。',
        dependencies: [...deps.values()], uses: [path],
      });
      items.push(...localItems.values());
    }

    for (const registryKind of KINDS.filter(type => type !== 'object')) {
      for (const [id, row] of registries.get(registryKind)) {
        const info = record(row) ? row : {};
        const params = Array.isArray(info.params) ? info.params.filter(value => typeof value === 'string') : null;
        items.push({
          ...base(id, registryKind), available: true,
          label: text(info.label) || id, owner: text(info.owner),
          source: text(info.source), license: text(info.license),
          parameters: params,
          parameterGuide: guide(registryKind),
          ...(registryKind === 'primitive' && observed.has(id) ? { observedParameters: [...observed.get(id)] } : {}),
          dependencies: null,
          uses: [...(usages.get(registryKind + ':' + id) || [])],
          ...(registryKind === 'material' ? { inline: false } : {}),
          ...(typeof info.portable === 'boolean' ? { portable: info.portable } : {}),
        });
      }
    }
    const needle = query.trim().toLowerCase();
    const matches = items.filter(item => (!kind || item.kind === kind) && (!needle || searchText(item).includes(needle)));
    // 先返回标识或名称直接命中的资产，防止大量使用方占满限量结果。
    if (needle) matches.sort((left, right) => relevance(left, needle) - relevance(right, needle));
    const selected = matches.slice(0, limit).map(item => compact(item));
    return {
      ok: true, items: selected, total: matches.length, totalExact: !state.scanTruncated,
      truncated: matches.length > selected.length || state.scanTruncated || selected.some(item => item.detailsTruncated),
      scanTruncated: state.scanTruncated, limit,
    };
  } catch (error) {
    return { ok: false, error: { code: error?.code || 'discovery-failed', path: error?.path || '', message: text(error?.message) || '资产发现失败。' } };
  }
}

function guide(kind) {
  if (kind === 'operator') return '用 $op.name 引用算子，通过 $op.args 按参数名传值。';
  if (kind === 'primitive') return '在节点 type 中使用标识，参数写入 parameters。observedParameters 只列出场景中出现过的键。';
  if (kind === 'valueOperator') return '将标识加入对象 valueOperators，输入由对象 parameters 提供。也可调用 engine.evaluateValue(id, inputs)。';
  return '在配方节点的 material 字段中引用令牌，局部覆盖写入 recipe.materials。';
}

function base(id, kind) {
  return { id, kind, label: id, source: null, license: null, parameters: null, parameterGuide: null, dependencies: null, uses: [] };
}

function take(state) {
  if (state.remaining <= 0) { state.scanTruncated = true; return false; }
  state.remaining -= 1;
  return true;
}

function walk(root, path, state, visit) {
  const ancestors = new Set();
  function step(value, at, depth) {
    if (!take(state)) return;
    if (!value || typeof value !== 'object') return;
    if (depth > MAX_DEPTH) { state.scanTruncated = true; return; }
    if (ancestors.has(value)) fail('scene-cycle', at, '配方包含循环引用，无法作为场景 JSON 保存。');
    ancestors.add(value);
    visit(value, at);
    for (const key of Object.keys(value)) {
      if (state.remaining <= 0) { state.scanTruncated = true; break; }
      const next = Array.isArray(value) ? at + '[' + key + ']' : at + '.' + key;
      step(value[key], next, depth + 1);
    }
    ancestors.delete(value);
  }
  step(root, path, 0);
}

function enabled(value) {
  return !record(value) || !(value.enabled === false || value.disabled === true || ['disabled', 'revoked'].includes(value.status));
}

function compact(item) {
  let trimmed = false;
  function copy(value) {
    if (typeof value === 'string') {
      if (value.length > MAX_TEXT) { trimmed = true; return value.slice(0, MAX_TEXT); }
      return value;
    }
    if (Array.isArray(value)) {
      if (value.length > MAX_DETAILS) trimmed = true;
      return value.slice(0, MAX_DETAILS).map(copy);
    }
    if (record(value)) return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, copy(child)]));
    return value;
  }
  const result = copy(item);
  if (trimmed) result.detailsTruncated = true;
  return result;
}

function searchText(item) {
  return [item.id, item.label, item.description, item.source, item.license, item.owner, ...(item.parameters || []), ...(item.observedParameters || []), ...(item.uses || []), ...(item.dependencies || []).flatMap(dep => [dep.id, ...dep.uses])]
    .filter(value => typeof value === 'string').join(' ').toLowerCase();
}
function relevance(item, needle) {
  const id = item.id.toLowerCase();
  const label = item.label.toLowerCase();
  if (id === needle) return 0;
  if (label === needle) return 1;
  if (id.includes(needle)) return 2;
  if (label.includes(needle)) return 3;
  return 4;
}
function text(value) { return typeof value === 'string' && value.trim() ? value : null; }
function record(value) { return !!value && typeof value === 'object' && !Array.isArray(value); }
function fail(code, path, message) { throw Object.assign(new Error(message), { code, path }); }
