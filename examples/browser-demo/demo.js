import { createEngine, createScene, serializeScene, deserializeScene } from '/src/browser.js';

const owner = 'browser-demo';
const engine = createEngine();
const materialEntries = [
  { id: 'demo-plaster', color: '#d0c5aa', roughness: 0.94 },
  { id: 'demo-wood', color: '#65462e', roughness: 0.78 },
  { id: 'demo-glass', color: '#416676', roughness: 0.28, metalness: 0.08 },
];
for (const entry of materialEntries) requireOk(engine.registerMaterial(entry, owner));

requireOk(engine.registerPrimitive({
  id: 'DemoBlockGeometry',
  label: '示例构件 / Demo block',
  params: {
    width: { kind: 'number', def: 0.1, min: 0.02, max: 8 },
    height: { kind: 'number', def: 0.1, min: 0.02, max: 8 },
    depth: { kind: 'number', def: 0.08, min: 0.02, max: 2 },
  },
  triangles: () => 12,
  build: ({ THREE: T, p }) => new T.BoxGeometry(p.width, p.height, p.depth),
}, owner));

requireOk(engine.registerOperator({
  name: 'demoVerticalBars',
  params: ['count', 'width', 'height', 'depth', 'thickness', 'margin', 'material'],
  template: {
    $each: {
      over: { $range: [0, { $param: 'count' }] },
      as: 'i',
      child: {
        type: 'transform',
        transform: { position: [{ $expr: 'margin+(i+1)*width/(count+1)' }, 0, 0] },
        child: {
          type: 'DemoBlockGeometry',
          material: { $param: 'material' },
          parameters: {
            width: { $param: 'thickness' },
            height: { $param: 'height' },
            depth: { $param: 'depth' },
          },
        },
      },
    },
  },
}, owner));

const sceneCanvas = document.querySelector('#scene');
const widthControl = document.querySelector('#width');
const barsControl = document.querySelector('#bars');
const widthValue = document.querySelector('#width-value');
const barsValue = document.querySelector('#bars-value');
const status = document.querySelector('#status');
let sceneSpec = makeScene(Number(widthControl.value), Number(barsControl.value));
let view;

function requireOk(result) {
  if (!result?.ok) throw new Error(result?.error?.message || result?.errors?.map(item => item.message).join('; ') || '引擎操作失败 / Engine operation failed');
  return result;
}

function block(width, height, depth, material) {
  return { type: 'DemoBlockGeometry', material, parameters: { width, height, depth } };
}

function recipe(root, seed) {
  return {
    format: 'qpet-recipe', recipeVersion: 1, generator: 'browser-demo@1.0.0', seed,
    budget: { nodes: 128, depth: 12, triangles: 30000 }, root,
  };
}

function makeScene(mainWidth, barCount) {
  const wallWidth = 4.2;
  const wallHeight = 2.8;
  const wallDepth = 0.28;
  const windowHeight = 1.45;
  const frame = 0.09;
  const secondWidth = 1.15;
  const makeWindow = (width, bars, seed) => recipe({
    type: 'merge',
    children: [
      block(frame, windowHeight, 0.12, 'demo-wood'),
      { type: 'transform', transform: { position: [width - frame, 0, 0] }, child: block(frame, windowHeight, 0.12, 'demo-wood') },
      { type: 'transform', transform: { position: [width / 2 - frame / 2, windowHeight / 2 - frame / 2, 0] }, child: block(width, frame, 0.12, 'demo-wood') },
      { type: 'transform', transform: { position: [width / 2 - frame / 2, -windowHeight / 2 + frame / 2, 0] }, child: block(width, frame, 0.12, 'demo-wood') },
      { type: 'transform', transform: { position: [width / 2 - frame / 2, 0, -0.035] }, child: block(width - frame * 1.4, windowHeight - frame * 1.4, 0.045, 'demo-glass') },
      { type: 'transform', transform: { position: [width / 2 - frame / 2, 0, 0.025] }, child: block(frame * 0.75, windowHeight - frame * 2, 0.1, 'demo-wood') },
      { $op: { name: 'demoVerticalBars', args: { count: bars, width: width - frame * 2, height: windowHeight - frame * 2, depth: 0.1, thickness: 0.035, margin: frame, material: 'demo-wood' } } },
      { type: 'transform', transform: { position: [width / 2 - frame / 2, 0, 0.03] }, child: block(width - frame * 2, 0.045, 0.1, 'demo-wood') },
    ],
  }, seed);
  const leftX = -0.78;
  const rightX = 1.02;
  const sillY = 0.92;
  const wallChildren = [block(wallWidth, wallHeight, wallDepth, 'demo-plaster')];
  const wallRecipe = recipe(wallChildren.length === 1 ? wallChildren[0] : { type: 'merge', children: wallChildren }, 31);
  return {
    format: 'data-engine-scene', version: 1,
    objects: [
      { id: 'wall-main', recipe: wallRecipe },
      { id: 'window-main', recipe: makeWindow(mainWidth, barCount, 32), position: [leftX, sillY, wallDepth / 2 + 0.075] },
      { id: 'window-side', recipe: makeWindow(secondWidth, 2, 33), position: [rightX, sillY, wallDepth / 2 + 0.075] },
    ],
  };
}

