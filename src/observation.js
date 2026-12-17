import * as DefaultThree from 'three';

const MAX_FRAMES = 8;
const FRAME_TTL_MS = 120_000;
const MAX_MESHES = 512;
const MAX_GEOMETRY_BYTES = 32 * 1024 * 1024;
let nextFrameId = 0;

/**
 * 为 createScene() 返回的视图提供真实画面截取和同帧几何反查。
 * frameRef 只在本 observer 内有效，缓存有数量和时间上限。
 */
export function createObserver(view) {
  const frames = new Map();
  let disposed = false;
  const THREE = view?.THREE || DefaultThree;

  function capture({ revision, focusId } = {}) {
    const unavailable = validateView(view, disposed, revision);
    if (unavailable) return unavailable;
    const { scene, camera, renderer, canvas } = view;
    const originalCamera = cloneCamera(camera, THREE);
    if (!originalCamera) return fail('camera-unavailable');

    const fingerprintBefore = sceneFingerprint(scene, originalCamera, view.objects, THREE);
    let shotCamera = originalCamera;
    if (focusId !== undefined && focusId !== null) {
      const target = view.objects?.get?.(String(focusId));
      if (!target) return fail('focus-object-missing', { objectId: String(focusId) });
      shotCamera = focusCamera(target, originalCamera, THREE);
    }

    let image;
    try {
      renderer.render(scene, shotCamera);
      image = canvas.toDataURL('image/png');
    } catch (error) {
      try { renderer.render(scene, originalCamera); } catch {}
      return fail('capture-unavailable', { message: error?.message || String(error) });
    }
    try {
      // 截近景时把可见画布恢复到原机位，避免影响宿主当前视图。
      if (shotCamera !== originalCamera) renderer.render(scene, originalCamera);
    } catch (error) {
      return fail('view-restore-failed', { message: error?.message || String(error) });
    }
    if (typeof image !== 'string' || !image.startsWith('data:image/png')) return fail('png-unavailable');

    const snapshot = snapshotMeshes(scene, view.objects, THREE);
    if (!snapshot.ok) return snapshot;
    const fingerprintAfter = sceneFingerprint(scene, originalCamera, view.objects, THREE);
    if (fingerprintBefore !== fingerprintAfter) return fail('scene-changed-during-capture');

    const frameRef = `frame-${Date.now().toString(36)}-${(++nextFrameId).toString(36)}`;
    const now = Date.now();
    const width = canvas.width;
    const height = canvas.height;
    const record = {
      frameRef, revision, image, width, height, createdAt: now, expiresAt: now + FRAME_TTL_MS,
      fingerprint: fingerprintAfter, camera: cloneCamera(shotCamera, THREE), meshes: snapshot.meshes,
      focusId: focusId == null ? null : String(focusId),
    };
    frames.set(frameRef, record);
    pruneFrames();
    return { ok: true, frameRef, image, width, height, revision, ...(record.focusId ? { focusId: record.focusId } : {}) };
  }

  function pick({ frameRef, x, y, revision } = {}) {
    if (disposed) return fail('observer-disposed');
    const record = frames.get(String(frameRef || ''));
    if (!record || record.expiresAt <= Date.now()) {
      if (record) dropFrame(record.frameRef);
      return fail('frame-expired-or-unknown');
    }
    const unavailable = validateView(view, disposed, revision);
    if (unavailable) return unavailable;
    if (revision !== record.revision) return fail('revision-mismatch', { frameRevision: record.revision });
    if (!(Number.isFinite(x) && Number.isFinite(y) && x >= 0 && x <= 1 && y >= 0 && y <= 1)) return fail('normalized-point-required');
    const liveFingerprint = sceneFingerprint(view.scene, cloneCamera(view.camera, THREE), view.objects, THREE);
    if (liveFingerprint !== record.fingerprint) return fail('frame-stale');
    const raycaster = new THREE.Raycaster();
    raycaster.layers.mask = record.camera.layers.mask;
    raycaster.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), record.camera);
    let hits;
    try { hits = raycaster.intersectObjects(record.meshes, false); }
    catch { return fail('raycast-unavailable'); }
    for (const hit of hits) {
      const material = Array.isArray(hit.object.material)
        ? hit.object.material[hit.face?.materialIndex || 0]
        : hit.object.material;
      if (!material || material.visible === false) continue;
      return {
        ok: true, frameRef: record.frameRef, revision: record.revision,
        objectId: hit.object.userData.observerObjectId,
        point: [hit.point.x, hit.point.y, hit.point.z], distance: hit.distance,
        faceIndex: hit.faceIndex, materialIndex: hit.face?.materialIndex || 0,
      };
    }
    return fail('no-geometric-hit', { frameRef: record.frameRef });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const record of frames.values()) releaseRecord(record);
    frames.clear();
  }

  function pruneFrames() {
    const now = Date.now();
    for (const record of frames.values()) if (record.expiresAt <= now) dropFrame(record.frameRef);
    while (frames.size > MAX_FRAMES) dropFrame(frames.keys().next().value);
  }
  function dropFrame(ref) {
    const record = frames.get(ref);
    if (record) releaseRecord(record);
    frames.delete(ref);
  }

  return { capture, pick, dispose };
}

