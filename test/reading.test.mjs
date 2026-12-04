import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { SimpleGlossaryPlugin, buildMatcher } = load(['SimpleGlossaryPlugin', 'buildMatcher']);
const P = SimpleGlossaryPlugin.prototype;

// a rendered section with no text to mark and one link, enough for sgMarkDom
const section = (linkText) => {
  const classes = new Set(['internal-link']);
  const attrs = { 'data-href': linkText };
  const a = {
    textContent: linkText,
    classList: { add: (...c) => c.forEach((x) => classes.add(x)), contains: (c) => classes.has(c) },
    closest: () => null,
    getAttribute: (k) => attrs[k] || null,
    setAttribute: (k, v) => (attrs[k] = v),
  };
  const el = {
    ownerDocument: { createTreeWalker: () => ({ nextNode: () => null }) },
    querySelectorAll: () => [a],
  };
  return { el, classes, attrs };
};

// review fix: with "First use only" on, a section holding no first use returned early, so its links got no tooltip
test('Reading view: a link to a term is marked in a section with no first use', () => {
  const ctx = {
    matcher: buildMatcher([{ term: 'API' }]),
    settings: { inReading: true, firstOnly: true },
    glossaryPathResolved: () => 'Glossary.md',
    firstLinesFor: () => new Map([['API', 0]]), // the first use is on line 0, outside this section
  };
  const s = section('API');
  P.processReading.call(ctx, s.el, { sourcePath: 'Note.md', getSectionInfo: () => ({ text: 'API\n\nsee [[API]]', lineStart: 2, lineEnd: 2 }) });
  assert.equal(s.classes.has('sg-term'), true);
  assert.equal(s.classes.has('sg-link'), true);
  assert.equal(s.attrs['data-sg-term'], 'API');
});

test('Reading view: the glossary note itself is left alone', () => {
  const ctx = { matcher: buildMatcher([{ term: 'API' }]), settings: { inReading: true, firstOnly: false }, glossaryPathResolved: () => 'Glossary.md' };
  const s = section('API');
  P.processReading.call(ctx, s.el, { sourcePath: 'Glossary.md', getSectionInfo: () => null });
  assert.equal(s.classes.has('sg-term'), false);
});
