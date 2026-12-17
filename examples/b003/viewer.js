import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildB003 } from './model.js';

const canvas = document.querySelector('#scene');
const status = document.querySelector('#status');
const variantButton = document.querySelector('#variant');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e8e6df');
scene.add(new THREE.HemisphereLight(0xe9f3ff, 0xb5977c, 2.1));
const sun = new THREE.DirectionalLight(0xffeed4, 2.5);
sun.position.set(-9, 14, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.normalBias = 0.012;
sun.shadow.bias = -0.0001;
scene.add(sun, sun.target);
const camera = new THREE.PerspectiveCamera(36, 1, 0.015, 500);
const controls = new OrbitControls(camera, canvas);
controls.minDistance = 0.08;
controls.maxDistance = 150;
controls.zoomToCursor = true;
const render = () => renderer.render(scene, camera);
controls.addEventListener('change', render);

// 两个版本各构建一次，来回对照时保留相机与共享材质。
const versions = new Map();
let current;
let bounds;
let view = 'overview';
let busy = false;
function frame(mode) {
  view = mode;
  const size = bounds.getSize(new THREE.Vector3());
  const target = bounds.getCenter(new THREE.Vector3());
  const direction = new THREE.Vector3(0.50, 0.32, 1).normalize();
  const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let distance = 0;
  if (mode === 'detail') {
    // 原作 +Z 为店面，取二层窗、板壁和腰檐。
    target.y = bounds.min.y + size.y * 0.57;
    target.z = bounds.max.z - size.z * 0.09;
    direction.set(-0.22, 0.08, 1).normalize();
    distance = Math.max(size.x * 0.22 / camera.aspect, size.y * 0.17) / slope;
  } else {
    // 让包围盒八角都在视锥内，横竖屏分别按更紧的一边留白。
    const right = new THREE.Vector3().crossVectors(camera.up, direction).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right);
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const corner = new THREE.Vector3(x, y, z).multiply(size).multiplyScalar(0.5);
      const half = Math.max(Math.abs(corner.dot(right)) / camera.aspect, Math.abs(corner.dot(up)));
      distance = Math.max(distance, corner.dot(direction) + half * 1.08 / slope);
    }
  }
  controls.target.copy(target);
  camera.position.copy(target).addScaledVector(direction, distance);
  controls.update();
  render();
}
controls.addEventListener('start', () => { view = 'free'; });
function resize() {
  const width = Math.max(1, canvas.clientWidth);
  const height = Math.max(1, canvas.clientHeight);
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  if (bounds && view !== 'free') frame(view);
  else render();
}
new ResizeObserver(resize).observe(canvas);
resize();

async function show(variant) {
  if (busy) throw new Error('模型正在构建');
  busy = true;
  for (const button of document.querySelectorAll('button')) button.disabled = true;
  try {
    if (!versions.has(variant)) {
      const { root } = await buildB003(THREE, { variant });
      if (!root?.isObject3D) throw new Error('构建结果缺少模型');
      const box = new THREE.Box3().setFromObject(root);
      if (box.isEmpty() || !Number.isFinite(box.getBoundingSphere(new THREE.Sphere()).radius)) {
        throw new Error('商铺几何范围无效');
      }
      bounds ??= box;
      const { center, radius } = bounds.getBoundingSphere(new THREE.Sphere());
      sun.target.position.copy(center);
      sun.position.set(-9, 14, 10).add(center);
      Object.assign(sun.shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius });
      sun.shadow.camera.updateProjectionMatrix();
      versions.set(variant, root);
    }
    if (current) scene.remove(current);
    current = versions.get(variant);
    scene.add(current);
    renderer.shadowMap.needsUpdate = true;
    if (versions.size === 1) frame('overview');
    else render();
    canvas.dataset.variant = String(variant);
    variantButton.textContent = variant ? '恢复窗棂' : '改换窗棂';
    status.textContent = (variant ? '改后' : '原件') + ' · 拖动旋转，滚轮缩放，右键平移';
  } finally {
    busy = false;
    if (current) for (const button of document.querySelectorAll('button')) button.disabled = false;
  }
}

function capture() {
  if (!current || busy) throw new Error('尚未就绪');
  render();
  let mappedMeshes = 0;
  current.traverseVisible(node => {
    if (node.isMesh && node.material.map?.isTexture && node.geometry.hasAttribute('uv')) mappedMeshes++;
  });
  return {
    image: canvas.toDataURL('image/png'), view, variant: canvas.dataset.variant === 'true', mappedMeshes,
    camera: [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements],
    triangles: renderer.info.render.triangles,
  };
}
document.querySelector('#overview').onclick = () => frame('overview');
document.querySelector('#detail').onclick = () => frame('detail');
variantButton.onclick = () => show(canvas.dataset.variant !== 'true').catch(error => {
  status.textContent = '改件失败，请重试。';
  console.error(error);
});
document.querySelector('#capture').onclick = () => {
  const { image, view, variant } = capture();
  const link = document.createElement('a');
  link.href = image;
  link.download = 'b003-' + view + (variant ? '-modified' : '') + '.png';
  link.click();
};
await show(false);
window.b003 = Object.freeze({ capture });
