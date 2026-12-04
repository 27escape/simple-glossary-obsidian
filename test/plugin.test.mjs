import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { SimpleGlossaryPlugin } = load(['SimpleGlossaryPlugin']);
const P = SimpleGlossaryPlugin.prototype;

// review fix: overlapping reloads could finish out of order, and a failed read wasn't caught
test('reload: a read that finishes after a newer reload started is dropped', async () => {
  const reads = [];
  const set = [];
  const ctx = {
    reloadSeq: 0,
    settings: { glossaryPath: 'G.md' },
    glossaryFile: () => ({ path: 'G.md' }),
    app: { vault: { cachedRead: () => new Promise((resolve) => reads.push(resolve)) } },
    setEntries: (entries) => set.push(entries.map((e) => e.term).join()), // plain strings: the entries come from the sandbox
  };
  const first = P.reload.call(ctx);
  const second = P.reload.call(ctx);
  reads[1]('- NEW: newer'); // the newer read finishes first
  await second;
  reads[0]('- OLD: older');
  await first;
  assert.deepEqual(set, ['NEW']);
});

test('reload: a failed read keeps the terms and says why', async () => {
  let shown = 0;
  const ctx = {
    reloadSeq: 0,
    settings: { glossaryPath: 'G.md' },
    glossaryFile: () => ({ path: 'G.md' }),
    app: { vault: { cachedRead: async () => { throw new Error('locked'); } } },
    setEntries: () => assert.fail('setEntries should not be called'),
    settingTab: { showStatus: () => shown++ },
  };
  await P.reload.call(ctx);
  assert.equal(ctx.status, "Couldn't read G.md: locked");
  assert.equal(shown, 1);
});

// review fix: a tooltip stayed on screen, tied to a term that had just been drawn again
test('refreshViews hides the tooltip', () => {
  let hidden = 0;
  P.refreshViews.call({ tooltip: { hide: () => hidden++ }, app: { workspace: { iterateAllLeaves: () => {} } } });
  assert.equal(hidden, 1);
});

// review fix: a closed pop-out window kept its listeners until the plugin unloaded
test('a pop-out window has its listeners taken off when it closes', () => {
  const listening = new Map();
  const doc = {
    body: { toggleClass() {}, removeClasses() {} },
    addEventListener: (t, f, c) => listening.set(t + c, f),
    removeEventListener: (t, f, c) => listening.get(t + c) === f && listening.delete(t + c),
  };
  const ctx = { docs: new Map(), settings: { look: 'underline' }, applyLook: P.applyLook, tooltip: {} };
  P.watchDocument.call(ctx, doc);
  P.watchDocument.call(ctx, doc); // a second call adds nothing
  assert.equal(listening.size, 6);
  P.unwatchDocument.call(ctx, doc);
  assert.equal(listening.size, 0);
  assert.equal(ctx.docs.size, 0);
});
