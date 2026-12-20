import * as DefaultThree from 'three';
import { sceneDependencyError } from './runtime.js';

// 就绪任务随对象实例保存，替换对象时不继承旧实例的失败。
const texturesByGroup = new WeakMap();

function sceneTextures(objects) {
  const textureReadiness = [...objects.values()].flatMap(group => texturesByGroup.get(group) || []);
  return Promise.all(textureReadiness).then(results => {
    const textureErrors = results.filter(({ result }) => !result?.ok).map(({ result, id, token }) => ({
      code: result?.code || 'texture-asset-decode',
      path: `objects.${id}.recipe.materials.${token}.texture${result?.channel && result.channel !== 'map' ? '.' + result.channel : ''}`,
      message: result?.why || `对象 ${id} 的贴图 ${token} 未能解码。`,
    }));
    return textureErrors.length ? { ok: false, errors: textureErrors } : { ok: true };
  });
}

export function createSceneGraph(engine, spec, options = {}) {
  const validation = engine.validateScene(spec);
  if (!validation.ok) return { ok: false, errors: validation.errors };
  const THREE = options.THREE || engine.THREE || DefaultThree;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(options.background ?? 0x8498a6);
  scene.add(new THREE.HemisphereLight(0xdde8ef, 0x54483a, 2.0));
  const sun = new THREE.DirectionalLight(0xffe3bb, 3.0);
  sun.position.set(4, 8, 5);
  scene.add(sun);

  const objects = new Map();
  const errors = [];
  for (const item of spec.objects) {
    let built;
    try {
      built = engine.buildRecipe(item.recipe, { valueOperators: item.valueOperators || [], parameters: item.parameters || {}, dependencies: item.dependencies, assets: options.assets, textures: options.textures });
    } catch (error) {
      errors.push({ code: error?.code || 'scene-build-failed', path: `objects.${item.id}.recipe`, message: error?.message || String(error) });
      break;
    }
    if (!built.ok) {
      const failures = Array.isArray(built.errors) ? built.errors.filter(Boolean) : [];
      if (!failures.length && built.error) failures.push(built.error);
      if (!failures.length) failures.push({ code: built.code || 'build-failed', path: '', message: '构件构建失败，但构建器没有返回错误详情。' });
      errors.push(...failures.map(error => ({ ...error, path: `objects.${item.id}.recipe.${error.path || ''}` })));
      continue;
    }
    const textureErrors = Array.isArray(built.textureErrors) ? built.textureErrors : [];
    if (textureErrors.length) {
      for (const error of textureErrors) {
        errors.push({
          code: error.code || 'texture-fallback',
          path: 'objects.' + item.id + '.recipe.materials.' + (error.token || 'unknown') + '.texture',
          message: error.why || '贴图没有成功挂到材质上。',
        });
      }
      for (const part of built.meshes || []) {
        part.geometry?.dispose?.();
        part.material?.dispose?.();
      }
      continue;
    }
    if (!Array.isArray(built.meshes) || built.meshes.length === 0 || built.meshes.some(part => {
      const position = part?.geometry?.getAttribute?.('position');
      return !position || !Number.isInteger(position.count) || position.count < 3;
    })) {
      errors.push({
        code: 'empty-output',
        path: 'objects.' + item.id + '.recipe.root',
        message: '构件没有生成包含顶点的网格。',
      });
      for (const part of built.meshes || []) {
        part.geometry?.dispose?.();
        part.material?.dispose?.();
      }
      continue;
    }
    const group = new THREE.Group();
    const textureReadiness = [];
    texturesByGroup.set(group, textureReadiness);
    group.name = item.id;
    group.position.fromArray(item.position || [0, 0, 0]);
    group.rotation.set(...(item.rotation || [0, 0, 0]));
    group.scale.fromArray(item.scale || [1, 1, 1]);
    for (const part of built.meshes) {
      const texture = part.material?.userData?.jzTexture;
      if (texture?.ready && typeof texture.ready.then === 'function') {
        textureReadiness.push(Promise.resolve(texture.ready)
          .catch(error => ({ ok: false, code: error?.code, why: error?.message || String(error), channel: error?.channel }))
          .then(result => ({ result, id: item.id, token: part.token || 'unknown' })));
      }
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    scene.add(group);
    objects.set(item.id, group);
  }
  if (objects.size !== spec.objects.length && errors.length === 0) {
    errors.push({ code: 'scene-build-incomplete', path: 'objects', message: '场景对象数量与成功构建数量不一致。' });
  }
  if (errors.length) {
    scene.traverse(object => {
      object.geometry?.dispose?.();
      for (const material of (Array.isArray(object.material) ? object.material : [object.material])) material?.dispose?.();
    });
    return { ok: false, errors };
  }
  const ready = sceneTextures(objects);
  return { ok: true, scene, objects, THREE, ready };
}

// 按确定顺序分批构建对象，并保留同步入口的原有行为。
export async function createSceneGraphAsync(engine, spec, options = {}) {
  if (!spec || spec.format !== 'data-engine-scene' || spec.version !== 1 || !Array.isArray(spec.objects)) {
    const validation = engine.validateScene(spec);
    return { ok: false, errors: validation.errors };
  }
  const dependencyError = sceneDependencyError(spec, engine.checkDependencies);
  if (dependencyError) return { ok: false, errors: [dependencyError] };
  const seen = new Set();
  for (const [index, item] of spec.objects.entries()) {
    if (!item || typeof item.id !== 'string' || seen.has(item.id)) return { ok: false, errors: [{ code: seen.has(item?.id) ? 'scene-object-duplicate' : 'scene-object-id', path: `objects[${index}].id`, message: '对象 ID 缺失或重复。' }] };
    seen.add(item.id);
  }
  const signal = options.signal;
  function checkCancelled() {
    if (signal?.aborted) throw Object.assign(new Error('场景构建已取消。'), { code: 'scene-build-cancelled' });
  }
  const batchSize = Number.isInteger(options.objectsPerFrame) && options.objectsPerFrame > 0 ? options.objectsPerFrame : 4;
  const visibleIds = new Set(options.visibleIds || []);
  const ordered = [...spec.objects].sort((a, b) => Number(visibleIds.has(b.id)) - Number(visibleIds.has(a.id)));
  const THREE = options.THREE || engine.THREE || DefaultThree;
  const graph = createSceneGraph(engine, { ...spec, objects: [] }, options);
  if (!graph.ok) return graph;
  const objects = graph.objects;
  const textureReadiness = [];
  const disposePartial = () => graph.scene.traverse(object => {
    object.geometry?.dispose?.();
    for (const material of (Array.isArray(object.material) ? object.material : [object.material])) material?.dispose?.();
  });
  const yieldFrame = options.yieldFrame || (() => new Promise(resolve => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else setTimeout(resolve, 0);
  }));
  try {
    for (let start = 0; start < ordered.length; start += batchSize) {
      checkCancelled();
      const batch = createSceneGraph(engine, { ...spec, objects: ordered.slice(start, start + batchSize) }, options);
      if (!batch.ok) {
        batch.scene?.traverse(object => { object.geometry?.dispose?.(); for (const material of (Array.isArray(object.material) ? object.material : [object.material])) material?.dispose?.(); });
        disposePartial();
        return batch;
      }
      textureReadiness.push(batch.ready);
      for (const [id, group] of batch.objects) {
        graph.scene.add(group);
        objects.set(id, group);
      }
      if (typeof options.onBatch === 'function') await options.onBatch({
        scene: graph.scene, objects, completed: Math.min(start + batchSize, ordered.length), total: ordered.length,
        ids: [...batch.objects.keys()],
      });
      if (start + batchSize < ordered.length) {
        checkCancelled();
        await yieldFrame();
      }
    }
    checkCancelled();
    // 跨帧回调可能撤销已完成批次使用的扩展。
    const changed = sceneDependencyError(spec, engine.checkDependencies);
    if (changed) {
      disposePartial();
      return { ok: false, errors: [changed] };
    }
  } catch (error) {
    disposePartial();
    return { ok: false, errors: [{ code: error?.code || 'scene-build-failed', path: 'objects', message: error?.message || String(error) }] };
  }
  graph.objects = objects;
  graph.ready = Promise.all(textureReadiness).then(results => {
    const errors = results.flatMap(result => result.ok ? [] : result.errors || []);
    return errors.length ? { ok: false, errors } : { ok: true };
  });
  return graph;
}