function setReadouts() {
  widthValue.value = `${Number(widthControl.value).toFixed(2)} m`;
  barsValue.value = barsControl.value;
}

function fitCanvas() {
  const rect = sceneCanvas.getBoundingClientRect();
  if (!view || rect.width <= 0 || rect.height <= 0) return;
  requireOk(view.resize(rect.width, rect.height));
  requireOk(view.render());
}

function replaceView(nextSpec) {
  view?.dispose();
  const created = createScene(engine, nextSpec, { canvas: sceneCanvas, width: sceneCanvas.clientWidth, height: sceneCanvas.clientHeight, background: 0xdce8ed });
  requireOk(created);
  view = created;
  view.camera.position.set(5.8, 3.6, 7.7);
  view.camera.lookAt(0, 0.45, 0);
  requireOk(view.render());
}

function updateMainWindow() {
  const nextWidth = Number(widthControl.value);
  const nextBars = Number(barsControl.value);
  const nextRecipe = makeScene(nextWidth, nextBars).objects[1].recipe;
  const result = requireOk(view.updateObject('window-main', { recipe: nextRecipe }));
  sceneSpec = result.scene;
  requireOk(view.render());
  setReadouts();
  status.textContent = `主窗参数已更新 · ${nextWidth.toFixed(2)} m · ${nextBars} 根竖棂 / Main window updated`;
}

widthControl.addEventListener('input', updateMainWindow);
barsControl.addEventListener('input', updateMainWindow);
document.querySelector('#save').addEventListener('click', () => {
  const encoded = serializeScene(view.spec());
  if (typeof encoded !== 'string') throw new Error(encoded.error?.message || '场景序列化失败 / Scene serialization failed');
  localStorage.setItem('data-engine-browser-demo-scene', encoded);
  status.textContent = `已保存 ${new TextEncoder().encode(encoded).length} 字节场景 JSON / Scene JSON saved`;
});
document.querySelector('#load').addEventListener('click', () => {
  const encoded = localStorage.getItem('data-engine-browser-demo-scene');
  if (!encoded) {
    status.textContent = '尚无已保存场景 / No saved scene yet';
    return;
  }
  const restored = requireOk(deserializeScene(encoded));
  requireOk(engine.validateScene(restored.scene));
  const previousSideWindow = JSON.stringify(view.spec().objects.find(item => item.id === 'window-side'));
  const saved = JSON.parse(encoded);
  const savedMain = saved.objects.find(item => item.id === 'window-main');
  const loadedMain = restored.scene.objects.find(item => item.id === 'window-main');
  const loadedSide = restored.scene.objects.find(item => item.id === 'window-side');
  if (JSON.stringify(savedMain) !== JSON.stringify(loadedMain) || previousSideWindow !== JSON.stringify(loadedSide)) {
    throw new Error('读回值与保存值不一致 / Reloaded values do not match');
  }
  sceneSpec = restored.scene;
  widthControl.value = String(findMainWidth(loadedMain.recipe));
  barsControl.value = String(findBarCount(loadedMain.recipe));
  replaceView(sceneSpec);
  setReadouts();
  status.textContent = '读回校验通过，主窗参数一致且副窗保持不变 / Read-back passed; side window unchanged';
});

function findMainWidth(recipeData) {
  const op = recipeData.root.children.find(child => child.$op?.name === 'demoVerticalBars');
  return op?.$op.args.width + 0.18 || Number(widthControl.value);
}

function findBarCount(recipeData) {
  const op = recipeData.root.children.find(child => child.$op?.name === 'demoVerticalBars');
  return op?.$op.args.count || Number(barsControl.value);
}

setReadouts();
replaceView(sceneSpec);
status.textContent = '场景已绘制 / Scene rendered';
new ResizeObserver(fitCanvas).observe(sceneCanvas);
window.addEventListener('beforeunload', () => view?.dispose(), { once: true });
