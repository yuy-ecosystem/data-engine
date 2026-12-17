const MATERIAL_ID = /^[a-z][a-z0-9_-]{0,31}$/;
const FIELDS = new Set(['label', 'color', 'roughness', 'metalness', 'opacity', 'transparent', 'emissive', 'emissiveIntensity', 'texture']);
const OVERRIDES = ['color', 'roughness', 'metalness', 'opacity', 'transparent', 'emissive', 'emissiveIntensity', 'texture'];

export function createMaterialRegistry() {
  const entries = new Map();

  function normalize(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw materialError('material-description', 'Material description must be an object.');
    const output = { id: String(input.id || '') };
    if (!MATERIAL_ID.test(output.id)) throw materialError('material-id', 'Material id must be lowercase letters, numbers, underscores, or hyphens.');
    for (const [key, value] of Object.entries(input)) {
      if (key === 'id') continue;
      if (!FIELDS.has(key)) throw materialError('material-field', `Unsupported material field ${key}.`);
      if (key === 'label') {
        if (typeof value !== 'string' || value.length > 80) throw materialError('material-label', 'Material label must be a string of at most 80 characters.');
        output.label = value;
      } else if (key === 'color' || key === 'emissive') {
        if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) throw materialError('material-color', `${key} must be a six-digit hex color.`);
        output[key] = value.toLowerCase();
      } else if (key === 'transparent') {
        if (typeof value !== 'boolean') throw materialError('material-transparent', 'transparent must be a boolean.');
        output.transparent = value;
      } else if (key === 'texture') {
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw materialError('material-texture', 'texture must reference a registered texture id or image asset.');
        const hasId = Object.hasOwn(value, 'id');
        const hasAsset = Object.hasOwn(value, 'asset');
        if (hasId === hasAsset || (hasId && (typeof value.id !== 'string' || !value.id)) ||
            (hasAsset && (typeof value.asset !== 'string' || !/^[0-9a-f]{16,128}$/i.test(value.asset)))) {
          throw materialError('material-texture', 'texture must contain exactly one registered texture id or 16–128 digit image asset hash.');
        }
        output.texture = structuredClone(value);
      } else if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
        throw materialError('material-range', `${key} must be a finite number from 0 to 1.`);
      } else output[key] = value;
    }
    return output;
  }

  function register(entry, owner = 'extension') {
    try {
      const normalized = normalize(entry);
      const existing = entries.get(normalized.id);
      if (existing && existing.owner !== owner) return { ok: false, error: materialIssue('material-owner', `Material ${normalized.id} belongs to ${existing.owner}.`) };
      if (existing) return { ok: false, error: materialIssue('material-duplicate', `Material ${normalized.id} is already registered.`) };
      entries.set(normalized.id, { owner, description: normalized });
      return { ok: true, id: normalized.id, owner };
    } catch (error) {
      return { ok: false, error: materialIssue(error.code || 'material-invalid', error.message || String(error)) };
    }
  }

  function unregister(id, owner) {
    const existing = entries.get(id);
    if (!existing) return { ok: false, error: materialIssue('material-missing', `No material named ${id}.`) };
    if (owner && owner !== existing.owner) return { ok: false, error: materialIssue('material-owner', `Material ${id} belongs to ${existing.owner}.`) };
    entries.delete(id);
    return { ok: true, id };
  }

  function resolve(id, local) {
    const base = entries.get(String(id));
    const override = local && local[id];
    if (!base && !override) return null;
    const description = { ...(base ? base.description : { id: String(id) }) };
    if (override && typeof override === 'object') {
      for (const key of Object.keys(override)) {
        if (!OVERRIDES.includes(key)) continue;
        const one = normalize({ id: String(id), [key]: override[key] });
        description[key] = one[key];
      }
    }
    return description;
  }

  return {
    register,
    unregister,
    has: id => entries.has(String(id)),
    tokens: () => [...entries.keys()].sort(),
    describe: resolve,
    resolve,
    material(id, THREE, local) {
      const descriptor = resolve(id, local);
      if (!descriptor) return { ok: false, code: 'material-missing', error: `No material named ${id}.` };
      const opacity = descriptor.opacity ?? 1;
      const transparent = descriptor.transparent === true || opacity < 1;
      const material = new THREE.MeshStandardMaterial({
        color: descriptor.color || '#b5b5b5',
        roughness: descriptor.roughness ?? 0.8,
        metalness: descriptor.metalness ?? 0,
        opacity,
        transparent,
        depthWrite: !transparent,
        emissive: descriptor.emissive || '#000000',
        emissiveIntensity: descriptor.emissiveIntensity ?? 1,
      });
      return { ok: true, material, descriptor };
    },
    translucentOf: description => !!(description && (description.transparent === true || (description.opacity ?? 1) < 1)),
    ALLOWED_OVERRIDE: [...OVERRIDES],
  };
}

function materialError(code, message) { const error = new Error(message); error.code = code; return error; }
function materialIssue(code, message) { return { code, path: 'material', message }; }
