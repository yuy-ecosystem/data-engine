import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const output = resolve(process.env.DEMO_ARTIFACT_DIR || 'work/personal-model-evidence');
await mkdir(output, { recursive: true });
const server = spawn(process.execPath, ['tools/serve-browser-demo.js'], {
  cwd: root, env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'],
});
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
let browser;
try {
  const base = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error(`本地演示服务启动超时 ${stderr}`)), 10000);
    server.stdout.on('data', chunk => {
      const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) { clearTimeout(timer); resolveUrl(match[0]); }
    });
    server.once('error', error => { clearTimeout(timer); reject(error); });
    server.once('exit', code => { clearTimeout(timer); reject(new Error(`服务退出 ${code} ${stderr}`)); });
  });
  browser = await chromium.launch({ headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.demo && document.querySelector('#status')?.textContent.includes('场景已渲染'));
  assert.equal(await page.locator('#scene').evaluate(canvas => canvas.getContext('webgl2') || canvas.getContext('webgl') ? 'webgl' : 'none'), 'webgl');

  const capture = async (name, options) => {
    const frame = await page.evaluate(options => window.demo.capture(options), options);
    assert.equal(frame.ok, true, `${name} 截图失败`);
    const bytes = Buffer.from(frame.image.split(',')[1], 'base64');
    assert.deepEqual([...bytes.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    const pixels = await page.evaluate(async data => {
      const image = new Image(); image.src = data; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
      const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0);
      const values = context.getImageData(0, 0, canvas.width, canvas.height).data;
      const colors = new Set(); for (let i = 0; i < values.length; i += 4 * 97) colors.add(`${values[i]},${values[i+1]},${values[i+2]}`);
      return { width: image.width, height: image.height, colors: colors.size };
    }, frame.image);
    assert.ok(pixels.width > 0 && pixels.height > 0 && pixels.colors > 1, `${name} 画面空白或纯色`);
    await writeFile(resolve(output, `${name}.png`), bytes);
    return frame;
  };
  const pickMain = async frame => {
    for (let yi = 1; yi < 10; yi++) for (let xi = 1; xi < 10; xi++) {
      const result = await page.evaluate(({ frameRef, revision, x, y }) => window.demo.pick({ frameRef, revision, x, y }),
        { frameRef: frame.frameRef, revision: frame.revision, x: xi / 10, y: yi / 10 });
      if (result.ok && result.objectId === 'window-main') return result;
    }
    throw new Error(`未能从 ${frame.focusId ? '近景' : '全景'} 同帧拾取主窗`);
  };

  const beforeScene = await page.evaluate(() => window.demo.snapshot());
  const before = await capture('before-overview', {});
  await pickMain(before);
  const closeup = await capture('before-closeup', { focusId: 'window-main' });
  await pickMain(closeup);
  const edited = await page.evaluate(() => window.demo.setMainParameters({ mainWidth: 1.7, barCount: 5 }));
  assert.equal(edited.ok, true);
  assert.equal((await page.evaluate(() => window.demo.snapshot())).objects[2].id, beforeScene.objects[2].id);
  assert.equal((await page.evaluate(() => window.demo.accept({ revision: window.demo.context().revision }))).ok, true);
  const acceptedScene = await page.evaluate(() => window.demo.snapshot());
  assert.deepEqual(acceptedScene.objects[2], beforeScene.objects[2], '相邻实例数据被修改');
  const after = await capture('after-overview', {});
  assert.notEqual(after.image, before.image, '采用修改后画面未发生变化');
  assert.equal((await page.evaluate(() => window.demo.save())).ok, true, '保存失败');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.demo && document.querySelector('#status')?.textContent.includes('场景已渲染'));
  const restored = await page.evaluate(() => window.demo.reload());
  assert.equal(restored.ok, true);
  assert.deepEqual(await page.evaluate(() => window.demo.snapshot()), acceptedScene, '刷新后存档未恢复');
  assert.equal((await page.evaluate(() => window.demo.setMainParameters({ mainWidth: 1.55 }))).ok, true, '恢复后不能继续编辑');
  assert.equal((await page.evaluate(() => window.demo.accept({ revision: window.demo.context().revision }))).ok, true);
  await page.locator('details').evaluate(element => { element.open = true; });
  const downloadWait = page.waitForEvent('download');
  await page.locator('#export').click();
  const download = await downloadWait;
  const jsonPath = resolve(output, 'scene-revision-example.json');
  await download.saveAs(jsonPath);
  const example = JSON.parse(await readFile(jsonPath, 'utf8'));
  assert.equal(example.targetId, 'window-main');
  assert.deepEqual(example.before.objects[2], example.after.objects[2], '导出示例改动了邻项');
  assert.deepEqual(pageErrors, [], `浏览器运行时错误 ${pageErrors.join(' | ')}`);
  await writeFile(resolve(output, 'summary.json'), JSON.stringify({ result: 'passed', browser: 'Playwright Chromium', webgl: 'SwiftShader', checks: ['overview-and-closeup-png', 'same-frame-main-window-pick', 'accepted-edit-and-neighbor-preservation', 'reload-and-continue-edit', 'local-json-export'] }, null, 2));
  console.log(`浏览器回归通过，证据目录 ${output}`);
} finally {
  await browser?.close();
  server.kill();
}
