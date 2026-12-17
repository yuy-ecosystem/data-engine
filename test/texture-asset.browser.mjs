import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

test('浏览器贴图解码与真实渲染', { skip: process.env.RUN_TEXTURE_BROWSER_TEST !== '1' }, async () => {
const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = resolve(process.env.DEMO_ARTIFACT_DIR || 'work/registered-image-texture');
const moduleSource = process.env.PLAYWRIGHT_MODULE || process.env.B003_PLAYWRIGHT_MODULE || 'playwright';
const moduleUrl = /^[a-z][a-z\d+.-]*:\/\//i.test(moduleSource)
  ? moduleSource
  : (isAbsolute(moduleSource) || /^[a-z]:[\\/]/i.test(moduleSource) || /^\.\.?[\\/]/.test(moduleSource))
    ? pathToFileURL(resolve(moduleSource)).href
    : moduleSource;
const { chromium } = await import(moduleUrl);
await mkdir(output, { recursive: true });

const server = spawn(process.execPath, ['tools/serve-browser-demo.js'], {
  cwd: root,
  env: { ...process.env, PORT: '0', DEMO_ENTRY: 'personal' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
let browser;

try {
  const base = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('个人模型服务启动超时 ' + stderr)), 10000);
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error('服务提前退出 ' + code + ' ' + stderr)); });
    server.stdout.on('data', chunk => {
      const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) { clearTimeout(timer); resolveUrl(match[0]); }
    });
  });

  browser = await chromium.launch({
    headless: true,
    ...(process.env.B003_BROWSER_EXECUTABLE ? { executablePath: process.env.B003_BROWSER_EXECUTABLE } : {}),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.demo && document.querySelector('#status')?.textContent.includes('场景已渲染'));

  const report = await page.evaluate(async () => {
    const { createEngine, createScene, createSceneGraph } = await import('/src/browser.js');
    const engine = createEngine();
    const owner = 'registered-image-browser-test';
    const hash = 'a'.repeat(64);
    const source = document.createElement('canvas');
    source.width = 2;
    source.height = 2;
    const sourceContext = source.getContext('2d');
    const pixels = sourceContext.createImageData(2, 2);
    pixels.data.set([
      240, 32, 24, 255, 24, 220, 32, 255,
      32, 64, 240, 255, 240, 220, 24, 255,
    ]);
    sourceContext.putImageData(pixels, 0, 0);
    const content = source.toDataURL('image/png');
    const assets = {
      resolve(requestedHash) {
        return requestedHash === hash
          ? { kind: 'image', mime: 'image/png', content, name: '四格测试贴图', license: 'CC0-1.0' }
          : { ok: false, code: 'not-found' };
      },
    };
    const registration = engine.registerMaterial({
      id: 'registered-image-material',
      color: '#ffffff',
      roughness: 1,
      texture: { asset: hash },
    }, owner);
    if (!registration.ok) throw new Error(JSON.stringify(registration));
    const recipe = {
      format: 'qpet-recipe',
      recipeVersion: 1,
      generator: 'qpet-recipe-build@1.0.0',
      seed: 1,
      budget: { nodes: 16, depth: 4, triangles: 1000 },
      root: {
        type: 'PlaneGeometry',
        material: 'registered-image-material',
        parameters: { width: 2.6, height: 2.2 },
      },
    };
    const spec = {
      format: 'data-engine-scene',
      version: 1,
      objects: [{ id: 'registered-image-plane', recipe, position: [0, 0.7, 0] }],
    };
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 280;
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:360px;height:280px';
    document.body.appendChild(canvas);
    const view = createScene(engine, spec, { canvas, width: 360, height: 280, assets, background: '#202830' });
    if (!view.ok) throw new Error(JSON.stringify(view.errors));
    window.__registeredImageView = view;

    const missingHash = 'b'.repeat(64);
    const missingRegistration = engine.registerMaterial({
      id: 'missing-image-material',
      color: '#ffffff',
      texture: { asset: missingHash },
    }, owner);
    if (!missingRegistration.ok) throw new Error(JSON.stringify(missingRegistration));
    const missing = createSceneGraph(engine, {
      ...spec,
      objects: [{ id: 'missing-image-plane', recipe: { ...recipe, root: { ...recipe.root, material: 'missing-image-material' } }, position: [0, 0.7, 0] }],
    }, { assets });

    const brokenHash = 'c'.repeat(64);
    const brokenRegistration = engine.registerMaterial({
      id: 'broken-image-material',
      color: '#ffffff',
      texture: { asset: brokenHash },
    }, owner);
    if (!brokenRegistration.ok) throw new Error(JSON.stringify(brokenRegistration));
    const broken = createSceneGraph(engine, {
      ...spec,
      objects: [{ id: 'broken-image-object', recipe: { ...recipe, root: { ...recipe.root, material: 'broken-image-material' } }, position: [0, 0.7, 0] }],
    }, { assets: { resolve(requestedHash) {
      return requestedHash === brokenHash
        ? { kind: 'image', mime: 'image/png', content: 'data:image/png;base64,iVBORw0KGgo=', name: '损坏测试图', license: 'CC0-1.0' }
        : assets.resolve(requestedHash);
    } } });
    const brokenReady = await broken.ready;

    return {
      missing: { ok: missing.ok, errors: missing.errors },
      broken: { ok: broken.ok, ready: brokenReady },
      canvasWebgl: Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl')),
    };
  });

  assert.equal(report.canvasWebgl, true, '场景画布没有 WebGL 上下文');
  assert.equal(report.missing.ok, false, '缺失贴图不能作为成功场景返回');
  assert.ok(report.missing.errors.some(error =>
    error.code === 'texture-asset-missing' && error.path.includes('missing-image-plane')),
    JSON.stringify(report.missing.errors));
  assert.equal(report.broken.ok, true, '损坏图片场景应返回可观察的初始构建结果');
  assert.equal(report.broken.ready.ok, false, '损坏图片不能通过最终就绪状态');
  assert.ok(report.broken.ready.errors.some(error =>
    error.code === 'texture-asset-decode' && error.path.includes('broken-image-object')),
    JSON.stringify(report.broken.ready.errors));

  await page.waitForFunction(() => {
    const view = window.__registeredImageView;
    const material = view?.objects.get('registered-image-plane')?.children[0]?.material;
    return material?.userData?.jzTexture?.state === 'ready';
  }, null, { timeout: 10000 });
  const rendered = await page.evaluate(() => {
    const view = window.__registeredImageView;
    const material = view.objects.get('registered-image-plane').children[0].material;
    const textureSize = [material.map.image.naturalWidth || material.map.image.width, material.map.image.naturalHeight || material.map.image.height];
    view.render();
    const textured = view.canvas.toDataURL('image/png');
    const texturedCanvas = document.createElement('canvas');
    texturedCanvas.width = view.canvas.width;
    texturedCanvas.height = view.canvas.height;
    const texturedContext = texturedCanvas.getContext('2d', { willReadFrequently: true });
    texturedContext.drawImage(view.canvas, 0, 0);
    const texturedPixels = texturedContext.getImageData(0, 0, texturedCanvas.width, texturedCanvas.height).data;
    material.map = null;
    material.color.set('#ffffff');
    material.needsUpdate = true;
    view.render();
    const plainCanvas = document.createElement('canvas');
    plainCanvas.width = view.canvas.width;
    plainCanvas.height = view.canvas.height;
    const plainContext = plainCanvas.getContext('2d', { willReadFrequently: true });
    plainContext.drawImage(view.canvas, 0, 0);
    const plainPixels = plainContext.getImageData(0, 0, plainCanvas.width, plainCanvas.height).data;
    let changed = 0;
    const colors = new Set();
    for (let i = 0; i < texturedPixels.length; i += 4) {
      if (Math.abs(texturedPixels[i] - plainPixels[i]) +
          Math.abs(texturedPixels[i + 1] - plainPixels[i + 1]) +
          Math.abs(texturedPixels[i + 2] - plainPixels[i + 2]) > 20) changed++;
      if (i % (4 * 31) === 0) colors.add(texturedPixels[i] + ',' + texturedPixels[i + 1] + ',' + texturedPixels[i + 2]);
    }
    view.dispose();
    return { textureState: material.userData.jzTexture.state, textureSize, changed, colors: colors.size, image: textured };
  });
  assert.equal(rendered.textureState, 'ready');
  assert.deepEqual(rendered.textureSize, [2, 2]);
  assert.ok(rendered.changed > 1000, '图片贴图没有改变实际 WebGL 像素');
  assert.ok(rendered.colors > 8, 'WebGL 画面没有呈现贴图颜色变化');
  await writeFile(resolve(output, 'registered-image-texture.png'), Buffer.from(rendered.image.split(',')[1], 'base64'));
  assert.deepEqual(errors, [], '浏览器出现错误 ' + errors.join(' | '));
  console.log(JSON.stringify({
    result: 'passed',
    browser: browser.version(),
    rendering: 'WebGL / SwiftShader',
    textureState: rendered.textureState,
    textureSize: rendered.textureSize,
    changedPixels: rendered.changed,
    sampledColors: rendered.colors,
    missingTexture: report.missing.errors[0],
    brokenTexture: report.broken.ready.errors[0],
    screenshot: resolve(output, 'registered-image-texture.png'),
  }, null, 2));
} finally {
  await browser?.close();
  server.kill();
}
});