export function createScene(engine, spec, { canvas, width, height, pixelRatio = 1, ...options } = {}) {
  if (!canvas) return { ok: false, errors: [{ code: 'canvas-required', path: 'canvas', message: 'A canvas is required for WebGL rendering.' }] };
  const graph = createSceneGraph(engine, spec, options);
  if (!graph.ok) return graph;
  let renderer;
  try {
    renderer = new graph.THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width || canvas.clientWidth || 640, height || canvas.clientHeight || 480, false);
  } catch (error) {
    return { ok: false, errors: [{ code: 'renderer-create', path: 'canvas', message: error.message || String(error) }] };
  }
  const camera = new graph.THREE.PerspectiveCamera(40, (width || canvas.clientWidth || 640) / (height || canvas.clientHeight || 480), 0.01, 1000);
  camera.position.set(3.8, 2.7, 5.2);
  camera.lookAt(0, 0.7, 0);

  let current = structuredClone(spec);
  let disposed = false;
  let generation = 0;
  const pendingCompiles = new Set();
  const pendingRetirements = new Set();
  let rendererRetirementQueued = false;
  function disposeObjectResources(object) {
    object.traverse(child => {
      child.geometry?.dispose?.();
      for (const material of (Array.isArray(child.material) ? child.material : [child.material])) material?.dispose?.();
    });
  }
  function flushRetirements() {
    if (pendingCompiles.size) return;
    for (const object of pendingRetirements) {
      object.parent?.remove(object);
      disposeObjectResources(object);
    }
    pendingRetirements.clear();
    if (rendererRetirementQueued) {
      rendererRetirementQueued = false;
      renderer.dispose();
    }
  }
  function retireObject(object) {
    if (!object) return;
    pendingRetirements.add(object);
    flushRetirements();
  }
  function compileScene() {
    const compileToken = {};
    pendingCompiles.add(compileToken);
    let task;
    try {
      task = typeof renderer.compileAsync === 'function'
        ? Promise.resolve(renderer.compileAsync(graph.scene, camera))
        : Promise.resolve(renderer.compile(graph.scene, camera));
    } catch (error) {
      task = Promise.reject(error);
    }
    task.then(() => {
      pendingCompiles.delete(compileToken);
      flushRetirements();
    }, () => {
      pendingCompiles.delete(compileToken);
      flushRetirements();
    });
    return task;
  }
  function disposedResult() {
    return { ok: false, errors: [{ code: 'scene-disposed', path: 'scene', message: '场景已销毁。' }] };
  }
  async function prepare(textures) {
    const version = ++generation;
    function invalidated() {
      if (disposed) return disposedResult();
      if (version !== generation) return { ok: false, errors: [{ code: 'scene-superseded', path: 'scene', message: '场景已更新。' }] };
    }
    const result = await textures;
    const stale = invalidated();
    if (stale || !result.ok) return stale || result;
    try {
      await compileScene();
      return invalidated() || { ok: true };
    } catch (error) {
      return invalidated() || { ok: false, errors: [{ code: 'scene-material-prepare', path: 'scene', message: error?.message || String(error) }] };
    }
  }
  let ready = prepare(graph.ready);
  function render() {
    if (disposed) return { ok: false, error: { code: 'scene-disposed', path: '', message: 'The scene has been disposed.' } };
    renderer.render(graph.scene, camera);
    return { ok: true };
  }
  function updateObject(id, patch) {
    if (disposed) return disposedResult();
    const index = current.objects.findIndex(item => item.id === id);
    if (index < 0) return { ok: false, errors: [{ code: 'scene-object-missing', path: `objects.${id}`, message: `No scene object named ${id}.` }] };
    const next = structuredClone(current);
    next.objects[index] = { ...next.objects[index], ...structuredClone(patch), id };
    const dependencyError = sceneDependencyError(next, engine.checkDependencies);
    if (dependencyError) return { ok: false, errors: [dependencyError] };
    const changed = next.objects[index];
    const rebuilt = createSceneGraph(engine, { ...next, objects: [changed] }, options);
    if (!rebuilt.ok) return rebuilt;
    const previous = graph.objects.get(id);
    const replacement = rebuilt.objects.get(id);
    if (!replacement) return { ok: false, errors: [{ code: 'scene-build-incomplete', path: `objects.${id}`, message: '修改对象未成功构建。' }] };
    graph.scene.add(replacement);
    graph.objects.set(id, replacement);
    if (previous) graph.scene.remove(previous);
    retireObject(previous);
    ready = prepare(sceneTextures(graph.objects));
    current = next;
    return { ok: true, scene: structuredClone(current) };
  }
  function resize(nextWidth, nextHeight) {
    if (disposed) return disposedResult();
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(nextWidth, nextHeight, false);
    return { ok: true };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    rendererRetirementQueued = true;
    for (const group of graph.objects.values()) pendingRetirements.add(group);
    flushRetirements();
  }
  return { ok: true, scene: graph.scene, camera, renderer, canvas, THREE: graph.THREE, render, updateObject, resize, dispose, spec: () => structuredClone(current), objects: graph.objects, get ready() { return ready; } };
}
