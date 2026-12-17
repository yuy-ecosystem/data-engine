import test from 'node:test';
import assert from 'node:assert/strict';
import * as nodeEntry from '../src/index.js';
import * as browser from '../src/browser.js';

test('public Node and browser entries expose authoring, discovery, and observation APIs', () => {
  for (const entry of [nodeEntry, browser]) {
    assert.equal(typeof entry.createAuthoring, 'function');
    assert.equal(typeof entry.discoverAssets, 'function');
    assert.equal(typeof entry.createObserver, 'function');
    assert.equal(typeof entry.createEngine, 'function');
    assert.equal(typeof entry.createScene, 'function');
    assert.equal(typeof entry.serializeScene, 'function');
  }
});

test('package self-reference resolves public Node and browser subpath exports', async () => {
  const nodeEntry = await import('data-engine');
  const browserEntry = await import('data-engine/browser');
  for (const entry of [nodeEntry, browserEntry]) {
    assert.equal(typeof entry.createAuthoring, 'function');
    assert.equal(typeof entry.discoverAssets, 'function');
    assert.equal(typeof entry.createObserver, 'function');
  }
});