function validateView(view, disposed, revision) {
  if (disposed) return fail('observer-disposed');
  if (revision === undefined || revision === null || !(typeof revision === 'string' || Number.isFinite(revision))) return fail('revision-required');
  if (!view?.scene?.traverse || !view?.camera || !view?.renderer?.render || !view?.canvas?.toDataURL) return fail('runtime-scene-camera-renderer-required');
  if (view.renderer.getContext?.().isContextLost?.()) return fail('webgl-context-lost');
  return null;
}

function cloneCamera(camera, THREE) {
  if (!camera?.isCamera) return null;
  const copy = camera.clone();
  copy.matrix.copy(camera.matrix);
  copy.matrixWorld.copy(camera.matrixWorld);
  copy.matrixWorldInverse.copy(camera.matrixWorldInverse);
  copy.projectionMatrix.copy(camera.projectionMatrix);
  copy.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  copy.layers.mask = camera.layers.mask;
  copy.near = camera.near;
  copy.far = camera.far;
  return copy;
}

function focusCamera(target, source, THREE) {
  const camera = source.clone();
  const bounds = new THREE.Box3().setFromObject(target);
  const center = bounds.getCenter(new THREE.Vector3());
  const sphere = bounds.getBoundingSphere(new THREE.Sphere());
  const distance = Math.max(sphere.radius * 2.8, 0.5);
  const direction = source.position.clone().sub(source.getWorldDirection(new THREE.Vector3()).add(source.position)).normalize();
  camera.position.copy(center).addScaledVector(direction, distance);
  camera.up.copy(source.up);
  camera.lookAt(center);
  if (camera.isPerspectiveCamera) {
    const aspect = camera.aspect || 1;
    const halfFov = THREE.MathUtils.degToRad(camera.fov) / 2;
    const fit = sphere.radius / Math.sin(halfFov);
    camera.position.copy(center).addScaledVector(direction, Math.max(fit * 1.2, distance) / Math.min(1, aspect));
  }
  camera.updateMatrixWorld(true);
  camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
  camera.updateProjectionMatrix();
  return camera;
}

function sceneFingerprint(scene, camera, objects, THREE) {
  if (!camera) return 'camera-unavailable';
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld(true);
  const entries = [];
  scene.traverse(object => {
    if (!object.isMesh) return;
    const id = objectId(object, objects);
    const geometry = object.geometry;
    const attrs = geometry?.attributes || {};
    entries.push([
      id, isEffectivelyVisible(object), object.layers.mask, object.matrixWorld.elements,
      geometry?.drawRange, geometry?.groups,
      ...Object.keys(attrs).sort().map(key => [key, attrs[key].itemSize, attrs[key].normalized, Array.from(attrs[key].array || [])]),
      geometry?.index ? Array.from(geometry.index.array) : null,
      materialState(object.material),
    ]);
  });
  return JSON.stringify([camera.matrixWorld.elements, camera.projectionMatrix.elements, camera.layers.mask, entries]);
}

function snapshotMeshes(scene, objects, THREE) {
  const meshes = [];
  let bytes = 0;
  let issue = null;
  scene.traverse(object => {
    if (issue || !object.isMesh || !object.geometry || !isEffectivelyVisible(object)) return;
    if (object.isSkinnedMesh || object.isInstancedMesh || object.geometry.morphAttributes && Object.keys(object.geometry.morphAttributes).length) {
      issue = fail('unsupported-dynamic-geometry'); return;
    }
    if (meshes.length >= MAX_MESHES) { issue = fail('geometry-budget-exceeded'); return; }
    const geometry = object.geometry.clone();
    for (const attribute of Object.values(geometry.attributes)) bytes += attribute.array?.byteLength || 0;
    bytes += geometry.index?.array?.byteLength || 0;
    if (bytes > MAX_GEOMETRY_BYTES) { geometry.dispose(); issue = fail('geometry-budget-exceeded'); return; }
    const materials = Array.isArray(object.material) ? object.material.map(cloneMaterial) : cloneMaterial(object.material);
    const mesh = new THREE.Mesh(geometry, materials);
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(object.matrixWorld);
    mesh.matrixWorld.copy(object.matrixWorld);
    mesh.layers.mask = object.layers.mask;
    mesh.userData.observerObjectId = objectId(object, objects);
    meshes.push(mesh);
  });
  if (issue) { for (const mesh of meshes) releaseMesh(mesh); return issue; }
  if (!meshes.length) return fail('no-pickable-geometry');
  return { ok: true, meshes };
}

function objectId(mesh, objects) {
  for (let node = mesh; node; node = node.parent) {
    for (const [id, group] of objects || []) if (group === node) return String(id);
  }
  return null;
}
function isEffectivelyVisible(object) {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
}
function materialState(material) {
  return (Array.isArray(material) ? material : [material]).map(item => item && [item.visible, item.opacity, item.transparent, item.side]);
}
function cloneMaterial(material) { return material?.clone ? material.clone() : material; }
function releaseMesh(mesh) {
  mesh.geometry?.dispose();
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material?.dispose?.();
}
function releaseRecord(record) { for (const mesh of record.meshes) releaseMesh(mesh); }
function fail(code, extra = {}) { return { ok: false, error: { code, ...extra } }; }
