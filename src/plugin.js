// The plugin: loads the glossary note, keeps the matcher, wires up Reading view, the editor, the tooltip and clicks.
// Other files add methods with Object.assign(SimpleGlossaryPlugin.prototype, { ... }).

const SG_DEFAULTS = {
  glossaryPath: '',
  inReading: true,
  inEditor: true,
  firstOnly: true,
  caseSensitive: true,
  plurals: true,
  look: 'underline', // underline | highlight | both
  hoverDelay: 300,
};
const SG_LOOKS = { underline: 'Dotted underline', highlight: 'Soft highlight', both: 'Underline and highlight' };

class SimpleGlossaryPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, SG_DEFAULTS, await this.loadData());
    this.entries = [];
    this.byTerm = new Map();
    this.matcher = null;
    this.firstCache = null;
    this.status = '';
    this.docs = new Map(); // document → its listeners [type, handler, capture]
    this.reloadSeq = 0;
    this.tooltip = new SgTooltip(this);
    this.reloadSoon = debounce(() => this.reload(), 400, true);

    this.addSettingTab((this.settingTab = new SgSettingTab(this.app, this)));
    this.registerMarkdownPostProcessor((el, ctx) => this.processReading(el, ctx));
    this.registerEditorExtension(sgEditorExtension(this));
    this.watchDocument(document);
    this.registerEvent(this.app.workspace.on('window-open', (win) => this.watchDocument(win.doc)));
    this.registerEvent(this.app.workspace.on('window-close', (win) => this.unwatchDocument(win.doc)));

    const isGlossary = (f) => f && f.path === this.glossaryPathResolved();
    this.registerEvent(this.app.vault.on('modify', (f) => isGlossary(f) && this.reloadSoon()));
    this.registerEvent(this.app.vault.on('create', (f) => isGlossary(f) && this.reloadSoon()));
    this.registerEvent(this.app.vault.on('delete', (f) => isGlossary(f) && this.reload()));
    this.registerEvent(
      this.app.vault.on('rename', (f, old) => {
        if (old === this.glossaryPathResolved()) {
          // follow the glossary note when it is renamed or moved
          this.settings.glossaryPath = f.path;
          this.saveSettings();
          this.reload();
        } else if (isGlossary(f)) this.reload();
      })
    );
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.tooltip.hide()));

    this.addCommand({ id: 'add-term', name: 'Add a term to the glossary', callback: () => this.openAddTerm() });
    this.addCommand({ id: 'reload-glossary', name: 'Reload glossary', callback: () => this.reload() });
    this.addCommand({
      id: 'open-glossary',
      name: 'Open glossary note',
      checkCallback: (checking) => {
        const file = this.glossaryFile();
        if (checking) return !!file;
        if (file) this.app.workspace.getLeaf('tab').openFile(file);
      },
    });

    this.app.workspace.onLayoutReady(() => this.reload());
  }

  onunload() {
    if (this.tooltip) this.tooltip.hide();
    for (const doc of [...(this.docs || new Map()).keys()]) this.unwatchDocument(doc);
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  /** The glossary note's path as set, or with ".md" added when that is what exists. */
  glossaryPathResolved() {
    const p = (this.settings.glossaryPath || '').trim();
    if (!p) return '';
    const path = normalizePath(p);
    if (this.app.vault.getAbstractFileByPath(path) || /\.md$/i.test(path)) return path;
    return `${path}.md`;
  }

  glossaryFile() {
    const p = this.glossaryPathResolved();
    const f = p ? this.app.vault.getAbstractFileByPath(p) : null;
    return f instanceof TFile ? f : null;
  }

  /**
   * Read the glossary note again and refresh every open note. Reloads can overlap (a save, a rename, the Add to
   * glossary window): each is numbered, and a read that finishes after a newer reload has started is dropped.
   */
  async reload() {
    const seq = ++this.reloadSeq;
    const file = this.glossaryFile();
    if (!file) {
      const p = this.settings.glossaryPath;
      this.setEntries([], p ? `Note not found: ${p}` : 'No glossary note chosen yet.');
      return;
    }
    let text;
    try {
      text = await this.app.vault.cachedRead(file);
    } catch (e) {
      if (seq !== this.reloadSeq) return;
      this.status = `Couldn't read ${file.path}: ${e.message || e}`; // keep the terms already loaded
      if (this.settingTab) this.settingTab.showStatus();
      return;
    }
    if (seq !== this.reloadSeq) return;
    const entries = parseGlossary(text);
    this.setEntries(entries, `${entries.length} ${entries.length === 1 ? 'term' : 'terms'} read from ${file.path}`);
  }

  setEntries(entries, status) {
    this.entries = entries;
    this.byTerm = new Map(); // term → its first entry
    for (const e of entries) if (!this.byTerm.has(e.term)) this.byTerm.set(e.term, e);
    this.status = status;
    this.rebuild();
    if (this.settingTab) this.settingTab.showStatus();
  }

  /** After the terms or a matching setting change: new matcher, then redraw open notes. */
  rebuild() {
    this.matcher = buildMatcher(this.entries, { caseSensitive: this.settings.caseSensitive, plurals: this.settings.plurals });
    this.firstCache = null;
    this.refreshViews();
  }

  entryFor(term) {
    return this.byTerm.get(term) || null;
  }

  /** Every meaning of a marked term, for the tooltip. */
  meaningsFor(term) {
    return sgMeanings(this.entries, term, this.settings.caseSensitive);
  }

  /** term → first line in this note's text (cached for the last note asked about). */
  firstLinesFor(text) {
    if (!this.firstCache || this.firstCache.text !== text) this.firstCache = { text, map: firstLines(text, this.matcher) };
    return this.firstCache.map;
  }

  refreshViews() {
    if (this.tooltip) this.tooltip.hide(); // the term it belongs to is about to be drawn again
    this.app.workspace.iterateAllLeaves((leaf) => {
      const v = leaf.view;
      if (!v || v.getViewType() !== 'markdown') return;
      const cm = v.editor && v.editor.cm;
      if (cm && cm.dispatch) cm.dispatch({ effects: sgRefresh.of(null) });
      if (v.previewMode && v.previewMode.rerender) v.previewMode.rerender(true);
    });
  }

  applyLook(doc) {
    for (const k of Object.keys(SG_LOOKS)) doc.body.toggleClass(`sg-look-${k}`, this.settings.look === k);
  }

  /**
   * Hover and click (desktop) or tap (mobile), and the look, for the main window and each pop-out window.
   * The listeners are kept so unwatchDocument can take them off when a pop-out window closes (and on unload).
   */
  watchDocument(doc) {
    if (!doc || this.docs.has(doc)) return;
    const on = [];
    const add = (type, fn, capture = false) => {
      doc.addEventListener(type, fn, capture);
      on.push([type, fn, capture]);
    };
    this.docs.set(doc, on);
    this.applyLook(doc);
    if (Platform.isMobile) {
      // no hover on a touchscreen: a tap shows the tooltip (see onTap in open.js)
      add('click', (e) => this.onTap(e));
    } else {
      add('mouseover', (e) => this.tooltip.onOver(e));
      add('mouseout', (e) => this.tooltip.onOut(e));
      add('mousedown', (e) => this.onMouseDown(e), true);
      add('click', (e) => this.onClick(e));
    }
    add('keydown', (e) => e.key === 'Escape' && this.tooltip.hide());
    add('scroll', (e) => this.tooltip.onScroll(e), true);
  }

  unwatchDocument(doc) {
    const on = this.docs.get(doc);
    if (!on) return;
    for (const [type, fn, capture] of on) doc.removeEventListener(type, fn, capture);
    if (doc.body) doc.body.removeClasses(Object.keys(SG_LOOKS).map((k) => `sg-look-${k}`));
    this.docs.delete(doc);
  }
}
