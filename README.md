# MarkdownEditor.Web

A WYSIWYG Markdown editor for web pages, as a plain JavaScript component: no framework, no build step and no dependencies. You edit formatted text; the document stays Markdown. It is the web counterpart of MaxPad in MarkdownTools and of MarkPad, MaxPad's port to Delphi (`Delphi/Markdown`): the same layers, the same rules for what each key does, and a browser version of the `VirtualTextView` control they are built on (`TRichTextEditor` in MarkPad).

- **Pluggable.** `new MarkdownEditor(element, { markdown })` from a script, or a
  `<markdown-editor>` element in plain HTML. The element is a form field: a form submits its
  Markdown, like a `<textarea>`.
- **WYSIWYG, with the Markdown kept.** The syntax is hidden; with the caret in a construct
  (bold text, a link, a heading's line), its syntax shows, ready to edit, and hides again when
  the caret leaves. An unedited document round-trips byte for byte, line endings included.
- **CommonMark**, plus the extensions MaxPad and MarkPad use: pipe tables, task lists, YAML front matter, `==highlight==`, `++underline++`, `~~strikethrough~~`, `~subscript~` and `^superscript^`.
- **Virtualized.** Only the paragraphs near the viewport are laid out, so long documents
  scroll as fast as short ones.

## Quick start

Serve the folder (ES modules are not loaded from `file://` pages; on Windows, `demo.bat` does),
then:

```html
<div id="editor" style="height: 480px"></div>
<script type="module">
  import { MarkdownEditor } from './src/index.js';

  const editor = new MarkdownEditor('#editor', {
    markdown: '# Hello\n\nSome **bold** text.',
  });
  editor.addEventListener('change', () => save(editor.value));
</script>
```

Or, with no script of your own:

```html
<script type="module" src="./src/index.js"></script>

<form>
  <markdown-editor name="body" style="height: 320px">
    <script type="text/markdown">
      ## What's new

      - **Faster** loading
      - [ ] Write the *documentation*
    </script>
  </markdown-editor>
</form>
```

The editor fills the element it is put in, so give that element a height.

**The [user manual](documents/user-manual.md)** says everything the editor does, with
examples: getting started, writing in it (every key, every kind of Markdown, the raw view),
and building it into a page (options, methods, events, the toolbar, themes and stylesheets,
the element, recipes).

To run the demos and the tests on Windows, with nothing installed but PowerShell, run
`demo.bat` in the repository's folder, or double-click it: it serves the folder at
`http://localhost:8765/` in its window (Ctrl+C or Esc stops it) and opens the demos' page in
the default browser; where a server answers at the address already, it only opens the page.
`demo.bat 8800` uses another port, and `demo.bat 8765 webmark.html` opens WebMark in place
of the demos' page.

The pages:

- <http://localhost:8765/demo/index.html>: the demos' page, a tile for each demo, from the
  least to the most.
- <http://localhost:8765/demo/tinypad.html>: TinyPad, the bare minimum: the tutorial's small
  word processor on the bare `VirtualTextView`, with no Markdown.
- <http://localhost:8765/demo/element.html>: Form Field, `<markdown-editor>` in a form.
- <http://localhost:8765/demo/editor.html>: The Editor, with its toolbar and three buttons of
  the page's own in it: collapsible headings, a dark theme and read-only mode.
- <http://localhost:8765/demo/webmark.html>: WebMark, the most of them: an example of a whole editor round the component, made to resemble MaxMark and MarkPad: menus, a toolbar, tabs for several documents, an outline, a tasks pane, find and replace, a status bar, and files opened and saved. It opens in the dark theme, on a tour of what it does, with paragraph numbers and types, collapsible headings and its panes shown.
- <http://localhost:8765/test/index.html>: the tests (add `?steps=150` for a longer random
  run, or `?suites=parser,commands` for some of them).

## The editor: `MarkdownEditor`

`new MarkdownEditor(target, options)` puts an editor into `target` (an element, or a selector
of one). The options, all optional:

