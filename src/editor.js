// Live Preview and Source mode: a CodeMirror extension that marks glossary terms with the same span class.

const sgRefresh = StateEffect.define(); // sent by plugin.refreshViews() when the terms or settings change
const SG_EDITOR_MAX = 1000000; // characters; longer notes aren't marked while editing
const SG_EDITOR_WAIT = 150; // ms after the last change before the marks are worked out again

function sgEditorExtension(plugin) {
  const marks = new Map();
  const markFor = (term, link) => {
    const key = (link ? 'link:' : '') + term;
    if (!marks.has(key)) marks.set(key, Decoration.mark({ class: link ? 'sg-term sg-link' : 'sg-term', attributes: { 'data-sg-term': term } }));
    return marks.get(key);
  };

  class SgEditorMarks {
    constructor(view) {
      this.view = view;
      this.timer = 0;
      this.decorations = this.build(view);
    }

    // a change moves the marks with the text straight away; the whole note is looked through again only once typing
    // pauses (a long note would otherwise be worked through on every key)
    update(u) {
      if (u.transactions.some((t) => t.effects.some((e) => e.is(sgRefresh)))) {
        window.clearTimeout(this.timer);
        this.decorations = this.build(u.view);
      } else if (u.docChanged) {
        this.decorations = this.decorations.map(u.changes);
        window.clearTimeout(this.timer);
        this.timer = window.setTimeout(() => {
          this.timer = 0;
          this.view.dispatch({ effects: sgRefresh.of(null) });
        }, SG_EDITOR_WAIT);
      }
    }

    destroy() {
      window.clearTimeout(this.timer);
    }

    build(view) {
      const b = new RangeSetBuilder();
      const s = plugin.settings;
      if (!plugin.matcher || !s || !s.inEditor) return b.finish();
      const info = view.state.field(editorInfoField, false);
      if (info && info.file && info.file.path === plugin.glossaryPathResolved()) return b.finish();
      if (view.state.doc.length > SG_EDITOR_MAX) return b.finish();
      const text = view.state.doc.toString();
      const skip = sgSkips(text); // one pass through the note for both lists
      const hits = findTerms(text, plugin.matcher, { skip: skip.all, firstOnly: s.firstOnly }).concat(linkTerms(text, plugin.matcher, skip.noLinks));
      hits.sort((a, c) => a.from - c.from); // the builder needs them in order; the two never overlap (findTerms skips links)
      for (const h of hits) b.add(h.from, h.to, markFor(h.term, h.link));
      return b.finish();
    }
  }

  return ViewPlugin.fromClass(SgEditorMarks, { decorations: (v) => v.decorations });
}
