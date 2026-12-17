import { createEngine, createScene } from '/src/browser.js';
import { model } from './personal-model.js';
import { createStudio, requireOk } from './studio.js';

const engine = createEngine();
model.register(engine);
const canvas = document.querySelector('#scene');
const status = document.querySelector('#status');
const widthControl = document.querySelector('#width');
const barsControl = document.querySelector('#bars');
const image = document.querySelector('#capture');
const studio = createStudio({ engine, model, canvas,
  storage: { getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) },
  createView(spec) {
    const view = requireOk(createScene(engine, spec, { canvas, width: canvas.clientWidth, height: canvas.clientHeight, background: 0xdce8ed }));
    view.camera.position.set(4.8, 3.2, 7.4);
    view.camera.lookAt(0, 1.3, 0);
    return view;
  },
});
let shownFrame;

function announce(message) { status.textContent = message; }
function refresh() {
  const context = studio.context();
  if (context.parameters.mainWidth !== undefined) widthControl.value = String(context.parameters.mainWidth);
  if (context.parameters.barCount !== undefined) barsControl.value = String(context.parameters.barCount);
  document.querySelector('#width-value').value = `${Number(widthControl.value).toFixed(2)} 米`;
  document.querySelector('#bars-value').value = barsControl.value;
  document.querySelector('#selected').textContent = `当前选中 ${context.selectedId}`;
  document.querySelector('#revision').textContent = `版本 ${context.revision} · ${context.hasPreview ? '预览中' : '已采用'}`;
  for (const id of ['accept', 'discard']) document.querySelector(`#${id}`).disabled = !context.hasPreview;
  for (const id of ['save', 'load', 'export']) document.querySelector(`#${id}`).disabled = context.hasPreview;
}
function execute(action, message) {
  try {
    const result = action();
    requireOk(result);
    refresh();
    if (message) announce(message);
    return result;
  } catch (error) { announce(error.message); return { ok: false, error: { message: error.message } }; }
}
function showCapture(options = {}) {
  const frame = requireOk(studio.capture(options));
  shownFrame = frame;
  image.src = frame.image;
  image.hidden = false;
  document.querySelector('#frame-label').textContent = `${options.focusId ? '近景' : '全景'} · ${frame.frameRef}`;
  const download = document.querySelector('#download-frame');
  download.hidden = false;
  download.href = frame.image;
  return frame;
}
async function discover(options = {}) {
  try {
    const { discoverAssets } = await import('/src/discovery.js');
    const result = requireOk(discoverAssets(engine, studio.snapshot(), options));
    document.querySelector('#inventory-result').textContent = result.items.map(item => `${item.kind} · ${item.id}`).join('\n') || '没有匹配的构件';
    announce(`已列出 ${result.items.length} 项能力`);
    return result;
  } catch (error) { announce(error.message); return { ok: false, error: { message: error.message } }; }
}
function downloadExample() {
  const result = studio.exportExample();
  if (!result.ok) return result;
  const url = URL.createObjectURL(new Blob([JSON.stringify(result.example, null, 2)], { type: 'application/json' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: 'scene-revision-example.json' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return result;
}
function previewControls() {
  return studio.setMainParameters({ mainWidth: Number(widthControl.value), barCount: Number(barsControl.value) });
}
widthControl.addEventListener('input', () => execute(previewControls, '主窗预览已生成。检查画面后采用，或撤销预览。'));
barsControl.addEventListener('input', () => execute(previewControls, '主窗预览已生成。检查画面后采用，或撤销预览。'));
document.querySelector('#accept').addEventListener('click', () => execute(() => studio.accept({ revision: studio.context().revision }), '已采用当前主窗预览'));
document.querySelector('#discard').addEventListener('click', () => execute(() => studio.discard({ revision: studio.context().revision }), '已撤销预览'));
document.querySelector('#overview').addEventListener('click', () => execute(() => showCapture(), '已截取全景，点击图片可选中构件'));
document.querySelector('#closeup').addEventListener('click', () => execute(() => showCapture({ focusId: studio.context().selectedId }), '已截取所选构件近景'));
document.querySelector('#save').addEventListener('click', () => execute(() => studio.save(), '已保存采用后的场景'));
document.querySelector('#load').addEventListener('click', () => execute(() => studio.reload(), '已重载存档，可以继续编辑'));
document.querySelector('#inventory').addEventListener('click', () => discover({ limit: 30 }));
document.querySelector('#export').addEventListener('click', () => execute(downloadExample, '已导出本地修改示例，没有发送到外部'));
function select(event, element, frame) {
  const rect = element.getBoundingClientRect();
  return execute(() => studio.pick({ frameRef: frame.frameRef, x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height, revision: studio.context().revision }), '已按图选中构件，编辑目标仍为主窗');
}
canvas.addEventListener('click', event => {
  try { select(event, canvas, requireOk(studio.capture())); } catch (error) { announce(error.message); }
});
image.addEventListener('click', event => { if (shownFrame) select(event, image, shownFrame); });

// 脚本与界面共享同一入口，浏览器工具可读取返回的 PNG 并以对应 frameRef 拾取。
window.demo = Object.freeze({ ...studio,
  setMainParameters: params => execute(() => studio.setMainParameters(params), '已生成主窗预览'),
  preview: request => execute(() => studio.preview(request), '已生成主窗预览'),
  accept: request => execute(() => studio.accept(request), '已采用预览'),
  discard: request => execute(() => studio.discard(request), '已撤销预览'),
  undo: request => execute(() => studio.undo(request), '已撤销上次采用'),
  capture: options => execute(() => showCapture(options)),
  pick: request => execute(() => studio.pick(request)),
  save: () => execute(() => studio.save(), '已保存采用后的场景'),
  reload: () => execute(() => studio.reload(), '已重载存档'),
  discover,
});
const resize = new ResizeObserver(() => { if (canvas.clientWidth && canvas.clientHeight) execute(() => studio.resize(canvas.clientWidth, canvas.clientHeight)); });
resize.observe(canvas);
refresh();
announce('场景已渲染。点击画面选中，调整主窗后检查并采用。');
window.addEventListener('beforeunload', () => { resize.disconnect(); studio.dispose(); }, { once: true });
