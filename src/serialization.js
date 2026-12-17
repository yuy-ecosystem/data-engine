export function serializeScene(scene) {
  try {
    const text = JSON.stringify(scene);
    if (typeof text !== 'string') throw new Error('Scene did not produce JSON data.');
    return text;
  } catch (error) {
    return { ok: false, error: { code: 'scene-serialize', path: '', message: error.message || String(error) } };
  }
}

export function deserializeScene(input) {
  try {
    const scene = typeof input === 'string' ? JSON.parse(input) : structuredClone(input);
    if (!scene || scene.format !== 'data-engine-scene' || scene.version !== 1 || !Array.isArray(scene.objects)) {
      return { ok: false, error: { code: 'scene-format', path: '', message: 'Unsupported or malformed scene format.' } };
    }
    return { ok: true, scene };
  } catch (error) {
    return { ok: false, error: { code: 'scene-parse', path: '', message: error.message || String(error) } };
  }
}
