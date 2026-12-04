import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { sgEditorExtension, buildMatcher, SimpleGlossaryPlugin } = load(['sgEditorExtension', 'buildMatcher', 'SimpleGlossaryPlugin']);

const entries = [{ term: 'AR' }, { term: 'BA' }];
const fakePlugin = (settings, path = 'Glossary.md') => ({
  matcher: buildMatcher(entries),
  settings: { inEditor: true, firstOnly: true, ...settings },
  glossaryPathResolved: () => path,
});
const fakeView = (text, file = 'Note.md') => ({
  state: { doc: { length: text.length, toString: () => text }, field: () => ({ file: { path: file } }) },
});
const marks = (plugin, text, file) => {
  const Cls = sgEditorExtension(plugin); // the stand-in ViewPlugin.fromClass returns the class itself
  return new Cls(fakeView(text, file)).decorations.map((d) => [text.slice(d.from, d.to), d.deco.attributes['data-sg-term']]);
};

test('the plugin source loads', () => {
  assert.equal(typeof SimpleGlossaryPlugin, 'function');
});

test('editor marks the first use of each term, outside code', () => {
  assert.deepEqual(marks(fakePlugin(), '`AR` and AR, BAs, AR again'), [
    ['AR', 'AR'],
    ['BAs', 'BA'],
  ]);
});

test('editor marks every use when first use only is off', () => {
  assert.equal(marks(fakePlugin({ firstOnly: false }), 'AR AR AR').length, 3);
});

test('editor leaves the glossary note itself and switched-off editors alone', () => {
  assert.deepEqual(marks(fakePlugin(), 'AR', 'Glossary.md'), []);
  assert.deepEqual(marks(fakePlugin({ inEditor: false }), 'AR'), []);
});

// bug: "[[API]]" in a note was never marked, because links are skipped
test('editor marks terms written as links, every time, in order', () => {
  const plugin = fakePlugin();
  const Cls = sgEditorExtension(plugin);
  const text = 'AR then [[BA]] and [[AR]] and BA';
  const d = new Cls(fakeView(text)).decorations;
  assert.deepEqual(
    d.map((x) => [text.slice(x.from, x.to), x.deco.class]),
    [
      ['AR', 'sg-term'],
      ['BA', 'sg-term sg-link'],
      ['AR', 'sg-term sg-link'],
      ['BA', 'sg-term'],
    ]
  );
});

// review fix: every key worked through the whole note; now marks move with the text and are worked out once typing pauses
test('editor: a change moves the marks at once and looks through the note again after a pause', async () => {
  const plugin = fakePlugin();
  const Cls = sgEditorExtension(plugin);
  let dispatched = 0;
  const view = { ...fakeView('AR'), dispatch: () => dispatched++ };
  const ed = new Cls(view);
  let mapped = 0;
  const moved = { map: () => (mapped++, moved) };
  ed.decorations = moved;
  ed.update({ docChanged: true, changes: {}, transactions: [], view });
  ed.update({ docChanged: true, changes: {}, transactions: [], view });
  assert.equal(ed.decorations, moved);
  assert.equal(mapped, 2);
  assert.equal(dispatched, 0);
  await new Promise((r) => setTimeout(r, 250));
  assert.equal(dispatched, 1); // one refresh after the pause, not one per change
  ed.destroy();
});
