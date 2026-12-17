import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createObserver } from '../src/observation.js';
import { createScene } from '../src/scene.js';

test('createScene returns a view that can be passed directly to createObserver', () => {
  const canvas = { width: 320, height: 240, clientWidth: 320, clientHeight: 240, toDataURL: () => 'data:image/png;base64,ZmFrZQ==' };
  class TestRenderer {
    constructor(options) { this.options = options; }
    setPixelRatio(value) { this.pixelRatio = value; }
    setSize(width, height) { this.size = [width, height]; }
    render() {}
    getContext() { return { isContextLost: () => false }; }
    dispose() {}
  }
  const testThree = new Proxy(THREE, { get(target, key) { return key === 'WebGLRenderer' ? TestRenderer : target[key]; } });
  const engine = { THREE, validateScene: () => ({ ok: true }), buildRecipe: () => ({ ok: true, meshes: [{ geometry: new THREE.BoxGeometry(), material: new THREE.MeshBasicMaterial() }] }) };
  const spec = { format: 'data-engine-scene', version: 1, objects: [{ id: 'box', recipe: {} }] };
  const view = createScene(engine, spec, { canvas, THREE: testThree });
  assert.equal(view.ok, true);
  assert.equal(view.canvas, canvas);
  assert.equal(view.THREE, testThree);
  const observer = createObserver(view);
  const frame = observer.capture({ revision: 1, focusId: 'box' });
  assert.equal(frame.ok, true, JSON.stringify(frame));
  const hit = observer.pick({ frameRef: frame.frameRef, x: 0.5, y: 0.5, revision: 1 });
  assert.equal(hit.ok, true, JSON.stringify(hit));
  assert.equal(hit.objectId, 'box');
  observer.dispose();
  view.dispose();
});

function fixture() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.name = 'block-a';
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
  scene.add(group);
  const objects = new Map([['block-a', group]]);
  const canvas = { width: 320, height: 240, toDataURL: type => `data:${type};base64,ZmFrZQ==` };
  const calls = [];
  const renderer = { render: (_scene, shotCamera) => calls.push(shotCamera), getContext: () => ({ isContextLost: () => false }) };
  return { view: { scene, camera, renderer, canvas, objects, THREE }, group, calls };
}

test('capture emits PNG evidence and pick resolves the actual Three box geometry in that frame', () => {
  const { view } = fixture();
  const observer = createObserver(view);
  const frame = observer.capture({ revision: 'r1' });
  assert.equal(frame.ok, true);
  assert.match(frame.image, /^data:image\/png;base64,/);
  assert.deepEqual([frame.width, frame.height, frame.revision], [320, 240, 'r1']);
  const hit = observer.pick({ frameRef: frame.frameRef, x: 0.5, y: 0.5, revision: 'r1' });
  assert.equal(hit.ok, true, JSON.stringify(hit));
  assert.equal(hit.objectId, 'block-a');
  assert.ok(hit.point.every(Number.isFinite));
  observer.dispose();
});

test('pick refuses invalid coordinates, revision drift, changed geometry, and unknown frames', () => {
  const { view, group } = fixture();
  const observer = createObserver(view);
  const frame = observer.capture({ revision: 4 });
  assert.equal(observer.pick({ frameRef: frame.frameRef, x: -0.1, y: 0.5, revision: 4 }).error.code, 'normalized-point-required');
  assert.equal(observer.pick({ frameRef: frame.frameRef, x: 0.5, y: 0.5, revision: 5 }).error.code, 'revision-mismatch');
  group.position.x = 0.7;
  assert.equal(observer.pick({ frameRef: frame.frameRef, x: 0.5, y: 0.5, revision: 4 }).error.code, 'frame-stale');
  assert.equal(observer.pick({ frameRef: 'unknown', x: 0.5, y: 0.5, revision: 4 }).error.code, 'frame-expired-or-unknown');
  observer.dispose();
});

test('focus capture uses a temporary camera and restores the original rendered view', () => {
  const { view, calls } = fixture();
  const originalCamera = view.camera;
  const observer = createObserver(view);
  const frame = observer.capture({ revision: 1, focusId: 'block-a' });
  assert.equal(frame.ok, true);
  assert.equal(frame.focusId, 'block-a');
  assert.equal(view.camera, originalCamera);
  assert.equal(calls.length, 2);
  assert.notEqual(calls[0], originalCamera);
  assert.notEqual(calls[1], originalCamera);
  assert.deepEqual(calls[1].position.toArray(), originalCamera.position.toArray());
  assert.equal(observer.pick({ frameRef: frame.frameRef, x: 0.5, y: 0.5, revision: 1 }).objectId, 'block-a');
  observer.dispose();
});

test('capture and pick report missing revisions, unavailable output, and disposal', () => {
  const { view } = fixture();
  const observer = createObserver(view);
  assert.equal(observer.capture({}).error.code, 'revision-required');
  view.canvas.toDataURL = () => { throw new Error('tainted'); };
  assert.equal(observer.capture({ revision: 1 }).error.code, 'capture-unavailable');
  observer.dispose();
  assert.equal(observer.pick({ frameRef: 'x', x: 0.5, y: 0.5, revision: 1 }).error.code, 'observer-disposed');
  assert.equal(observer.capture({ revision: 1 }).error.code, 'observer-disposed');
});

test('frame references are bounded and camera changes invalidate prior picks', () => {
  const { view } = fixture();
  const observer = createObserver(view);
  const first = observer.capture({ revision: 1 });
  for (let index = 0; index < 8; index++) assert.equal(observer.capture({ revision: 1 }).ok, true);
  assert.equal(observer.pick({ frameRef: first.frameRef, x: 0.5, y: 0.5, revision: 1 }).error.code, 'frame-expired-or-unknown');
  const latest = observer.capture({ revision: 1 });
  view.camera.position.x = 0.25;
  assert.equal(observer.pick({ frameRef: latest.frameRef, x: 0.5, y: 0.5, revision: 1 }).error.code, 'frame-stale');
  observer.dispose();
});