| Option | Meaning |
| --- | --- |
| `markdown` | The document to start with. |
| `theme` | `'light'` (the default), `'dark'`, or a theme object (below). |
| `toolbar` | `true` (the default), `false`, or a list of `DEFAULT_TOOLBAR`'s items and of your own buttons (below). |
| `readOnly` | The document can be read, selected and copied, not changed. |
| `revealSyntax` | Show the syntax at the caret (`true` by default). |
| `revealUnfocused` | Show it while the editor has no focus too (`false` by default). |
| `showFormattingMarks` | Show ¶ at the end of each paragraph and ↵ at a line break. |
| `imageBase` | The URL relative picture addresses are loaded from. |
| `openLinks` | Ctrl+click opens a link in a new tab (`true` by default). |
| `prompt` | `async (question, value) => answer`: asks for a link's address. |
| `rawMode` | Start in the raw Markdown view (below). |
| `showParagraphNumbers` | Each paragraph's number in a gutter left of the text. |
| `showParagraphTypes` | Each paragraph's type (Heading 1, Bullet, Code...) in the gutter. |
| `showOutline` | Collapsible headings: triangles beside them fold what they head (off). |
| `screenReader` | `'auto'` (on with a mouse, off on a touch screen), `'on'` or `'off'`: the text at the caret given to a screen reader. |
| `typewriterScrolling` | The caret's line held at the middle of the editor as you type (off). |
| `showFrontMatter` | The YAML between `---` at the top of the document shown (off: it is folded away, as in MaxMark and MarkPad). |
| `focusMode` | Every paragraph but the one being written faded, as MaxMark's and MarkPad's View > Focus Mode (off). |
| `vimKeys` | The keys of the Vim editor: Normal mode's motions and operators, Insert, Replace and the Visual modes, a block, search and the `:` line, `:s` (off; `vimMode`, `vimStatus`, and the events below). |
| `readNote` | `(name) => markdown`: a note's Markdown by its name, for Obsidian's embedded notes, `![[Notes]]`, shown in a box. |
| `loadPicture` | `async (address) => url`: where a picture is shown from, for an address the page cannot load it by (a file beside the document); null loads it as ever. `refreshPictures()` asks again. |
| `savePicture` | `async ({ bytes, type, name, kind }) => address`: a picture pasted or dropped, kept where the page keeps its files (uploaded, say); the answer its address (or `{ address, text, url }`), put in at the caret or where it was dropped. Without it, pictures are refused. |
| `codeLanguages` | Languages of the page's own for blocks of code, in MaxMark's JSON form (a file's text, or the object): one of a built-in's name takes its place. Also a property; `parseCodeLanguage` and `builtInLanguageFiles()` are exported. |
| `slashCommands` | `/` at the start of a line or after a space lists the blocks and commands, narrowed as you type (on). |
| `pageCommands` | The page's own commands for the `/` list, after the blocks in place of the editor's others: `[{ label, detail, also, run(editor), enabled() }]`, or a function giving them. |
| `symbolReplacements` | A space after `->`, `...`, `(c)`, `:)` and the like makes them →, …, ©, 🙂 (on). |
| `autoCorrect` | Common typing errors put right as they are typed, "teh" made "the" (on). |
| `autoCorrections` | Auto-correct's list, `[typo, correction]` pairs (MaxMark's 28 to begin with). |
| `emojiSuggestions` | `:` and two letters of a name, at the start of a line or after a space, list the emoji by their names: `:spar` ✨ (on; the names, Unicode's, loaded when first asked for). |
| `dateSuggestions` | `@` and a day said in English list dates to put in: `@next friday`, `@in 3 days`, `@nov 9`, `@tomorrow at 5pm` (on). |
| `linkSuggestions` | `[[` lists the documents a page names (`linkDocuments`) and, after `#`, headings (`[[#` this document's): a standard link put in (on). |
| `linkDocuments` | The documents `[[` offers: `[{ name, headings }]`, or a function giving them (WebMark: its open tabs). |
| `selectionBar` | A small bar of formats (Bold, Italic, Link, Heading 2, Bullet list) above a selection made with the mouse (on). |
| `copyMarkdown` | Copy puts the Markdown alone on the clipboard, as its text (off: its plain text, its HTML for mail and Word, and its Markdown, which a paste in the editor takes). |
| `copyTextAsItReads` | A copy's plain text, which Notepad and the like paste, is the text as it reads, `bold` (off: the Markdown, `**bold**`). |
| `githubCallouts` | A callout made here is written as GitHub writes one, `> [!TIP]` (off: as Obsidian does, `> [!tip]`). |

What a page reads and calls:

| Member | What it is |
| --- | --- |
| `value` | The Markdown, in the document's own line endings; set it to load another. |
| `version` | Counts every change: compare it with the one saved to know if it is dirty. |
| `selection`, `select(a, c)` | The selection as offsets in the Markdown. |
| `promoteSection(p)`, `demoteSection(p)`, `moveSection(p, by)`, `selectSection(p)`, `deleteSection(p)` | The outline's commands on the section of the heading at the view's paragraph `p`, one step of Undo each. |
| `goToHeading(slug)` | The caret to the heading `#slug` names, at the top of the view: for a page that follows a link of another document's to this one. |
| `joinParagraphs()`, `wrapAtColumn(column)`, `deleteEmptyParagraphs()`, `insertEmptyParagraphs()`, `convertSoftLineBreaks()` | The Text menu's joining and breaking, on the paragraphs the selection touches (or the whole document), one step of Undo each. |
| `blankOperation(operation)`, `eolToSpace(trim)` | Remove Redundant White Space (`'redundant'`) and the Blank Operations (`'trimTrailing'`, `'trimLeading'`, `'trimBoth'`, `'tabsToSpaces'`, `'spacesToTabs'`, `'leadingSpacesToTabs'`; EOL to Space), the Markdown's own syntax and code spans left as they are. |
| `removeDuplicateParagraphs()`, `reverseParagraphOrder()`, `sortParagraphs(descending, locales)` | The Text menu's order of paragraphs, over those the selection touches (or the whole document), each with its own Markdown, what is between them left where it is. |
| `affix(text, atEnd, add)` | Add Prefix and Suffix (`add` true), Remove Prefix and Suffix (false), on the paragraphs the selection touches (or the caret's), after a marker, a quote's markers or the hashes. |
| `internalLink(p)` | A Markdown link to the heading of the caret's part (or of the view's paragraph `p`), its text the selection's or the heading's: Generate Internal Link. |
| `place`, `goToPlace(p)` | Where the user is (the selection and the scroll), and back to it: for a page's Go Back, with `linkfollowed`. |
| `undo()`, `redo()` | Unlimited, of the Markdown; a word typed is one step. |
| `inOneStep(edits)` | Several edits, made in the function `edits`, as one step of undo (a page's Replace All). |
| `offsetAt(position)`, `positionAt(offset)` | A position of the text view, `{ paragraph, index }`, as an offset in the Markdown, and back. |
| `toggleInline(f)` | `'strong'`, `'em'`, `'underline'`, `'strike'`, `'highlight'`, `'code'`, `'sub'`, `'sup'`. |
| `isInline(f)` | Whether the selection is in that format. |
| `clearInline()` | Clear Formatting (Ctrl+Space): bold, italic, underline, highlight, strikethrough, subscript and superscript taken off the selection; code and links stay. False if there was nothing to take off. |
| `setBlockType(t)` | `'paragraph'`, `'h1'`...`'h6'`, `'quote'`, `'bullet'`, `'number'`, |
| | `'task'` or `'code'`; again on the same type makes paragraphs again. |
| `blockType` | The type of the paragraph at the caret. |
| `flavor` | The Markdown the document is written in, as its front matter's `markdown:` says: `'gfm'`, `'commonmark'`, or `'maxmark'` (every extension). |
| `hasMarks(name)` | Whether the flavor has the marks a command writes (`'highlight'`, `'strike'`, `'table'`, `'task'`...): those it has not are off. |
| `makeParagraph()` | What the caret is in made an ordinary paragraph, whatever its type (Ctrl+0). |
| `insertFootnote()` | A reference to a new footnote at the caret, its note at the end of the document, the caret there. |
| `makeCallout(kind)`, `calloutKind` | The selection made a callout of a kind (`'note'`, `'tip'`...), or the callout's kind changed; the kind of the one the caret is in. |
| `insertTableRow(above)`, `insertTableColumn(right)`, `alignTableColumn(alignment)`, `deleteTableRows()`, `deleteTableColumn()`, `deleteTable()`, `tableInfo`, `convertTextToTable(columns)`, `convertTableToText()`, `tableConversions`, `selectTable()`, `selectTableRow()`, `selectTableColumn()` | The Table menu's commands on the caret's table, one step of Undo each, and what it asks of the table. |
| `insertTable()` | Also `insertRule()`, `insertCodeBlock()`, `insertLink(url)`, |
| `insertToc()` | A table of contents, `[TOC]`, after the paragraph: shown as the list of the headings, each a link. |
| `showFrontMatter`, `editFrontMatter()` | Front matter shown or hidden; Paragraph > Front Matter: shown, the caret in it, some made where there is none. |
| `refreshEmbeds()` | The embedded notes (`![[Notes]]`) drawn again as `readNote` gives them now. |
| `insertPictures(files)` | Pictures the page has as files handed to `savePicture` (`kind` `'insert'`) and put in at the caret, as pasted ones are. |
| `frontMatter`, `hasFrontMatter` | The front matter's YAML (`null` for none); set, the document's front matter, one step of Undo. |
| | `insertImage(url, alt)`. |
| `execute(name)` | Any toolbar command by name (`'h2'`, `'bullet'`, `'link'`...). `MarkdownEditor.isCommand(name)` says whether a name is one. |
| `toolbarItems` | The toolbar's items: set it to change which buttons show, and their order. |
| `refreshToolbar()` | Shows your own buttons' state again (pressed, enabled). |
| `rawMode`, `toggleRawMode()` | The raw Markdown view on or off (below). |
| `showParagraphNumbers` | The gutter's paragraph numbers on or off (the toolbar's # button). |
| `showParagraphTypes` | The gutter's paragraph types on or off (the toolbar's button beside #). |
| `showOutline` | Collapsible headings on or off (yours to offer: the default toolbar has no button). |
| `typewriterScrolling` | Typewriter scrolling on or off. |
| `focusMode` | Focus mode on or off: the paragraph being written stands out. |
| `copyMarkdown` | Copy the Markdown alone, or with its HTML too (the default). |
| `copyTextAsItReads` | A copy's plain text the text as it reads, or the Markdown (the default). |
| `collapseAll()`, `expandAll()` | Fold every heading, or open them all. |
| `paragraphNumber` | The caret's paragraph's number, as the gutter shows it: for a status bar. |
| `theme`, `zoom` | Change the look, or the scale, at any time. |
| `overwrite` | Overwrite mode (Insert): what is typed takes the place of what follows the caret. |
| `headings` | The texts of the document's headings, in order. |
| `bookmarks` | The document's bookmarks: names at places in the Markdown that move with its text (`add(name, offset)`, `move`, `rename`, `remove`, `clear()`, `items`, and `change`), each marked by a ribbon beside its paragraph; not written in the Markdown. |
| `compareWith(markdown, label)`, `comparison`, `nextDifference(by)` | Compare: the document against another text (its saved version), what changed shown in it until `compareWith(null)`; the counts; the caret to the next or previous difference. |
| `zoomIn()`, `zoomOut()` | 10% larger or smaller (the toolbar's + and -); `resetZoom()`: 100%. |
| `readOnly`, `focus()` | As their names say. |
| `focusToolbar()` | The focus to the toolbar (Alt+F10), its button last used. |
| `destroy()` | Takes the editor out of the page. |
| `disconnect()`, `connect()` | For an editor whose element the page takes out and may put back: lets go of what holds the editor from outside it, and takes it up again. `<markdown-editor>` calls them itself. |

Events (`addEventListener`): `change` after each change of the Markdown, `selectionchange`,
`modechange` (the raw view on or off), `toolbarclick` (one of your buttons; `detail.name`),
`zoomchange`, `overwritechange` (Insert, or `overwrite` set), `linkclick` (`detail.href`, and for an Obsidian link to another note,
`[[Notes#Plan]]`, `detail.wiki`: `{ note, heading, block }`; call `preventDefault()` to
handle it yourself; a link to a heading of the document goes to it), `linkfollowed` (a link followed to a place of the document; `detail.from`, the `place` it was followed from), `clipboardunavailable` (Shift+Delete or Ctrl+Shift+V could not
use the clipboard: nothing was cut or pasted), and for Vim's keys `vimstatuschange`, and `vimsearch` (`detail.text`, `forward`, `wholeWord`), `vimcommand` (`detail.command`, a command of the `:` line, `ZZ`, `ZQ`, `gt`, `gT`) and `vimsubstitute` (`:s`: `detail.start`, `end`, `regExp`, `replace(match)`, `everyMatch`, `countOnly`, and the page sets `count`, `lines`, `last`), each the page's to do: call `preventDefault()` when you do it.

**Your own toolbar buttons** go in the `toolbar` list (or `toolbarItems`) beside the
editor's names, as objects: `name`, `title`, `icon` (an SVG: a whole `<svg>`, or what goes
in a 24 x 24 one drawn in strokes, as the editor's icons are), or `label` (text), and
`onClick(editor, event)`; `pressed(editor)` makes it a switch shown pressed or not, and
`enabled(editor)` says when it can be clicked. They look like the editor's own buttons, and
the caret stays in the editor.

```js
const lock = {
  name: 'readonly', title: 'Read-only',
  icon: '<rect x="4" y="11" width="16" height="10" rx="2"/>' +
    '<path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  pressed: (editor) => editor.readOnly,
  onClick: (editor) => (editor.readOnly = !editor.readOnly),
};
new MarkdownEditor('#editor', {
  toolbar: ['undo', 'redo', '|', 'strong', 'em', '|', lock],
});
```

`<markdown-editor toolbar="undo redo | strong em">` picks the editor's items by name. A name
that is no command is shown as a button that is off, so that a misspelt one is seen.

**The raw Markdown view** (`rawMode`, the toolbar's last button, Ctrl+Shift+R or Shift+F12) shows the Markdown itself in the editor, as plain text, and lets you edit it there, as MaxPad's and MarkPad's View > Raw Markdown: the caret stays where it was, looking changes nothing, and what you change there becomes the document when you leave the view, one undo bringing back the document as it was before. While it is on, `value` is the text it shows, and undo and redo go an edit at a time.

A theme object overrides any of `LIGHT_THEME`'s values: `fontFamily`, `fontSize`,
`codeFontFamily`, `color`, `background`, `headingColor`, `linkColor`, `syntaxColor`,
`codeBackground`, `quoteBarColor`, `documentWidth`, `centered`, `listIndent` and the rest
(see `src/markdown/styleProvider.js`). Give `base: 'dark'` to start from the dark theme.

**Restyling the content with your own stylesheet.** The text is styled by classes of the
editor's default stylesheet, which sits in the CSS cascade layer `mde`: a rule of your own
stylesheet wins over it whatever its specificity, so you restyle only what you want. Each
paragraph is `mde-content-para` and its kind's (`mde-content-p`, `mde-content-h1` to `-h6`,
`mde-content-bullet`, `mde-content-code-block`, `mde-content-table-cell`...); runs are
`mde-content-code`, `mde-content-link`, `mde-content-strike`... The theme's values are custom
properties on `.mde-content` (`--mde-heading-color`, `--mde-link-color`, `--mde-font-size`...),
and the dark theme is `.mde-content.mde-dark`. Give sizes in `em` to have them zoom with the
text (section 10 of `documents/how-the-editor-works.md` lists every class).

```css
.mde-content-h1 { font-size: 2.4em; color: #8b0000; }
.mde-content { --mde-link-color: #2e7d32; }
.mde-content-code { border: 1px solid #ccc; }
.mde-content-page { margin: 0; }  /* the document at the left */
.mde-content { --mde-document-width: 40em; }
```

The document is centered in the editor and at most 720 px wide (at 100%): the page,
`.mde-content-page`, has `margin: 0 auto` and its `max-width` from `--mde-document-width`.

## Keys

| Keys | What they do |
| --- | --- |
| Enter | A new paragraph; in a list, a new item; on an empty item, out of the list |
| Shift+Enter | A line break inside the paragraph (a backslash hard break; at its end, written with what is typed next) |
| Backspace, Delete | At a block's edge: join, take off a list's marker or a quote level |
| Shift+End | Selects to the line's end; on a paragraph's last line, past its end too, so that Delete or Ctrl+X takes the whole paragraph |
| Tab, Shift+Tab | At an item's start: in or out a level; at a heading's: its level |
| Ctrl+B, Ctrl+I, Ctrl+U | Bold, italic, underline (`++text++`) |
| Ctrl+Shift+H | Highlight (`==text==`) |
| Ctrl+\`, Ctrl+Shift+X | Inline code, strikethrough |
| Insert | Overwrite mode on or off: what is typed takes the place of what follows the caret |
| Ctrl+Space | Clear Formatting: every format of how the selected text looks taken off (code and links stay) |
| Ctrl+K | A link |
| Ctrl+1 to Ctrl+6, Ctrl+0 | Heading 1 to 6; an ordinary paragraph, whatever it was |
| Ctrl+Shift+=, Ctrl+Shift+- | One heading level deeper (a paragraph becomes Heading 1), shallower |
| Ctrl+Shift+7, 8, 9 | Numbered list, bullet list, task list |
| Ctrl+- | Bullet list, as Ctrl+Shift+8 |
| Ctrl+Shift+Q, C, L | Quote, code block, horizontal line |
| Ctrl+Z, Ctrl+Y | Undo, redo |
| Ctrl+V, Ctrl+Shift+V | Paste (a web page's or Word's formatted text as Markdown, a spreadsheet's rows as a table), paste as plain text |
| Ctrl+Insert, Shift+Insert, Shift+Delete | Copy, paste, cut: Windows' own keys for them (the first two the browser's) |
| Ctrl+Shift+R, Shift+F12 | The raw Markdown view on or off |
| Alt+F10 | To the toolbar: Left and Right in it, Escape back |
| Shift+Alt+F1 | Screen reader mode on or off |
| Escape, then Tab | Out of the editor (Tab alone indents) |
| Ctrl and the mouse wheel | Zoom (about 2% a notch) |

The keys are MaxPad's and MarkPad's. A browser gives the page Ctrl+1 to Ctrl+6 before it switches tabs with them, and switches none when the page takes them; in one that keeps them, the headings are the toolbar's list, and Ctrl+Shift+= and Ctrl+Shift+-. Ctrl+- is a bullet, Markdown's `-`, and Ctrl+= is no key of the editor's: the browser's zoom has it (MaxMark's and MarkPad's keys since 2026-12-02). Their Ctrl+Shift+T, \[ and \] are the browser's own, so the lists are on Google Docs' keys. The quote, the code block and the line are on MaxPad's and MarkPad's own keys: Ctrl+Shift+C is the browser's key for its developer tools, which the editor takes while it has the focus (F12 opens them still), and Ctrl+Shift+Q quits Firefox, where the quote is the toolbar's. A character typed with AltGr is typed (the Polish ł, the Spanish and the French @), and no key of the editor's is on Ctrl and Alt, which is AltGr on Windows.

## How it is built

[`documents/how-the-editor-works.md`](documents/how-the-editor-works.md) describes how it works, module by module. In short, the layers are MaxPad's and MarkPad's, one module each:

| Here | In MarkdownTools (MaxPad) | In Delphi/Markdown (MarkPad) | What it does |
| --- | --- | --- | --- |
| `markdown/parser.js`, `inlines.js` | `MaxPad.Dom` | `MarkdownParser` (`Optimax.Markdown.*`) | Markdown to a tree with source offsets |
| `markdown/projection.js` | `MaxPad.Projection` | `MarkPad.Projection*` | The tree as the view's paragraphs |
| `markdown/commands.js`, `formatting.js`, `blocks.js` | `MaxPad.Editing` | `MarkPad.Editing.*` | The keys as edits |
| `markdown/controller.js`, `history.js` | `MarkdownViewController` | `TMarkdownViewController`, `TEditHistory` | The loop, undo |
| `markdown/styleProvider.js` | `MarkdownStyleProvider` | `TMarkdownStyleProvider` | The default look |
| `view/VirtualTextView.js` | `OptimaxTools.RichText` | `RichText` (`TRichTextEditor`) | The rich text view |
| `MarkdownEditor.js`, `element.js` | `MaxPad` (the window) | `MarkPad` (the window, `TMainForm`) | The component |

**The source is the authority.** The view shows a projection of the Markdown: each paragraph
of the view is the source of its block's lines, with the syntax in it as hidden runs, so a
position in the view is a position in the source plus an offset. Every key the user presses
reaches the controller as an edit command; it works out the new Markdown (each rule is a
pure function of the source and the selection, in `commands.js`), reads it again, and gives
the view just the paragraphs that changed. The view's own editing never runs for Markdown.

**Line endings.** A line ending is normalized to the document's own on load: a file whose line endings are a
  mixture is saved with one kind.

**The view is a component of its own**, as `VirtualTextView` is: a list of paragraphs of
runs, styles from a style provider, its own caret, selection, keyboard, mouse, IME and
clipboard handling, and its own editing for a host that wants it (TinyPad). Before it changes
anything it raises a cancelable `editcommand` event; it tells an `editRecorder` of each edit
it makes, as a `TextEdit` that `applyEdit` replays and `inverse()` undoes; `replaceParagraphs`
and `restyleParagraph` change what it shows without an undo step. It draws text with the
browser's own layout, one element per paragraph near the viewport, and its own caret and
selection over it; a hidden text area takes the keyboard, the input method and the
clipboard.

**The editor minified.** `dist/` is `src/` minified with esbuild by `tools/minify.bat`, the
same modules by the same names (the editor's modules about 300 KB where they are 700 KB in
`src/`), which WebMark loads in their place through an import map, with its own modules
minified beside them. A page can import from `dist/`, or map `src/` to it (the user manual,
chapter 37.12).

## Not done yet

- find and replace of the editor's own (WebMark, the example page `demo/webmark.html`, has its own, made of what the view gives a page), spelling.

## License

The MIT License, in [`LICENSE`](LICENSE). Copyright (c) 2026 The MarkdownEditor.Web Authors.
