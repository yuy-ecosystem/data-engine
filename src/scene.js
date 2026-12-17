import * as DefaultThree from 'three';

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
    const built = engine.buildRecipe(item.recipe, { valueOperators: item.valueOperators || [], parameters: item.parameters || {}, assets: options.assets });
    if (!built.ok) {
      errors.push(...(built.errors || [built.error]).filter(Boolean).map(error => ({ ...error, path: `objects.${item.id}.recipe.${error.path || ''}` })));
      continue;
    }
    const group = new THREE.Group();
    group.name = item.id;
    group.position.fromArray(item.position || [0, 0, 0]);
    group.rotation.set(...(item.rotation || [0, 0, 0]));
    group.scale.fromArray(item.scale || [1, 1, 1]);
    for (const part of built.meshes) {
      const mesh = new THREE.Mesh(part.geometry, part.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    scene.add(group);
    objects.set(item.id, group);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, scene, objects, THREE };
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
  function render() {
    if (disposed) return { ok: false, error: { code: 'scene-disposed', path: '', message: 'The scene has been disposed.' } };
    renderer.render(graph.scene, camera);
    return { ok: true };
  }
  function updateObject(id, patch) {
    const index = current.objects.findIndex(item => item.id === id);
    if (index < 0) return { ok: false, errors: [{ code: 'scene-object-missing', path: `objects.${id}`, message: `No scene object named ${id}.` }] };
    const next = structuredClone(current);
    next.objects[index] = { ...next.objects[index], ...structuredClone(patch), id };
    const rebuilt = createSceneGraph(engine, next, options);
    if (!rebuilt.ok) return rebuilt;
    graph.scene.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
    graph.scene.clear();
    graph.scene.add(...rebuilt.scene.children);
    graph.objects.clear();
    for (const [key, value] of rebuilt.objects) graph.objects.set(key, value);
    current = next;
    return { ok: true, scene: structuredClone(current) };
  }
  function resize(nextWidth, nextHeight) {
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(nextWidth, nextHeight, false);
    return { ok: true };
  }
  function dispose() {
    if (disposed) return;
    graph.scene.traverse(object => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
    });
    renderer.dispose();
    disposed = true;
  }
  return { ok: true, scene: graph.scene, camera, renderer, canvas, THREE: graph.THREE, render, updateObject, resize, dispose, spec: () => structuredClone(current), objects: graph.objects };
}
