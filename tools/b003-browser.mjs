import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const output = resolve(process.env.DEMO_ARTIFACT_DIR || 'work/b003-evidence');
await mkdir(output, { recursive: true });
const { chromium } = await import(process.env.B003_PLAYWRIGHT_MODULE || 'playwright');
const server = spawn(process.execPath, ['tools/serve-browser-demo.js'], {
  cwd: root, env: { ...process.env, PORT: '0', DEMO_ENTRY: '' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
});
let browser;
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const errors = [];
const results = {};
try {
  const base = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error('服务启动超时 ' + stderr)), 10000);
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error('服务提前退出 ' + code)); });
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(response.status() + ' ' + response.url()); });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.b003 || document.querySelector('#status').textContent.includes('失败'), null, { timeout: 60000 });
  assert.deepEqual(errors, [], '商铺加载失败');

  async function capture(name) {
    const frame = await page.evaluate(() => window.b003.capture());
    assert.ok(frame.triangles > 0, name + ' 没有渲染几何');
    assert.ok(frame.mappedMeshes > 0, name + ' 未绑定纹理和纹理坐标');
    const bytes = Buffer.from(frame.image.split(',')[1], 'base64');
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const stats = await page.evaluate(async image => {
      const img = new Image(); img.src = image; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      const colors = new Set();
      let varied = 0;
      for (let i = 0; i < data.length; i += 4 * 37) {
        colors.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
        if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 15) varied++;
      }
      return { width: c.width, height: c.height, colors: colors.size, varied };
    }, frame.image);
    assert.ok(stats.width >= 300 && stats.height >= 200 && stats.colors > 32 && stats.varied > 100, name + ' 画布为空或内容不足');
    await writeFile(resolve(output, name + '.png'), bytes);
    results[name] = { ...stats, variant: frame.variant, triangles: frame.triangles, mappedMeshes: frame.mappedMeshes };
    return frame;
  }
  const overview = await capture('overview');
  await page.locator('#detail').click();
  const detail = await capture('detail-before');
  assert.ok(detail.image !== overview.image, '近景按钮没有改变画面');
  assert.equal(detail.variant, false);
  await page.locator('#variant').click();
  await page.waitForFunction(() => document.querySelector('#scene').dataset.variant === 'true' && !document.querySelector('#variant').disabled);
  const changed = await capture('detail-after');
  assert.equal(changed.variant, true);
  assert.deepEqual(changed.camera, detail.camera, '改件改变了对照镜头');
  const changedPixels = await page.evaluate(async ([before, after]) => {
    const data = await Promise.all([before, after].map(async src => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    }));
    let changed = 0;
    for (let i = 0; i < data[0].length; i += 4) {
      if (Math.abs(data[0][i] - data[1][i]) + Math.abs(data[0][i + 1] - data[1][i + 1]) + Math.abs(data[0][i + 2] - data[1][i + 2]) > 12) changed++;
    }
    return changed;
  }, [detail.image, changed.image]);
  assert.ok(changedPixels > 10, '改件后模型像素未发生有效变化');
  results.changedPixels = changedPixels;
  await page.locator('#overview').click();
  await capture('overview-after');
  await page.locator('#detail').click();
  await page.locator('#variant').click();
  await page.waitForFunction(() => document.querySelector('#scene').dataset.variant === 'false');
  assert.ok((await page.evaluate(() => window.b003.capture())).image === detail.image, '恢复原件后画面不一致');

  const rect = await page.locator('#scene').boundingBox();
  const original = await page.evaluate(() => window.b003.capture().camera);
  await page.mouse.move(rect.x + rect.width * .5, rect.y + rect.height * .5);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * .65, rect.y + rect.height * .55, { steps: 5 });
  await page.mouse.up();
  const rotated = await page.evaluate(() => window.b003.capture().camera);
  assert.notDeepEqual(rotated, original, '鼠标旋转无效');
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(150);
  assert.notDeepEqual(await page.evaluate(() => window.b003.capture().camera), rotated, '滚轮近看无效');

  const downloadWait = page.waitForEvent('download');
  await page.locator('#capture').click();
  const download = await downloadWait;
  await download.saveAs(resolve(output, 'download.png'));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#overview').click();
  await page.waitForTimeout(100);
  await capture('portrait-overview');
  assert.ok(await page.locator('#variant').isVisible(), '窄屏改件入口不可见');
  assert.deepEqual(errors, [], '浏览器存在加载或执行错误');
  results.result = 'passed';
  results.browser = browser.version();
  results.rendering = 'Chromium WebGL / SwiftShader';
  await writeFile(resolve(output, 'summary.json'), JSON.stringify(results, null, 2));
  console.log('B003 浏览器回归通过 ' + output);
} catch (error) {
  await writeFile(resolve(output, 'failure.json'), JSON.stringify({ message: error.message, errors, results }, null, 2));
  throw error;
} finally {
  await browser?.close();
  server.kill();
}
