import test from 'node:test';
import assert from 'node:assert/strict';
import builder from '../src/vendor/recipe-build.cjs';

for (const [event, why] of [
  ['onmessageerror', 'worker-message-error'],
  ['onerror', 'worker-error'],
  ['throw', 'worker-post-failed'],
]) test(why + ' 回退到主线程，终止一次并清理回调', async () => {
  const previous = globalThis.Worker;
  let worker;
  let terminated = 0;
  globalThis.Worker = class {
    postMessage() {
      worker = this;
      if (event === 'throw') throw new Error('发送失败');
      queueMicrotask(() => this[event]?.({}));
    }
    terminate() { terminated++; }
  };
  try {
    const result = await builder.buildAsync({ root: { type: 'BoxGeometry' } }, { timeoutMs: 50 });
    assert.equal(result.via, 'main');
    assert.equal(result.why, why);
    assert.equal(terminated, 1);
    assert.equal(worker.onmessage, null);
    assert.equal(worker.onerror, null);
    assert.equal(worker.onmessageerror, null);
  } finally {
    if (previous === undefined) delete globalThis.Worker;
    else globalThis.Worker = previous;
  }
});
