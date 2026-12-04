import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { SimpleGlossaryPlugin } = load(['SimpleGlossaryPlugin']);
const P = SimpleGlossaryPlugin.prototype;

const plugin = (text) => {
  const vault = { text, writes: 0 };
  vault.read = async () => vault.text;
  vault.process = async (file, fn) => {
    vault.writes++;
    vault.text = fn(vault.text);
  };
  vault.create = async () => assert.fail('the glossary exists: nothing to create');
  return { vault, ctx: { app: { vault }, glossaryPathResolved: () => 'G.md', glossaryFile: () => ({ path: 'G.md' }), reload: async () => {} } };
};

test('Add to glossary: a new term is written, sorted', async () => {
  const { vault, ctx } = plugin('- B: b\n- D: d\n');
  assert.deepEqual({ ...(await P.addTerm.call(ctx, 'C', 'c')) }, {});
  assert.equal(vault.text, '- B: b\n- C: c\n- D: d\n');
  assert.equal(vault.writes, 1);
});

// review fix: a refused entry still went through vault.process, which wrote the note back unchanged
test('Add to glossary: a refused entry writes nothing', async () => {
  const { vault, ctx } = plugin('- B: b\n');
  const r = await P.addTerm.call(ctx, 'B', 'b');
  assert.equal(r.error, 'B already has that meaning.');
  assert.equal(vault.writes, 0);
});
