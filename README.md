# Simple Glossary

An Obsidian plugin that reads your glossary note and marks those terms wherever they appear in your other notes. When you hover over a marked term, a tooltip explains it. It works on desktop and on mobile.

> [!NOTE]
> **0.4.2:** a code review and tidy-up: fixes for terms written as links (Markdown links and links to web pages are marked on the right text, and Reading view marks them every time), more reliable glossary reloads, faster typing in long notes, and a tooltip that works with the keyboard and screen readers. See [the release notes](docs/release-notes/0.4.2.md).
>
> **0.4.1:** a tooling release, with the plugin unchanged: the release script works out the next version and can show or retry a release. See [the release notes](docs/release-notes/0.4.1.md).
>
> Earlier versions: [all releases on GitHub](https://github.com/27escape/simple-glossary-obsidian/releases).

![Hovering over LLM in a note shows its meaning, its Wikipedia link and an Open in glossary link](docs/images/glossary-tooltip.png)

## The glossary note

Each entry is a list item. Any of these forms works:

```markdown
* **ADM**: Audio Definition Model, <https://github.com/IRT-Open-Source/libadm>
* **LLM**: Large Language Model #ai
* [RAG](https://en.wikipedia.org/wiki/Retrieval-augmented_generation) Retrieval-Augmented Generation #ai
- __BA__ - Business Analyst
- [[RAG]]: Retrieval augmented generation
1. KPI: Key performance indicator
```

Here is a glossary note in Reading view:

![A glossary note listing LLM, RAG, SLA, KPI, GDPR and MVP in different formats](docs/images/glossary.png)

- The term is the bold text, the link text or the text before the colon.
- Everything after it is the explanation. Hashtags are removed from it, so you can still tag entries.
- The first web address in an entry, or the link on the term itself, appears in the tooltip as a clickable link.
- Headings, ordinary paragraphs, tasks, code blocks and frontmatter are ignored.
- Start a term with `^` to match it in any case, whatever the *Match case* setting: `- ^json: JavaScript Object Notation` matches "json", "Json" and "JSON". The `^` isn't shown in the tooltip, and it works for bold and linked terms too (`**^json**`).
- A term can have more than one meaning: list it once for each, such as `- PMO: Project Management Office` and `- PMO: Portfolio Management Office`. The tooltip shows every meaning, numbered and in glossary order, each with its own link. An exact repeat of the same meaning is ignored.
- The plugin rereads the glossary whenever you save it. If you rename or move the glossary note, the plugin follows it.

## In your notes

- Terms are marked in Reading view and while editing (Live Preview and Source mode).
- A term only matches as a whole word: `AR` matches "AR", "AR-based" and "(AR)", but not "ARM" or "CAR".
- Terms that contain symbols, such as `CI/CD`, match as written.
- Simple plurals count too, so `BA` also matches "BAs" and "BA's".
- A link whose text is a term, such as `[[API]]`, gets the tooltip every time; clicking it still follows the link.
- Nothing else is marked in code, links, tags, web addresses, headings, frontmatter, comments or maths, or in the glossary note itself.
- **Hover** over a marked term to see what it means. The tooltip stays open while your pointer is over it, so you can click its links.
- **Click** a term in Reading view to open the glossary at that entry. While editing, Ctrl-click it (Cmd-click on a Mac), or use *Open in glossary* in the tooltip.
- **On mobile**, tap a term to show its tooltip. Tap it again, or anywhere else, to close it. Use *Open in glossary* in the tooltip to go to the entry. A term written as a link still opens its note when tapped. While editing, the tap also places the cursor.

## Adding a term

Run **Add a term to the glossary** from the command palette. To give it a hotkey, go to Settings → Hotkeys. On mobile, you can add it to the toolbar in Settings → Mobile. A small window opens with a box for the term and a box for what it means:

- **Enter** saves and **Escape** cancels.
- If you had text selected in a note, it's filled in as the term.
- Start the term with `^` to have it match in any case.
- **Open glossary**, on the left below the boxes, closes the window and opens the glossary note in a new tab.
- If the term is already in the glossary, the window shows what it already means, and saving adds another meaning straight after the existing ones. The window won't save a meaning the term already has.

The entry is added as `- TERM: what it means` to the glossary's list. That list is then sorted A–Z by the term alone, ignoring bold, links and upper or lower case. If your glossary has more than one list, for example under separate headings, each list is sorted on its own and the new term goes into the longest one. Lines indented under an entry move with it. Each list ends up with a single bullet style, and numbered lists are renumbered. If the glossary note doesn't exist yet, it is created.

## Settings

| Setting | What it does |
| --- | --- |
| Glossary note | The note to read terms from. Start typing to get a list of matching notes. |
| Reading view / While editing | Choose where terms are marked. |
| First use only | Mark only the first time each term appears in a note (on by default). |
| Match case | "AR" does not match "ar" (on by default). A term written as `^term` always matches in any case. |
| Plurals | Also match "BAs" and "AR's" (on by default). |
| Look | Dotted underline, soft highlight, or both. |
| Hover delay | How long to hover before the tooltip appears. |

Commands: **Add a term to the glossary**, **Reload glossary** and **Open glossary note**.

## Privacy

Simple Glossary only reads your notes. It writes to just one: the glossary note, and only when you save a new term. It makes no network requests. The only other file it writes is its own settings file.

## Building

There are no dependencies and no bundler. `node tools/build.mjs` joins the files in `src/` into `dist/simple-glossary/`. To try a build, copy `main.js`, `manifest.json` and `styles.css` into `<vault>/.obsidian/plugins/simple-glossary/`, or open the `sample vault` folder in Obsidian. To put it on GitHub, run `tools/setup-repo.sh`. To release the next version, run `tools/release.sh patch` (or `minor`, `major`, or a version such as `0.5.0`). `tools/release.sh current` shows where releases stand, and `tools/release.sh retry` starts GitHub's side again if it fails (`--help` for each). See `CLAUDE.md` for the developer notes.
