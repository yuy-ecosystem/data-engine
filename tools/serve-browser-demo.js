import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.env.PORT || 4173);
const allowedFiles = new Map([
  ['/examples/stock-flow.js', resolve(repositoryRoot, 'examples/stock-flow.js')],
  ['/src/browser.js', resolve(repositoryRoot, 'src/browser.js')],
  ['/src/authoring.js', resolve(repositoryRoot, 'src/authoring.js')],
  ['/src/observation.js', resolve(repositoryRoot, 'src/observation.js')],
  ['/src/discovery.js', resolve(repositoryRoot, 'src/discovery.js')],
  ['/src/scene.js', resolve(repositoryRoot, 'src/scene.js')],
  ['/src/serialization.js', resolve(repositoryRoot, 'src/serialization.js')],
  ['/src/model.js', resolve(repositoryRoot, 'src/model.js')],
  ['/src/runtime.js', resolve(repositoryRoot, 'src/runtime.js')],
  ['/src/materials.js', resolve(repositoryRoot, 'src/materials.js')],
  ['/src/vendor/expr-eval.browser.js', resolve(repositoryRoot, 'src/vendor/expr-eval.browser.js')],
  ['/src/vendor/recipe-kernel.browser.js', resolve(repositoryRoot, 'src/vendor/recipe-kernel.browser.js')],
  ['/src/vendor/recipe-build.browser.js', resolve(repositoryRoot, 'src/vendor/recipe-build.browser.js')],
  ['/src/vendor/browser-scope.js', resolve(repositoryRoot, 'src/vendor/browser-scope.js')],
  ['/node_modules/three/build/three.module.js', resolve(repositoryRoot, 'node_modules/three/build/three.module.js')],
  ['/node_modules/three/examples/jsm/controls/OrbitControls.js', resolve(repositoryRoot, 'node_modules/three/examples/jsm/controls/OrbitControls.js')],
]);
// 双窗回归仍可在根页运行，两个示例的完整地址始终可用。
for (const name of ['index.html', 'demo.js', 'style.css', 'personal-model.js', 'studio.js']) {
  const file = resolve(repositoryRoot, 'examples/browser-demo', name);
  if (name !== 'index.html') allowedFiles.set('/' + name, file);
  allowedFiles.set('/examples/browser-demo/' + name, file);
}
allowedFiles.set('/examples/browser-demo/', resolve(repositoryRoot, 'examples/browser-demo/index.html'));
for (const name of ['index.html', 'viewer.js', 'model.js']) {
  allowedFiles.set('/examples/b003/' + name, resolve(repositoryRoot, 'examples/b003', name));
}
allowedFiles.set('/examples/b003/', allowedFiles.get('/examples/b003/index.html'));
allowedFiles.set('/', allowedFiles.get(process.env.DEMO_ENTRY === 'personal' ? '/examples/browser-demo/' : '/examples/b003/'));
const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
]);

function resolveRequest(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\\') || decoded.includes('\0')) return null;
  return allowedFiles.get(decoded) || null;
}

const server = createServer(async (request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }).end('Method not allowed');
    return;
  }
  let pathname;
  try {
    pathname = new URL(request.url, 'http://127.0.0.1').pathname;
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request');
    return;
  }
  const file = resolveRequest(pathname);
  const contentType = file && mimeTypes.get(extname(file).toLowerCase());
  if (!file || !contentType) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': contentType, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    const status = error.code === 'ENOENT' || error.code === 'EISDIR' ? 404 : 500;
    response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(status === 404 ? 'Not found' : 'Server error');
  }
});

server.listen(port, '127.0.0.1', () => {
  process.stdout.write(`数据引擎示例服务已启动 http://127.0.0.1:${server.address().port}/\n`);
});
