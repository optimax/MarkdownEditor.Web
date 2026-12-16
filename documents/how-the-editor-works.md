# MarkdownEditor.Web: How It Works

This document describes how the web version of the Markdown editor is built: its layers, what
each module does, the rules it follows, and why. It describes the source as it is; when the
source changes, this document changes with it (see the last section).

The editor is the web counterpart of MaxPad in MarkdownTools and of MarkPad, MaxPad's port to Delphi (`Delphi/Markdown`). Its layers are theirs, its editing rules are the ones `Documents/maxpad-editing.md` and `Documents/maxpad-projection.md` in MarkdownTools give (MarkPad has no document of them: its rules are in `MarkPad/implementation.md` and in the comments and the tests of its `MarkPad.Editing.*` units, with MaxPad's solution as their specification), and its view is a browser version of `OptimaxTools.RichText`'s `VirtualTextView`, as MarkPad's `TRichTextEditor` is a Delphi one. Where it differs from them, this document says so and why. What it says of MarkPad was checked in MarkPad's manual and source on 2026-12-02 (the user: "Whenever MaxMark is mentioned, MarkPad should be, too"); MaxPad is named MaxMark now.

What the editor does for the people who write in it and for the pages that put it in, with
examples, is in the [user manual](user-manual.md).

------

## 1. What it is

A WYSIWYG Markdown editor for web pages, written as plain JavaScript modules: no framework,
no build step, no dependencies. A page plugs it in with `new MarkdownEditor(element,
options)` or with a `<markdown-editor>` element. The user edits formatted text; the document
is Markdown, and is never anything else.

The source is the authority. The view shows a projection of the Markdown source, every key
the user presses becomes an edit of that source, and the view is then told what changed.
An unedited document is given back byte for byte.

------

## 2. The modules

```text
src/
  index.js              what a page imports (and <markdown-editor> defined)
  MarkdownEditor.js     the component: view, controller, toolbar, keys
  suggest.js            the list under the caret ("/" commands, ":" emoji)
  emojiNames.js         emoji by their names, for ":"
  naturalDates.js       dates said in English, for "@"
  emoji.js              the emoji and their names (Unicode's), loaded when asked for
  selectionBar.js       the formatting bar beside a selection
  element.js            <markdown-editor>, a form-associated element
  view/
    VirtualTextView.js  the rich text view
    model.js            paragraphs, runs, positions, TextEdit
    styles.js           style objects resolved to CSS
    text.js             character and word boundaries
    vim.js              Vim's keys on the view
    vimPattern.js       Vim's patterns as regular expressions, for ":s"
  markdown/
    parser.js           the block structure, with source offsets
    inlines.js          the inlines of a block's text
    projection.js       the parsed document as the view's paragraphs
    state.js            a source read and projected, and questions on it
    commands.js         Enter, Backspace, Delete, Tab... as source edits
    formatting.js       the inline formats as source edits
    blocks.js           the paragraph types and inserted blocks
    textCommands.js     the Text menu's commands: joining, breaking, white space
    history.js          undo and redo of the source
    readable.js         a copy's text as it reads, and its HTML
    callouts.js         the kinds of callout, their looks, and their marker read
    wikiLinks.js        Obsidian's links: addresses, headings and blocks
    controller.js       the loop between source, projection and view
    rawView.js          the raw Markdown view: the source edited in place
    html.js             a paste's HTML as Markdown (a web page's, Word's)
    symbols.js          -> made → as a space is typed after it
    autoCorrect.js      teh made the as a word is ended: Auto-correct's list
    styleProvider.js    the styles as classes, the themes, the raw view's
    stylesheet.js       the default stylesheet (the look), in a CSS layer
dist/                   src/ minified, by the same names (tools/minify.bat)
demo/                   the demos' page (index.html), the editor
                        (editor.html), the element in a form,
                        TinyPad, and WebMark (webmark.html)
test/                   a browser test runner and the tests
tools/serve.ps1         a local web server for the demos and tests
tools/minify.bat        the modules minified, with esbuild
demo.bat                the server, and the demos' page in the browser
```

How they map to MarkdownTools (MaxPad) and to Delphi/Markdown (MarkPad):

| Here | MarkdownTools | Delphi/Markdown |
| --- | --- | --- |
| `view/` | `OptimaxTools.RichText` (`VirtualTextView`, `VirtualParagraph`, `TextEdit`, styles) | `RichText` (`TRichTextEditor`, `Optimax.RichText.*`) |
| `markdown/parser.js`, `inlines.js` | `MaxPad.Dom` (Markdig's tree there) | `MarkdownParser` (`Optimax.Markdown.*`: `TMarkdownDocument`, a parser of its own) |
| `markdown/projection.js` | `MaxPad.Projection` (`MarkdownProjection`, `InlineWalker`) | `MarkPad.Projection*` (`TMarkdownProjection`, `TInlineWalker`) |
| `markdown/commands.js`, `formatting.js`, `history.js`, `controller.js` | `MaxPad.Editing` | `MarkPad.Editing.*` (`TMarkdownViewController`, `TEditHistory`) |
| `markdown/styleProvider.js`, `stylesheet.js` | `MaxPad.Projection`'s `MarkdownStyleProvider` and `RawStyleProvider` (a stylesheet here, classes for the styles) | `TMarkdownStyleProvider` (`MarkPad.StyleProvider`) and `TRawStyleProvider` (`MarkPad.RawView`) |
| `markdown/rawView.js` | `MaxPad.Projection`'s `RawView`, `MaxPad`'s `RawModeService` | `TRawView` (`MarkPad.RawView`), `TRawModeService` (`MarkPad.RawMode`) |
| `markdown/blocks.js` | `MaxPad`'s `ParagraphService` | `TParagraphService` (`MarkPad.Paragraphs`) |
| `markdown/textCommands.js` | `MaxPad.Editing`'s `MarkdownViewController.Breaks`, `.Blank` and `.WhiteSpace`, `OptimaxTools.RichText`'s `BlankOperations` and `RedundantWhiteSpace` | `TMarkdownViewController` (`MarkPad.Editing.Controller`), `Optimax.RichText.BlankOperations` |
| `markdown/html.js` | `MaxPad`'s `HtmlToMarkdown` and the HTML writer of its `EpubToMarkdown` | MarkPad's port of them (its MP-245) |
| `MarkdownEditor.js`, `element.js` | `MaxPad` (the window) | `MarkPad` (the window, `TMainForm`) |

------

## 3. The loop

```text
key, typing, clipboard
   |
   v
VirtualTextView --'editcommand'--> MarkdownController
                                      |  commands.js: (source, selection)
                                      |               -> new source, caret
                                      v
                                   MarkdownState(new source)
                                      |  parse, project
                                      v
view <-- replaceParagraphs <-- the paragraphs that changed
view <-- restyleParagraph  <-- the syntax at the caret shown
```

1. The view raises a cancelable `editcommand` event for everything that would change the
   document: typing, Enter, Shift+Enter, Backspace, Delete (and their word forms), Tab,
   Shift+Tab, cut, paste, and copy (to ask what to copy).
2. The controller cancels it (the view's own editing never runs for Markdown), works out the
   new source with a pure function of the source and the selection, and gives it to `apply`.
3. `apply` records the change in the history, reads the new source (`MarkdownState`: parse
   and project), compares the new paragraphs with the old, and replaces only those that
   differ in the view, in one layout pass.
4. The caret is put where the command left it, and the paragraph it is in shows its syntax.

------

## 4. The view: `VirtualTextView`

`src/view/VirtualTextView.js`. A view of many independent paragraphs that lays out only those
near the viewport, and draws its own caret and selection. It knows nothing of Markdown: the
same division of work as the WPF control's (the tutorial in MarkdownTools,
`Documents/virtual-text-view-control-tutorial.md`):

- **The document is a list of paragraphs.** A paragraph is `{ runs, styleId, listMarker,
  markerTextLength, cell }`; a run is `{ text, bold, italic, hidden, styleId, link, image, hang }`.
  A position is `{ paragraph, index }` (`model.js`).
- **The styles are the host's.** A style provider says what a paragraph's and a run's style
  IDs look like; the view asks once per ID.
- **The undo history is the host's.** The view tells its `editRecorder` of each edit it makes
  as a `TextEdit`, and replays one given to `applyEdit`.
- **The commands are the host's.** The view handles the caret, the selection, typing and the
  edit keys; a host takes any edit over through `editcommand`, and binds its own keys in
  `keymap`.
- **It scrolls itself.** It fills its host element, which must have a height.

### 4.1 The model (`model.js`)

- A line break inside a paragraph (Shift+Enter) is the character U+2028 (`SOFT_BREAK`), as
  in the control; a paragraph's end is "\n" in a `TextEdit` and in `getText()`.
- A run with `image` (`{ src, alt, title, width, height }`, the size in pixels or null) draws the picture after its text. A run with `link` is part of a link:
  neighbouring runs with an equal link are one link.
- A run with `before` (`{ text, bold, italic, styleId, link }`) has text of the host's drawn before it, which is no text of the paragraph: it takes no position, the caret never goes into it, and the run is never one with the run before it (`sameFormat`). An Obsidian link's ` > ` is one (section 6.2).
- A table is consecutive paragraphs whose `cell.table` is the same object (which has
  `columns`), row by row; `cell` also has `row`, `column`, `align` and `header`.
- `listMarker` is drawn left of the first line (a bullet, "3."); it is no text of the
  paragraph. `markerTextLength` is how many characters at the start of the text are the
  marker written out, which hang left of the text where the drawn marker goes.
- A run with `hang`, at the start of a line (the paragraph's, or right after a break in it, a hidden run between them not counted), hangs left of where the line's text begins, in the room the paragraph's indent leaves, as the marker's text does: a list item's indentation shown on a line that goes on (section 6.4). One inside a line, or in a cell, is drawn as any other run. What is typed never hangs (`formatAt`), and a run that hangs is never one with a run that does not (`sameFormat`).
- `TextEdit` is a structural edit: `first`, the paragraphs that were there (`before`, copies)
  and the ones there now (`after`), the caret and the selection's other end before and
  after, and the text removed and inserted for a host that wants them. `inverse()` swaps
  them. (The WPF `TextEdit` describes most edits as flat text with format spans; a snapshot of
  the paragraphs is simpler here and replays any edit, formatting and styles included.)
- `formatAt(paragraph, index)` is the format typed text takes: the visible run before the
  index (at a paragraph's start, the first one); typing at the end of a link does not
  extend it.

### 4.2 Styles (`styles.js`)

A style provider is an object with any of `getParagraphStyle(id)`,
`getCharacterStyle(id)`, `getHyperlinkStyle()`, `getTableStyle(table)` and
`getDocumentStyle()`. The styles are plain objects:

- **Paragraph style:** font, size, bold, italic, color, background, decorations, line height
  (a multiple of the size), alignment, `margin`, `padding`, `borderWidth`, `borderColor`,
  `borderStyle`, `borderRadius` (a number or `[top, right, bottom, left]`), first-line
  indent, `nextStyleId` (the style Enter at a paragraph's end gives the next one), `hidden`,
  and `css` (more CSS for the paragraph's box). Or, for a host with a stylesheet, `{ name,
  className, nextStyleId, hidden }`: the look is then the stylesheet's (below).
- **Character style:** only what it overrides: font, size, bold, italic, color, background,
  decorations, `script` (`'sub'` or `'super'`), and `css`; and `className`, classes of the
  host's stylesheet. A hyperlink style and a table style (`className` for the `<table>`,
  `cellClassName` for its cells; or `margin`, `css` and `cellCss`) are the same.
- **Document style:** `className` (classes the view's host element gets: what a stylesheet's rules for the content are under), `variables` (custom properties set on it), `maxWidth` and `placement` (the text held to a width, centered or not; the scroll bar stays at the edge) or, instead, `pageClassName` (below), background, color, the colors of the selection, the caret and the highlights, `currentLineColor`: a band behind the caret's line (none by default; the raw Markdown view has one, as MaxPad's and MarkPad's), and `gutter`: how the gutter's numbers and names look (font, size, bold, `color`, and the names' `namesColor`) and the gutter itself (a background, and a line between it and the text) (section 4.10).

`ResolvedParagraphStyle` turns a paragraph style into two strings of CSS, one for the outer
element and one for the box, and the numbers that height estimates use. **The margin is the
outer element's padding**, never a CSS margin, so that margins add as in the control and never
collapse, and a paragraph's height is its outer element's height. The view caches a resolved
style per ID, and the CSS of a character style per ID, until `invalidateStyles()`.

**A style of the host's stylesheet** (a `className`; 2026-11-03, the user: the styles applied
"consistently through a stylesheet that the host supplies", not on the elements): the box
gets the classes and no CSS of its own, and so does a run. The numbers the view needs (the
font size, the line height, the margins, padding and borders, the first-line indent, whether
the box is drawn, the font for an input method's text) are read off a probe: a hidden box of
those classes put in the content for a moment (`_computedStyleOf`), once per style ID. The
margins are then the box's own, CSS margins: the outer element is a block formatting context
(`display: flow-root`), so they never collapse with a neighbour's and its height holds them.
With a document style that has classes, a run's bold and italic are classes too
(`vtv-bold`, `vtv-italic`), and a table cell's alignment always is (`vtv-align-left` ...).
The view sets the zoom on its host element as `--vtv-zoom`, for a stylesheet that scales by
it; `invalidateStyles()` (which the zoom calls) reads the styles again.

### 4.3 The page

```text
host (.vtv)                       the host's element
  .vtv-scroller                   overflow: auto, fills the host
    .vtv-page                     its height is the document's
      .vtv-underlay               under the text: the current line's band
      .vtv-gutter                 left of the text: the paragraph numbers
                                  and the paragraph types
      .vtv-content                absolute, at the top of the first
                                  paragraph laid out
        .vtv-para                 a paragraph: the margins as padding
                                  (or the box's margins, held in)
          .vtv-box                font, border, padding, background
                                  (or a stylesheet's classes)
            .vtv-marker           the drawn list marker
            span.vtv-base         no room: on the first line's baseline
            span.vtv-run ...      a run (a break is a span of its own)
            img.vtv-image         a picture, after its run
            span.vtv-eol          a zero-width space: the paragraph's end
        .vtv-para.vtv-table-wrap  a whole table, in a <table>
      .vtv-overlay                highlights, selection, caret
      textarea.vtv-input          the keyboard, input methods, clipboard
```

The view's CSS is put into the page once, from a string in the module.

### 4.4 Laying out only what is in view

- Every paragraph has a height: measured if it has been laid out at the current width, else
  estimated (`_estimateHeight`: its visible characters, the width, the style's line height
  and its margins). The tops of the paragraphs are their running sum (`tops`), rebuilt from
  the first paragraph whose height changed.
- `_layout()` finds the paragraphs from 600 px above the viewport to 600 px below it (whole
  tables), makes their elements, puts them in `.vtv-content` at the top of the first, and
  measures those not measured yet. A measured height that differs from the estimate moves
  everything below it, so the view keeps the paragraph at the top of the viewport where it
  was (it scrolls by the difference); this is done up to four times, until nothing changes.
- An element is kept per paragraph object (and per table), and made again only when the
  paragraph was restyled (`_stamp`) or the styles changed. Paragraphs replaced by an edit are
  new objects, so only they are built again; the others keep their elements and heights.
- A new width (a `ResizeObserver` on the host) makes every height an estimate again. A
  picture that loads lays the view out again.
- A table is one block: its first cell carries the table's height and its other cells none,
  and it is drawn as an HTML table of the cells' boxes.
- **Its columns' shares** (2026-12-15, as MaxPad's star sizing, its `Proportions`, its user's of 2026-09-29): a table whose host object has `proportions`, one positive number for each column, is drawn across the text (`vtv-table-shares`: `width: 100%`, `table-layout: fixed`, a long word broken where it must), each column its share of it (a `<colgroup>`); a table without them is laid out by the browser, as before.
- **The line between two columns dragged** (2026-12-15, as the WPF control's `TableColumnsResized`, MaxPad's, its user's of 2026-09-29 and 30; `columnResizing`, off by default, the Markdown editor's on; not in a read-only document): within 3 pixels of the line between two cells of a row (`_columnLineAt`) the pointer is a double arrow (`vtv-on-column-line`); pressed there (`_beginColumnDrag`), a line (`vtv-column-guide`) follows it across the table on screen, as far as the two columns beside it can give (16 pixels each at least), and snaps within 6 pixels of where they would be 1:1, 2:1, 3:1 or 4:1, either way about, magenta there; let go a pixel or more from where it was, the view raises `tablecolumnsresize` (`detail.position`, the table's first cell; `detail.column`, the column on the line's left; `detail.widths`, every column's width as it is to be, in pixels) and changes nothing itself; Escape drops it. MaxPad's control draws its tables itself; here the cells' rectangles are the browser's.

### 4.5 Drawing a paragraph

- Each run is a span with its CSS or its classes (the character style's, a link's, and its
  own bold or italic). A line break that is shown is a span holding "\n" (the box is
  `white-space: pre-wrap`, so it ends the line); one that is hidden is a space.
- **Hidden text** is drawn at font size 0: it is there, the caret goes through it, and it
  takes no room. This is the WPF control's own way (a near-zero size).
- A paragraph whose every run is hidden (a code fence out of sight) is **collapsed**: line
  height 0, and its contents at font size 0 (not the box itself, so that a stylesheet's
  sizes in em keep the box's border, padding and margins), so that it takes only those.
- Every box ends with a zero-width space, so that an empty paragraph has a line and the
  caret a place at the end.
- Every box starts with an inline block of no size (`.vtv-base`), which sits on the first
  line's baseline: where the gutter puts the paragraph's number (section 4.10). It is no text
  of the paragraph, and takes no room.
- A picture is an `<img>` after its run, as wide as its line at most; one that cannot be
  loaded is a dashed box with its description, so that a missing file never breaks the
  document.
- Text drawn before a run (`before`, section 4.1) is a span of its own, `.vtv-before`, in its own look, a link's too where it has one, and no character of the paragraph: hit testing passes it by (a click on it is a click beside it), but a Ctrl+click on it follows its link (`_onMouseDown`), and with Ctrl held over it the link is previewed.
- The drawn list marker is absolutely placed left of the first line. Marker text that hangs
  (`markerTextLength`) is done with a negative `text-indent` as wide as those characters,
  measured once the paragraph is laid out, and never wider than the room left of the text.
  A run that hangs (`hang`) is done the same way with a negative `margin-left` on its span,
  as wide as the span and never wider than that room (`_hang`).
- With formatting marks on, a CSS `::before` draws ¶ at a paragraph's end and ↵ at a break:
  no characters of the text.

### 4.6 Where the caret is, and what is under the mouse

The browser lays the text out; the view reads the geometry back with DOM ranges.

- **The caret's rectangle** (`_caretRect`): the nearest visible character on either side of
  the position, past any hidden text, gives the place: the left edge of the one after it, or
  the right edge of the one before it. `affinity` says which to prefer where a line wraps:
  forward (the start of the next line) by default, backward after End or a click past a
  wrapped line's end. Next to a break, or in an empty or collapsed paragraph, the end marker
  (the zero-width space) gives the place, or the box's own corner. The end marker's place is
  where its last line begins (`_eolRect`): with the formatting marks on, the ¶ drawn before
  it is a rectangle of its own, and the caret goes before the ¶, as at the end of a
  paragraph with text. A selection past a paragraph's end is drawn from there over the ¶,
  0.4 em wide at least.
- **Hit testing** (`_hit`): the box under the point (the one containing it, or the nearest),
  then the rectangles of its visible characters, then the line nearest the point, then the
  character on that line whose middle is nearest. Past the end of a wrapped line the
  position is its end with backward affinity; past a break, the position before the break.
  A picture counts as one more place on its line. It also says whether a link is under the
  point.
- **The selection and the highlights** are rectangles in `.vtv-overlay`, over the text,
  translucent: one per line of each paragraph laid out (merged per line), and a little more
  at the end of a paragraph the selection goes past. The caret is a 2 px element there, made
  to blink by CSS (the animation starts again at every move).
- **The current line's band**, where the document style has a `currentLineColor`, is in
  `.vtv-underlay`, under the text: as tall as the caret's line and as wide as the page.

### 4.7 Input

**Overwrite mode** (`overwrite`, the WPF control's `Overwrite`, MaxPad's and MarkPad's; 2026-12-15): Insert alone turns it on and off ('overwritechange'). While it is on, text typed with no selection first selects the characters it takes the place of (`_selectOverwritten`, the control's `OverwrittenEnd`: as many as are typed, a character of two halves whole, in the caret's paragraph and short of a line break), and then goes in as any typing over a selection does, so that a host that does the edit itself (the controller) replaces them; at a paragraph's end, or before a line break, nothing is selected and the text goes in as ever. Pasting, Enter and Tab are as they are. The caret is drawn as a block over the character it would replace, seen through (`vtv-overwrite`, `_overwriteWidth`), half as wide as the line is tall at a paragraph's end.

- **The keyboard** goes to a hidden text area that follows the caret (so that an input
  method's window opens there). `keydown` first raises a cancelable `key` event (with the key
  as a chord, "Ctrl+Shift+Z", from `keyChord`), then looks in `keymap`; then the view's own
  keys: the arrows, Home,
  End, Page Up and Down (with Shift to extend, Ctrl for words and the document's ends),
  Enter, Shift+Enter, Backspace, Delete, Tab with `acceptsTab`, Escape, Ctrl+A. Escape with
  nothing selected makes the next key, if it is Tab or Shift+Tab, the browser's: the focus
  leaves the view (`_escaped`), which Tab with `acceptsTab` would else never let it do.
- **A chord's key** (`keyChord`). A letter is the one the key types (`key`), whatever its
  place: Ctrl+Z is the key marked Z on a QWERTZ keyboard and on an AZERTY one. (By its
  place, `code`, the German Z was `Ctrl+Y`, so it redid, and the French A was `Ctrl+Q`;
  2026-12-02, finding 2 of `documents/claude-code-review-2026-12-01.md`.) A letter's key
  that types no ASCII character is the letter of its place on a US keyboard: a Cyrillic or
  a Greek layout's keys, and a Mac's Option and a letter. A letter's key that types another
  ASCII character is that character (Dvorak's comma). A digit's key is the digit of its
  place, whatever it types (AZERTY types its digits with Shift). Tried with key events made
  by a script, not on such keyboards.
- **AltGr.** Windows gives a page a character typed with AltGr as a key with Ctrl and Alt down, so that AltGr+L, the Polish ł, would be the chord `Ctrl+Alt+L`. Such a key is typing, as in MaxPad's control and in MarkPad's, where AltGr and a letter are left alone to type the letter the keyboard makes: `keyChord` gives it as the character alone (`ł`), which no keymap binds, and the browser types it. A page is not told what a layout types with AltGr, so `typesWithAltGr` reads it from the key's character: a dead key, or a character that is not a letter a to z, a digit or a space. Where the browser says that AltGr is down (`getModifierState('AltGraph')`), that is the whole rule. Where it says only Ctrl and Alt, the rule holds on the keys of the letters and the digits alone (by `code`), so that a host's Ctrl+Alt+\[ stays a key, and a letter of another script is taken for the key's own, as on a Cyrillic or a Greek layout. What it costs: on a layout that types a character with AltGr and a key, Ctrl+Alt and that key is no shortcut (Windows types the character for it as well), and Ctrl+Alt with a digit is none where the digits' keys type other characters unshifted (AZERTY, Czech), Ctrl and the digit being one there. Tried with key events made by a script, not on a keyboard with such a layout (2026-12-02, finding 1 of `documents/claude-code-review-2026-12-01.md`). The editor itself has no key on Ctrl and Alt since (section 11): the rule is for the keys a host binds.
- **A screen reader** reads the paragraphs drawn as the text they show: a hidden run (syntax)
  is `aria-hidden`. In **screen reader mode** (`screenReader`, off in the view by default;
  2026-11-11, TO-DO "Screen Readers and the Keyboard in the Toolbar", the user: "As proposed,
  with the default `auto`") the text area that has the focus holds the text round the caret
  as it is shown (`_mirror`, from `_syncInput`): the paragraphs from five before the caret's
  (or the selection's first) to five after its last, a line each, hidden runs left out, a
  line break inside a paragraph a line break; its own caret and selection where the view's
  are (a position in hidden syntax where it would be). It is kept so at every move and edit,
  so that a screen reader, which reads the text area, reads what the caret goes over and the
  lines round it. A selection of more than 200 paragraphs gives the caret's paragraph, all of
  it selected (Copy and Cut are still offered; what they take is the view's selection). An
  input method composes in it at the caret; after it, the text is put back. Out of the mode
  the text area holds `''`, or a selected character while something is selected. A phone's
  keyboard reads that text too and may correct a word of it, which the view does not follow
  (it types at its own caret): hence off unless the host turns it on (the editor's `auto`:
  on with a fine pointer). `announce(text)` says something through a polite live region of
  the view's (`.vtv-status`, `role="status"`).
- **Typing** arrives as `beforeinput` (`insertText`), which the view cancels and turns into
  the `insertText` command; deleting from a phone's keyboard arrives the same way.
  `historyUndo` and `historyRedo` (the browser's Edit menu) become `undo` and `redo` events.
- **Input methods:** while composing, the text area holds the composition and the view
  draws it at the caret, underlined; `compositionend` types the result.
- **The clipboard:** the browser's `copy`, `cut` and `paste` events on the text area. While
  something is selected, the text area holds a selected character, so that the browser
  offers Copy and Cut. Copy asks the host first (`editcommand` with `copy`: a host puts its
  text in `detail.result`, or `{ text, html, markdown }`, its text with its HTML and its Markdown, `_copied`); the copy event's data gets them as `text/plain`, `text/html` and `text/markdown` (a type of the page's own, which a browser keeps for its pages beside the system's formats), and the asynchronous clipboard a `ClipboardItem` of `text/plain`, `text/html` and, where `ClipboardItem.supports` says the browser keeps it (Chrome's web custom formats), `web text/markdown`; a clipboard that will not take the item, or that has no `write`, takes the text alone (`writeText`). `copy()`, `cut()` and `paste()` called by a page (and Shift+Delete
  and Ctrl+Shift+V, which are the view's) use the asynchronous clipboard (or a `clipboard`
  object given to the view), and wait for it: a clipboard there is none of, or that refuses,
  raises `clipboardunavailable`, and then nothing is pasted, and a cut takes nothing out (nor
  when the selection changed while the clipboard was written). `copy()` and `cut()` give true
  when they were done. A paste's text is null when the clipboard has none (a picture, a
  file: the event's `getData` gives `''` then, and so does `readText`), and the view's own
  paste then does nothing. A paste gives the host the clipboard's HTML and Markdown too, beside its text (`detail.html` and `detail.markdown`: the paste event's `text/html` and `text/markdown`, or what the asynchronous clipboard's `read()` gives as `text/html` and `web text/markdown`, where it has one and the browser allows it; else `readText` alone), for the host to make of them what it can; the view's own paste takes the text. **Ctrl+Shift+V is Paste as Plain Text**, `paste({ plain: true })`: its `detail.plain` says so, and it has no HTML.
- **The right-click menu** is the text area's (`_onContextMenu`): a right `mousedown` keeps
  the focus in the text area, and on `contextmenu` the text area is put under the pointer
  (16 px square, taking pointer events) holding the selection as `_syncInput` keeps it, so
  that the browser's menu offers Cut and Copy with a selection and Paste always; they arrive
  as the clipboard events above, and the menu's Delete as `deleteContent` (the `delete`
  command). A right-click outside the selection first puts the caret there; one inside keeps
  it. The menu works on the focused text area wherever it is, so 100 ms later it goes back to
  the caret (`_restoreInput`). The menu's Select All selects only the text area's character.
- **The mouse:** a click puts the caret, Shift extends, a double click selects a word, a
  triple click a paragraph, and dragging extends (by whole words or paragraphs after a double
  or triple click), scrolling when the pointer leaves the view. Ctrl+click on a link raises
  `hyperlinkclick`; any other click first raises a cancelable `runclick`.
- **A picture chosen, and its handles** (2026-12-05, as MaxPad's `879e26b`, its user's "A Picture's Own Size", part 3, and the WPF control's resizing of an object): a click on a picture chooses it (`chosenPicture`, `{ paragraph, after }`: drawn after that character of the paragraph; a page may set it), and the overlay draws a frame round it with eight handles (`vtv-frame`, `vtv-handle`), the click putting the caret beside it as before. A key, a click elsewhere, a double click or Shift lets it go. A handle dragged draws the picture at the width it is dragged to as it goes, no narrower than 8 pixels nor wider than the text: a side's or a corner's by how far it goes across, the top's and the bottom's by the height it gives, in proportion. Let go, the view raises `pictureresize` (`detail.position`, the character the picture is drawn after, its syntax's first; `detail.width`, whole pixels), and draws the picture as the document says again: the host writes the width (the controller: `resizePicture`, section 7.4), and the picture stays chosen. Not in a read-only document.
- **Drops** are refused (`refuseDrops`, on the view's host, and on the editor's frame for its
  toolbar): `dragover` is cancelled with the drop effect `none`, and `drop` and the text
  area's `insertFromDrop` are cancelled, so that a file dropped on the editor is not opened in
  place of the page. A page that takes drops itself sets `dataTransfer.dropEffect` in a
  `dragover` listener of its own (on an element round the editor: it runs after the
  editor's) and is given the `drop`.

### 4.8 Caret moves

- One character is one grapheme cluster (`Intl.Segmenter`): a letter and its accent, an emoji
  and its modifiers. Backspace takes a code point, so an accent goes by itself (as in the
  control). A word is a run of letters and digits, of spaces, or of punctuation.
- Home and End go to the ends of the line the caret is on, a wrapped line's own.
- On a Mac (`mac`, from `navigator.platform`; a test may set it), Cmd+Left and Cmd+Right go
  to the ends of the line, Cmd+Up and Cmd+Down to those of the document (with Shift, they
  select), and Cmd+Backspace and Cmd+Delete delete to the start or the end of the line
  (`_deleteToLineEdge`: that stretch selected, then a Backspace or a Delete over it, one
  command; at the line's edge, a plain one). Option with them is Ctrl's, by word.
- Up and Down go to the line above or below at the column the caret had (`preferredX`). From
  a paragraph's first or last line they go to the next paragraph's nearest line, one by one,
  so that a collapsed paragraph (a hidden fence) is reached too. In a table they go to the
  cell above or below; into a table, to the cell under the caret.
- Page Up and Page Down scroll a page and put the caret where it was on screen.
- A move that is not typing drops the typing format.
- **Vim keys** (`vimKeys`, off by default; 2026-12-15, Part 1 of the four section 15 defines, "Modes and Motions", as the WPF control's `VirtualTextView.Vim.cs`, MaxPad's Tools > Vim Keys; MarkPad's the same): `vim.js`'s `VimKeys`, made while they are on. The view gives it every key after the host's `key` event and the keymap (`key`: so a page's Ctrl+F is the page's, as MaxPad's window's is) and the text typed (`text`, from `beforeinput`: in Normal mode the letters are commands, as the keyboard types them, and are not typed). Normal mode: a count, then a command (`type`, `_run`); a command not yet whole waits ("2", "g", "f"), and one that is no command is named in the status (`vimStatus`: "-- NORMAL --", "-- INSERT --", the keys so far, the `:` or `/` line, or what was said; `vimstatuschange` after each). The motions (`_move`, MaxPad's `VimMove`): `h` `l` Space within the line, `j` `k` the view's Up and Down (`_vertical`), `+` `-` `_` Enter by lines' first characters, `w` `b` (Vim's words: letters, digits and `_`, or a run of other characters; for `W` `B` anything but white space; an empty line a word) and `e` `E` (MaxPad's `VimWordEnd`), `0` `^` `$` `g_`, `gg` `G` and a number (the paragraph of that number), `{` `}` a paragraph, `f` `t` `F` `T` and `;` `,` (MaxPad's `VimFind`), `%` (MaxPad's `VimMatch`), `H` `M` `L` (hit at the top, the middle and the bottom of the view), Ctrl+F Ctrl+D Ctrl+B Ctrl+U a page (`_page`), `zz` `zt` `zb` (`scrollToLineAt`). A line is a line on the screen (MaxPad's `VimScreenLines`, its Options' default: the view's Home and End find its edges, `_lineEdge`; its last white space, where it wraps, not its text), but for `o` and `O`, which open a paragraph after or before the line of the text (`_textLineEnd`, `_textLineStart`, Enter there). `i` `a` `I` `A` `o` `O` go to Insert mode, where nothing is Vim's but Escape and Ctrl+[, which come back, the caret on the character typed last. The caret is a block in Normal mode (as overwrite mode's: `blockCaret`). **Part 2, "Operators and Changes"** (2026-12-15): `d` `c` `y` with a motion (moved with the selection's end, `_move`'s `extend`; for an operator `e` `f` `t` `%` take the character they land on, `w` stops at a line's end, `cw` is `ce`, and `j` `k` `G` `gg` `+` `-` `_` take whole lines) or a text object (`_object`, MaxPad's `VimObject`: `iw` `aw` `iW` `aW` in the line of the text, `ip` `ap` the paragraph, quotes the pair round the caret or the next in the line, brackets the pair round it), a count either side; `dd` `cc` `yy` and the synonyms (`x` `dl`, `X` `dh`, `D` `d$`, `C` `c$`, `s` `cl`, `S` `cc`, `Y` `yy`). `_operate` (MaxPad's `VimOperateOnSelection`) selects what it works on, yanks it (`_yank`: the page's copy of it, `_copied`, whose Markdown the controller keeps as the last copy, written to the clipboard as text, and kept in the module's `register` with whether it is whole lines), and deletes it with the view's Delete; whole lines take the break after them (before them, for the last lines), and `c` goes to Insert mode. `p` `P` (MaxPad's `VimPaste`) read the clipboard (the page's `clipboard`, else the browser's, which may ask once; where it cannot be read, `register`) and paste it with the view's `paste`, which the controller takes back to its Markdown when it is the last copy; lines (the register's, its text the clipboard's) below or above the line of the text, as `o` and `O` open one. `J` (MaxPad's `VimJoin`): Delete at the end of the line of the text, the white space after taken out, a space put in. `r` `~` select a character and type over it. `u` and Ctrl+R raise the view's `undo` and `redo`, which the controller (or the raw view) takes. `.` (MaxPad's `VimRepeatChange`): the last change's keys again, and what was typed after them (`recording`, `inserted`: Enter and Backspace with it, an arrow ending it), a count in place of its own. `R`: Replace mode, the view's overwrite mode on until Escape (as it was before, after). **Part 3, "Characters and Lines Selected"** (2026-12-15): `v` (`_toVisual`) selects the character at the caret, and the motions move the selection's end (`_moveInVisual`, `_move`'s `extend`); `V` selects whole lines (on the screen) from where it was pressed (`visualStart`) to a cursor the motions move (`visualCursor`, MaxPad's `_vimVisualCursor`: `_selectLines`); one from the other selects the same stretch the other way, the same again leaves it. On what is selected (and on a selection the mouse made in Normal mode): the operators (`d` `x` `X` `D` delete, `y` `Y` yank, `c` `s` `S` `C` change; `V`'s, and `D` `X` `S` `C` `Y`'s, whole lines), `o` the other end, `p` `P` what the clipboard has in its place, `J` the lines joined, a text object selected (`ip` `ap` going to `V`'s lines); then Normal mode. Escape (`_toNormal`) leaves it, the caret on the last character selected, or on `V`'s cursor. The arrows, Home and End move as the motions do there. **Part 4, "Blocks"** (2026-12-15, as MaxPad's `VirtualTextView.VimBlock.cs`): Ctrl+V, or Ctrl+Q (where the page's Ctrl+V pastes: the page's keys come first), selects a block (`_toggleBlock`): the same columns of the lines of the text from where it began to a cursor (`_block`: a column is a character's place in its line of the text, `_column`), which the view draws in the selection's color (`blockRanges`, in `_drawOverlay`) though nothing is the selection. The motions move the cursor (`_moveInBlock`: `j` `k` `+` `-` and the arrows by the lines of the text, the column kept; `$` every line to its end). `d` `x` `y` `c` `s` take its part of each line (`D` `C` to the lines' ends, `X` `Y` `S` its lines whole), yanked as a block (one line of the clipboard for each) and taken out from the last line up (`_operateOnBlock`); `c`, `I` and `A` type at the column of the first line, and Escape types the same in the others (`_blockInsert`, `_typeOnBlock`: by each line's paragraph and line in it, `_lineKey`; nothing where the typing ran onto lines of its own or was left by an arrow; a line too short for `A` filled out with spaces); `r` `~` `u` `U` change its characters (`_changeBlock`); `o` and `O` go to its other corners. A block's change is not done again by `.`. MaxPad pastes a block yanked as a block; here it is pasted as its lines. **Part 5, "Search and the Command Line"** (2026-12-15, as MaxPad's `VimShared`, `VimRunLine` and `VirtualTextView.VimSubstitute.cs`): `/`, `?` and `:` open a line of their own (`line`), which the status shows and the keys and the text typed go onto (`key`, `text`, `type`): Enter does it (`_runLine`), Backspace takes a key back (all of it, the line), Escape leaves it; the arrows, Tab and Delete do nothing there, and the caret is no block. `:` in a Visual mode is `:'<,'>`, the lines selected (`_visualLines`, kept in `lastVisual`); after the line a Visual mode is left with what is selected kept (`_toNormal`'s `keepSelection`). What a page does is asked of it by events of the view's, which the editor relays and a page that does it prevents (`preventDefault`), as MaxPad's host handles its events: `vimsearch` (`_search`: `/text` and `?text`, `*` and `#` the word at the caret with `wholeWord`, `n` and `N` with `text` null, `forward` for each; "No search here" where nothing prevents it) and `vimcommand` (`_runCommand`: the line's command trimmed, and `ZZ` `x`, `ZQ` `q!`, `gt` `tabnext`, `gT` `tabprevious`; "Not an editor command: ..." where nothing prevents it). A range alone goes to its line (`_runRanged`): a number the paragraph of that number, `$` the last, `.`, `+` and `-` lines on and back, `'<` `'>`, the first non-blank character of it. `:s` (`:substitute` and any start of it from `s`, `:&`, `:&&`; `_substituteOf`, `_runSubstitute`) reads its delimiter (any character but a letter, a digit, `"`, `|` and `\`; `\` before it makes it a character of the part, `_until`), its pattern (empty: the last one looked for, `lastPattern`, which `*` and `#` make the word whole), its replacement, its flags (`g` every match in a line, `i` `I` the case, `n` only counted, `e` no message when nothing matched, `&` `c` `#` `l` `p` `r` read, `c` refused, any other said) and a count after them (that many lines from the range's last); `:s` alone and `:&` the last again, `:&&` with its flags. Its range (`_range`, `_address`): `%`, a number, `.`, `$`, `'<` `'>`, `+` and `-` after them, two of them turned round where backwards; `.` without one. The pattern is Vim's written as JavaScript reads it (`vimPattern.js`, MaxPad's `VimPattern.cs`: the magic modes, `\(` `\|` `\+` `\=` `\{n,m}` `\<` `\>` `\%(`, the classes `\a` `\d` `\s` `\w` and the others, `[...]` with `[:alpha:]` and its kin, `^` and `$` only at the pattern's edges, `\c` `\C`; `\zs` `\ze` `\@` `\%[` `\_` said to have no like here), for the `u` flag, `\<` and `\>` taking a word's letters in any script; the replacement (`vimReplacement`: `&` `\0` the match, `\1` to `\9` the groups, `\t`; a line break, a change of case and `\=` said to have no like here) is worked out by `replacementText`, a group that took part in no match nothing. `vimsubstitute`'s detail is { `start`, `end` (the range, from the start of its first line to the end of its last), `regExp` (with `g` and `u`, and `i` for any case), `replace(match)`, `everyMatch`, `countOnly` }, and the page sets `count`, `lines`, `last` and `problem` in it; the status then says "3 substitutions on 2 lines" (or "matches"), "Pattern not found: ...", or the problem, and the caret goes to the first non-blank character of the line of the last match. A document only read is not changed (`n` still counts). WebMark answers them as MaxMark does: `vimsearch` with its Find (`vimFind`: the text becomes the find bar's, up or not, and the next match is selected; `*` and `#` find the word as text, as MaxMark's and MarkPad's do, though they ask for the whole word), `vimcommand` with its own commands once the key is done with (`vimCommandOf`, as MaxMark's `RunVimCommand`: `:w` `:wa` `:q` `:q!` (asking about unsaved changes as Close Tab does) `:wq` `:x` `:qa` `:wqa` `:e` `:tabnew` `:tabn` `:tabp` `:noh` `:help` and their other names; a page cannot close the browser's window, so `:qa` closes every tab), and `vimsubstitute` with `vimSubstitute`: in each paragraph of the range, each line between its breaks a text of its own, the matches in the text as it is shown, as Find looks in it (`lineMatches`, `demo/webmark/text.js`), replaced as Replace All replaces them, the last first, as one step of undo, an empty match (`:s/^/# /`) typed in at its place. The editor's `vimKeys`, `vimMode`, `vimStatus` and `vimstatuschange` are the view's; WebMark's Tools > Vim Keys turns them on for every tab, remembered, and its status bar shows `vimStatus`.
- **Focus mode** (`focusMode`, off by default; 2026-12-15, as the WPF control's `FocusMode`, MaxPad's View > Focus Mode, its user's of 2026-10-02, "the paragraph being written stands out, the rest is dimmed"; MarkPad's the same): every paragraph but those in focus (`focusedParagraphs`: from the selection's start to its end, or the caret's) is drawn faded, `vtv-faded`, 0.3 opaque, as the control's `FocusDimOpacity`; a table's row fades when its cells all are, the table's grid with it. It is the overlay's drawing that applies it (`_applyFocus`, from `_drawOverlay`, which every move of the caret and every layout does), to the elements on the screen: a caret moved lays nothing out again. Turned off, the elements kept off the screen lose it too.
- **Typewriter scrolling** (`typewriterScrolling`, off by default; 2026-12-05, as MaxPad's `24f0ab6`, its user's answers of 2026-12-03, and the WPF control's `TypewriterScrolling`): where the view would scroll the caret's line just into sight (`_scrollToPosition`, `'nearest'`: typing, the keys that move the caret, a host's `setCaret`, `select` and `scrollIntoView`), it scrolls it to the middle of what can be seen, and the page has half that height of room below the document's end (`_layout`), so that the last line comes to the middle too. A click and the wheel scroll as before (their moves do not scroll), and the next key brings the line back. The middle is scrolled to again where laying out the paragraphs round it moved the line (their heights were estimates), and a caret moved in a host's `batch` is scrolled to again when the batch has laid out what it changed (`_scrollPending`): the syntax shown at the caret, or hidden where it was, could move the line by a part of one.

### 4.9 Editing

`_command(name, text)` raises `editcommand` (`detail`: `command`, `text`, `start`, `end`,
`hasSelection`). If nobody cancels it, the view does it itself (`_edit`): the paragraphs from
the start's to the end's are replaced by the text (each "\n" a new paragraph), in the format
`formatAt` gives (or the typing format), and Enter at a paragraph's end gives the new one the
style's `nextStyleId`. Each edit is one `TextEdit` to `editRecorder`. No edit reaches across
a table's cells or makes a cell two.

What a host calls:

| Member | What it does |
| --- | --- |
| `setParagraphs(list)` | A new document (paragraphs, or strings), with no caret. |
| `replaceParagraphs(first, count, list, options)` | Replaces paragraphs without an undo step; the caret moves with them (`mapPosition` for one inside them). |
| `restyleParagraph(i, runs, marker, length)` | Other runs of the same text; nothing recorded, no change of `version`. |
| `batch(fn)` | The layout held back until `fn` is done. |
| `applyEdit(edit)` | Replays a `TextEdit` (`edit.inverse()` to undo it). |
| `setCaret`, `select`, `selectAll` | The caret and the selection, scrolled into view. |
| `scrollIntoView`, `scrollToMiddle` | A position brought into view, or to the middle of it. |
| `lineTopInView(p)`, `scrollToLineAt(p, top)` | Where a position's line is on the screen, and a scroll that puts it there (MaxPad's and MarkPad's `ScrollToLineAt`: after a switch of views, the caret's line where the eye left it). |
| `insertText`, `typeOver`, `deleteSelection` | Edits as the user would make them. |
| `mapCharacterStyles`, `setCharacterStyle`, `setHyperlink`, `setParagraphStyles` | Formatting, one `TextEdit` each. |
| `setTypingFormat(fn)` | The format of what is typed next (dropped when the caret moves). |
| `setHighlights(list)` | Ranges shaded behind the text (`{ start, end, color }`). |
| `getText`, `getParagraph`, `getTextRange`, `getCaretRect`, `positionFromPoint` | Reading it back. |
| `getParagraphNumber(i)` | The number the gutter gives a paragraph (section 4.10). |
| `getStyleName(i)` | The name the gutter gives a paragraph (section 4.10). |
| `copy`, `cut`, `paste`, `focus`, `destroy` | As their names say. |
| `disconnect`, `connect` | For a host taken out of the page and put back: the observer of the view's size let go of and taken up again, the view laid out whole for its size then and scrolled to where it was (section 12). |

Properties: `readOnly`, `acceptsTab`, `mac` (a Mac's keys, section 4.8), `screenReader`
(section 4.7; with `announce(text)`), `wordWrap`,
`showFormattingMarks`, `zoom` (every size
scaled), `padding`, `leftGutterContent` and `paragraphLabels` (section 4.10),
`styleProvider`, `editRecorder`,
`keymap`, `imageResolver` (an image's address to the URL it is loaded from), `version`
(counts every change). Events:
`documentchange` and `selectionchange` (each once per burst, a microtask later),
`editcommand`, `key`, `hyperlinkclick`, `runclick`, `pictureresize`, `tablecolumnsresize` (section 4.4; with `columnResizing`), `focus`, `blur`, `undo`, `redo`,
`clipboardunavailable`.

`static backspaceStart`, `deleteEnd`, `wordStart`, `wordEnd` are the view's rules of what a
delete takes, for a host that does its own deleting (as in the control).

### 4.10 The gutter

The WPF control's gutters (`VirtualTextView.Gutters.cs`, `ResolvedGutter.cs`), of which this has the left one, with its paragraph numbers and its style names: MaxPad's and MarkPad's View > Paragraph Numbers and View > Paragraph Types.

- **What it shows** is `leftGutterContent`, flags as the control's: `ParagraphNumbers`,
  `StyleNames`, `Outline` (the outline marks, section 4.11), any of them together, or
  `GutterContent.None` (the default), when it is not there and takes no room. It is the
  view's setting, not the document's.
- **Where it is:** inside the padding, left of the text, with 8 px between it and the text
  (the control's `GutterSpacing`). It is one more term of the left inset (the page's left
  padding and the content's left), so nothing else of the layout knows of it; the text's
  maximum width is the text's, so a gutter widens the page rather than narrowing the text,
  and with the text centered the gutter goes with it.
- **How wide:** the numbers column is as wide as the count of paragraphs has digits (two at
  least), the names column 96 px (the control's `DefaultNamesColumnWidth`), outside the
  numbers, 10 px between the two (`ColumnGap`), with 6 px either side and the border, as the
  control's. When the count gains a digit, the gutter widens, the text narrows, and every
  height is measured again (with the numbers shown; the names alone do not care). The
  outline marks' column, 16 px (`OutlineColumnWidth`), is the one nearest the text, 4 px
  (`OutlineGap`) from the others.
- **The numbers** are the paragraphs' places among the document's blocks, from 1, where a
  table's row is one block: its cells have its first cell's number, and the row's number is
  beside its first cell (`getParagraphNumber`; the count of a row's later cells before each
  paragraph is kept once per change of the document). So the raw Markdown view, whose
  paragraphs start where the formatted view's do and hold a table's row in one, numbers its
  paragraphs as the formatted view does (section 9).
- **The names** (`getStyleName`, the control's `GetStyleName`) are the host's own first: its
  `paragraphLabels`, a function of a paragraph's index, whose null answer leaves the name to
  the style and an empty one shows nothing (the raw Markdown view names its lines so,
  section 9); then the style provider's `getStyleLabel(styleId)`, if it has one; then the
  style's `name`, or its ID when it has none. A name is right-aligned in its column, toward
  the text, and one too long for it ends in an ellipsis (CSS `text-overflow`); it is in the
  gutter's font, in `namesColor` (the numbers' `color` when there is none). Setting
  `paragraphLabels` draws the gutter again; the view asks it each time it draws the names.
- **Where a number goes:** on its paragraph's first line, baseline to baseline, so that a
  number beside a large heading lines up with the heading's text: its top is the paragraph's
  `.vtv-base` less the number's own baseline (measured once per font). A paragraph with
  nothing to see (collapsed: a code fence out of sight) has no number, so that it writes over
  no neighbour's, unless its box is drawn (a border, a background) and its room, margins and
  all, is half as tall again as a number (a rule): the number then sits in the middle of the
  room. A paragraph's name goes where its number goes, the same rules, the same line.
- **Drawn after each layout**, for the paragraphs laid out: every place is read first and
  every number and name written after, so that the page is laid out once and not once a
  label.
- **Not done:** the right gutter, a fixed width and the other column order (the control's
  `Width` and `ColumnOrder`), and a host's own drawing in the gutter (`IGutterAdorner`).

### 4.11 The outline

The WPF control's outline (`VirtualTextView.Outline.cs`; MaxPad's and MarkPad's outline marks and their Collapse All and Expand All; 2026-11-03, TO-DO "Paragraph Folding").

- **A heading** is a paragraph whose style has an `outlineLevel` (1 and up; a table's cell
  never is: `getOutlineLevel`). It heads the paragraphs after it down to the next heading of
  its level or a higher one (a smaller number): lower headings and what they head, tables,
  pictures. It can be collapsed (`isCollapsible`) when the paragraph after it is in its part.
- **Collapsed** (`setCollapsed`, `isCollapsed`, `collapseAll`, `expandAll`; `outlinechange`
  after each change): its part is folded away (`isFolded`): it is not drawn (`_render` skips
  it, a table whole) and its height is 0 (`_refold`, at the start of every layout: a
  paragraph folded is measured as 0, one folded no more is estimated again; every other
  keeps its height). Which paragraphs are folded is worked out again (`_ensureFolds`) when
  the document or the collapsed headings change; a collapsed heading inside a folded part
  stays collapsed, and one no longer in the document is forgotten.
- **A collapsed heading is its paragraph object**, which an edit moves. One an edit replaces
  (`replaceParagraphs`, as the Markdown controller does at every edit) hands its state on to
  the paragraph of the replacement with its level and text nearest where it was, or to the
  one in its place if the replacement is as long and that is a heading (its text was edited:
  `_handOnCollapsed`). A new document (`setParagraphs`) has none collapsed.
- **The caret steps over a folded part:** Left, Right, the word moves (`_acrossParagraphs`),
  Up and Down (`_vertical`), Ctrl+End; the mouse cannot reach it. Collapsing a heading brings
  a caret or selection end in its part back to the end of the heading's text; a caret the
  host puts in a folded part (`setCaret`, `select`: an edit's, a link's) opens the headings
  that fold it (`_revealPosition`), so the caret is never where nothing can be seen.
- **The marks** (`GutterContent.Outline`), drawn with the other labels after each layout:
  beside each heading that can be collapsed, a triangle pointing down while its part shows
  and to the right while it is folded, its side four fifths of the height of the heading's
  small letters (taken as half its font size; 5 px at least, the column's width at most), its
  foot on the heading's first baseline, in the gutter's color. It is an element of its own
  (`.vtv-outline-mark`, the triangle a `clip-path` of its `::after`) that takes the mouse,
  though the gutter does not: a click turns it, starting no selection and leaving the caret
  where it is.
- **The Markdown look** gives the headings their level (`outlineLevel` 1 to 6). The raw view's
  lines have none, and a new document (the raw view's, or the one it gives back) has nothing
  collapsed.
- **A host's fold** (2026-12-06, as the WPF control's `VirtualParagraph.FoldsNext` and `StartsCollapsed`, MaxPad's `68e57a0`, its user's "Callouts, Part 3: Folded"; MarkPad's `a67b47c` the same): a paragraph with `foldsNext` heads that many paragraphs after it, whatever its outline level, and collapses as a heading does (`isCollapsible`, `_ensureFolds`: what it heads folded away), handing its state on as a heading does when an edit replaces it (`_handOnCollapsed`: the one of its text, or the one in its place); `startsCollapsed` collapses it when a document is set (`setParagraphs`), and not when an edit replaces it. It has the gutter's outline mark, as a heading has, and a chevron after its text (`vtv-fold-mark`, after the end-of-paragraph mark, so that the caret at the end of the text is measured where it was; down while open, right while folded), and its list marker takes the mouse (`vtv-fold-icon`); a press on either turns it (`_onMouseDown`), starting no selection and leaving the caret where it is. Its box is `vtv-folding` while it is collapsed, which the host's stylesheet may draw otherwise, and is measured again when that changes. Collapse All and Expand All fold and open it too. The Markdown projection makes a callout written `-` or `+` one: its title heads its other paragraphs. And a list item with something under it (2026-12-06, as MaxPad's `2002e12`, its user's "Lists Folded", answered "8, like Obsidian"; MarkPad's `4c57a38` the same): its first paragraph heads the rest of it, down to its last paragraph by index (the blank lines inside it with it, those after it not: `add`, `itemHeads`), and its mark is `foldMark` 'hover', shown only while it is folded or the pointer is over its line (`vtv-fold-hover`), its marker, the bullet, no fold icon. Host folds have the gutter's outline mark too, as MaxPad's parts do. Not taken from MaxPad: Enter in a folded item's first line making the new item after what is folded (its `NewItemAfterFolded`), and the caret's place given the view as an edit replaces the paragraphs; here an edit there opens nothing, and Enter splits the item as on an open one.
- **Paragraphs a style hides, folded** (2026-12-15, as the WPF control's `FoldHiddenParagraphs`, MaxPad's for its front matter, its user's of 2026-09-23; `foldHiddenParagraphs`, a property and an option of the view, off by default; the Markdown editor turns it on): a paragraph whose style has `hidden` (asked of the provider once for each style ID, without its look: `_styleHides`), but a table's cell, is folded away as a collapsed heading's part is (`_hiddenFolds`, in `_ensureFolds`, whose key is the document's version, the folds' stamp and the styles' version): it takes no room, is not drawn, and the caret keys step over it. A position put in one (`setCaret`, `select`, a key's move: `_skipHidden`) goes on to the start of the next paragraph that shows, or back to the end of the one before where none after does (the control's `SkipFolded`); a caret in one when the styles or the property change goes on so too (`_leaveFolded`), and the view tells of it as of any move. `_revealPosition` opens no heading for such a paragraph. Off, a hidden paragraph keeps a line too thin to be seen, which the caret goes through, as before. The scan costs 0.13 ms an edit in a document of 10,000 paragraphs (measured in Chrome, the pane in sight).
- **The page's to offer** (2026-11-04, the user: "Make the collapsibility of headings optional, so that the host can decide if they offer this option"): the editor's `showOutline` is off by default (MaxPad's and MarkPad's are on), and the default toolbar has no button for it; a page turns it on, offers the toolbar's `'outline'` item by name, or a button of its own (the demo's). Turned off, every collapsed heading is expanded (no fold is left with no mark to open it), and the editor's `collapseAll()` does nothing.

------

## 5. The Markdown DOM: `parser.js` and `inlines.js`

MaxPad's DOM is Markdig's tree, and MarkPad's a parser of its own that reads as Markdig does (`MarkdownParser`); here too it is a parser of its own that keeps the place in the source of every part. It follows CommonMark's algorithm (the one of the reference implementation, commonmark.js), with the extensions MaxPad and MarkPad use: pipe tables, task lists, YAML front matter, `==highlight==`, `++underline++`, `~~strikethrough~~`, `~subscript~` and `^superscript^`.

**A flavor** (2026-12-05, as MaxPad's `f798228` and `69fbe19`, its user's answer (a) of "Markdown Flavor per Document"): a document whose front matter has `markdown: gfm` (any case, bare or quoted) is read as GitHub's, with its extensions alone: pipe tables, task lists and `~~strikethrough~~` (a single `~` is text); `markdown: commonmark` as CommonMark, with none (no table, a task's box text); any other value, or none, as MaxPad's own, `maxmark`, every extension. `flavorOf(source)` reads it, from the front matter as the parser reads it (none after a rule, none not closed), on the first line of it that says a flavor (MaxPad's `Said`: a top-level `markdown:`, a name of letters, digits, `-` and `_`, bare or quoted, a comment after it); the block parser keeps it (`flavor`, also the document's), the table's start asks it, `parseInlines(text, definitions, flavor)` takes only that flavor's delimiters (`EXTRAS`), and the projection draws no task box in CommonMark. The front matter is front matter in every flavor. `withFlavor(yaml, flavor)` and `flavorEdit(source, flavor)` write it (2026-12-05, as MaxPad's `aa59676`, its `MarkdownFlavors.WithFlavor` and its Properties' `FrontMatterSource.Edit`; `src/index.js` exports them with `flavorOf` and `flavorIn`, which reads the flavor a YAML says, MaxPad's `InYaml`): the `markdown:` line changed where it is, or added after the YAML's last line that is not empty, or taken out for MaxPad's own; then written as `frontMatterEdit` writes front matter. **Front matter as source** (2026-12-15, as MaxPad's `FrontMatterSource`, its user's of 2026-09-22): `frontMatterOf(source)` is its YAML, the lines between the fences joined by "\n", with no line ending after the last (null for none); `frontMatterEdit(source, yaml)` the one edit that makes it `yaml` (lines ended by any line ending): the lines between its fences changed; none, or only white space, takes the front matter out, with the blank lines after it; a document with none gets one at its top, a blank line between it and the text unless the text starts with one; null where it is that already. `src/index.js` exports both. As MaxPad: GitHub's flavor is the GFM specification's extensions, not GitHub.com's footnotes, alerts or math, and a value not known is MaxPad's own.

### 5.1 Lines and blocks

The source has "\n" line endings (the controller makes them so). `lines[i]` is `{ start,
end }`. The parser reads the source line by line:

1. Each open container is asked whether the line goes on in it (`continueBlock`): a quote
   needs its `>`, an item its indentation (or a blank line, if it has content), a fenced code
   block takes every line until its closing fence, a paragraph or a table any line but a
   blank one.
2. Then the block starts are tried on the rest of the line, in this order: a table's
   delimiter row (under a one-line paragraph with as many cells), a quote, a callout's first
   line, an ATX heading, a
   code fence, an HTML block, a setext underline, a thematic break, a list item, indented
   code. A container start goes on looking; a leaf start ends the search.

   **Obsidian's picture** (2026-12-06, as MaxPad's `48ad6f7`; MarkPad's `fe83c31` the same): in MaxPad's flavor, `![[file]]` with a picture's extension is an inline `image` (`reObsidianPicture`, `rePictureFile`), its `destination` the file, and `|300` or `|300x200` its `width` and `height`, which the projection gives the picture; any other `![[...]]` (a note embedded, not taken) is text.

   **A comment** (2026-12-06, as MaxPad's `2016c20`, its user's TO-DO "Comments", answered 2026-12-06: "3, both syntaxes"; MarkPad's `13934cb` the same): in MaxPad's flavor, a line that begins with `%%` and does not close it begins a leaf, `comment_block`, which takes every line whole, blank ones too (`acceptsLinesWhole`), to the line with `%%` in it, which it takes and ends with, or to the end of what holds it; it ends a paragraph, as a fence does. In the text, `%%...%%` is an inline `comment` (`contentStart`, `contentEnd`), across lines too, not after a `%` (the text stops at a `%`, `reText`). HTML's comments, in every flavor, are an HTML block of type 2 and an inline `html` that begins with `<!--`.

   **A footnote's note** (2026-12-06, as MaxPad's `d18836f`, its user's TO-DO "Footnotes Shown and Listed", answered 2026-12-06: "2 in a Footnotes pane at the bottom. Tooltip shows on hover."; MarkPad's `5cf2b14` the same): in MaxPad's flavor, at the top level, `[^label]: ` (`reFootnoteDefinition`) begins a container, `footnote` (`label`, normalized as a link's; after a list of the document's too, as Markdig reads it: a list takes every line, so that a line none of its items takes still reaches it, and the note ends the list -- until 2026-12-06 such a note was a paragraph), marked `footnote` on its line (`continuationPrefix` makes it four spaces, as a later line of the note is indented; `isBlankLine` does not take its line for blank); its later lines go on in it indented by four spaces, a blank line between its blocks its own, as a list item's do; the first note of a label is the document's (`doc.footnotes`). `[^label]` in the text is a reference (`footnote_ref`, its `label`) where the document has a note of that label, and text where it has none; the inline parser is given the notes (`parseInlines`' `footnotes`). After the inlines are read, the notes are numbered 1, 2, 3 in the order of their first references in the document, as Markdig numbers them, a note none cites 0, and each reference given its note's `number` (`numberFootnotes`). As a note's number depends on the whole document, a document with a note, or with a `[^` that may make one, is read anew whole at every change (`reparseMarkdown`).

   **A callout** (2026-12-06, as MaxPad's `3ac9bc3`, its user's TO-DO "Callouts", answered 2026-12-06: "1 with option to choose Obsidian or MarDig's version, title always optional"; MarkPad's `5125c87` the same): on the line a quote begins on, a callout's marker (`readCalloutMarker`, `callouts.js`) makes the rest of the line a block of its own, `callout_title`, of one line (`kind` as written, `fold` `+`, `-` or none, `markerStart`, `kindStart`, `kindEnd`, and its title from `contentStart` to `contentEnd`, the white space at its end left out, whose inlines it has), and the quote's `callout` says `{ kind, fold, title }`; the next line begins the callout's text. In MaxPad's flavor Obsidian's form (`[!kind]`, a fold mark or none, a title or none), in any quote; in GitHub's, GitHub's five kinds alone on the line, folded never, in a quote of the document's own; in CommonMark's, none. A line that begins with `[` is no longer passed over by the quick look for a block start (`reMaybeSpecial`). The kinds, their other names, their colors (Obsidian's) and their icons (small drawings of MaxPad's glyphs, which are Windows' own icon font's) are `CALLOUT_KINDS`; a kind not known is a note (`calloutLook`).
3. A line no block starts on is a lazy continuation of an open paragraph, or a line of the
   block that takes it, or a new paragraph.

What each container puts at the start of a line is recorded in `lineMarks[i]`: `{ kind:
'quote' | 'item' | 'indent', start, end, block }`, absolute offsets. The projection hides it
and the commands read it (what a new line in the same containers starts with).

A block is `{ type, parent, children, firstLine, lastLine, lines }`, `lines` being `{ line,
contentStart }` for each line of a leaf (where its own text starts on that line). Types and
what they keep:

| Type | Kept |
| --- | --- |
| `heading` | `level`; ATX: `markerStart`, `markerEnd`, `contentStart`, `contentEnd` (no closing #s); setext: `setext`, `underlineLine` |
| `code_block` | `fenced`; fenced: `fenceChar`, `fenceLength`, `fenceOffset`, `info`, `openLine`, `closeLine`, `fenceLines` |
| `list`, `item` | `ordered`, `bulletChar`, `delimiter`, `start`; an item: `markerStart`, `markerEnd`, `markerOffset`, `padding`, `contentStart` |
| `table` | `rows` (each `{ line, cells, header?, delimiter? }`; a cell `{ left, right, start, end }`), `columns`, `alignments` |
| `html_block` | `htmlType` (CommonMark's seven) |
| `front_matter` | `fenceLines` (the two `---` lines) |
| `definitions` | the lines of link reference definitions (a paragraph that was only those) |

Link reference definitions are taken out of the start of a paragraph when it is finalized
(and before a setext underline makes a heading of it); `definitions` maps a normalized label
to `{ destination, title }`.

A leaf's text is parsed for inlines once the whole document is read (the definitions are
known then): a paragraph's lines joined by "\n", each without its leading white space; a
heading's text; each table cell's.

**Where this differs from CommonMark** (and why): a tab that a container's indentation takes
part of is taken whole (the columns it leaves over are lost; it never changes what is
syntax); a pipe inside a code span in a table cell does not end the cell, which GFM's tables
would split there unless the pipe is escaped (a code span is kept whole).

### 5.2 Inlines

`parseInlines(text, definitions)` is CommonMark's algorithm: a linked list of nodes, a stack
of delimiter runs for emphasis (the rule of three for `*` and `_`), a stack of brackets for
links and images. The extras: `~~` makes strikethrough and one `~` subscript, `^`
superscript, `==` highlight and `++` underline (one `=` or `+` is text; `==` was underline until 2026-12-05, as MaxPad's until its user's answer (b) of 2026-12-03, "as the others": Markdig's "marked" and "inserted", Obsidian's and Typora's reading). As commonmark.js, it keeps an openers' bottom
for each kind of closer (`bottomKind`: `*` and `_` by whether the closer can open and its
length modulo 3, `~` and `^` by their character, `==` and `++` while they have two left): where a closer
found no opener, the next of its kind does not search below that again, so that a paragraph
of openers and closers that never meet parses in a time that grows with its length, not its
square (`**a* _b__ ~c~~ ` 32,000 times, 480 KB: 70 ms, where it took 4.4 s; the same trees,
20,000 random strings of delimiters compared). Every node is `[start, end)` of the text, its
syntax included:

| Node | Its parts |
| --- | --- |
| `text`, `html` | (entities are text, shown as written, as in MaxPad and MarkPad) |
| `code` | `contentStart`, `contentEnd` (the backticks outside them, and the span's padding: CommonMark takes one space, or line ending, off each end of a content that has one at both and is not all spaces, `` `` `a` `` ``; so the view hides the padding with the backticks and shows it with them at the caret, and code taken off the span takes it too. It was shown as code: 2026-12-02, section 4 of `documents/claude-code-review-2026-12-01.md`) |
| `escape` | the backslash and the character |
| `autolink` | `contentStart`, `contentEnd`, `destination`; `bare` for an address written out, whose content is all of it |
| `softbreak` | the line ending |
| `hardbreak` | the backslash or the spaces, and the line ending |
| `em`, `strong`, `highlight`, `underline`, `strike`, `sub`, `sup` | `delimiter` (its length), `children` |
| `link`, `image` | `textStart`, `textEnd`, `destination`, `title`, `children` |
| `wikilink` | `destination` (its address, as written), `contentStart`, `contentEnd` (where the address is), `textStart`, `textEnd` (its text after `\|`, where it gives one) |

**An address written out** (2026-12-15, the user's answer (a) to "Two Readings Where the Parser Differs From Markdig": "A: (a)") is an `autolink`, `bare`, as Markdig's autolinks extension reads it, which MaxPad's parser uses in its own flavor and GitHub's, and MarkPad's ports (`MatchBareAutolink`); not in CommonMark's flavor, which takes no extension (`parseBareAutolink`). It starts with `http://`, `https://`, `ftp://`, `mailto:`, `tel:` or `www.` (its first letter small, the rest in any case: `barePrefix`), after white space, the start of the text or one of `*_~(`; not inside a bracket that may yet be a link's, nor after an HTML `<a` that no `</a` closes (`bareContext`). It ends (`bareEnd`, Markdig's `TryParseUrl` for an autolink) before white space, a control character or a `<`, a character reference, a `)` that closes no `(` in it, or one of `?!.,:*_~` with nothing of it after; a `(` left open makes none. A character of the emphasis open round it, at its end, is not of it (`**http://x.y**.`). What follows the scheme (after the `@` of `mailto:`) is a domain, but a telephone number's (`validDomain`, Markdig's `IsValidDomain`): segments of letters, digits, `-` and `_` between periods, two at least, none empty, no `_` in the last two, up to a `/`, `?`, `#` or `:`. `www.` goes to `http://`. A run of text stops where one may start (`bareStart`, after white space or a `(`: the text before `*`, `_` and `~` ends at them anyway). An e-mail address alone is text, as Markdig reads it. The view shows it as it is written, the whole of it the link's text, as MaxPad's `InlineWalker`; a format put on part of it goes round all of it (`formatting.js` keeps an address whole), and Ctrl+K in it makes a link of its text.

**Obsidian's link** (2026-12-06, as MaxPad's `13c3af3`, its user's TO-DO "Obsidian's Links and Pictures, Part 1: Links Read and Followed"; MarkPad's `e17a955` the same): in MaxPad's flavor, `[[` begins one (`parseWikiLink`, MaxPad's `WikiLinkInlineParser`), before a link's bracket is taken: up to the first `]]` on its line, with no `[[` before it; its text after the first `|` (`\|` in a table's cell, as Obsidian writes it there), none where that is only white space; its address no `[` or `]`, and naming a note, a heading or a block (`wikiAddress` and `goesSomewhere` in `wikiLinks.js`, MaxPad's `WikiAddress`: split at each `#`, the note the first part, the headings the others, and the first that begins with `^` the block, each without the white space round it). Anything else is text, as it was. A code span that begins before it takes it in; a backtick inside it is part of its address or its text.

A link's or a picture's `destination` and `title`, and a definition's, are what CommonMark
reads of them (`unescape`, commonmark.js's `unescapeString`): the backslash escapes taken
away, and the character references made their characters, so that `&amp;` in an address is
`&` in the address a click opens. The references read are the numeric ones (`&#38;`,
`&#x26;`; a number that is no character gives U+FFFD) and six named ones: `&amp;`, `&lt;`,
`&gt;`, `&quot;`, `&apos;` and `&nbsp;`. HTML has over two thousand names and the parser
has no table of them, so any other name stays as it is written: a known difference from
CommonMark (2026-12-02, finding 10 of `documents/claude-code-review-2026-12-01.md`). An
escaped ampersand starts no reference, and an autolink's address is as it is written. A
link or a picture written by a command (`writtenDestination`, `writtenLink` in `blocks.js`)
has `&amp;` for each ampersand that would be read as the start of a reference, so that the
address and the title given are the ones read back.

The parser keeps, for each character of the text it read, its offset in the source, and
turns every node's places into source offsets (`absolute`), so that from then on everything
speaks in offsets of the source.

------

## 6. The projection: `projection.js`

`project(doc)` makes the paragraphs the view shows. Its rules are MaxPad's (`Documents/maxpad-projection.md`) and MarkPad's, a port of them (`MarkPad.Projection*`):

### 6.1 The rule

**A paragraph's text is the source of the lines of its block, with the syntax in it as
hidden runs.** A line ending inside a paragraph is one character of the view (a space for a
soft break, U+2028 for a hard one), so a view paragraph is exactly as long as its stretch of
the source, and a position in it is `start + index` in the source. A picture is drawn after
the run of its `!`, never as a character of its own, which keeps the map one to one. Its
`alt` (and what the box of a picture that cannot be loaded says) is the plain text of its
description, as CommonMark reads it (`plainText`): no syntax, an escape's character, a code
span's content, the text of a link or a picture in it, a line break a space.

Every character of the block's lines that no inline covers is syntax: hashes, delimiters, a
link's brackets and address, a quote's `> `, an item's marker, indentation, a setext
underline. Each stretch of syntax has an **owner**:

| Owner | Shown when the caret is |
| --- | --- |
| an inline node (emphasis, a link, a code span...) | in it, or at either end of it |
| `{ kind: 'line', line }` | on that line |
| `{ kind: 'fence', block }` | on either fence of the block |
| `{ kind: 'rule', line }` | on the rule's line (shown at the body's size) |

What a line after a paragraph's first starts with (its containers' marks, and the white
space after them, which is no part of the paragraph's text) stays that line's syntax
whatever inline goes over it (`Builder.keep`): a code span or an HTML tag may run over a
line ending, and its stretch of the source has the next line's `> ` or indentation in it,
which was shown as the span's own text (`a > b`; found 2026-12-02 with the code span's
padding). A line ending inside a code span is shown as a space, as CommonMark reads it.

### 6.2 What each block becomes

| Block | Paragraphs |
| --- | --- |
| paragraph, heading | one; the first paragraph of an item has its `listMarker` (the number, or a bullet by depth); a task's box is its text, drawn as a check box |
| thematic break | one, all hidden; its style draws the rule |
| a block of comment, an HTML comment block | one per line, of kind `comment` and style `comment` (as MaxPad's), its text shown as written, the delimiter it opens with on its first line and the one it closes with on its last syntax of their lines (a line of `%%` alone all syntax, shown with the caret on it). An inline comment's delimiters, `%%` or `<!--` and `-->`, are syntax, its text of the format `comment` (`F_COMMENT`), drawn quieter and in italics (`mde-content-comment`, `mde-content-comment-block`). Enter in a block of comment is a new line of it (`newLine`). A copy that reads right leaves both out (`readable.js`) |
| a footnote's note | its paragraphs of style `footnote` (as a list item's text), the first after its note's `number` as its `listMarker` (none for a note none cites), the `[^label]: ` and the indent of later lines syntax of their lines (MaxPad's `ProjectFootnote`). A reference (`footnote_ref`) is all syntax, and its last character, the `]`, carries its `note` (`{ label, number, text }`, `text` the note's paragraphs' plain text, `noteText`), which the view draws after it as the number, raised (`vtv-note`, a `sup`), its `title` the note's text; Ctrl+click on it raises `hyperlinkclick` with a link to `#fn:` and the label, which the editor follows to the note's text (`noteOffset`) |
| callout's title (`callout_title`) | one, of kind `paragraph` and style `callout`: its title's inlines shown, the marker `[!tip]` and the spaces after it syntax of the line, shown with the caret on it as a quote's `> ` is; with no title the kind's name shown, a capital and then small letters (`[!NOTE]` is "Note", each letter the source's own, by `display`); its `listMarker` an em space, the room the stylesheet draws the kind's icon in, kept with the caret on the line (`viewRunsOf` drops a marker for an item's line only); written `-` or `+`, it heads the callout's other paragraphs (`foldsNext`, counted by `add`, those of a callout in it too) and, written `-`, starts collapsed (`startsCollapsed`), which the controller hands the view (MaxPad's `68e57a0`); the paragraph's `key` says both |
| fenced code | one per line: the fences (`fence`, `fence-close`) all hidden, the code shown |
| indented code | one per line, the indentation hidden |
| HTML, definitions | one per line, as written; an HTML block of one `img` element on one line, a picture paragraph (below) |
| front matter | as fenced code |
| table | one per cell, row by row, with a shared table object; pipes and the delimiter row are in no paragraph; an empty cell sits after one space of its padding; a cell the row lacks is empty, at the row's end |

**Blank lines:** the first blank line after a block only separates it from what follows and
is in no paragraph; each further one is an empty paragraph (kind `blank`). Blank lines before
the first block are all paragraphs, and so is the one line of an empty document. Inside a
quote the same, the empty paragraph being the quote's (in its style, its `>` concealed). An
item with nothing on its line is a paragraph of its own. Text no block has is a paragraph
of kind `other`.

**An empty paragraph inside a list** is the list's, drawn at its items' text, when it is between two blocks of one item, or between two items with white space on its line that reaches the text of the outermost item it is in. An empty line between two items that does not reach it is a plain empty paragraph (style `blank`), as the one after a list is: text typed on it ends every list (`listAround`). It is MaxPad's rule and MarkPad's (their `ProjectBlankLinesIn`, from MaxPad's "BUG: List Persists" of 2026-10-28; `MarkPad.Projection.pas`, and the test of it in `Tests.EditingEnter.pas`). Until 2026-12-02 such a line was the list's here: Enter on an empty item in the middle of a list left an empty paragraph drawn further in, which went to the margin when something was typed in it (the user's task "List Indentation While Editing": "There still is a problem when the paragraph after 2 is plain").

**An `img` element alone is a picture** (2026-12-05, as MaxPad's `d43e789`, its user's "A Picture's Own Size", answered (b): `<img src="chart.png" alt="Chart" width="320">`): `htmlImage` (`htmlImage.js`, MaxPad's `HtmlImage.Parse`) reads one `img` with a `src` and nothing else but white space, its attributes in any case, quoted or not, their character references read; `width` and `height` in pixels (`320`, `320px`), a percentage none. Inline HTML that is one is projected as a Markdown picture is, all syntax with the picture after its `<`; an HTML block of one on one line is a picture paragraph (kind `paragraph`, style `image`), its line all syntax, shown with the caret on it. The picture is drawn at its width, its height in proportion; at its height, its width in proportion; at both, kept in proportion where the text's width makes it narrower (the view's `_imageElement`: `width`, `height` and `aspect-ratio`); never wider than the text. Any other HTML is shown as written.

**An Obsidian link** (2026-12-06, MaxPad's `ProjectWikiLink`, its `13c3af3`): a link (`wikiLink`, `wikiLinks.js`) that shows the text it gives, else its note's name and each heading after it, as Obsidian shows them (`Notes > Plan`; `Plan` of `[[#Plan]]`; `Notes > ^summary` of a block); its brackets, its `#`s and what it does not show are syntax, shown while the caret is in it. The ` > ` is the view's own, with no source: the run of the `#` has it as its `before` (section 4.1), drawn before it, and `plainText` (a picture's description), `shownLine` (a heading's name) and a copy (section 8) read it. The link's `target` is the address a Markdown link to the same place would have (the user's answer (a) of 2026-12-06 to the question of its TO-DO): the note's file, its name with `.md` after it unless it ends as a Markdown file's (`.md`, `.markdown`, `.txt`, `.text`), percent-encoded as an address is, and the heading's GitHub slug (`headingSlug`) or `^` and the block after a `#`: `[[My Notes#The Plan!]]` is `My%20Notes.md#the-plan`, `[[#Plan]]` `#plan`, `[[Notes#^summary]]` `Notes.md#^summary`. Its `wiki` is Obsidian's names, `{ note, heading, block }` (the heading gone to: the last), and its `headings` every heading the address gives. `src/index.js` exports `wikiAddress`, `wikiLink`, `wikiParagraph`, `textStartOf` and `headingSlug`, for a page that goes to a note's heading itself (WebMark, section 11.1).

**Keeping a line:** a paragraph whose text is all syntax (an empty item, an empty heading, an
empty quote line, a blank line) has its syntax **concealed**, not hidden: drawn in no ink, at
full size, so that the line keeps its height. Not a paragraph of a picture alone, whose picture is its line: its syntax is hidden, as a picture's in a line of text is, so that a long address (a `data:` one, of a few hundred characters) does not make the paragraph as tall as the address would be, wrapped (2026-12-06, found with WebMark's tour; the caret in it shows the syntax, to edit, as before).

**Spaces typed at the end of a table cell** are padding to Markdown; the projection made with the caret after them shows them, so that a space typed there can be seen (MaxPad's and MarkPad's `ShownPadding`).

### 6.3 Style IDs

A paragraph's style ID is its kind and where it sits: `kind[.q<quotes>][.l<lists>][.c<callout>[^][_]]`, as MaxPad's `StyleIds` and MarkPad's `TStyleIds` (`p`, `h2`, `bullet.l2`, `p.q1`, `code`, `code-fence`, `code-fence-close`, `code-indented`, `hr`, `html`, `definition`, `table-header`, `table-cell`, `image`, `blank`, `check`, `list`, `front-matter`, `front-matter-fence`, `other`, `callout`). A paragraph in a callout carries its kind's name (the innermost callout's, `calloutLook`), and `^` on the first paragraph of the callout and `_` on its last, which begin and end its box (`callout.q1.ctip^`, `p.q1.ctip`, `p.q1.ctip_`; MaxPad's `StyleIds.CalloutPlace`): `add` gives them, from the quote's lines. A paragraph of an item takes the item's kind (`bullet`, `list`, `check`). An item with nothing on its line has the style of the items beside it, its list counted once (`placeOf`). Until 2026-12-02 its own list was counted twice: an empty item was `list.l2` in a list of `list.l1`, drawn a level further in, and a bullet with the next level's mark, until something was typed in it, with the caret on it or not (the user's task "List Indentation While Editing").

A run's character style ID is the names of its formats joined by `+`: `code`, `highlight`, `underline`,
`strike`, `sub`, `sup`, `html`, `task`, `task-done`, and `syntax`, `rule-syntax` or
`concealed` for shown or concealed syntax. Bold and italic are the run's own flags.

### 6.4 The objects

- `ProjectedParagraph`: `start`, `end`, `kind`, `styleId`, `block`, `firstLine`, `lastLine`,
  `contentStart` (where the text of the first line starts, after what its block puts in front
  of it), `listMarker`, `itemLine` (the item whose marker is on its first line), `emptyItem`,
  `task`, `cell`, `keepsLine`, `prefixes` (the stretches, from the paragraph's start, that its
  containers put at the start of its lines: a quote's marker, a list item's indentation; or
  null), `leads` (what each line after the first starts with up to its text, or null), and
  `runs`: `{ text, start, owner, format, link, image }`.
  Its `key` says what it looks like, to tell a changed paragraph from an unchanged one.
- `Projection`: `paragraphs`, `toSource({ paragraph, index })`, `toView(offset)` and
  `paragraphAt(offset)`. A place in the source that no paragraph has (a separating blank line,
  a table's pipe) goes to the start of the next paragraph.
- **A cell its row does not have** (`cell.missing`: the row is written with fewer cells than
  the table has columns, `| c` under a header of two) is an empty paragraph at the row's
  end. Where no pipe closes the row, that place is the end of the text of the row's last
  cell too, and `toView` takes it for that: what is typed at the end of the row's text
  stays in its cell, and the caret with it (it went to the cell the row lacks, while the
  text went to the one before it). Where a pipe closes the row, the place is the first cell
  the row lacks. Only the view's caret says that the caret is in such a cell: the
  controller's `_missingCell` asks it, and gives the cell to `commands.insertText`, which
  makes it (`typeInMissingCell`: the row's last cell closed, an empty cell for each one
  lacking before this one, then the text and its pipe: `| c` gives `| c | x |`). Backspace
  and a format do nothing in it, as in any empty cell (2026-12-02, section 4 of
  `documents/claude-code-review-2026-12-01.md`).
- `viewRunsOf(paragraph, caret, doc)` makes the view's runs: syntax hidden, concealed, or
  shown in the `syntax` style when its owner is revealed at the caret; neighbouring runs that
  look the same made one. With the caret on an item's first line, the drawn marker is taken
  away and the item's own marker text hangs where it was (`markerTextLength`).
- **In a list item, what the containers put at the start of a line hangs too** (2026-12-12, the user: "The line on which the cursors is, is indented too much", of a line after Shift+Enter in a numbered item). With the caret on a line that goes on, after a line break or in the item's next paragraph, the line's indentation shows as its syntax, and it pushed the text right by its width, while the item's own line hangs its marker and keeps its text where it is. `viewRunsOf` cuts the shown runs where the paragraph's `prefixes` begin and end, and gives the piece at the start of a line of the view `hang` (section 4.1), so that the text stays where it is: the item's indentation, and a quote's marker with it where the quote is in the item or the item in the quote, as the item's own line hangs its `- > ` or `> - ` (`- > one\` then `  > two`; `> - one\` then `>   two`). Not what the line has beyond its containers (an indented block of code's own four spaces, which show as at the top level), not a quote's marker in no item (whose first line shows its `> ` in the text too), not in a cell. MaxMark and MarkPad have no rule of their own for this: the hanging follows MaxMark's for the marker (MaxPad's user, 2026-10-04: the marker shown was "indented more than the actual indentation of the list"). - **After a line ending that is no line break, a list item's white space stays hidden** (2026-12-12, the user's answer (b) to "Indentation Shown After a Line Ending in a List Item": "Do (b)"). A soft break is a space in the view, and the line after it has no line start to hang at: shown with the caret on that line, its indentation opened a gap in the middle of the shown line ("second paragraph    soft line"). `gapsOf(paragraph, doc)` gives those stretches: in a list item, what a line after the first starts with up to its text (the paragraph's `leads`), where the character before it is no line break and it is only white space; a line ending inside a code span that runs over it is one too. `viewRunsOf` keeps them hidden whatever the caret, and a line that starts with a quote's marker shows it as before (`- > a` then `  > b` shows `a   > b` at the caret). The caret never rests inside one (`_outOfGaps`, section 8).

------

## 7. Editing the source

### 7.1 `state.js`

`MarkdownState` is a source read (`doc`) and projected (`projection`), never changed: a
command makes a new source, and a new state is read from it. What the commands ask of it:
`lineAt`, `lineStart`, `lineEnd`, `marks`, `marksEnd`, `leafOn`, `isBlankLine`,
`continuationPrefix(line)` (what a new line in the same containers starts with: a quote's
marker as written, an item marker's room as spaces), `blankPrefix(line)` (what a blank line
in them is written with: the quotes' markers, trimmed), `isBlankLineOf(line, prefix)`,
`paragraphAt`, `replaced(start, end, text)`.

`MarkdownState.edited(old, source, change)` is the state of a source that is the old one
changed (`change`: `{ start, removed, inserted }`, where and how many characters), read again
only where the change can have made a difference (section 7.6), or whole when that cannot be
told. (`MarkdownState.incremental = false` reads every source whole.)

### 7.2 Commands (`commands.js`)

Each command is a pure function `(state, selection, ...)` where `selection` is `{ anchor, caret }` in source offsets, giving `{ source, caret, anchor }` or null (nothing to do there). The rules are MaxPad's (`maxpad-editing.md`, section 2) and MarkPad's (`MarkPad.Editing.Controller.pas`); `¦` is the caret:

| Command | Where | Does |
| --- | --- | --- |
| typing | anywhere | inserts, over the selection; in a cell a line ending is made a space and every pipe is text: escaped unless it is already (after an odd number of backslashes, the source's in front of it counted), two pipes together each; and the cell's pipes stay what they were (below) |
| any edit | a table cell | typing, pasting, Backspace, Delete, a selection deleted or cut (`cellEdit`): only the first pipe after the edit, past the backslashes that follow it, can change, and it stays what it was. The cell's own pipe that backslashes left or typed in front of it would escape gets a space before it, padding (`x\\` Backspaced is `x\ `, which shows `x\`); a pipe of the text that would be left bare gets back a backslash at the end of what was typed, the caret before it; a delete that would leave one bare does nothing (a cell has no bare pipe in its text) |
| typing, pasting | a cell its row does not have (the view's caret in it: section 6.4) | the cell is made, with the pipes the row lacks: `| c` under two columns, `x` typed in the second, is `| c | x |` (it was `| cx`, the text put at the row's end, in the cell before) |
| typing, pasting, Backspace, Delete, Cut, Enter over | a selection with an end in a table cell and the other end out of that cell | nothing (`spansCells`, MaxPad's and MarkPad's `SpansCells`: "a selection over more than one cell is not typed over, cut or deleted"): what it takes would have the table's own pipes in it, the delimiter row's too, and what is left would be no table. Cut still puts the selection's Markdown on the clipboard. A selection from before a table to after it takes the table whole, as any text. The formats go on each cell's text, as before (2026-12-02, finding 3 of `documents/claude-code-review-2026-12-01.md`) |
| typing | an empty paragraph | the text is a block of its own: the blank line after it is kept |
| Enter | the end of a paragraph or heading: nothing after the caret but syntax or white space, a closing delimiter too (`onlySyntax`: MaxPad's and MarkPad's `OnlySyntaxAfter`; a click at the end of `Some **bold**` puts the caret at `**bold¦**`, which made `Some **bold`, a blank line, `**` until 2026-12-15) | one more empty paragraph after it, the caret in it (`abc¦` gives `abc`, blank, `¦`) |
| Enter | the middle | splits it (`ab¦cd`: `ab`, blank, `¦cd`), in the same containers |
| Enter, Shift+Enter | a line ending inside a paragraph of several lines: the caret at the end of a line, or at the start of the next | the break takes the line ending's place (`breakRange`), with what the next line starts with (a quote's marker, an indentation) and the spaces round the caret: `first line¦`, `second line` gives `first line`, blank, `¦second line`, two paragraphs; a list item gives `- a`, `- ¦b`. Left in, the line ending made a blank line more, an empty paragraph (2026-12-02, finding 6 of `documents/claude-code-review-2026-12-01.md`). For Enter a hard break there goes too, with its backslash or its spaces. Shift+Enter makes a line ending that is no hard break one (`breakAt` asks the inlines): beside it, its backslash ended a line with nothing after it and was text; at a hard break it puts another beside it, as before |
| Enter | the start of a paragraph or a heading's text: nothing but syntax before the caret, an opening delimiter too (MaxPad's and MarkPad's `OnlySyntaxBefore`) | an empty paragraph before it |
| Enter | a list item | a new item after the caret (a number one more, a task unchecked); with nothing but syntax or white space after the caret, after the item's text |
| Enter | in front of an item's text, or before its marker (where Home puts the caret) | a new empty item before it, with what the line starts with and the same marker, a task's box unchecked; the caret stays with the text, and a checked task keeps its check (MaxPad's and MarkPad's `EnterInListItem`). Until 2026-12-15 the new item took the caret's place: `¦- item` made `- - item`, an item in an item, and `- [x] ¦done` gave the check to the empty item |
| Enter | the first line of a list item folded in the view (`foldedEnd`, which the controller gives: where what is folded under it ends) | the new item after what is folded, where it is seen just under the item, with the text after the caret; the item keeps the rest of its line and what is under it, still folded. An item folded under an empty first line is no empty item: the next one comes after what is folded. The result says which item to keep folded (`fold`), and the controller folds it again after the edit, and after Undo and Redo, whose step keeps it: the view keeps a fold across a replacement only where the item's text is as it was (MaxPad's and MarkPad's `NewItemAfterFolded`, its user's "Lists Folded"; until 2026-12-15 the new item took over what was folded) |
| Enter | an empty item | out of the list (`exitItem`, MaxPad's and MarkPad's `ExitListItem`): in a list of more items, the item and the line ending before it go, and an empty paragraph after what is left of the list takes its place, one more than the blank lines there (`- a`, `- ¦`, a blank line and `after` is `- a`, a blank line, `¦`, `after`; until 2026-12-15 the item's line was made an empty paragraph, which left two there); the only item, an empty paragraph where it was |
| Enter | a quote, at its end / in the middle | `> a`, `>`, `>¦` / `> a`, `>`, `> ¦b` |
| Enter | an empty paragraph of a quote | out of the quote (`exitQuote`, MaxPad's and MarkPad's `ExitQuote`): the line goes, and at the quote's end the blank lines of the quote before it too, the lines the first Enter made (`> a`, `>`, `>¦` is `> a`, a blank line, `¦`; until 2026-12-15 the `>` line was kept), an empty paragraph after what is left, in the containers round the quote; in the middle of a quote, the quote is split there |
| Enter | an empty paragraph | one more |
| Enter | code, HTML | a new line, indented as this one |
| Enter | the end of an opening fence nothing closes, or one that typing has just made, with nothing else changed since (`fenceTyped`, which the controller gives: a fence typed above a block of code, which that block's opening fence closes) | the block made: a line for the code and the closing fence, as long as the opening one, without its language (MaxPad's and MarkPad's `_fenceTypedAt`, its user's of 2026-09-27: "The closing fence is not being inserted") |
| Enter | the opening fence of a block, elsewhere | the line broken at the caret, as in any code, the next line in the same containers (MaxPad's `NewLine`; until 2026-12-15 a line after the fence, wherever the caret was in it) |
| Enter | the end of a closing fence | a new paragraph after the block |
| Enter | a table cell | a row of empty cells under the caret's row (under the delimiter row, from the header), the caret in its first cell (`addTableRow`) |
| Enter | the last cell of the last row (of the header, in a table that has nothing else), anywhere in it | out of the table: an empty paragraph after its last line, the row kept; in a quote or an item, a blank line of it and a new line of it, as MaxPad writes them (`> \| c \| d¦ \|` gives `>`, `> ¦`) (`enterInCell`: MaxPad's and MarkPad's `EnterInCell`, its user's of 2026-09-22) |
| Enter | a blank last row of the body (nothing on its line but what is in front of the table, pipes and white space) | the row goes, and an empty paragraph after the table takes its place: out of the table, as Enter on an empty item leaves a list. Until 2026-12-15 Enter always added a row, and never left a table |
| Shift+Enter | a paragraph | a hard break: a backslash and a line ending, the next line in the same containers |
| Shift+Enter | the end of a paragraph's text (nothing after the caret but syntax or white space: `waitingBreak`) | the break waits for what is typed next (section 8), as MaxPad's and MarkPad's |
| Shift+Enter | code, HTML | as Enter; on a fence, the line broken at the caret, as on a line of code (MaxPad's `SoftBreak`, its `NewLine`; until 2026-12-15 it made the block at the end of a fence nothing closes, as Enter does); a heading, a rule, a cell, an empty paragraph: nothing |
| Backspace | text, or syntax shown at the caret | the character before (Ctrl: the word) |
| Backspace, Delete | a line ending inside a paragraph of several lines: Backspace at the start of a line after the first, Delete at the end of a line before the last | the line ending goes whole (`breakRange`), with what the next line starts with (a quote's marker, an item's indentation) and, a hard break being one, its backslash or its spaces, as MaxPad's and MarkPad's ("the break goes with its backslash (or its two spaces)"): `> a` over `> ¦b` is `> a¦b` in one press. (Backspace took the character before the caret in the source, which there is the last of what the line starts with, hidden: `>¦b`, nothing seen to happen, and three presses to join the lines; Delete took a hard break's backslash first. Found 2026-12-02, with the quote's marker) |
| Backspace | the start of an item's text | its marker (and a task's box) comes off; after another item, or first in a list in an item, after that item's text, a blank line goes before it, so that it is a paragraph of its own; the first item of a list in no item loses its marker and nothing else, and right under a paragraph is more of it (`text`, `- ¦item` is `text`, `¦item`: one paragraph), as MaxPad's and MarkPad's `TryRemoveListMarker` (the user's answer (a) of 2026-12-15, asked whether to keep the blank line this editor put there until that day: "A2: (a)") |
| Backspace | an empty item that starts on the line of the item it is in (`- - ¦`) | only its own marker goes, to the end of the line, and the outer item is left, empty (`removeNestedEmptyItem`, MaxPad's and MarkPad's `TryRemoveEmptyItem`; until 2026-12-15 both markers went, `  ¦`) |
| Backspace | the start of a quote's paragraph | one level of quote comes off its lines; where that would make it more of the paragraph on the line before it (`a`, `> b` was `a`, `b`: one paragraph), a blank line goes before it, of the quote that is left, as before an item whose marker comes off (`unquote` reads the result to see; 2026-12-02, section 4 of `documents/claude-code-review-2026-12-01.md`) |
| Backspace | the start of the text of a paragraph or a heading with spaces before it, its indentation (at the start of its line, or after a quote's marker and the space that goes with it; not in a list item, whose white space is the item's) | one of the spaces goes, and with Ctrl all of them; only then does the paragraph join the one before (`indentationBefore`, MaxPad's and MarkPad's `IndentationBefore`, its user's of 2026-10-07; until 2026-12-15 the paragraph joined at once, spaces and all, and in a quote lost its `>`) |
| Backspace | an empty heading | its hashes go, one empty paragraph left |
| Backspace | the start of a paragraph, or of its text with nothing but syntax before the caret on its first line (`**¦two**`: MaxPad's and MarkPad's `OnlySyntaxBefore`; it took a `*` until 2026-12-15) | it joins the one before (what its block puts in front of it going); an empty paragraph before it goes; what cannot be one with it (`canJoin`: a rule, code, a table, a fence, a paragraph of another quote depth) is not joined into, the caret going to its end, as MaxPad's and MarkPad's (until 2026-12-15 a rule before it went, and a paragraph of another quote depth was joined: `> a`, a blank line, `¦b` was `> ab`). At the start of an item's or a quote's text, as at that start (below) |
| Backspace | an empty paragraph | it goes; the caret to the end of the one before that is seen, not into a part folded away there, which it would open (`isFolded`, the view's, which the controller gives: MaxPad's and MarkPad's `SeenBefore`) |
| Backspace | the start of a line of code, HTML or front matter, a fence, a rule | an empty paragraph before it goes; a line of the same block before it takes this one's text, what the containers put in front of it going (`canJoin`, MaxPad's and MarkPad's `CanJoin`: lines of one block, or paragraphs and headings; never a cell, an empty paragraph or a fence); otherwise the caret goes to the end of the paragraph before, and nothing changes (`backspaceAtLineStart`, MaxPad's `BackspaceAtStart`). Until 2026-12-15 a line of HTML or front matter joined nothing, and at the start of a closing fence or of the first line of code Backspace did nothing |
| Delete | the end of a line of code, HTML or front matter | the next line of the same block joins it, what its containers put in front of it going, the code's own indentation kept (`canJoin`); before a fence, or after one, nothing (until 2026-12-15 nothing anywhere) |
| Backspace, Delete | the last character of a one-line paragraph | the line left blank, and the line ending after it taken when a blank line and more follow (one empty paragraph left, not two) |
| Delete | text | the character after (Ctrl: the word); a word taken across a line ending inside a paragraph takes the next line's prefix with it |
| Delete | the end of a paragraph, or nothing but syntax between the caret and the end of its text (`**two¦**`: MaxPad's and MarkPad's `OnlySyntaxAfter`; it took a `*` until 2026-12-15) | the next joins it, the caret staying where it was; an empty paragraph after it goes. Text on the next line of the same paragraph is text after the caret, as in MaxPad: `**two¦**`, `three` takes a `*`. Not a paragraph of another quote depth (`canJoin`): nothing there |
| Delete | an empty paragraph | its line goes, and what follows comes up to the caret as it is: a heading with its hashes, an item with its marker, code, a table, the caret at the start of its text (`deleteBlank`: MaxPad's and MarkPad's `DeleteAtEnd` on a blank paragraph, their `BlankLineRange`). The empty last line of the text goes too, and the caret goes up to the end of the paragraph before it, as MaxPad's and MarkPad's. (It took everything up to the next paragraph's text, its `# ` or `- ` too, and did nothing before code or a table: 2026-12-02, finding 9 of `documents/claude-code-review-2026-12-01.md`) |
| Enter, Backspace, Delete | a heading that writes syntax after its text: an ATX heading's closing `#`s, a setext heading's underline | the end of its text is the end of the paragraph for them (`textEnd`), and what follows the text stays with the heading. Delete at the end of the text, or in what follows it, joins the next paragraph into the text, and Backspace at the start of that paragraph does the same (`joinParagraphs`): `Title`, `===`, blank, `¦body` gives `Title¦body` over `===`, and `# Title #` gives `# Title¦b #` (a setext heading takes all the lines of what joins it, an ATX heading the first). Enter at the end of the text or after it makes the paragraph after the heading; in the text, the rest of the text is that paragraph (`Ti¦tle` over `===` gives `Ti`, `===`, blank, `¦tle`). A heading joined into the paragraph before it, or made a paragraph, loses its closing `#`s or its underline with its hashes. (Before 2026-12-02 these took the paragraph's end, which is after the closing syntax: `Title===`, `# Title #b`; finding 5 of `documents/claude-code-review-2026-12-01.md`) |
| Tab, Shift+Tab | the start of an item's text | the item into the item above (indented by its marker), or out of its parent, with all its lines; an ordered item starting a nested list is numbered 1, and one that joins the ordered list the item above ends with goes on from its last number (MaxPad's and MarkPad's `ChangeItemLevel`; until 2026-12-15 it kept its own number there) |
| Tab | the start of an empty item whose item above ends with a paragraph, no blank line between (`isEmptyUnderText`) | as above, and a blank line before it, of the containers before its marker: CommonMark lets no empty item interrupt a paragraph, and `- a`, `  - ` read as a heading, `a` over its underline, the item gone. The result says where (`nested`: `{ blankLine, line }`), and the controller keeps it with the document's version: the first text typed into the item with the caret at the end of its line, before anything else changes, takes the blank line out (`typeIntoNestedEmptyItem`), and Shift+Tab then takes it with the indentation (MaxPad's and MarkPad's `IsEmptyUnderText`, `TypeIntoNestedEmptyItem` and `_emptyItemNestedAt`; until 2026-12-15 the item was lost) |
| Tab, Shift+Tab | the start of a heading's text | one level deeper or shallower; a setext heading of one line of text becomes an ATX heading of that level, its underline gone (`setextLevel`, MaxPad's and MarkPad's `ChangeHeadingLevel`; until 2026-12-15 Tab typed a tab there and Shift+Tab did nothing); one of several lines, and past Heading 1 or 6, nothing, and no tab typed either |
| Tab | the last cell of a table | a row after the last |
| Tab, Shift+Tab | elsewhere | a tab character; Shift+Tab takes one before the caret |

A selection is deleted, cut or copied as `selectedRange` says: a construct whose whole text the selection takes is taken with its delimiters (selecting "bold" in `**bold**` copies `**bold**`, and deleting it leaves no empty `****`), a selection from the start of a paragraph's text that takes its whole text and its end takes what its block puts in front of it (`# `) with its lines, one of less only what it selects, and one that ends at the start of a later paragraph's text leaves that paragraph what its block puts in front of it (the two paragraphs after this one). Enter or Shift+Enter over a selection deletes it first, then does its work on the result.

**The marker goes only with the paragraph's whole text and its end** (the user, 2026-12-05, answering in `TO-DO.md` whether this editor should take only what is selected, as MaxMark and MarkPad do: "(a)"): a selection from the start of a paragraph's text takes what its block puts in front of it only when it ends at the start of a line after the paragraph's last, or in what a later paragraph's block puts in front of its text, or at the start of that text (the paragraph after this one): the lines before there go whole (`taken`). A selection of less takes only what it selects: `# «Title »here` is `# ¦here`, a heading still, `- a`, `- «b »c` is `- a`, `- ¦c`, and `- «a`, `- b»` is `- ¦`. So for Delete, Backspace, Cut, Enter and Shift+Enter over it, and for Copy, which copies what is selected (`Title `); text typed or pasted over a selection replaces the selection only (`insertText` does not ask `selectedRange`). Until that day the marker went however little of the text such a selection took (`# «Title »here` was `¦here`): this editor's rule since 2026-12-02 ("As it is"), which MaxPad took on the same day (MarkdownTools' `c486211`) and gave up the next at its user's word, "Undo this change. Only take as much text as is actually selected" (`df06bf5`); MarkPad followed MaxPad (its MP-238). The three editors now do the same. **What is left of the line is set apart.** A selection from the very start of a line (Home puts the caret before the marker shown at the caret; Shift+Home from inside an item's text goes there too) takes the marker as it takes text, and so does a selection of the marker alone (Home, then Shift+Right over it). With the marker gone, the text left on the line would be more of a paragraph on the line right before it, which CommonMark reads on as that paragraph's own (a lazy continuation line): `- a`, `«- b »c` would leave `- a`, `c`, one item, "a c", and `a`, `«# T»x` one paragraph. So `deleteSelection` puts a line ending before what is left, the caret at its start (`- a`, an empty line, `¦c`), when the range starts at the start of the paragraph's line and takes what its block puts in front of its text (with some of the text or none), text is left on the line, and the line before is a line of a paragraph (`continuesTheLineBefore`). After a heading, code, a table or a blank line nothing would continue, and nothing is put in. Delete, Backspace and Cut over the selection do so, and Enter and Shift+Enter, which delete it the same way and then make their break. It is what Backspace at the start of an item's text does for the item (`removeItemMarker`), and MaxPad's `ContinuesTheLineBefore` while MaxPad took the marker with any selection from the start of the text (its `c486211` to its `df06bf5`). It is this editor's own now: MaxPad's and MarkPad's `Deletion` leave a range from its line's start as it is. For the marker alone it is the user's word (2026-12-02, asked in `TO-DO.md` whether the editor should put an empty line before the text that is left, as Backspace does: "Yes"): `- a`, `«- »b c` is `- a`, an empty line, `¦b c`, a paragraph of its own, as Backspace at the start of the item's text leaves it. What counts is the whole of what the block puts in front of the text, from the start of the line (a task's `- [ ] ` with its box, a heading's `# `): a part of it deleted (`«-» b`, a task's `- ` without its box, the `- ` of an item inside another, after its indentation, a selection from inside the hashes) is plain editing of the syntax, and nothing is put in. Tried with real keys, 2026-12-02: Home, Shift+Right twice and Delete, and Ctrl+Z; Shift+Home from inside an item's text and Delete. A range that starts after a delimiter the view hides, the `**` of bold at the start of the text, and takes the whole text of that construct takes the construct with its delimiters, and not the marker, as MaxPad's: `# **«Bold»** x` is `# ¦ x`, and `# **«Bo»ld**` is `# **¦ld**`.

**A selection that ends at the start of the next paragraph's text** (`- «a`, `- »b`) leaves that paragraph its marker (the user, 2026-12-02, asked "After Shift+Down and Delete on a list item, should the next item keep its marker?": "Yes, keep it"). The selection can be made with one key: Shift+Down from the start of an item's text; Shift+End and then Shift+Right three times make it too (tried with real keys, 2026-12-02). `selectedRange` takes the lines before the later paragraph whole and nothing of it: from the start of the first paragraph's line to the start of the later one's, when the selection is from the start of the text of a paragraph or a heading (`taken`) and ends in a later paragraph, in what its block puts in front of its text or at the start of that text (`beforeALaterText`). Deleted, it leaves `- ¦b`, the caret at the start of the later paragraph's text, where the selection ended, and `1. «one`, `2. »two`, `3. three` leaves `2. ¦two`, `3. three`; Cut and Copy take `- a` with its line ending and nothing of the second item; Enter and Shift+Enter delete it so and then make their break. A blank line between the two goes with the first, a task keeps its box, a quote's paragraph its `>`, and a line of code its indentation. Until that day `selectedRange` took the second paragraph's marker with the first's: deleting left `¦b`, a paragraph, and in a numbered list `two` with `3. three` under it, which Markdown reads as one paragraph (a list that starts at 3 does not begin right under a paragraph). The rule is MaxPad's (the user's decision for MaxPad, 2026-09-24: `InFrontOfALaterParagraph` in its `Deletion`), and `deleteSelection` follows that `Deletion` in the rest too (the user, 2026-12-02, told of three things this editor did differently there for some hours: "Do what MaxMark and MarkPad are doing"). **A selection from the very start of the first paragraph's line** (`«- a`, `- »b`), from the start of a paragraph with nothing in front of its text (`«a`, a blank line, `- »b`) or from an empty paragraph is deleted as it is, the later paragraph's marker with it (`¦b`): MaxPad's `Deletion` leaves a range from its line's start as it is, and takes a marker only for a paragraph or a heading, and MarkPad's does the same. (What is left of the later paragraph's line is text whose marker went, and is set apart as the paragraph before this one says: `x`, `«- a`, `- »b` is `x`, an empty line, `¦b`.) **What comes up is not looked at.** Right under a line of a paragraph an item numbered 2 is more of that paragraph, a numbered list starting there only with 1: `x`, `1. «a`, `2. »b` is `x`, `2. ¦b`, one paragraph (a bullet does start a list there: `x`, `- ¦b`). And an item's second paragraph, whose indentation is what its block puts in front of its text, keeps it (`- «a`, a blank line, `  »b` is `  ¦b`), which makes it code when it is four spaces, under an item numbered `10.`. Chapter 38 of the user manual lists both. They are read from MaxPad's source (`Deletion`, `InFrontOfALaterParagraph`, `LeadingBlockSyntaxLength`, which counts "a list item's marker and indentation"), not tried in MaxPad. **Where lines go whole, the caret is at the start of the text of what comes up**, when that text starts on its line: also when the selection ended at the very start of the later paragraph's line (`- «a`, `»- b` is `- ¦b`, as MaxPad's and MarkPad's; it was `¦- b`, before the marker), and nothing is put in before lines that come up whole (`x`, `- «a`, `»- b` is `x`, `- ¦b`). After a selection from the very start of the line the caret stays where the selection began (`«- a`, `»- b` is `¦- b`). Taken as it is, since it is not from the start of a text: a selection from inside the first paragraph's text (`- a«b`, `- »c` is `- a¦c`: what is left joins the later one's text); and text typed or pasted over any selection replaces the selection only (`- x¦b`). A selection into a table's cell is not deleted at all (`spansCells`). **MarkPad comes to `- ¦b` another way** (`Deletion` in `MarkPad.Editing.Controller.pas`, and `- «a\n- »b` in its `Tests.EditingDelete.pas`): it takes a paragraph whole only when the range ends at the start of a later line, so that selection is deleted as it is there, the first item's marker staying in front of the second's text. By its source that leaves `1. ¦two` in a numbered list, where MaxPad and this editor leave `2. ¦two`, and an item's second paragraph becomes the item's text (`- ¦b`); neither was tried in MarkPad. Where the two differ this editor does as MaxPad does (`implementation.md`, section 1).

A click on a task's box checks or unchecks it (`toggleTask`); the caret stays where it was.

### 7.3 Inline formats (`formatting.js`)

`toggleInline(state, selection, format)` for `strong` (`**`), `em` (`*`), `underline` (`++`; `==` until 2026-12-05), `highlight` (`==`), `strike` (`~~`), `code`, `sub` (`~`) and `sup` (`^`) is a port of MaxPad's `InlineFormatting` (MarkdownTools' `MaxMark.Editing/InlineFormatting.cs`), which MarkPad's `MarkPad.Editing.InlineFormatting` is a port of too, worked out from the inlines the parser reads (2026-12-15: until then a rule of this editor's own, which wrote broken Markdown for formats on nested formats, `***«x»***` with italic taken off `****x****`):

- **What the selection has** (`scanOf`): the text of each paragraph, heading or cell it touches, without the white space
  at its ends and without what is not text. A code span, a picture, an address, an escape, a footnote's reference and
  HTML are whole, never cut; the text of a link and of a format is looked into (`holdsText`). The scan says whether some
  of the text is in the format and some is not, where the text starts and ends, and the outermost constructs of the
  format it is in. The selection is in the format if some is and none is not.
- **Taking it off** (`takeOff`, for each outermost construct): a construct whose whole text the selection has loses its
  delimiters (a code span the spaces it has on both sides too); one it has part of is split round that part, its ends
  moved out of any construct they would cut (`keepConstructsWhole`), each side keeping the construct's own delimiter
  (`_a «b» c_` becomes `_a_ «b» _c_`); the same format inside what comes off goes with it (`**a __«b»__ c**` is
  `**a** b **c**`). A code span is not split.
- **Putting it on** (`putOn`): the text is cut into **stretches**, runs of neighbouring inlines in one list, cut where a
  construct is only partly in the selection (its own text is looked at in its own list) or is in the format already,
  which is left as it is (`**foo «bar** baz»` made bold is `**foo bar** **baz**`). Each stretch gets a pair of
  delimiters (`putAround`), and the constructs of the format wholly inside it lose theirs (`«a **b** c»` is
  `**a b c**`). Code gets as many backticks as no run of them inside has (`delimitersOf`: `a``b` is `` `a``b` ``), with
  a space each side when the code starts or ends with a backtick.
- **At a caret** (`atCaret`): in a construct of the format, or at either end of one (the innermost: `innermost`), the
  construct comes off. In a word (`wordAround`: letters, digits, `_`, and an apostrophe between two letters or digits,
  in the run of text nodes round the caret, which the parser reads in pieces at a `_` or a `*` that delimits nothing),
  the word gets the format and the caret keeps its place in it. Elsewhere in text, or after the spaces at a paragraph's
  end, a pair of delimiters with the caret between, unless they would be all there is on the line (there the format
  waits for what is typed next, the controller's: section 8), a strikethrough's at
  the line's start (tildes open a fence there), or inside an escape or a character reference (`&am¦p;`). Right after a
  construct (`**foo**¦`) no pair is made.
- **The edits** (`{ start, removed, inserted }`) are applied together, in order of place, an insertion before a
  deletion at the same place; the selection afterwards is from the start of its first text to the end of its last
  (`map`), backward if it was.

`takeOffInline(state, selection, format)` takes the format off all the text of the selection that is in it, whatever of the rest is not (MaxPad's `TakeOffAll`, which its Clear Formatting does format by format). `isInline` says whether the selection (or the caret) is in a format: what a toolbar shows as pressed. Every case of MaxPad's `InlineFormattingTests` is in `test/commands.test.js` as it is, but one: a bare address (`htt«p://au»to.com`), which MaxPad's parser reads as a link and this editor's does not (section 15).

### 7.4 Paragraph types and blocks (`blocks.js`)

**Insert > Footnote** (2026-12-06, as MaxPad's `d001a3e`; MarkPad's `23b5bc0` the same): `insertFootnote` puts `[^n]` at the selection's end, `n` the next number no note's label is (from the count of notes on), and `[^n]: ` at the end of the document, under a note that ends it, else a blank line after the text, the caret there; null where the caret is in no text (code, HTML, front matter). The editor's `insertFootnote` is off where the flavor has no footnotes (`hasMarks('footnote')`: MaxPad's flavor alone); "/" has it (`Footnote`), and WebMark's Insert menu. MaxPad's Ctrl+Alt+F is not taken: no key of the editor's is on Ctrl and Alt, AltGr (the user, 2026-12-02).

**Callouts made** (2026-12-06, as MaxPad's `1c37607`, its `ParagraphService.Callouts`; MarkPad's `2227e68` the same): `makeCallout(state, selection, kind, github)` makes what the selection touches a callout of that kind: in a callout (the quote its first paragraph is directly a part of, `calloutAround`), the kind changed in its marker (`kindStart` to `kindEnd`), in capitals where it was, nothing where it is that kind already by another of its names; in a quote of no list item, a marker's line `> [!tip]` put before its first line, what holds the quote kept in front of it; elsewhere quoted first (`rewriteAll` to `quote`, a list item out of its list) and then so; on an empty paragraph, its line `> [!tip] ` (`writeOnBlank`), the caret after it. Its kind is written small, or with `github` (`githubCallouts`, the editor's option and property, MaxPad's `AppSettings.GitHubCallouts`, off by default) in capitals. `takeCalloutsOff` takes off the callouts whose titles the selection touches (MaxPad's `TakeCalloutsOff`): the marker and the spaces after it go, a blank line of the quote is put after a title with text right under it, and a line with no title goes (all the callout has, it is left empty). Ctrl+0 (`makeParagraph`) does it first, and stops there when all it touched was such a line; Quote on what is all quotes and callouts (`unquoteAll`) the same, before it takes the quote off. `blockTypeAt` is `callout` for a block directly in a callout, after the list item that may hold it (`- > [!tip] T` is a bullet), as MaxPad's `TagOf`; `setBlockType('callout')` makes a note where the caret is in none; `calloutKindAt` is the kind's name, and the editor's `calloutKind`. Not in a CommonMark document (`hasMarks('callout')`). The "/" list has a callout of each kind (`Callout: Tip`), last; WebMark's Paragraph > Callout, a submenu of the kinds and "Written as GitHub Writes It", and its type box's Callout.

- **Front matter is no block of code** (2026-12-06, the user: "Front matter paragraphs appear as \"Code Block\" in style dropdown"): `blockTypeAt` says `front-matter` for its fences and its lines, which the projection draws as a block of code's (MaxPad's and MarkPad's paragraph types say "unknown" for it; WebMark's type box shows a greyed Front Matter), and Code Block does nothing where the selection touches it (`toggleCodeBlock`: it put a code fence inside the front matter). The other types did nothing there already.
- `setBlockType(state, selection, type)`: the paragraphs and headings the selection touches
  made `paragraph`, `h1` to `h6`, `quote`, `bullet`, `number` (numbered 1, 2, 3...), `task`
  or `code`. It is a toggle: when every one is already that type, they become paragraphs (a
  quote loses one level). Each paragraph is written again (`rewrite`): what its containers
  put in front of its lines is kept, its own syntax (hashes, an item's marker and box, a
  setext underline) is replaced; a heading is one line, so its lines are joined, by spaces,
  and a hard break that ended one of them goes with its backslash or its spaces (the
  inlines' `hardbreak` nodes say where: `a\` over `b` gave `# a\ b`, the backslash text
  before the space; 2026-12-02, finding 11 of `documents/claude-code-review-2026-12-01.md`).
  An item with no text yet is an item to it, and to `blockTypeAt`, which says `bullet`, `number` or `task` for it: its own list's command takes it out of its list, an empty paragraph where it was, as Enter on it does, and another list's command changes its kind (`2. ` made a bullet is `- `). The block of such an item's paragraph is the item itself, and `itemOf` starts there; started above it until 2026-12-02, it found no item, so that the block was a paragraph (the list's button not shown pressed), its own list's command wrote its marker again (`2. ` as `1. `) or did nothing, and an empty item of a list in an item had the outer item's kind.
  **A list item made a heading or a quote comes out of its list** (2026-12-06, as MaxPad's `7f1f072`, its user's "BUGS: Headings and quotes in list items", 2026-12-05, which names this project's `f7ce672`: "These are all bugs. Ctrl+1 on `- two` should take it out of the list. `- > two` should be interpreted as a bullet, not a quote. Pressing Ctrl+0 repeatedly should not have any effect beyond the first time."; MarkPad's `06ca13a` the same): an item's first paragraph made a heading (Ctrl+1 to Ctrl+6, Ctrl+=) is `# two`, its marker taken off as Ctrl+0 takes it off and set apart from the items round it, in the same edit; in a quote it stays in the quote (`> - two` is `> # two`, and `- > two` too). Made a quote it is `> two`, and an item in a quote, or a quote in an item, is a quote once its marker has gone (`rewrite`: `keep`, `replaced`, `taken`). A heading in an item made a paragraph by a level of 0 or Ctrl+- stays the item's (`keep`): `- # two` is `- two`. `blockTypeAt` names a paragraph by the item it is in, also through the quotes round it (`itemHolding`, MaxPad's `ItemHolding`): `- > two` is a bullet, and the quote's command makes it `> two`. (From `f7ce672` until then, the item stayed: `- # two`, `- > two`.)
  **Ctrl+0 makes an ordinary paragraph at once** (`makeParagraph`, MaxPad's `TakeTypeOff` since the same commit): in one edit, read again between them, a block of code's fences come off (`unfence`, MaxPad's `Unfence`: its first line after what its containers put in front of the opening fence, so `- ```` and `  two` are `- two`; set apart from a line of text above or below it, unless it begins a list item), then a heading's marker, a list item's marker, and the quote round it, one level; so `- # two`, `> - two`, `- > two` and `> # two` are `two`, and Ctrl+0 again has nothing to do. What comes out of a list, a heading made a paragraph and a paragraph out of a quote are set apart from a line of text right above or below them (`apart`: a blank line of the containers left round them, below where no paragraph of the same edit begins right under it); a paragraph out of a quote takes the quote's blank lines round it out with it (`rewriteAll`), so that a quote it leaves the middle of is split and neither part ends in an empty paragraph (MaxPad's `SetApart` and `Unquote`). Until then, Ctrl+0 took off one thing at a time: the heading, then the item or the quote. The Code Fences toggle takes the fences off as before, with no setting apart.
  An item taken out of its list (made a paragraph) gets a blank line before it where the line above it has text, as written by the same edit: an empty item emptied before it is a blank line already. Made a paragraph, its text is set apart below too, the last paragraph of the edit, from a line of text right under it (MaxPad's `WriteLines`; MaxPad's user, 2026-10-08: "Ctrl+0 on a list item joins with previous paragraph"): `two` over `3. three` was one paragraph, an item numbered 3 beginning no list after a paragraph, and `two` over an empty item `- ` a setext heading, its underline. An empty item made a paragraph is one empty paragraph where it was, as Enter on it leaves the list, and not two (MaxPad's `ddd121c`, its user's "BUG: Alt+0 on a Bullet Item", 2026-12-02): its line, emptied (a quote's `>` kept), is a blank line itself, so a blank line goes above it only where neither line next to it is blank, and where both are, its line goes, with the line ending before it (at the start of the document, the one after it); the caret is in the empty paragraph. `code` puts a
  fenced block round the paragraphs, or takes the fences of the block the caret is in away.
- **An empty paragraph** (the caret on one, the selection reaching nothing else: `blankAtCaret`) made a heading, an item, a task or a quote has the marker written on its line (MaxPad's `WriteOnBlank`, its `BlankAtCaret`): `## `, `- `, `- [ ] `, `N. ` (carrying on the numbering of an ordered item on the nearest line above with text: `numberBefore`), `> `; what its containers put in front of it kept (a quote's blank line `>` written `> `), a line ending after it where the line under it has text, the caret after the marker. Until 2026-12-05 these commands did nothing there.
- `makeParagraph(state, selection)`: MaxPad's and MarkPad's Ctrl+0, the Paragraph of the toolbar's list: what the caret is in made an ordinary paragraph, whatever its type, each type taken off by the command that puts it on (MaxPad's `TakeTypeOff`): a heading's level (`setHeadingLevel` 0), a list's own command (every paragraph the selection touches taken out of the list when all are its items, as the toggle does), a quote's (a level) and a block of code's fences. MaxPad's user, 2026-10-08: "Ctrl+0 on any paragraph type, not just headings, should change the type of the paragraph to normal Paragraph". Nothing on a paragraph, a table, a rule or HTML. Until 2026-12-04, Ctrl+0 was `setHeadingLevel` 0, which left an item, a quote and code as they were.
- `setHeadingLevel(state, selection, level)`: MaxPad's and MarkPad's Ctrl+1 to Ctrl+6: headings of that level, or paragraphs for 0 (headings alone). Not a toggle: one that is that already is left alone.
- `stepHeadingLevel(state, selection, by)`: MaxPad's and MarkPad's Ctrl+Shift+= and Ctrl+Shift+-: one level deeper (a paragraph becomes Heading 1, Heading 6 stays) or shallower (Heading 1 becomes a paragraph).
- All three keep the caret and the selection at their places in the text (`rewriteAll`).
- `insertRule`, `insertTable(columns, rows)` (its first header cell selected),
  `insertCodeBlock(language)`: a block after the block at the caret (or in place of an empty
  paragraph), with the blank lines that keep it a block of its own. After the block, not the
  caret's paragraph (`insertAfterBlock`: the block's last line): a line of code, of HTML or
  of front matter and a table's row are paragraphs of the view, and what went after one was
  inside the block, a rule in the code or a table cut in two (2026-12-02, finding 7 of
  `documents/claude-code-review-2026-12-01.md`). A fence that nothing closes takes what is
  put after it as code, as it takes all that follows.
  `insertImage(address, description)` writes a picture at the caret: the description is
  text, its brackets and backslashes escaped, and the address is written as a link's (in
  angle brackets when it has a space, a parenthesis or an angle bracket, those encoded as
  `%3C` and `%3E`: `writtenDestination`).
- `resizeColumns(state, index, widths, selection)` is MaxPad's `ResizeColumns` (its user's of 2026-09-29 and 30): the delimiter row of the table of paragraph `index` written again, each cell its share of about 60 characters across the table (`DELIMITER_SPAN`), three dashes and its colons at least, then in lowest terms (`reducedLengths`: divided by their greatest common divisor, then the least whole multiple that gives each its least; 20 and 40 are 3 and 6), its colons and the white space round it as they were, from the cells' own places (so a row with no outer pipes, or in a quote, as well: MaxPad's needs a pipe before the first cell); the selection after the row moved with it; null where it would be as it is, or the widths are not one for each column. The controller's `resizeColumns` runs it on the view's `tablecolumnsresize`, one step of Undo, and keeps the view's scroll position (MaxPad's user, 2026-09-30: "Resizing a table column jumps the scroll position"). The parser keeps each delimiter cell's length (`delimiterWidths`, colons and all, white space not), and the projection's table object has `proportions` (`columnProportions`: those lengths, a column the row lacks the others' average), which the paragraphs' key holds, so that a row written again draws the table again.
- `resizePicture(state, offset, width)` is MaxPad's `ResizePictureAt` (its `879e26b`): the picture whose syntax starts at `offset` (a Markdown picture's `!`, an `img` element's `<`, inline or a block of one) written as an `img` element of that width, in whole pixels: `![text](cat.png "title")` is `<img src="cat.png" alt="text" title="title" width="120">` (its values with `&`, `"`, `<` and `>` as references), an `img` has its `width` changed, or given one before its `>` or `/>`, and its `height` taken away, so that the height follows in proportion. The caret goes after it. Null where no picture starts there, or nothing changes. The controller's `resizePicture(position, width)` runs it for the view's `pictureresize`, one step of the history.
- `insertLink(address, title)` is MaxPad's and MarkPad's `SetLink` (Ctrl+K). In a link (`linkAt`: an inline or reference link or an autolink, not a picture, whose syntax is round the caret or the whole selection on both sides) it changes the link's address: its text and title kept (the title given instead, if one is), a reference link or an autolink made an inline link, its text selected after; an empty address takes the link away and leaves its text. Else the selection (or the address) is made a link's text, `[text](address)`. An address with a space or a bracket goes in angle brackets (`<` and `>` in it as `%3C` and `%3E`). In an Obsidian link (2026-12-06, MaxPad's `SetLink`, its `13c3af3`), whose address is itself without its text (`linkAtCaret` gives `[[Notes#Plan]]`, MaxPad's `LinkAddressAtCaret`), that address changes nothing; another makes it an inline link of the text it shows (`wikiShownText`), its `\`, `[`, `]`, `*`, `_`, `` ` ``, `<` and `~` escaped, so that it reads as it did; none leaves that text.

### 7.5 Undo and redo (`history.js`)

The history is of the source: a step is one replacement `{ start, removed, inserted }`, with
the caret and the selection's other end before and after. Undo puts the source and the
selection back as they were before the step; redo as they were after. A step is checked
against the source first (an error if the source is not what it was made on).

A step is found by comparing the sources before and after (`difference`: their common start
and end), the start held no further than the selection's start, so that a letter typed next
to the same letter is a step where it was typed. Steps join (`merge`): typing goes on in the
step of the word (a space then a letter starts a new one; so does a line ending), a run of
Backspace or of Delete is one step, and what is typed over a selection goes on in the step
that took it. A moved caret, an undo or a redo, Enter, a format, a paste, a page's own
command each `seal` the last step, so that the next starts another.

### 7.6 Reading again in part (`reparseMarkdown`, `reproject`)

2026-11-04, the user: "Implement incremental parsing to support long documents". Reading a long document whole at every key cost more than everything else a key does (section 14); as MaxPad and MarkPad do, an edit now reads again only the blocks it can have changed.

- **Where a parse can begin again.** The parse of a line depends on the lines before it only
  through the blocks open when it begins (the parser keeps nothing else from line to line).
  Every parse records which lines it began with no block open (`doc.fresh`): after a blank
  line that closed everything (not in a list, which a blank line leaves open, nor in fenced
  code or HTML of the kinds that go on past blank lines). From such a line, a parse with
  nothing open reads the same blocks as the whole parse did.
- **The window** (`reparseMarkdown(old, source, change)`): the lines are read again from the
  last line, at or before the change, that the old parse began with no block open and that
  has something on it (`from`): a setext underline or a line that joins a paragraph changes
  the block before it, which begins after such a line, so it is read again too. The window
  ends at the first line after the change that both parses begin with no block open, that
  begins a block, and that is the same old line moved by the change (`to`, and `oldTo` in
  the old document): from there on the text is the same and so is everything read of it. A
  document with no such line after the change (one long list, say) is read to its end.
- **What is kept.** The old top-level blocks before the window are the new document's as they
  are; those after it are kept and moved with the change (`shiftBlock`: every offset by the
  difference in length, every line by the difference in lines -- the blocks' lines, rows and
  cells, fences, markers and content, and their inlines; a list's `start` is a number, not an
  offset). The lines' marks after the window move too; the lines themselves are found again
  (a scan of the source for line endings, cheap).
- **Read whole instead** when the window had link reference definitions in it, before or
  after the change (they change what every link in the document means), when the document
  may get front matter (it begins with "---" and had none), when the change is in the front
  matter, when the document's flavor changes (`flavorOf` of the new source not the old one's), and when no line before the change can begin a parse. Then `parseMarkdown` reads it
  all, as before.
- **The projection** (`reproject(old, doc, window)`): the paragraphs of the window's lines are
  projected (`runLines`), those before kept, those after kept and moved (their offsets and
  lines, and the owners of their lines' and rules' syntax; their runs' places are their
  paragraph's, and their keys are of what they show, so the view sees them unchanged). A
  window that begins with a blank line in a run of blank lines before it is projected from
  the run's first line: which of them separates two blocks and which are empty paragraphs is
  worked out from there. A table outside the window that the caret was, or is, at the end of
  a cell of is projected again (spaces at the end of a cell show while the caret is after
  them: `caretTable`).
- **The old state is used up:** what was kept of it is moved in place and is the new state's.
  The controller keeps only the new one; the old paragraphs it compares with the new
  (`changedParagraphs`) are the very objects where they were kept, so the comparison is
  quick.

### 7.7 A paste's HTML as Markdown (`html.js`)

Text copied from a web page, Word or a mail program is on the clipboard as HTML beside its plain text, and is pasted as Markdown (2026-12-05): MaxPad's `HtmlToMarkdown` and the HTML writer of its `EpubToMarkdown`, of its `08ba889` (its user's TO-DO "Paste Formatted Text as Markdown", answers A1 to A3: Ctrl+Shift+V the plain text; the e-book's converter, made to read the looser HTML a clipboard has; free), which MarkPad has too (its MP-245).

- **Read** by the browser's own reader, `DOMParser` (`text/html`): as forgiving as a page is read (ends left out, names in capitals, attributes with no quotes, Word's `o:p` and `<![if ...]>`), and inert: nothing in it is loaded or run. MaxPad reads it with a reader of its own, which a page has no need of. `htmlFragment` takes what is between `<!--StartFragment-->` and `<!--EndFragment-->`, as Windows' clipboard, and the HTML Chrome gives a page, has it; else all from its first tag.
- **Made plain** (`tidy`, MaxPad's `Tidy`): addresses relative to the page's (`SourceURL`, Windows' header, where it is there) made whole, and a link to `javascript:`, `vbscript:` or `data:` its text; emphasis said with a style (Google Docs' spans) said with its element, and the `<b style="font-weight:normal">` Google Docs puts round all it copies no emphasis; an element of text that holds blocks only their container; Word's list paragraphs (`mso-list`, their markers as text) lists, and a list right in a list (Google Docs') in the item before it; bold in a heading left out; a paragraph of white space (Word's) left out.
- **Written** (the `Writer`): headings, paragraphs, `**bold**` and `*italic*` in the document's own marks (an `_` that would stand inside a word a `*`), `++underline++`, `==highlight==` (`<mark>`), `~~strikethrough~~`, `^sup^` and `~sub~` (of one word), code spans and fenced code, links to the web (`[text](<address>)`; any other, its text), pictures on the web (any other, their description), quotes, lists (a list in an item right under its text; loose where an item has more than one block), rules, pipe tables (a cell's pipes escaped), a `<br>` a hard break. Text is escaped where it would be syntax (`escapeMarkdown`: `\`, `` ` ``, `*`, `_`, `[`, `]`, `<`, and `==`, `~~`, `++`), and what would begin a block at a line's start made plain (`#`, `>`, `-`, `+`, `1.`). Scripts, styles and comments are left out.
- **Not pasted as Markdown:** HTML whose elements say nothing plain text does not (no heading, emphasis, link, list, table, code, quote, rule or picture; a style alone does not count): `markdownFromClipboard` gives null, and the text is pasted as it is, so that Markdown copied from VS Code, which puts it on the clipboard as colored HTML too, stays Markdown.
- `markersOf(doc)`: the marks a document writes its emphasis and its lists with (MaxPad's `MarkdownMarkers.Of`), the first of each kind it has; MaxPad's `*`, `*`, `-` and `.` where it has none. And its flavor (`flavor`, section 5), which the `Writer` writes in (2026-12-05, as MaxPad's `a8d914b`, its `MarkdownMarkers.Flavor`; MarkPad's the same): a mark the flavor has not is its text alone, GitHub's writing `~~strikethrough~~` but no `++`, `==`, `^` or `~`, CommonMark's none of them; and in CommonMark, which has no tables, a table is a paragraph of each row, its cells between ` | `.
- A page may use `htmlToMarkdown(html, markers, baseAddress)` and `markdownFromClipboard` (`src/index.js` exports them).

------

## 8. The controller: `controller.js`

`MarkdownController(view, options)` ties a source to a view.

- **Loading:** `load(markdown)` finds the document's line ending (the first one in it; "\n"
  when it has none), makes every line ending "\n", reads it, gives the view its paragraphs,
  clears the history and puts the caret at the start. `getMarkdown()` gives the source back
  in its own line ending.
- **`apply(result, kind)`:** a command's `{ source, caret, anchor }` made the document: the
  step recorded, then `_setSource`, which reads the new source (projected with the caret, for
  a table's padding; only around the change, `MarkdownState.edited`, section 7.6: the change
  is the step's, and an undo's or a redo's is its step turned back or made again), finds the
  paragraphs that changed (`changedParagraphs`: the very objects kept, or else the common
  start and end of the old and new paragraphs by their `key`, widened to whole tables, so
  that the cells of a table are of one table object), and in one `batch` of the view hides the
  syntax it showed, replaces those paragraphs (`replaceParagraphs`), puts the selection and
  shows the syntax at the caret.
- **The selection is in the source** (`selection`: `{ anchor, caret }`). The view's caret is
  mapped to the source when the user moves it (`selectionchange`), and before every command,
  so that no command acts on a caret the view has not told of yet (`_syncFromView`). The
  controller remembers the view position it put the caret at (`_placed`): a view caret still there is the controller's own, and the source's is kept.
- **The caret is never inside white space the view does not show** (`_outOfGaps`; `gapsOf`, section 6.4): a caret the view moves there (a key, a click, a move up or down) is taken out of it, and so is one a command or the page puts there (`_showSelection`). It goes to the white space's end, before the line's text, where what is typed goes after the indentation, as it looks; but a step left from that end goes on before the line ending, the space the view shows there, as a step over a character does. A selection's other end goes to the end too. Backspace before the text, and Delete before the space, already take the line ending and the indentation together, by the line's structure (2026-12-12).
- **The syntax at the caret** (`_reveal`): the paragraph the caret is in gets `viewRunsOf(paragraph, caret)` (`restyleParagraph`: the same text, nothing recorded); the caret on a fence shows the other fence of its block too (`_fencePartner`); a paragraph that showed its syntax and no longer should is restyled back. **An editor without the focus shows no syntax** (it reads as the formatted text it is; a page may have several editors); `revealUnfocused: true` keeps MaxPad's and MarkPad's way, the syntax at the caret always. `revealSyntax: false` never shows it. **Nor does a read-only document** (2026-11-03, the user: clicking a heading showed its `#`): it reads as the formatted text, and making it read-only (`refreshReveal`, from the editor's `readOnly`) hides what was shown.
- **The view's edit commands** are mapped to `commands.js` (`_onEditCommand`), each with its
  kind for the history; `copy` answers with the selection's Markdown (`copiedText`); a paste
  with no text raises `pasteother` for the host and leaves the selection as it is. (No text:
  the clipboard holds a picture, a file or nothing. A paste event gives `''` for it, which
  the view passes on as null, from Ctrl+Shift+V too; an empty text typed over the selection
  deleted it: 2026-12-02, finding 4 of `documents/claude-code-review-2026-12-01.md`.) **A paste of formatted text** (2026-12-05, as MaxPad's `08ba889`, its user's "Paste Formatted Text as Markdown", answers A1 to A3) is pasted as Markdown: where the paste has HTML and is not `plain`, `markdownFromClipboard` (`html.js`) writes it with the document's own marks (`markersOf`: of each kind the first the document has, `*` or `_`, `-`, `*` or `+`, `.` or `)`; MaxPad's where it has none), and the Markdown is pasted in place of the text. **Rows of cells between tabs** (`rowsOf`: every line with a tab, as a spreadsheet copies them; 2026-12-05, as MaxPad's `9855cca` and `00a78e7`, its user's answer: "through Paste; provide an alternative as Paste as Plain Text"), pasted with the caret in a table cell, fill its cells from that one (`fillCells`: across and down, a cell the row lacks made at its end, the cells past the last column left out, rows added after the table where it has too few; the caret at the end of the first cell's text); this before the HTML, which Excel puts on the clipboard too, so that its rows fill the cells rather than make a table of their own. Outside a table, with no HTML that says more, they are a pipe table (`pasteRowsAsTable`, `pipeTable`: the first row its header, a pipe in a cell escaped, a blank line before and after it where the text has none, the caret at its end), but as text in code, HTML, a quote or a list item, and in a CommonMark document, which has no tables (as MaxPad's `a8d914b`). Paste as Plain Text pastes them as text. HTML whose elements say nothing plain text does not (VS Code's, which puts Markdown on the clipboard colored and in bold where its syntax is; a paragraph of words) gives null, and the text is pasted as it was. **A copy of an editor's own** is pasted as its Markdown before anything else (`_copiedMarkdown`, as MaxPad's `MarkdownClipboard.GetText` takes its own format first): the paste's `markdown`, or, where the clipboard did not give it back (a Ctrl+C pasted by a page's Paste, which reads the asynchronous clipboard, where the copy event's own type is not; a browser that keeps no format of a page's), the Markdown an editor of the page copied last (`lastCopy`, the module's), when the clipboard's text is that copy's text as it reads, line endings aside; no rows, and no HTML, are read then. Not for Paste as Plain Text, which takes the text as it reads.

**A copy that reads right** (2026-12-06, as MaxPad's `7426d9d`, its user's TO-DO "Copy That Reads Right", answered here (a) on 2026-12-05: "As MaxMark", with an option that keeps Markdown for pages; MarkPad's the same, its Pro): in the formatted view, Copy and Cut put on the clipboard the Markdown the selection takes (`copiedText`) as it reads, as HTML and as itself (`_copied`): `readableText` and `readableHtml` (`readable.js`, MaxPad's `DocumentExport.ReadableTextOf` and `ClipboardHtmlOf`) read it again, in the document's flavor (`parseMarkdown`'s `flavor`: a part of the document says none), and work from the paragraphs the formatted view shows of it, the front matter and a block of code's fences left out.

- **As it reads:** each paragraph's text (its runs that are no syntax, a task's box and the white space after it left out) a line, a hard line break a line, a soft one the space the view shows; a list item after its bullet (`•`) or its number (`2.`, whatever its delimiter), as MaxPad writes them; a row's cells with tabs between them; a picture left out (the line of a picture alone empty, as MaxPad's), a rule an empty line.
- **As HTML:** the quotes, lists and items the paragraphs are in opened and closed as they go (an `<ol>` with its `start`; an item's text with nothing after it but lists bare in its `<li>`, else in `<p>`), headings, paragraphs, a block of code's lines in one `<pre><code>`, HTML and definitions as their text, a row of cells a `<tr>` (`<th>` in the header row, each with its alignment), a rule `<hr>`, an empty paragraph `<p><br></p>` (none in a list, which would part it); the runs' formats as `strong`, `em`, `mark`, `u`, `s`, `sub`, `sup` and `code`, links as `a`, pictures as `img` at their size, a task's box an `<input type="checkbox" disabled>`. HTML written in the text is text, as the view shows it. A few styles go inline, for mail and Word, which take no stylesheet: a table's borders, a quote's bar, no bullet beside a task's box. Footnotes (2026-12-06, as MaxPad's `8d0b9e4`): a reference is its number, a `sup`, and as plain text its number; a note a reference cites goes to the end, in the order of the numbers, after an `hr` as an `ol` of them (each `li` its number's, its paragraphs `p`), and as plain text after a blank line, each `1. ` and its paragraphs a line each (`citedNoteOf`); a note none cites stays where it is, a paragraph. A note is no container of the HTML's (`containersOf`). A callout (2026-12-06, as MaxPad's `a49e6d3`) is a `div` of its color's bar and its color faint behind it (a tenth of it over white, written as a color of its own, `calloutStyles`, since Word takes no color with an alpha), its title a `p` bold in its color, its text all of it, folded or not. Relative addresses are made whole from the editor's `imageBase` (`copyBase`, the controller's), and stay as they are without one. MaxPad writes its web page, its stylesheet's classes and all, in CF_HTML's header; a browser writes the header itself. An Obsidian link (2026-12-06, as MaxPad's `dd39c30`; MarkPad's `bf51a61` the same) is what it shows, its ` > ` included, and as HTML a link to its note's file (`exportedAddress`, `wikiLinks.js`, MaxPad's `DocumentExport.ExportedAddress`): `[[Notes#Plan]]` to `Notes.md#plan`, `[[#Plan]]` to `#plan`; a block's to the note's file alone, as no file has an anchor of a block's; one to a block of this document, or to a heading with nothing to name it by, its text alone. MaxPad writes a link to a note it does not find as its text alone; a page finds no file, and takes the note's file to be its name with `.md`, beside the document. An Obsidian picture is its picture at its size, as any.
- **`copyMarkdown`** (option and property of the editor, the controller's, and `copy-markdown` of the element; off by default): the Markdown is the copy's text, as before, for a page that hands what is copied to something that reads Markdown. The raw view copies the Markdown always, as MaxPad's.
- **A line break that waits** (2026-12-05, as MaxPad's `5dbea0a`, its `PendingBreak.cs`, its user's "BUG: Press Shift+Enter at End of Para"; MarkPad's the same, its MP-270). CommonMark has no break at the end of a paragraph: a backslash there is a backslash, and the empty line after it ends the paragraph, so the backslash written there was shown, and the caret was in a new paragraph. Shift+Enter there (`commands.waitingBreak`: a collapsed caret in a paragraph with nothing after it but syntax or white space; a selection reaching there is taken out first, one step) makes the break wait (`_waitBreak`): the view's paragraph is replaced by one with its syntax shown at the caret and a `SOFT_BREAK` for each Shift+Enter after its text, the caret after them; the source is as it was, the source caret at the paragraph's end, and the syntax at the caret is left as it is meanwhile (`_reveal` does nothing). Typing or a paste there (`_takeBreaks`) writes the breaks first, each a backslash, a line ending and what the paragraph's next line starts with (`continuationPrefix`: a quote's markers, an item's indentation), with what is typed, one step of its own; a paste writes its text or its HTML as Markdown, no table of rows. Backspace or Undo (whose `canUndo` is true meanwhile) takes the breaks back; a move of the caret (`_syncFromView`, the caret held inside the paragraph's text), Enter or any other command drops them first (`_dropBreak`: the view's paragraph as the projection has it again, if the view still shows the one with them); a document loaded, the raw view and `resume` forget them. `waitingBreak` (the controller's getter) says where they are, for the tests' check of the view.
- **Formats that wait** (2026-12-15, as MaxPad's `Pending.cs`, its user's "A Format Pending for the Text Typed Next" of 2026-11-12; MarkPad's `FPending`). A format asked for (`toggleInline`) with the caret on a line of no text of its own (`_lineHasNoText`: an empty paragraph, heading, item or cell), where `formatting.toggleInline` finds nothing to do, waits (`_togglePending`): `_pending` keeps the formats with the caret's place and the document's version, `isInline` says it is on, and asking again takes it back; strikethrough and subscript, both tildes, take each other's place. Text typed there while the version and the caret are the same (`_pendingNow`) goes in with their delimiters round it (`_withPending`, in `PENDING_ORDER`, the outermost first, a code span's backticks by `formatting.delimitersOf`), the caret before the closing ones; white space alone goes in as it is, the formats waiting after it, and text of nothing but the delimiters' own characters goes in as it is, and nothing waits. Moving the caret, or any edit but typing, drops them.
- **A fence just typed** (2026-12-15, as MaxPad's `NoteTypedFence` and `_fenceTypedAt`; MarkPad's the same). After each keystroke the controller notes the document's version if the caret is on an opening fence that the typing made (it was on no fence before) or went on typing, its language (`_noteTypedFence`, asking `commands.atOpeningFence`); Enter while the version is the same gives `commands.enter` `fenceTyped`, and the block is made with its closing fence whatever closes it in the source.
- **A folded list item kept folded** (2026-12-15, as MaxPad's `NewItemAfterFolded`; MarkPad's the same). Enter asks the view whether the caret's item is folded (`_foldedEnd`: where what is folded under it ends), and `commands.enter` makes the new item after that; its result's `fold` (where the item starts, before the edit and after it) goes into the history's step, and `_keepFolded` folds the item again after the edit and after Undo and Redo of it. Backspace is given the view's `isFolded`.
- **An empty item that Tab put under text** (2026-12-15, as MaxPad's `IsEmptyUnderText` and `TypeIntoNestedEmptyItem`, its user's of 2026-09-28; MarkPad's the same). Tab on an empty item straight under the text of the item above puts a blank line before it (section 7.2), and its result says where; the controller keeps that with the document's `version` (`_nested`). While the version is the same (`_nestedNow`: nothing has changed since), text typed with the caret at the end of the item's line goes in by `commands.typeIntoNestedEmptyItem`, which takes the blank line out with it, one step of typing, and Shift+Tab gives it to `commands.tab`, which takes it with the indentation.
- **A page's commands:** `toggleInline`, `isInline`, `clearInline` (Clear Formatting, MaxPad's `ClearInline`: `formatting.takeOffInline` for each format of how text looks, bold, italic, underline, highlight, strikethrough, subscript and superscript, one after the other, applied as one step; code and links stay), `setBlockType`, `setHeadingLevel`, `makeParagraph`, `stepHeadingLevel`, `blockType`, `insertRule`, `insertTable`, `insertCodeBlock`, `insertLink`, `insertImage`, `linkAtCaret`, `select(anchor, caret)`, `replace(start, end, text)` (an edit of the host's own, one step), `inOneStep(edits)` (several edits made one step: `edits` makes them, each recorded as it is made, and the steps it recorded are then taken out of the history and one put in their place, the one replacement that makes the source after them of the source before them, `difference`, with the caret before the first and after the last; none, if the source is as it was. A host's Replace All, section 11.1), `undo`, `redo`. Events: `change` after each change of the source, `selectionchange`, `pasteother`. `version` counts the changes.
- **Standing aside:** `suspend()` while the view shows something else (the raw Markdown view,
  section 9): every listener of the controller's on the view does nothing (the view's edit
  commands are then the view's own), and it reads no caret from the view. `resume(source,
  caret, anchor)` gives the view back: the document is `source` (when it differs, one step of
  the history, its "before" the selection at `suspend`, so that one undo brings back the
  document as it was), and the view is given the paragraphs and the selection again.

------

## 9. The raw Markdown view: `rawView.js`

MaxPad's and MarkPad's View > Raw Markdown, in the model the user chose for it (2026-09-22, MaxWrite's): the document's source shown and edited in place, in the same view, as plain text. Here it is `MarkdownEditor.rawMode` (the toolbar's last button, Ctrl+Shift+R; the demo's "Show the Markdown").

- **Looking changes nothing.** A view that is left as it was gives the document back exactly,
  its history too (a redo waiting stays waiting).
- **Text changed in it becomes the document when the view is left,** as one step of the
  document's history (`controller.resume`): one undo brings the document back as it was before
  the view began.
- **While it is on it has a history of its own** (`RawHistory`): the view's own `TextEdit`s,
  undone and redone one at a time, which ends with the view.
- **Its paragraphs are the formatted view's.** A paragraph of the raw view starts at the start of the line a projected paragraph begins on (the cells of a table row share one), and holds the lines up to the next: its line endings are breaks inside it (U+2028), the last its end, so the blank line that separates two blocks is a break at the end of the first (`rawStarts`, `rawTexts`). The last paragraph keeps everything to the end of the text. So the gutter's paragraph numbers agree in both views (section 4.10), as MaxPad's and MarkPad's do.
- **Its lines' kinds** (2026-12-15, as MaxPad's `RawModeService`, its `RawView.Kinds` and `Restyle`): each paragraph's style ID is the kind of the block of the formatted view its first line is in (`rawKinds`, `rawStyleOf`: `h1`, `p`, `code-fence`, `front-matter`...; `raw` for a line in no block), which the raw look draws (section 10). After the text changes they are read again, a parse of the view's text, 150 ms after it last changes (MaxPad's at once; a burst of typing reads it once here), and the lines whose kind changed are given their new style (`restyle`, also a page's to call: `view.setParagraphStyles` with the view's `editRecorder` put away, so that it is no step of Undo, and the editor's `version` not changed by it).
- **Its paragraph types** (the gutter's names, section 4.10) are the formatted view's: the view's `paragraphLabels` is `RawMode.typeOf`, which gives each paragraph the name the formatted look gives the block its first line is in (`rawTypes`, MaxPad's `RawView.Kinds` and MarkPad's `TRawView.Kinds`: a table's row its first cell's, a delimiter row on a line of its own the header's, and the blank line between two blocks nothing). They are read again from the view's text, a parse of it, when the gutter asks after a change, so that a line's type follows what is typed in it; not at all while the gutter shows no names.
- **A place in the source is the same place in either view.** With "\n" line endings and a
  break being one character, a raw position is its paragraph's start plus its index
  (`toRaw`); once the text was edited, a position is the lengths of the paragraphs before it,
  plus one each, plus its index (`rawToSource`, and back, `rawFromSource`). The source the
  view says is its paragraphs joined by "\n", each break a "\n" (`sourceOfRaw`).
- **A break character of the document's own.** The view's break is U+2028, and a document
  may hold that character itself: read back as a break, it was a line ending after any
  change made in the raw view (2026-12-02, section 4 of
  `documents/claude-code-review-2026-12-01.md`). For such a document, and no other, the view
  holds a stand-in in its place (`standInFor(source)`: the first private-use character, from
  U+E000, that the source has not; `rawTexts` and `sourceOfRaw` take it), as long as the
  character it stands for, so that places still agree. It is shown as the browser shows a
  character with no glyph, which in a view of the source is a fair picture of an invisible
  character. What is copied or cut has the character itself (`RawMode` answers the view's
  `copy`). A line separator typed or pasted into the raw view is still a break, and a line
  ending in the document.
- **Entering** (`RawMode.enter`): the controller is suspended, the view gets the raw look
  (`RawStyleProvider`, section 10), `rawHistory` as its `editRecorder`, the paragraphs, and the
  caret and the selection where they were. The view then edits by itself: typing, Enter (a
  new line), Shift+Enter (a break, the same in the source), Backspace, Delete, Tab, paste
  (its line endings new lines), cut and copy (the selected text, breaks as line endings).
- **Leaving** (`RawMode.exit`): the caret and the anchor are mapped to the source of the
  view's text; the controller resumes with that source if it changed, or with the document as
  it was. `commit()` makes the text the document and stays in the view; `abandon()` drops it
  (a new document is being loaded). `commit()` leaves and enters, and each loads the view's
  paragraphs, at its top: it puts the caret's line back where it was on the screen, as the
  component does when the views are switched, or, the caret out of sight, the view where it
  was scrolled to (2026-12-02, finding 12 of `documents/claude-code-review-2026-12-01.md`:
  a page that saved found the view at the top and the caret out of sight).
- **The component** (section 11) keeps the place being read: the caret's line where the eye left it
  (`lineTopInView`, then `scrollToLineAt`), or, the caret out of sight, the line at the top of the window at the top (`_topLine`: the position at the top of what can be seen, as an offset in the source, put back where it was with `scrollToLineAt`). The caret's line went to the middle until 2026-12-04, MaxPad's rule of 2026-09-28 until its `677a20e` (its user's answer (b) of 2026-12-03, "keep the place"; MaxPad keeps it so when a document is opened again too, which a page cannot: it knows a file by its name alone). While the raw
  view is on, `value` is the text the view holds (in the document's line endings), `version`
  counts its edits too, `change` and `selectionchange` come from the view, `undo` and `redo`
  are the raw history's, and the formats, the paragraph types and the inserted blocks do
  nothing (their toolbar buttons are off). Setting `value` leaves the view without its text.
- **Not as in MaxPad and MarkPad:** their raw stylesheet (each kind of line in a look of its own) and their line and column in the status bar are not done here, nor the raw line-ending marks MaxPad has of its own (none were found in MarkPad's source); the formatting marks (¶ and ↵) work as in the formatted view. A line's type names its block as the formatted view does (a paragraph in a quote is a "Quote"), where MaxPad's and MarkPad's raw views name the kind alone ("Paragraph").

------

## 10. The look: `styleProvider.js` and `stylesheet.js`

The look is a stylesheet (2026-11-03, the user's answers in TO-DO.md: the editor's own stylesheet, which a page restyles only where it wants; sizes in em; the `theme` option kept). `MarkdownStyleProvider(theme)` resolves the projection's style IDs to its classes; its colors and proportions are MaxPad's and MarkPad's: headings 2, 1.69, 1.44, 1.25, 1.13 and 1.06 times the body's size, in the heading color, with a line under the first ones; code a little smaller, in a code font, on a light background; quotes in a quiet color.

- **The default stylesheet** (`MARKDOWN_CSS`, put first in the page's head once by
  `injectMarkdownStylesheet`) is in the cascade layer `mde`: any rule of a page's own
  stylesheet, outside a layer, wins over it whatever their specificity.
- **The classes.** The view's host element is `.mde-content` (`.mde-dark` too in the dark
  theme). A paragraph is `mde-content-para` and its kind's: `mde-content-p`, `-blank`,
  `-bullet`, `-numbered`, `-task`, `-image`, `-rule`, `-heading` with `-h1` to `-h6`,
  `-code-block` (with `-code-indented`), `-code-fence` (with `-code-fence-close`),
  `-html-block`, `-definition`, `-other`, `-front-matter` (with `-front-matter-fence`),
  `-table-header`, `-table-cell`, `-callout-title`; in quotes, `mde-content-in-quote` and `mde-content-q1` to
  `-q9` (its depth), in lists `mde-content-in-list` and `-l1` to `-l9`; in a callout, `mde-content-in-callout`, its kind's `mde-content-callout-<kind>` (which sets `--mde-callout-color` and `--mde-callout-icon`), and `-callout-first` and `-callout-last` where its box begins and ends. The callout's box (2026-12-06, as MaxPad's `MarkdownStyleProvider.InCallout`): its paragraphs (but a table's cells) on the color, faint (`color-mix`, a tenth, as Obsidian's), with no margins between them, room at the left for the icon (`--mde-pad-left`), the quote's bar in the color, the text in the text's color rather than a quote's quieter one; the box's first paragraph and its last with room above and below it; the title bold in the color, and its marker (the view's `vtv-marker`, an em space) drawn as the kind's icon by a mask, as a task's box is. Code and HTML in a callout are in its box, with their frame and font; a table is drawn outside it. MaxPad draws the box with a frame and a background of the view's own, and the icon as a glyph. A run's names are
  `mde-content-code`, `-highlight` (on `--mde-mark-background`, MaxPad's and MarkPad's #FFF176 in the light theme), `-underline`, `-strike`, `-sub`, `-sup`, `-html`, `-syntax`,
  `-rule-syntax`, `-concealed`, `-task-box` (with `-task-done`), and a link `-link`. A table
  is `mde-content-table`, its cells' frames `mde-content-td`. The raw view's paragraphs are
  `mde-content-raw`.
- **Front matter hidden** (2026-12-15, as MaxPad's `HideFrontMatter`): with `hideFrontMatter` (the editor's `showFrontMatter` off, its default), the front matter's styles (`front-matter`, `front-matter-fence`) are `hidden`, and the view folds their paragraphs away (section 4.11). The raw view's provider hides nothing.
- **Sizes in em**, so that the zoom scales them: the content's font size is `--mde-em`, the
  base size (`--mde-font-size`) times `--mde-zoom` (the view's `--vtv-zoom`). A page's rule in
  px does not zoom. The indent of the lists and the quotes (28 px and 14 px a level, a 3 px
  bar for each quote level, drawn with a repeating gradient in the box's background) is the
  same for every kind of paragraph in them, so it is in `--mde-em`, not in the paragraph's
  own em: the depth classes set `--mde-quotes` and `--mde-lists`, the left padding is
  `--mde-pad-left` (a kind's own room) plus those levels, and a kind with room of its own on
  the left gives it as `--mde-pad-left`.
- A fenced block of code is one framed box: the opening fence's paragraph has the frame's top
  and round top corners, the closing fence's the bottom, every line of code the sides; the
  fences' padding stays when they are collapsed, so the box has room above and below its
  code.
- A task's box is its `[ ]` or `[x]` in transparent ink over a check box drawn with a CSS
  mask in the theme's color, so that its three characters stay text.
- A character style ID is taken apart at `+`, and a run gets the classes of its names; the
  stylesheet's order lays them one on the other (a link's first).
- **Themes** (`setTheme`): `'light'`, `'dark'` (the class `mde-dark`, which the stylesheet
  restyles), or an object of values over one of them (`base: 'dark'`): `LIGHT_THEME` and
  `DARK_THEME` hold them all (fonts, size, colors, `documentWidth`, `centered`, `listIndent`,
  `paragraphSpacing`, `headingLines`...). The values a page gives are custom properties on the
  content (`--mde-heading-color`; sizes in px, scaled by the zoom), which a page's stylesheet
  may set as well; only the gutter's font size is the view's. The colors the view draws
  itself (the background, the selection, the caret, the highlights, the current line, the
  gutter's labels) are `var(--mde-...)`.
- **Where the document goes** (2026-11-03, TO-DO "Editor Document Alignment"): the page, the text's column, is `mde-content-page` (the document style's `pageClassName`), and its width and place are the stylesheet's: `max-width: calc(var(--mde-document-width) + var(--vtv-page-inset))` (720 px at 100%, 45 times `--mde-em`, the user's width of 2026-11-04; MaxPad's and MarkPad's default is 800; the view gives the room around the text, its padding and the gutter, as `--vtv-page-inset`) and `margin: var(--mde-document-margin, 0 auto)`, centered. A page's rule moves it (`.mde-content-page { margin: 0 }` puts it at the left); the theme's `documentWidth` (0 for no limit) and `centered` set those custom properties. The view then sets no width or margin of its own on the page (its base CSS has no margin either, which would win over the layer).
- **The gutter's numbers** are in the body's font at `gutterFontSize` (12) and in `paragraphNumberColor`, MaxPad's and MarkPad's magenta (#AB2899; a lighter one in the dark theme); its **names** in `paragraphTypeColor`, MaxPad's and MarkPad's green (#137A10; a lighter one in the dark theme). The names are the styles' (`Heading 1`, `Bullet`, `List`, `Check`, `Code`, `Code fence`, `Table header`, `Rule`...); a plain paragraph is named by what it is in, as MaxPad's and MarkPad's: `Quote item` (in a quote and a list), `Quote`, `List item`, or `Paragraph`. The cells of a table's body are `Table row`, the name the gutter shows once for each of its rows (2026-11-03, the user).
- **The raw view's look** (`RawStyleProvider`, MaxPad's, and MarkPad's `TRawStyleProvider`): `mde-content-raw`, the theme's code font a little smaller than the body, no margins, nothing hidden, and a light band behind the caret's line (`--mde-current-line-color`: a light yellow, a dark one in the dark theme). Its width and its centering are the formatted view's, so that switching views does not move the text sideways. **Each line in the look of its kind** (2026-12-15, as MaxPad's `RawStyleProvider` over its raw stylesheet, its user's of 2026-09-29, "each raw paragraph style should be settable", and its built-in dark raw look; MarkPad's the same): a line's style ID is its kind (section 9), and its classes those of the formatted kind with `raw-` after `mde-content-` (`mde-content-raw-heading` and `-raw-h1`, `-raw-code-block`, `-raw-code-fence`, `-raw-front-matter`, `-raw-bullet`...). The stylesheet gives them MaxPad's built-in dark look in the dark theme (the headings bold, Heading 1 in Arial at 24 of 15 and Heading 2 at 18, a block of code #BBABFF, its fences #FFAF00, front matter #F47C00) and none in the light one, as MaxPad's; a page's stylesheet restyles them, as MaxPad's raw stylesheet does its kinds.

------

## 11. The component: `MarkdownEditor.js`

`new MarkdownEditor(target, options)` puts into `target` (an element, or a selector) a root
(`.mde`: flex, as tall as its target), a toolbar if wanted, and the view; it makes the style
provider from the theme and the controller from the Markdown. Options: `markdown`, `theme`,
`toolbar` (`true`, `false`, or a list of `DEFAULT_TOOLBAR`'s items), `readOnly`,
`revealSyntax`, `revealUnfocused`, `showFormattingMarks`, `imageBase`, `openLinks`,
`prompt`, `padding`, `label`, `onChange`, `rawMode` (start in the raw Markdown view),
`showParagraphNumbers` (the gutter's numbers, section 4.10; off by default),
`showParagraphTypes` (the gutter's names; off by default), `showOutline` (collapsible
headings: the outline marks, section 4.11; off by default, the page's to offer),
`screenReader`, `typewriterScrolling` (section 4.8; off by default; a property too, as MaxPad's View > Typewriter Scrolling, which WebMark's View menu has), `focusMode` (section 4.8; off by default; a property too, as MaxPad's View > Focus Mode, which WebMark's View menu has on MaxPad's Ctrl+Shift+D, remembered), `showFrontMatter` (below; off by default), `slashCommands` (below; on by default), `emojiSuggestions` (below; on by default), `selectionBar` (below; on by default).

- **Commands by typing `/`** (2026-12-05, as MaxPad's `18134b1`; its user's answer: "It lists blocks only in Free, and every command in PRO", here all, with no Pro): a `/` typed (the view's `insertText` of it, after the controller has made the edit) at the start of a line or after white space, in a paragraph or a heading (not in code, HTML or a table, nor after an odd count of backticks on its line, in a code span), in the formatted view, opens a `SuggestionList` (`suggest.js`, new: a popup in the editor's body under the caret's line, or over it where there is no room under it, which never takes the focus) of `SLASH_COMMANDS`: the blocks, as MaxPad lists them, then the other commands, each with its key; 30 at most. What is typed after the `/` narrows it, letters and digits only (`slashMatches`: a word of its name or of its other words, `also`, begins with it, or its name written as one word does). Its keys come before the view's (the view's `key` event, cancelled): Up and Down, Enter or Tab, Escape. Taken, the `/` and what followed it go (`replace`) and the command runs there, in one step (`inOneStep`); one that asks first (Picture, Link) a step after it. Escape, a character that is neither a letter nor a digit, nothing matching, the caret moved away or the editor's focus lost closes it, the text as typed. MaxPad builds it on its `@` and `[[` lists, which the web has none of: the list is the editor's own here, and ready for others (the `:` of emoji). For a `/` alone on its line, which leaves an empty paragraph when it is taken out, the heading, list and quote commands write their marker on an empty paragraph (section 7.4). **A page's own commands** (2026-12-15, as MaxPad's `CommandSuggestions`, whose window gives it every command of its menus, by name, with where it is and its key): `pageCommands` (an option and a property: `[{ label, detail, also, run(editor), enabled() }]`, or a function giving them as `/` is typed) makes the list the blocks (the entries of `SLASH_COMMANDS` marked `block`, MaxPad's `BlockCommands`) and then the page's commands in their order (`_slashCommands`), in place of the editor's others, as MaxPad's is its blocks and its menus; one of a block's name (its `...` aside) or whose `enabled()` says false is left out, as MaxPad's `CanRun` leaves one out. Taken (`_takeSlash`), the `/` and what followed it go, the keyboard is put back in the text, and `run` is called, its edits a step of their own and the keyboard where it puts it (in a find bar, say: MaxPad's keeps its quick switcher's). WebMark gives every command of its menus (`menuCommands`: by its name without `...`, its `detail` the menus' path and its key), but the special characters, as MaxPad leaves its own lists of things out, and the items that are the editor's blocks under WebMark's names (`editorBlock`: the Paragraph menu's headings, lists, quote and code, Paragraph, and Insert's Image, Checkbox, Horizontal Rule, Table of Contents and Table), as MaxPad lists a command once.

- **Obsidian's embedded notes** (2026-12-15, as MaxPad's, its user's "Obsidian's Links and Pictures, Part 3: Notes Embedded"; MarkPad's the same; `readNote`, a page's function `(name) => markdown`, and `refreshEmbeds()`): the projection marks a paragraph that is `![[address]]` alone, at the top level, in MaxPad's flavor, of another note and not a picture (`textBlock`: `embed`, `wikiAddress` of it and the address; its text the line's syntax, hidden until the caret is on it, as a table of contents'). The controller draws it before the paragraph's text (`_viewRuns`, which every projection of a paragraph for the view goes through, the caret's too, so that the box stays while the caret is on the line; the table of contents' list now as well): `_embedOf` asks the page for the note (`readNote`), and `_notePart` reads it (a `MarkdownState` of its own) and takes the part its address names, as MaxPad's `NoteParts` (`headingIndex`: from the heading to the next of its level or a higher one; `blockParagraphs`: the block; else all of it), without front matter or comments, the first 50 paragraphs (`EMBED_LIMIT`, MaxPad's `MostEmbeddedParagraphs`; `more`, the rest counted), each as the view's paragraph (`viewRunsOf` of the note's own document); an embed inside it is its `![[...]]` as text (MaxPad shows them four deep). The parts are kept by address and text (`_embeds`), and `refreshEmbeds` draws the embeds again. The view draws `before.embed` (`_embedElement`): a box (`vtv-embed`) with the note's name, a link to it (`wikiLink`: Ctrl+click follows it, raising `hyperlinkclick`, which the editor relays as `linkclick` with `wiki`), its paragraphs' boxes (`vtv-embed-box`, filled as any box, a table's cells in a table), and "n more paragraphs"; with no paragraphs (a note the page does not give, or a part it has not), the name alone (`vtv-embed-missing`). Nothing in it is the document's: the caret does not go into it, a click in it is a click on its paragraph, and Copy has nothing of it (MaxPad's caret goes through its lines, and Copy copies them).
- **Front matter hidden, shown, made and edited** (2026-12-15, the user's answer (a) to "Front Matter Hidden, Made and Edited": "A: (a)", as MaxPad's View > YAML Front Matter, its `FrontMatterViewService`, and Paragraph > Front Matter, its `ParagraphService.FrontMatter`, its user's of 2026-09-22 and 23; MarkPad's the same): the editor's view folds what a style hides (`foldHiddenParagraphs`, section 4.11), and its style provider hides front matter (`hideFrontMatter`, section 10) while `showFrontMatter` is off, its default: the front matter's lines take no room and the caret steps over them; a caret the controller puts there (an edit's, `select`'s) the view moves on to the text after them, and the controller's `_showSelection` takes the source selection with it and shows it again there, so that typing never goes where nothing is seen. On (the option, the property, the element's `front-matter` attribute), they show as lines of code, as before. Changing it changes no document. `hasFrontMatter`, and `frontMatter`, its YAML (`frontMatterOf`), which set writes the document's (`frontMatterEdit`, one edit of the host's, `controller.replace`, the selection kept on its text; not in a read-only document or the raw view). `editFrontMatter()` (MaxPad's `FrontMatter`): `showFrontMatter` on, and the caret at the end of the front matter's first line; a document with none gets one first, `title: ` (`frontMatterEdit`), the caret at its end, one step of Undo. MaxPad's search leaves front matter out of sight unsearched; WebMark's Find does too (section 11.1). Until that day the editor showed front matter always.
- **A table of contents** (2026-12-15, as MaxPad's `[TOC]`; MarkPad's the same): the projection marks a paragraph that is `[TOC]`, `[TOC n]` or `[TOC n-m]` alone, at the top level (`textBlock`: `toc`, the levels; its text the line's syntax, hidden until the caret is on it). The controller draws the list (`_viewParagraph` gives the paragraph's first run a `before` with `toc`, `_tocLines`: the headings of those levels, the text of each, its depth, not a heading just above it with nothing but empty paragraphs between), and draws it again where the headings changed (`_refreshTocs`, after each change, by `_headingsKey`; an edit of a heading leaves the `[TOC]` paragraph as it was). The view draws it before the text (`_tocElement`: a line each, `.vtv-before` with its link, as an Obsidian link of the document to its heading, which Ctrl+click follows), and does not collapse its paragraph. Insert: `insertToc` (`blocks.insertToc`, `[TOC 2]` under a title), the `/` list and WebMark's Insert menu.
- **Links by typing "[["** (2026-12-15, as MaxPad's `LinkSuggestions`; MarkPad's the same; `linkSuggestions`, on by default): a "[" typed after another, not after "!" (a picture's), "[" or a backslash, in prose and not in a code span, in either view (`_openLinks`), opens a list (`_showLinks`, `_linkItems`): the documents the page names (`linkDocuments`, `[{ name, headings }]` or a function; WebMark gives its other open tabs, with their `headings`, the editor's new property), those whose names have what is typed, the ones starting so first; after "#", the headings of the document named, or with none named this document's; after "|", the link's own text. Taken, a standard link in place of what was typed, one step (`_takeLink`: `[text](Notes.md#slug)`, the address with spaces as `%20`, the slug GitHub's, `headingSlug`). The closing "]]" takes what is named in full, and leaves anything else as typed. MaxPad's folders, and its new document for a title none has, are not offered: a page has no folder.
- **Dates by typing "@"** (2026-12-15, as MaxPad's `DateSuggestions` and `NaturalDates`, its user's "Insert Dates with @"; MarkPad's the same; `dateSuggestions`, on by default): an "@" typed, not after a letter, a digit or another "@" (an address's), in the text of a paragraph, a heading or a cell and not in a code span, in either view (`_openDates`), opens a list once something is typed after it (`_showDates`): `naturalDates.suggestDates` of what is typed, the phrases it is the start of and what it names itself, each with `dateText` of its date (`yyyy-MM-dd`, a time after it as `HH:mm`, MaxPad's default formats; its Options' own formats are not offered). Enter, Tab or a click puts the date in place of the "@" and what followed it, one step (`_takeDate`). `naturalDates.js` is a port of MaxPad's `NaturalDates`, with no reading that depends on the computer's language (MaxPad's last resort, a date as the language writes it, is left out).
- **Emoji by name** (2026-12-06, as MaxPad's `33cbce1`, its user's TO-DO "Emoji by Name", answered here "(a)" on 2026-12-05: MaxMark's list, with a `THIRD-PARTY-NOTICES.md` giving the Unicode License, loaded only the first time `:` and two letters are typed; MarkPad's the same; `emojiSuggestions`, option and property, on by default as MaxPad's `AppSettings.EmojiSuggestions`): a `:` typed (the view's `insertText` of it, after the controller; in the raw view, whose edits are the view's own, a microtask later, once the view has made it) at the start of a line or after white space, in a paragraph, a heading or a table cell (not in code, front matter, HTML, nor in a code span), opens the `SuggestionList` of the `/` commands for the emoji (`_openEmoji`, `_showEmoji`, `_takeEmoji`): in either view, the source read where the caret is (`_sourceAtCaret`: the raw view's text, read again for where it is). From the second letter or digit (or `_`, `-`) after it, the list is the emoji of `emojiNames.js` (MaxPad's `EmojiSuggestions`): `rank` 0 for the name itself, 1 for a name that starts so, 2 for a later word of it that does, and what follows it (`matches`: "thumbs up" of "thumbs up: light skin tone"), or the name without its spaces; case and accents aside (`NFD`, its marks taken off); `_` a space; the ones taken most first (`usedEmoji`: on the page, the 100 used most remembered, where MaxPad keeps them in its settings), then by rank, then in Unicode's order; 30 at most, each `emoji  name`. Enter, Tab or a click puts the emoji in place of the `:` and what followed it (`replace`, one step of Undo; in the raw view `typeOver`, an edit of its own). Escape, a character that is no part of a name, nothing matching, the caret moved, the other view, close it. `emoji.js` is MaxPad's `Services/Emoji.txt` as it is, its header as comments and its lines in a template literal (Unicode's `emoji-test.txt`, version 18.0, its 3,963 fully-qualified emoji, about 160 KB), imported the first time a name of two letters is typed (`loadEmoji`, a dynamic `import()`), so that a page whose writers never type one never loads it; the list shows once it has come. The keycap `#️⃣`, whose line begins with `#`, is an emoji here; MaxPad's loader, which skips a line that begins with `#` as a comment, leaves it out. `THIRD-PARTY-NOTICES.md` gives its license, the Unicode License v3.
- **Auto-correct** (2026-12-15, as MaxPad's `AutoCorrections` and the WPF control's `AutoCorrect`; MarkPad's the same; `autoCorrect`, on by default, and `autoCorrections`, MaxPad's 28 to begin with, `autoCorrect.js`): the editor gives the controller what corrects a word (`controller.autoCorrect`, `correctionOf` of the list, in the word's capitals). A character typed that ends a word (white space, punctuation but an apostrophe; not a pipe in a cell), with nothing selected, in the text of a paragraph, a heading or a cell and not in a code span, puts the word before the caret right with it (`_autoCorrection`): one edit, one step, which Undo takes back whole; Enter, Shift+Enter and Tab put it right first, a step of its own. A word is letters and digits with apostrophes inside it. Not in the raw view, whose edits are the view's own.
- **Symbols as you type** (2026-12-05, as MaxPad's `1b42d42`; `symbolReplacements`, on by default): a space typed (the view's `insertText` of it, after the controller) makes the run of characters before it, back to the white space before that, its symbol where `symbolOf` (`symbols.js`, MaxPad's `SymbolReplacements`) has one: the whole of it, or for a sequence of no letters or digits its end after a letter or a digit ("Wait..." is "Wait…"), the longest first. Not where that run begins a line or a paragraph's text, not in code, HTML or a code span (an odd count of backticks before it on its line), nor in the raw view or a read-only document. The replacement is an edit of its own (`replace`), after the space's: Ctrl+Z right after takes it back. MaxPad keeps the list apart from its Auto-correct, which the web has not.

- **A flavor's commands** (2026-12-05, as MaxPad's `a8d914b`, part 2 of its user's "Markdown Flavor per Document"; MarkPad's the same): `flavor` is the document's (section 5: `'gfm'`, `'commonmark'` or `'maxmark'`), and `hasMarks(name)` whether it has the marks a command writes (`NOT_IN_FLAVOR`): GitHub's has not `'highlight'`, `'underline'`, `'sub'` or `'sup'`; CommonMark's not `'strike'`, `'table'` or `'task'` either. `toggleInline`, `setBlockType('task')` and `insertTable` do nothing for those, the toolbar shows their buttons disabled (as it refreshes, at each change and move), the `/` list leaves them out (a `SLASH_COMMANDS` entry's `marks`), and WebMark's menus and its paragraph type box turn them off (its `hasMarks`). A paste writes the flavor's marks alone (section 7.7), and rows between tabs are no table in CommonMark (section 8).

- **A link previewed** (2026-12-06, as MaxPad's `a0d863f`, its user's TO-DO "A Link Previewed", answered 2026-12-06: "5, show in a tooltip popup that fades quickly on exit"; MarkPad's `7b815e6` the same): with Ctrl (Cmd) held over a link, the view asks its host's `linkTip(link)` what to show (on a mouse move, and when Ctrl is pressed or let go over it, `_onLinkHover`), and shows it in a tooltip of its own (`vtv-link-tip`, at most 350 pixels wide, near the pointer and inside the view, the link's own `title` put away while it shows), which fades away in 150 ms when the pointer leaves the link or Ctrl is let go (`_hideLinkTip`). The editor's is `linkPreview` (`linkPreview.js`, MaxPad's `LinkService.TipOf`): for `#slug`, the heading of that slug (`headingSlug`, MaxPad's `HeadingSlug`: GitHub's, the second of a name `-1`) and its part down to the next heading of its level or a higher one, a paragraph's shown text a line, 400 characters at most cut at a word (`PREVIEW_LENGTH`); nothing for the web, nor in the raw view. An Obsidian link of this document (its `wiki`, section 6.2) previews its heading's part or its block's text, found as following it finds them (section 11; MaxPad's `WikiPreview`, its `13c3af3`). A link to another document (2026-12-15, as MaxPad's `TipOf` and `WikiPreview`, which read the file): where the page gives the document by its name (`readNote`, as for embedded notes; `_noteState` reads it), a Markdown file's link, `[x](notes.md)` (`documentOfLink`: a relative address of a `.md`, `.markdown`, `.txt` or `.text` file, as MaxPad's `IsMarkdownFile`), previews its beginning as it reads (`beginning`: no front matter, no comment) or its heading's part, and an Obsidian link to another note, `[[Notes#Plan]]`, the note's beginning, its heading's part or its block; nothing for a document the page does not give.
- **The formatting bar** (2026-12-05, as MaxPad's `8a5ed4c`, its user's TO-DO "A Formatting Bar Beside the Selection", from Beauty and Word's mini toolbar; MarkPad's the same; `selectionBar`, option and property, on by default, as MaxPad's `AppSettings.SelectionBar`): `SelectionBar` (`selectionBar.js`, MaxPad's `SelectionBar`), the editor's `formatBar`, is a bar in the editor's body, as the suggestion list is: Bold, Italic, Link, Heading 2 and Bullet list, the toolbar's icons and labels (Heading 2's MaxPad's, which the toolbar has not), each running its command (`execute`), never taking the focus (its `mousedown` cancelled, its buttons out of the Tab order), so the text keeps the keyboard and its selection. A press of the left button in the text (the scroller's `mousedown`, not on its scroll bar) and the button let go (the window's next `mouseup`, after the view's own, a timeout later, once the view has made its selection) shows it 12 pixels above the pointer and in the middle of it, inside the body (`showAt`), if there is a selection, the bar is on, the view is the formatted one, the document can be changed and no picture is chosen. The window's mouse moves fade it (`fade`: `opacityAt` the distance from it, wholly within `NEAR`, 8, gone at `REACH`, 160); a key (the view's `key`), a press in the text, the selection gone, the view's `blur`, the wheel, the raw view and a read-only document put it away. Where it is not MaxPad's: a read-only document shows none (MaxPad's would show its commands off); the right edge of the editor holds it in, where MaxPad's popup may go past it; a finger's drag, which scrolls, makes no selection to show it for (tried with the mouse only).

- **Screen reader mode** (`screenReader`, option and property): `'on'`, `'off'` or `'auto'`,
  the default, which is on while `matchMedia('(pointer: fine)')` matches (a mouse's pointer;
  a touch screen's is coarse, and its keyboard would read the text area too) and follows it
  as it changes. It sets the view's `screenReader` (section 4.7), which says whether it is
  on. Shift+Alt+F1 switches it on or off and says so (`announce`).

- **The keys** are bound in the view's `keymap`, as MaxPad's and MarkPad's where a browser leaves them to a page:

  | Keys | Command |
  | --- | --- |
  | Ctrl+Z, Ctrl+Y, Ctrl+Shift+Z | undo, redo |
  | Ctrl+B, Ctrl+I, Ctrl+U, Ctrl+Shift+X, Ctrl+\` | bold, italic, underline, strikethrough, code |
  | Ctrl+Shift+H | highlight (MaxPad's and MarkPad's, Typora's; Firefox's key for its history window, which the editor takes while it has the focus where the browser lets a page have it: not tried in Firefox) |
  | Insert | the view's overwrite mode on or off (`overwrite`, the editor's too, 'overwritechange'); Ctrl+Insert and Shift+Insert are left to the browser |
  | Ctrl+Space | `clearInline`, Clear Formatting (MaxPad's and MarkPad's; an input method may keep it, where it switches the input) |
  | Ctrl+K | a link (asked for with `prompt`) |
  | Ctrl+1 to Ctrl+6 | `setHeadingLevel` |
  | Ctrl+0 | `makeParagraph` |
  | Ctrl+Shift+=, Ctrl+Shift+- | `stepHeadingLevel` |
  | Ctrl+Shift+7, 8, 9 | numbered list, bullet list, task list |
  | Ctrl+- | bullet list, as Ctrl+Shift+8 |
  | Ctrl+Shift+Q, C, L | quote, code block, horizontal line (MaxPad's and MarkPad's keys) |
  | Ctrl+Shift+R, Shift+F12 | the raw Markdown view on or off (`toggleRawMode`; Shift+F12 is MaxPad's F12, which the browser keeps for its developer tools, with Shift: 2026-12-06, the user: "Make Shift+F12 toggle RAW mode") |
  | Alt+F10 | the focus to the toolbar (`focusToolbar`), as in the editors of the web |
  | Shift+Alt+F1 | screen reader mode on or off (`screenReader`), said through `announce` |

  A browser gives a page Ctrl+1 to Ctrl+6 before it switches tabs with them, and switches none when the page takes them; Ctrl+Shift+R too, before it reloads the page (MaxPad's and MarkPad's Ctrl+Shift+W, the formatted view, is the browser's: here Ctrl+Shift+R goes back and forth). Their Ctrl+Shift+T, \[ and \] are the browser's own, hence the other keys for the lists. The backquote, = and - keys are recognized by where they are on the keyboard (`code`), and, for a key that reports none (a virtual keyboard's), by what it types.

  **The quote, the block of code and the horizontal line** are on MaxPad's and MarkPad's own
  keys, Ctrl+Shift+Q, C and L (2026-12-02, the user, of the keys they should have: "Follow
  the conventions of MaxMark and MarkPad, in that order, BUT avoid conflicts with non-English
  characters, especially Polish, Spanish, and French"; MaxPad is named MaxMark now, and the
  two agree on all three). They were on Ctrl+Alt+Q, C and L, which are gone: Ctrl+Alt and a
  letter is AltGr and the letter, the Polish ć and ł, the German and the Latin American
  Spanish @, and a character typed with AltGr is typing and no key (section 4.7). A browser
  has uses of its own for two of the three, and what is known of them is from their
  documentation, not from a key pressed in them: Ctrl+Shift+C opens the developer tools on
  an element, a key a browser gives the page first, so the editor has it while it has the
  focus (F12 opens the tools still); Ctrl+Shift+Q does nothing in Chrome since 2018, and
  quits Firefox, which asks first: there the quote is the toolbar's. In the Claude desktop
  app's browser pane the three keys, pressed, do their commands.

  **No key of the editor's is on Ctrl and Alt.** Ctrl+Alt+0 to 6, the headings' second keys beside Ctrl+0 to 6 ("for a browser that keeps Ctrl+digits"), are gone as well (the user, 2026-12-02, asked whether they should go: "Remove them"): AltGr and a digit types a character on a Spanish keyboard (1 to 6) and on a French one (0 and 2 to 6), and they were neither MaxPad's nor MarkPad's. In a browser that keeps Ctrl and a digit for its tabs, the headings are the toolbar's list, and Ctrl+Shift+= and Ctrl+Shift+-.

  **Ctrl+- is a bullet, and the heading's level is Ctrl+Shift+= and Ctrl+Shift+-** (2026-12-04), as MaxMark's and MarkPad's since MaxMark's `7dc9b0f` (its user's "Toggle Bullet", answer (a), 2026-12-02: "Make Ctrl+- toggle bullet points (like Ctrl+Shift+]) by default"; the pair moved together from Ctrl+= and Ctrl+-). Ctrl+= is no key of the editor's, and the browser's zoom has it; so has Ctrl and the number pad's + and -, which were the pair's too until then. The = and - keys are taken by where they are (`code`, `Equal` and `Minus`), Shift or not, whatever a layout types with them, as before. Nor is any key of TinyPad's, the view's demo (`demo/tinypad.html`): the WPF control's tutorial has Ctrl+Alt+1 to 3 for its headings, and here they have no keys, only their buttons (the user, 2026-12-02, of those keys: "they should go").
- **Zoom** is Ctrl and the mouse wheel, about 2% a notch, as MaxPad's and MarkPad's (no keys); the browser's own page zoom is kept out. The toolbar's last items are MaxPad's and MarkPad's Zoom Out, the zoom itself and Zoom In (2026-11-03, TO-DO "Scaling Editor Content"): `zoomOut()` and `zoomIn()` step 10 percent of the text's own size from the whole percent, within the view's 25% to 500% (a button is off at its end); the zoom's button says it (`103%`, whatever made it, the wheel too) and puts it back at 100% (`resetZoom()`, MaxPad's and MarkPad's Actual Size). They are view items, on in a read-only document and in the raw view. `zoomchange` follows every change of `zoom`.
- **The toolbar:** buttons with inline SVG icons that do not take the focus (a click keeps
  the caret in the editor), and a list of paragraph and heading levels. After every change
  and every move of the caret it shows which formats are on, the paragraph's type, and
  whether undo and redo can be done. Its last buttons switch the view: the paragraph marks,
  the paragraph numbers, the paragraph types and the raw Markdown view, which are on in a
  read-only document too; while the raw view is on, only undo, redo and those are on. (The
  outline marks' item, `'outline'`, is such a switch too, but not in `DEFAULT_TOOLBAR`: a page
  offers it by name, or with a button of its own, as the demo does.) **From the keyboard** it
  is one Tab stop, as WAI-ARIA's toolbar is (`_rove`): one control, the last in use or the
  first that can be used, has `tabIndex` 0 and the others -1; Left and Right go to the
  control before or after (round the ends), Home and End to the first and last, skipping
  those that are off; Escape goes back to the text. Alt+F10 in the text goes to it
  (`focusToolbar()`). Its buttons, pressed with Enter or Space, put the focus back in the
  text, as a click does. **An item's name is a page's text**, the words of the element's
  `toolbar` attribute among them, and is written as text, never as markup: the editor's own
  icon and label are looked up as the tables' own keys (not `constructor`), and a name with
  no icon is a button of its text (`textContent`): a command such as `h2`. (It was put in
  by `innerHTML`, so a name made an element, and one with an event handler could have run
  script on a page that builds the attribute from text it does not control: 2026-12-02,
  finding 15 of `documents/claude-code-review-2026-12-01.md`.) A page's own button's `icon`
  is its own SVG markup, as before. **A name that is no command**, a misspelt `bolld`, is
  shown as a button that is off (2026-12-02, the user: "Show them disabled"; it was a
  button like any other, whose click threw `execute`'s error into the console): its name
  for its text, so that the page's author sees which name it is, a tooltip that says the
  name is no command, and no click. It is none of the editor's `buttons`, which
  `_refreshToolbar` turns on and off with the document's state, so it stays off, and the
  keyboard's way through the toolbar steps over it as over any control that is off.
- **The commands' names** are one list, `COMMANDS`, each name with what it does:
  `execute(name)` runs a command from it and throws for a name that is not there, and the
  toolbar asks it whether an item's name is a command (`MarkdownEditor.isCommand(name)`,
  for a page too), so that the two cannot differ.
- **The page's own buttons** (2026-11-03, the user: custom buttons with SVG glyphs that look
  like the editor's, and the page choosing which of the editor's show): an item of the
  toolbar's list may be an object, `{ name, title, icon, label, onClick, pressed, enabled,
  keepFocus }`, built by `_customButton` as the editor's buttons are (an `icon` that is not a
  whole `<svg>` goes in a 24 x 24 one, drawn in strokes as the editor's icons are; a `label`
  is text). Its click calls `onClick(editor, event)`, raises `toolbarclick` (`detail.name`,
  `detail.item`), shows the toolbar's state again and puts the focus back in the editor;
  `pressed` and `enabled` are asked at every refresh of the toolbar (`refreshToolbar()`, for
  a page whose own state changed). `toolbarItems` (get and set) is the list: setting it
  builds the toolbar again, so a page chooses which of the editor's items show, in its order.
  The demo's dark theme and read-only switches are such buttons.
- **Links:** Ctrl+click raises `linkclick` (`detail.href`, `detail.title`); unless the page
  cancels it, an `http`, `https` or `mailto` link opens in a new tab, and a link to a heading of the document, `#slug`, goes to it (2026-12-15, as MaxPad's `GoToHeading`: `headingOfLink`, `linkPreview.js`, the heading of that slug, the second of a name `-1`, as GitHub names them; the caret to the start of its text, its line at the top of the view, `_jumpTo`, as MaxPad's `GoToPlace` puts it, and so for a footnote's note and an Obsidian link of the document). Each link followed to a place of the document raises `linkfollowed` with `detail.from`, where the user was (MaxPad's `LinkService.Followed`), for a page's Go Back: a place is `place`, `{ anchor, caret, scrollTop }`, the selection by offsets in the Markdown and the text's scroll (MaxPad's `Here`), and `goToPlace(place)` comes back to it, the keyboard in the text (MaxPad's `GoTo`). The outline's section commands (2026-12-15, MaxPad's `ParagraphService.Outline`; "The Outline's commands, in parts", Part 1): `promoteSection`, `demoteSection`, `moveSection(paragraph, by)`, `deleteSection` and `selectSection`, by a heading's paragraph of the view, the controller's `sectionCommand` running blocks.js's `sectionOf` (the heading down to the next of its level or a higher one), `stepSection` (every heading of the section a level up or down, as `rewriteAll` writes a level; not past 1 or 6), `moveSection` (before the section of its level above, or after the one below, under the same heading, only for headings of the document itself, `isTopLevelHeading`; MaxPad's `MoveParagraphs`: the section's lines moved whole, it and what it passes each ending with a blank line, the document's end keeping one line ending, the caret with its text), `deleteSection` and `sectionRange`, one step of Undo each; Promote, Demote and Delete take several headings (a list: `sectionsOf`, their sections in order, none inside another's, MaxPad's `AreSections`), `deleteSection` keeping what is between them, each part ending with a blank line (MaxPad's `DeleteSections`), `sectionsMarkdown` (MaxPad's `SectionsMarkdown`) giving their Markdown for Copy, and `selectSection` selecting several that follow one another. WebMark's Outline (Part 2) picks headings (`outline`: a click, Ctrl+click besides, Shift+click a run; the keyboard staying in the pane, `toHeading`), takes keys (`outlineList`'s: Up, Down, Home, End, Shift with them, Enter to the text, F2, Alt+Shift+Left and Right, Up and Down, Ctrl+C and Ctrl+X, Ctrl+Z and Ctrl+Y), and edits a heading's text in its row (`editHeadline`, `renameHeading`: the part that differs typed over, as Replace types, one step). Part 3, its tree: each heading's `parent` and `children` (those right under it), a twisty that closes and opens it (`setClosed`; `outline.closed`, by its level and text, `outlineKey`, so that a change elsewhere leaves it), Expand All and Collapse All in the pane's caption and its menu, Fold and Unfold Current Level (that level and deeper), the arrows going through the headings in sight; beside a heading its paragraph's number while the numbers are shown (`getParagraphNumber`) and its count; a heading dragged (`beginOutlineDrag`: a line, `outline-drop`, before the heading below the pointer's middle, or at the end; Escape leaves it) moved by the editor's `moveSectionTo` (blocks.js's `moveSectionBefore`, MaxPad's `MoveParagraphs`). `goToHeading(slug)` takes the caret to the heading a slug names, as following `#slug` does, with no event: for a page that follows another document's link to this one. `internalLink(paragraph)` (2026-12-15, MaxPad's Generate Internal Link, `CopyLinkToCaret` and `CopyLinkToHeading`) gives a Markdown link to the heading of the part the caret is in, the heading it is on or the last before it, its text the selection's as it reads (in one paragraph: the projection's runs of no `owner` between its places) or the heading's (`shownLine`), its brackets escaped, its address the heading's slug counted as following counts it; given a heading's paragraph of the view, to that heading; null in the raw view, before the first heading, or for a heading of no letters or digits. The page puts it on the clipboard. Ctrl+K (`promptLink`)
  asks for the address with the link's own when the caret is in one (`linkAtCaret`), else
  with `https://`, and gives the answer to `insertLink` (section 7.4): cancelled, or just
  `https://`, it does nothing; an empty answer in a link takes the link away.
- **Obsidian's links** (2026-12-06, as MaxPad's `13c3af3`; MarkPad's `e17a955` the same): one of this document, `[[#Plan]]` or `[[#^summary]]`, is followed by the editor itself, with no event (`_goToWiki`, MaxPad's `FollowWikiLink`): the caret to the start of the text of its heading (`wikiParagraph`, `headingIndex`, MaxPad's `NoteParts.HeadingIndex`: a heading by its text in capitals or not, or by its slug; `Part#Section` the Section after the Part, else the first of its name anywhere) or of its block (`blockParagraphs`, MaxPad's `NoteParts.BlockEndingWith`: the paragraph, heading or cell whose text ends with `^summary` after a space, in capitals or not; one that is nothing but that names the block before it), nothing where there is none. One to another note raises `linkclick` with `href` the link's `target` and `detail.wiki` its `{ note, heading, block }` (the user's answer (a) of 2026-12-06), and opens no new tab: a page finds the note (WebMark among its tabs, section 11.1). The element passes `detail` on as it is.
- **A read-only document is not undone or redone:** `undo()` and `redo()` do nothing while
  `readOnly` is on (so neither do Ctrl+Z and Ctrl+Y), nor does the controller for the
  browser's Edit menu (its `undo` and `redo` events from the view).
- **Theme colors** for the frame and the toolbar are CSS variables on the root, set from the
  theme (dark or light by the background's brightness: `isDark`, which has the browser
  compute the color on the root, or on the page's root while the editor is not in the page,
  and draw it on a one-pixel canvas, so that it is told however it is written -- `#111`,
  `rgb()`, `hsl()`, `oklch()`, a name, a custom property; one it cannot tell, or a
  transparent one, is light).
- **What a page uses:** `value` (get and set), `getMarkdown`, `setMarkdown`, `version`, `selection`, `select`, `readOnly`, `theme`, `imageBase`, `copyMarkdown` (section 8), `makeCallout`, `calloutKind` and `githubCallouts` (section 7.4), `showFormattingMarks`, `zoom`, `focus`, `destroy`, `disconnect` and `connect` (for an editor whose element a page takes out and may put back: section 12), `undo`, `redo`, `canUndo`, `canRedo`, `inOneStep(edits)` (several edits of the page's one step of undo: the controller's, section 8; in the raw view, whose history is its own, they stay an edit each), `offsetAt(position)` and `positionAt(offset)` (a position of the view, `{ paragraph, index }`, as an offset in the Markdown and back: the projection's `toSource` and `toView`, and in the raw view `rawToSource` and `rawFromSource`; for a page that reads the view and changes the Markdown there), `toggleInline`, `isInline`, `setBlockType`, `setHeadingLevel`, `stepHeadingLevel`, `blockType`, `insertTable`, `insertRule`, `insertCodeBlock`, `insertLink`, `insertImage`, `promptLink`, `promptImage`, `rawMode`, `toggleRawMode`, `showParagraphNumbers`, `showParagraphTypes`, `paragraphNumber` (the caret's paragraph's, as the gutter numbers it, in either view: what a status bar says), `execute(name)`; events `change`, `selectionchange`, `linkclick`, `modechange` (the raw view on or off), `clipboardunavailable` (the view's, passed on: Shift+Delete or Ctrl+Shift+V could not use the clipboard, section 4.7).

### 11.1 An example of a page round it: WebMark (`demo/webmark.html`)

WebMark, `demo/webmark.html`, is a page round the editor made to resemble MaxMark and MarkPad, the user's two Markdown editors for Windows, whose windows are laid out alike (2026-12-02, the user: "Create a comprehensive example editor that resembles MaxMark"; and, of what is said of it: "Whenever MaxMark is mentioned, MarkPad should be, too"): their menus, toolbar, tabs, panes, find bar and status bar, in their order (MaxMark: MarkdownTools, `MaxMark/MainWindow.xaml` and `Documents/user-manual-maxmark.md`; MarkPad: `Delphi/Markdown`, `MarkPad/Documents/user-manual-markpad.md`), as far as a page can have them. Every item in it does something. What MaxMark and MarkPad have and the editor on the web does not is left out, and Help > About lists it: books, printing and PDF, exporting and importing, stylesheets and highlighted code, comparing, spelling, bookmarks, Find in Files and regular expressions, the table commands beyond Insert Table, and the Text menu beyond the case of letters and the line endings. It is an example of what a page can make of the editor's public members, not a product. **Its menus hold only what works** (2026-12-02, the user, asked whether they should also list the commands of MaxMark and MarkPad that the editor on the web lacks, greyed out: "Keep as is"). **It is named WebMark**, on the page (the constant `APP_NAME`), in its files and in these documents, and is never called MaxMark or MarkPad, neither of which it is (2026-12-02, the user: "Don't call the sample editor MaxMark! This will be confusing. Invent a new name (ask me first)"; asked for names with "Mark" in them and without "Pad", and of those put to them: "WebMark"). Until then its files were `demo/maxmark.html` and `demo/maxmark/`, and its page called itself "Markdown Editor". A web search that day found no Markdown editor called WebMark.

- **Its modules**, in `demo/webmark/`: `app.js` (the documents and their tabs, the commands, find and replace, the panes, the toolbar and the status bar), `menus.js` (the menu bar, its menus and submenus, and a menu at the pointer), `dialogs.js` (`<dialog>`s answered with promises), `files.js` (picking, reading and writing files, apart from the page that shows them) and `text.js` (what has no page in it: the text a paragraph shows, finding, the case of letters, the counts, a file's bytes as text and back; `test/webmark.test.js` tests it).
- **The modules minified** (the user, 2026-12-06: "produce a minified `VirtualTextView.js` and install that in the editor example", of the minifier: "esbuild", and then: "minify all js files that make sense to minify"): an import map in `demo/webmark.html` gives WebMark `dist/` in place of `src/` (`"../src/": "../dist/"`: every module under `src/`, by the same name under `dist/`, which imports the others by their own names, under `dist/` too), and each of its own modules' `.min.js` (theirs stay beside them, as `app.js` finds the sample and the manual from its own address); the page loads `webmark/app.min.js`. `tools/minify.bat` makes them, a batch file (the user: "don't make .ps1 files - make .bat") that downloads esbuild 0.28.2's Windows program from npm's registry the first time (`curl.exe`), takes it only if its SHA-512 is the registry's (`certutil.exe`), works out every module's SHA-256 with one PowerShell command, takes away what it made before (a module taken away leaves no copy), and runs esbuild on each module (`--minify --format=esm`): its imports and its exports' names kept, the names inside it shortened (a class's own `name` is two letters, which nothing reads), with a source map that points at the module itself, so that a browser's developer tools show the source. `src/emoji.js`, Unicode's names as data with their notice, is copied as it is. Each copy's first line says the SHA-256 of its module's text it was made from, with LF line endings, which the `minified` suite checks. The editor's 29 modules, 706,095 bytes, become 297,392 (194 KB gzipped become 106 KB); WebMark's 5, 127,655 bytes, 61,185 (38 KB, 24 KB); the source maps are 453 KB, which only developer tools fetch. Every suite passes on them: `test/index.html?minified` runs them with the same import map, put in by a script before any module loads. The other pages (the demo, TinyPad, the element's, the tests without `?minified`) load the modules themselves.
- **A document is an editor.** Each tab is a `MarkdownEditor` of its own, with no toolbar, so that it keeps its history, its caret and its place while another is in front. The one in front is in the page; the others are out of it, `disconnect()`ed, and `connect()`ed when their tab is chosen (section 12). The page's toolbar, menus and status bar act on the one in front, and are brought up to date at its `change`, `selectionchange`, `modechange` and `zoomchange`; what takes a pass over the document (the panes, the counts, an open find bar's matches) is done once, 250 ms after the last change.
- **The menus and the toolbar never take the focus** (their `mousedown` is cancelled): the caret stays in the text, and so does the syntax shown at it (an editor without the focus shows none, section 8). The keys go to an open menu first, through a listener on the document that runs before the view's own. The page's keys are answered the same way, by their chords (`keyChord`), wherever the keyboard is: Ctrl+O, Ctrl+S, Ctrl+Shift+S, Ctrl+F, Ctrl+H, F3, Shift+F3, Ctrl+G, Ctrl+Shift+E, F8, F1, Ctrl+M, F5 (Reload from Disk, in place of the browser's reload of the page, which Ctrl+R still is) and Alt+Shift+D (Date and Time, Word's key), MaxMark's and MarkPad's (F5 and Alt+Shift+D since MaxMark's `cfed45b`, 2026-12-06 here; its F6 turns off a comparison, which WebMark has not). None is on Ctrl and Alt. Their keys that a browser keeps for itself have none here: Ctrl+N (New), Ctrl+W (Close Tab), Ctrl+Tab, F11 (the browser's own full screen does the same) and F12. F10 opens the menus.
- **Find and replace** search the text as it is shown, as MaxMark's and MarkPad's do. `shownOf` gives a paragraph's text without the runs that are syntax (hidden, or shown at the caret in the syntax's style); a match is the stretches of text it covers (`stretchesOf`: "DOM is" is found in `**DOM** is`, in two stretches); every match is marked (`setHighlights`) and one selected (`view.select`). A match is replaced as the user would replace it (`view.typeOver`): the replacement typed over its first stretch, and its other stretches deleted, so that the syntax between them is the editor's to keep or to take with what it wrapped. Replace All does that for every match, the last first, in `inOneStep`: one step of undo. In the raw view the Markdown is what is shown, and so what is searched. No regular expressions.
- **The case of letters** (Text > Convert Case to) is changed in the Markdown itself. The view shows a line ending inside a paragraph as a space, like any other of the text, and typing over it joins the lines: tried that way first, a paragraph of three lines came back as one. So the page takes the stretches the view says are text, turns them into offsets in the Markdown (`offsetAt`), and makes one replacement of them (`controller.replace`): the syntax (the marks, a link's address) and every line stay as they are. In the raw view a line ending is U+2028 and of no stretch, and the text is typed over.
- **Files.** Where the browser has the File System Access API (Chrome and Edge), a file opened is saved back into itself, and Save As asks where; where it has none (Firefox, Safari), a file is picked with a file input, and saving downloads it. A file is read as bytes and its encoding told (`decodeBytes`: a byte order mark's, UTF-8, or Windows-1252 when its bytes are no UTF-8) and saved in the same (`encodeText`), so that a file opened and saved unedited is the same bytes, byte order mark included. A file that is not UTF-8 is not saved back into itself: it is saved as UTF-8, to a file the user chooses, and the user is told when it is opened. Text > EOL Conversion changes the line endings the document is saved with, which is the page's to keep (the editor's own are the ones the document was loaded with). Closing a tab with unsaved changes asks Save, Don't Save or Cancel; leaving the page with any has the browser ask. A file dropped on the documents is opened: the page's `dragover`, after the editor's, says it takes the drop (`refuseDrops`, section 4.7).
- **View > Footnotes** (2026-12-06, as MaxMark's `8427343`; MarkPad's `f19c2f1` the same): a pane among the side's (MaxMark's goes under the documents) lists the notes a reference cites, by their numbers (`footnoteRows`, from the parser's `footnotes`); a click selects the first reference (its inline's `start`), a double click the note's text (`noteOffset`).
- **File > Quick Switcher...** (Ctrl+Shift+O; 2026-12-06, as MaxMark's `9bda3c0`; MarkPad's `35a54cd` the same): a box over the top of the page (`quickSwitcher`) lists the tabs, the one in front last, by the letters typed in their order anywhere in a name (`switchMatch`, `text.js`: the best, early and together, first, the letters matched in bold); `name#head` lists that document's headings, `#` alone the one in front's; Enter or a click goes there (`activate`, `select`); Tab puts the name in the box; Shift+Enter makes a tab of the name typed, its heading the name; Escape closes. MaxMark's recent files and book or folder a page does not know.
- **View > Present as Slides** (Shift+F5; 2026-12-06, as MaxMark's `222a27f` and `1238532`; MarkPad's `9d292f4` and `f122e1d` the same): the document full screen (the browser's, `requestFullscreen`; the page's window where it will not), a slide at a time from the one the caret is in, each shown by an editor of its own that only shows it (read-only, no syntax, at 150%), its number at the bottom right; the slides are the top level's blocks between its rules (`slidesOf`, `text.js`: no front matter, definitions or comments, no empty slide, a rule in a list, a quote or a callout parting nothing). Right, Down, Space, Page Down, Enter, a click or the wheel towards you go on; Left, Up, Page Up, Backspace, a right click or the wheel away go back; Home and End; Escape, or leaving full screen, ends it, the caret where it was. A list item folds there as in the view (MaxMark's `1238532`), as it is the editor's own view.
- **Edit > Extract to New Document...** (2026-12-06, as MaxMark's `1088a28`; MarkPad's `65b0673` the same): the selection's Markdown is written to a new file and a standard link to it, `[Name](Name.md)` (`linkToFile`, `text.js`), takes its place, one step of Undo; the new document opens in a tab. MaxMark puts the file in the document's folder; a page knows no folder, so the browser's save dialog opens there (`pickSave` with `startIn` the document's handle), named as MaxMark offers (`extractName`: the text of the first heading, else of the first line, a name a file can have, `fileNameOf`), and the link is to the name chosen, as in the same folder. Off until the document is a file of the computer, in the raw view, and where the browser has no save dialog of its own (`savesInPlace`). Not tried: the save dialog cannot be driven from the browser pane.
- **A CSV or a TSV opened** (File > Open, a drop; 2026-12-05, as MaxMark's `a239087`) is a Markdown document of one table: `data.csv` becomes `data.md`, changed (`savedVersion` -1), its first row the header (`csvRows` in `text.js`: fields in quotes keep their separators and doubled quotes, their line breaks made spaces; a TSV's, or a first line's, tabs, else semicolons where the first line has more of them than commas, as Excel writes in some languages, else commas; `pipeTable` of the editor's). It keeps the CSV's handle apart (`doc.table`): Save asks where to write the `.md`, as for a new document, and leaves the CSV as it is (the browser's save dialog asks before replacing a `data.md` there); Reload from Disk reads the CSV again; the CSV opened again goes to its tab.
- **The Tasks pane** (2026-12-05, as MaxMark's `6ccc546`, `041a211` and `c64a20d`, its user's "A Tasks Pane", parts 1 and 3; View > Tas_ks, beside Links and Images, on to begin with since 2026-12-06): the task items of the document in front, read from the view (a paragraph with a run styled `task` or `task-done`, its box), each by its text as shown, the open ones first, then those done; none in the raw view. A click on a task's text goes to it (the caret after its box); a click on its box checks it, or not, as the box in the text does, one step of Undo, and goes nowhere (MaxMark's `c64a20d`: its box's click went to the task too). A task whose text has a start day after today, written as Obsidian's Tasks plugin writes one (`🛫 2026-12-10`: MaxMark's answer (a)), is left out until that day. The task's right-click menu has **Hide Until...**, which asks for the day (`parseDay` in `text.js`: `2026-12-10`, `today`, `tomorrow`, a weekday's name or `next` and one, the next one after today, `in 3 days`; nothing takes the day off, what is no day changes nothing and says so) and writes it at the end of the task's line, in place of one there (`withTaskStart`), one step of Undo, the caret where it was. Guessed, as MaxMark's: the pane's place, its access key, a done task listed after the open ones; the words a day is read from are fewer than MaxMark's `@` dates, which WebMark has not. Not here: a book's or a folder's tasks (MaxMark's part 2), WebMark having no books.
- **File > Properties** shows the document's facts, its front matter in a box of its own, and, as **Written in**, its flavor (2026-12-05, as MaxMark's `aa59676`, part 3 of its user's "Markdown Flavor per Document"; the box 2026-12-15, as MaxMark's `PropertiesDialog`, its user's of 2026-09-22; MarkPad's the same): WebMark's own, GitHub's (gfm) or CommonMark alone (commonmark). A flavor chosen rewrites the box's `markdown:` line (`withFlavor`), and a line typed in the box chooses it (`flavorIn`). OK makes the document's front matter what the box says (the editor's `frontMatter`, one step of Undo, the selection kept on its text); emptied, the document has none ("Emptied, the document has none." under the box). Off in a read-only document and in the raw view.
- **Obsidian's embedded notes** (2026-12-15, as MaxMark's, which reads the note's file): the editors' `readNote` gives the open tab of that name (`noteName`: the last part of a path, no `.md`, in capitals or not), not the tab itself; a tab coming to the front draws its embeds again (`refreshEmbeds`).
- **View > YAML Front Matter** (2026-12-15, as MaxMark's, its user's of 2026-09-23): the editors' `showFrontMatter`, for every tab, remembered (`frontMatter` of the settings); off by default, and off in a document with none. **Paragraph > Front Matter** (MaxMark's): it on, then the editor's `editFrontMatter()`; checked in a document that has some. **Find** leaves out the front matter's paragraphs while it is out of sight (MaxMark's `IsHiddenFrontMatter`).
- **Tools > Keyboard Shortcuts...** (2026-12-15, as MaxMark's, its OptimaxTools.Keyboard's `KeyboardShortcutsDialog` and `ShortcutAssignments`; MarkPad's `MarkPad.ShortcutService.pas`): every command of the menus (`SHORTCUT_COMMANDS`, as MaxMark's `KeyboardShortcuts.FromMenus`: known and called by its path, "Format > Bold", without `...`; its defaults its item's keys, the page's own, `key` and `alsoKey`, or those the editor answers itself, `shown`, which make it `editorKeys`) has the keys `demo/webmark/shortcuts.js` gives it (`ShortcutAssignments`, a port of MaxMark's: its defaults until the user gives it others, no key given to two commands, a key given taken from the command that had it, `reset`, `resetAll`, `overrides` what the `keys` setting keeps, `toJson` and `load` a file of them, `{ "keyboardShortcuts": 1, "commands": { id: [keys] } }`, as MaxMark writes its own; `parseShortcut` writes a key one way, Ctrl, Alt and Shift, then the key by MaxMark's names ("Alt+Left", "Ctrl+Esc"), and `shortcutOf` reads a key event so, by `keyChord`, a punctuation key by its place as without Shift; `isShortcut`, MaxMark's `IsValid`: a key with Ctrl or Alt, a function key, Shift+Delete or Shift+Insert, not Alt+F4 and its kin, nor Ctrl and Alt with a character, which is AltGr's). The page's key handler (on the document, before the editor) runs the command that has a key, but leaves a key the editor answers itself, while it is still its own command's, to the editor; a key that was a command's and is no one's now does nothing. The dialog (`editShortcuts`) changes a copy until OK: the commands with their keys and, for one whose keys are not its own, its own under Default (`isChanged`, `defaultKeysOf`) in bold; Changed only; a box that takes the keys pressed (all but Tab and Escape) and says which command has them; Assign, Remove, Reset, Reset All to Defaults, Save As... and Load... (`files.js`'s `pickSave`, `pickFiles` and `download` given a kind, `'shortcuts'`, a JSON file). The menus show each command's keys as they are now (`showShortcutKeys`), and so do the toolbar's tooltips (a button's `command`, `toolbarTitle`); Help > Keyboard Shortcuts lists them. The browser's own keys (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab) never reach a page, so none of them can be given.
- **Edit > Go Back and Go Forward** (Alt+Left, Alt+Right, and the toolbar's arrows; 2026-12-15, as MaxMark's, its user's of 2026-09-27 and 2026-09-28): one history for the window (`jumps`, `NavigationHistory` in `text.js`, MaxMark's: `visit` a place left, `back` and `forward` keeping the place the user is at, a jump after going back forgetting what was ahead, 100 places at most), each place a tab and its editor's `place`. A step is a link followed to a place of the document (the editor's `linkfollowed`), an Obsidian link to another note's tab (`followNote`), and a choice of the quick switcher of another tab or a heading, or of a new document (as MaxMark's `SwitchTo`); neither Go To nor the Outline makes one, as in MaxMark. Back at a place (`returnTo`, MaxMark's `Return`): its tab in front, or where the tab was closed its file opened again (`openPicked` with its handle), else a message that it is closed and had no file; then `goToPlace`. Off in the raw view, as MaxMark's. Alt+Left and Alt+Right are the browser's Back and Forward, which the page's keys take first, so that a key that has nowhere to go leaves the page where it is.
- **Generate Internal Link** (2026-12-15, as MaxMark's, on the text's right-click menu and the Outline's, for the heading right-clicked): the editor's `internalLink` on the clipboard (`copyInternalLink`; the browser's asynchronous clipboard, as Edit > Copy uses it, which a page not allowed to write it says so of), and the status bar says "Link copied", the link its tooltip, until the caret moves or the document changes (`sayState`, `status-state`, MaxMark's state text); where there is no heading to link to, a message says why. Off in the raw view.
- **A picture's right-click menu** (2026-12-15, as MaxMark's, its user's "Only the picture's" of 2026-10-03): a right click on a picture (`pictureOf`: its element, `.vtv-image`, its box's paragraph and the run it is drawn after) chooses it (`chosenPicture`) and selects its run, and the menu is the picture's (`pictureMenu`): Cut, Copy and **Copy Picture** (MaxMark's, its user's "Copy Picture on Right-Click" of 2026-12-01; `copyPicture`): the picture drawn on a canvas at its own size, an SVG at twice its size, as MaxMark's, and put on the clipboard as PNG (`ClipboardItem`, its blob a promise made as the clipboard is asked, so that the browser takes the ask as the click's); "Picture copied" in the status bar. A picture of another site that does not let the page read it taints the canvas, and is said so. MaxMark copies a bitmap too; Rename, Relink and Delete Picture are of a picture's file, which a page has not.
- **View > Backlinks** (2026-12-15, as MaxMark's, as Obsidian's backlinks): a pane among the side's (`backlinkRows`; the `backlinks` setting, off at first) lists, for the tab in front, the other open tabs' links to it under **Linked mentions** -- a Markdown link whose address is its file, an Obsidian link or an embed -- and the places that name it without a link under **Unlinked mentions**: its name without the extension, a whole word, any capitals, outside links and code (`backlinksOf`, `text.js`, over each tab's source), each by its tab's name with the line it is on. A click goes there (a step Go Back comes back from); **Link** makes an unlinked mention a link to this document in that tab (`[tour](tour.md)`, the controller's `replace`, one step of Undo there), this tab staying in front. A page reads no folder: the open tabs are the documents.

- **Obsidian's links to another note** (2026-12-06, as MaxMark's `13c3af3`; MarkPad's `e17a955` the same): WebMark takes the editor's `linkclick` with a `detail.wiki` (`followNote`) to the tab of the note's name, `.md` or not, in capitals or not, the last part of a path, and in it to the heading or the block (`wikiParagraph`, `textStartOf`); where no tab has that name, or the tab no such heading or block, it says so. MaxMark and MarkPad open the note's file, found in the document's folder or under it, which a page cannot. Copy Link Address copies an Obsidian link as itself, `[[Notes#Plan]]`, as theirs do, and the Links pane lists it once, `Notes > Plan` (its parts one link across the `#` between them).
- **A standard link to another Markdown file** (2026-12-15, as MaxMark's `LinkService.Follow`, which opens the file in a tab of its own and goes to its heading): `[x](notes.md#plan)` (`markdownFileOf`, `text.js`: a relative address of a `.md`, `.markdown`, `.mdown` or `.mkd` file, its `%20` a space, the heading after its `#`) is taken from the editor's `linkclick` (`followDocument`) to the tab of that name, its folders aside, `.md` or not, in capitals or not, as an Obsidian link's is, and in it to the heading by its slug (the editor's `goToHeading`, at the top of the view); a step Go Back comes back from. A page opens no file by itself: where no tab has that name, a message says so.
- **The panes** (Outline, Links, Images, Tasks; View > Outline on F9, as MaxMark's, since 2026-12-15: Chrome gives the page F9, and whether Firefox and Edge do, where it is their reader view, was not tried) are read from the view: a paragraph's `getOutlineLevel`, and its runs' `link` and `image`. In the raw view they say that they are of the formatted view. The status bar's place is the caret's paragraph, as the gutter numbers it, and its place in the text shown; in the raw view, its line of the Markdown and its place in that line, counted from the U+2028s of the paragraphs before it. **The counts** (2026-12-05, as MaxMark's `85e2d78`, its user's answers A1 (a) and A2 (a) of "Counts of the Selection"): the document's words, "1,234 words", and while text is selected the selection's words and characters, "56 of 1,234 words (310 characters)" (`countsSaid` in `text.js`; "1 word", "1 character"), of the text as it is shown (in the raw view, the Markdown's), as File > Properties counts them; the position no longer says how many characters are selected. The document is counted a quarter of a second after it stops changing, the selection 120 ms after it does. View > Word Count turns them off (MaxMark's Tools > Options > View; WebMark has no Options), on to begin with.
- **WebMark shows the most** (2026-12-06, the user, 2026-12-06: "Provide a better gradation that illustrates the growing capabilities of the editors, from TinyPad, to The Editor, to WebMark. WebMark should be the most powerful, illustrating as many features as possible, with paragraph numbers and styles, collapsible headings, dark theme, read-only, etc. The text sample in it should be more involved than the one in The Editor. On the other hand, TinyPad, should be the simplest of them, the bare minimum of editing capabilities. Also, make the fourth tile, to appear right after TinyPad, called Form Field and opening the element.html example."): it opens on a tour of its own, `demo/webmark/tour.md` (front matter, headings at three levels, every inline format, nested lists, tasks one of which starts in 2099 and is hidden, callouts one of which is folded, code, an aligned table, a picture beside it, `logo.svg`, links to its headings in both ways, a footnote and a comment), more involved than the editor's sample, which Help > Getting Started still opens; in the dark theme (the user, 2026-12-06: "start WebMark in dark mode"; View > Theme > System follows the system's), with the paragraphs' numbers and types, the outline marks (collapsible headings), and the Outline, Tasks and Footnotes panes shown to begin with. Its toolbar has three switches more: collapsible headings (the outline marks), the dark theme (back to following the system where the system's theme is the one asked for) and read-only (the document in front's).
- **What is kept** between visits (`localStorage`, `webmark-settings-2`): the settings a visitor has changed from the defaults (the theme, the document's width, the zoom, which bars, panes and marks are shown, the find bar's two switches, the keys given to commands in place of their own), and only those, so that a default changed later reaches whoever has not chosen otherwise. Until 2026-12-06 every setting was kept, under `webmark-settings`, which is taken away and no longer read. No document is.

------

## 12. The element: `element.js`

`<markdown-editor>` makes a `MarkdownEditor` in itself when it is put in the page.

- **Its Markdown** is its `value` attribute, or the text of a `<script type="text/markdown">`
  or `<template>` in it, or its own text, with the first and last blank lines and the
  indentation its lines share taken off (so that the Markdown can be indented in the HTML).
  `src` loads a file, and makes the file's folder where its pictures are loaded from.
- **A `<template>`** is read node by node (`templateText`): its text as text, so that a
  quote's `>` and an `&` are as written (its `innerHTML` would give `&gt;` and `&amp;`), and
  the elements the page's parser made of the HTML in it written as HTML, comments too. The
  page's parser has read it first, so an entity in it (`&lt;`) comes back as its character,
  and a `<` that begins what looks like a tag (an autolink, `<https://...>`) is an element:
  a `<script type="text/markdown">` keeps the Markdown exactly as written.
- **A form's reset** gives it back the Markdown it was given (its `value` attribute, what is
  written in it, or the document `src` loaded), as a `<textarea>` goes back to its text.
- **Attributes:** `theme`, `toolbar` (`"false"` for none, or the names of the items wanted,
  separated by spaces or commas: `"undo redo | strong em"`), `readonly`, `image-base`, `src`,
  `name`, `paragraph-numbers`, `paragraph-types`, `outline` (collapsible headings),
  `screen-reader` (`auto`, `on` or `off`), `copy-markdown` (Copy puts the Markdown on the clipboard as its text), `front-matter` (the front matter shown: `showFrontMatter`, hidden without it).
- **A form field:** it is form-associated (`ElementInternals`): a form submits its Markdown
  under its `name` (its form value set after every change), and it raises `input` and
  `change` (bubbling) after each change the user makes, and `linkclick`. As a native field's,
  they are not raised for a value a script sets, a form's reset or a `src` file
  (`_settingValue` round `editor.value`; the TO-DO's question, 2026-11-11: the native fields'
  way, so that a page that saves on `change` does not save what it has just loaded); the
  editor's own `change` is raised for every change.
- `value` and `editor` are its properties.
- **Its `src` document** (`_load`) is fetched and made its value, its default value and,
  with no `image-base`, where its pictures are loaded from. The element then raises `load`
  (`detail.src`), or, when the file cannot be loaded, `error` (`detail.src`, `detail.status`:
  the server's, or null when it gave no answer; `detail.error`), and keeps the document it
  had; neither bubbles, as an `<img>`'s do not. Only the answer to the last `src` asked for
  counts (`_asked`). (A failure was a rejection nothing caught, and of two changes of `src`
  the first file was the document when its answer came last; both seen, 2026-12-02,
  section 4 of `documents/claude-code-review-2026-12-01.md`.)
- **Taken out of the page** (`disconnectedCallback`), it keeps its editor: `editor` is the
  same object throughout, with its document, its history, its caret and all that a script
  set on it (the user, 2026-12-02: "keep the history instead", of an editor destroyed on
  the way out and another built on the way back, which a page that takes a view out and
  puts it back in separate steps, as tab panels and routers do, found empty of them). A
  microtask later, and only if the element is still out of a page then, the editor lets go
  of what holds it from outside the element (`MarkdownEditor.disconnect()`): its listener
  on `matchMedia('(pointer: fine)')`, and the view's observer of its size
  (`VirtualTextView.disconnect()`, which also takes the view to be without the focus: a
  browser tells of no blur when what has the focus leaves the page). A move within the page
  is a removal and an insertion in one call, and lets go of nothing. An element dropped for
  good is then collected with its editor. **Measured** in Chrome (the Claude desktop app's
  browser pane, 2026-12-02), with weak references and memory pressure, since a page cannot
  ask for a collection: of 25 editors of a 400-paragraph document whose hosts were dropped
  with nothing let go of, 25 were still in memory after two rounds of pressure; of 25 let
  go of, none. Of 20 with only the listener taken off, none stayed, and of 20 with only the
  observer disconnected, all 20: the listener is what held them (finding 13 of
  `documents/claude-code-review-2026-12-01.md`), and the observer is let go of for good
  measure. Of 20 `<markdown-editor>` elements made and removed, one was left after the
  second round. **In a page again** (`connectedCallback`, an editor being there already),
  `MarkdownEditor.connect()` takes the listener up again and applies screen reader mode for
  the pointer as it is now, and `VirtualTextView.connect()` observes again, lays the view
  out whole for the size it has now (out of the page nothing is laid out: `_layout` does
  nothing there, and what changed meanwhile is drawn now) and scrolls it to where it was
  (`_scrolledTo`, noted at every layout and scroll: a browser forgets how far an element
  taken out of the page was scrolled, after a move too). An attribute changed while the
  element is out is the editor's at once, as in a page, and so is a value set or a `src`
  document loaded.

------

## 13. Tests

`test/index.html` runs the tests in the browser (the project needs no Node):
`test/harness.js` gives `test`, `equal` and `ok`, runs every test, writes the failures into the
page and leaves the results in `window.testResults`. `?suites=parser,commands` runs some of
the suites; `?steps=150` makes the random test longer. A suite that cannot be loaded (its
file missing, or a module it imports, or an error in it) is a failed test of its own, "the
suite ... loads", and the other suites still run. (It was left out without a word when the
browser said "Failed to fetch", which it says of a source module renamed too, and the run
stayed clean: 2026-12-02, finding 8 of `documents/claude-code-review-2026-12-01.md`.)

The page is a column in the middle (2026-12-06, the user: "Center the content of the test/index.html and make the page a bit more pretty"): it says which run it is (its suites, the minified modules, the random test's length), with links to every suite, a longer random test and the minified modules, and the demos; "Running the tests..." until they end; then the result as a banner, green or red (the harness gives it the class `passed` or `failed`), and each failure a card, its test's name first. The stage, where the tests make their editors, keeps its 600 by 300 pixels, centered under them.

| Suite | What it checks |
| --- | --- |
| `parser.test.js` | front matter's YAML and the edit that makes it what a page wants, MaxPad's `FrontMatterSourceTests` (changed between its fences, taken out with the blank line after it, put at the top, nothing where it is so already), and the flavor its YAML says; an address written out a link, as Markdig's autolinks extension reads it (its schemes, `www.`, the punctuation at its end and the emphasis round it left out, its parentheses balanced; none after a letter, in a link's text, after an `<a>`, with no domain, an underscore in its last two segments, nothing after its scheme, a bare e-mail address, in CommonMark); a note after a list (ending it; none in an item); comments (a block to the line that closes it, blank lines in it, or to the end; one across a line in the text; a block ending a paragraph; none of Obsidian's in GitHub's flavor); footnotes (a note and its indented paragraph, numbered by first reference, one uncited with none, a reference to no note text, none in GitHub's flavor); callouts (Obsidian's form, its kind, fold mark and title; in a list item's quote and a quote's; only on a quote's first line; GitHub's in its flavor, its five kinds alone, never folded, at the top level; none in CommonMark); the block structure, lists, quotes, code, HTML, tables, front matter, definitions, line marks, inlines and their offsets; character references read in a link's, a picture's and a definition's address and title (numeric, the six names, one that is no character, an escaped ampersand, a name not read, an autolink's left); a code span's content without the space at each of its ends; `==highlight==` and `++underline++`, nested, inside a word, and `C++` as text; emphasis whose openers and closers do not meet, and a 480 KB paragraph of them parsed in under 2 s (a time that grows with its square took 4.4 s); a document's flavor read from its front matter (gfm, commonmark, any case, quoted; else MaxPad's own), and what each reads: GitHub's tables and strikethrough alone, CommonMark nothing; the flavor's line with a comment after it, a name not known, and no front matter after a rule or unclosed; a front matter made to say a flavor (MaxPad's FlavorTests): its line changed, added or taken out, a front matter made at the top or taken out when left empty, read back |
| `incremental.test.js` | a source read again in part, after thousands of random changes (characters that make and unmake every kind of block, a callout's marker among them, and a document of footnotes, read anew whole, typed and taken away) in documents of every kind, is what a whole reading makes of it: every line, mark, block, definition and paragraph, field by field; a change reads only the blocks around it; a definition makes it read whole |
| `projection.test.js` | a picture alone (its syntax hidden, a long address too; an img element; in an item), an empty heading concealed; Obsidian's links (what each shows, its ` > ` before the `#`, its syntax at the caret, a text of white space none, `\|` in a cell; none across lines, in code or in GitHub's flavor; its address a Markdown link's to the note's file, Obsidian's names beside it; a picture's description what it shows); Obsidian's pictures (at a width, a size, its own; a note no picture; none in GitHub's flavor); lists folded (an item's first paragraph heading its items and paragraphs, one with nothing under it none, a quote in an item); comments (the comment look, the delimiters syntax, a block a paragraph a line, HTML's too); footnotes (a note's style and its number, uncited none, the syntax hidden, a reference's number and its note's text); callouts (a foldable one's title heading its paragraphs, the inner callout's among them, one written `-` starting folded, one with no fold mark folding not; the style IDs of the box's paragraphs, first and last; the title after the icon's room, the marker shown with the caret on its line and the icon kept; no title the kind's name; another name of a kind; a kind not known a note; in a list item); blank lines, hidden and shown syntax (`⟦hidden⟧`, `⟨concealed⟩`; a code span's padding hidden with its backticks; a code span and an HTML tag over a line ending of a quote or an item, the next line's prefix staying hidden), styles, an empty item's style and marker being those of the items beside it, an empty line between two items being a plain empty paragraph unless it is indented as the item's text, list markers, a picture's alt (its description's plain text), an `img` element alone a picture at its size (MaxPad's cases), highlight and underline styled so, in a list item what the containers put at the start of a line hanging while it is shown (after a break, in the item's next paragraph, on a line of code, a quote's marker in an item and an item's indentation in a quote; not the item's own marker, not a line after a line ending in the line, not beyond the containers, not in no item); the white space a line starts with after a soft break hidden with the caret on it (spaces beyond the item's indentation too, in a code span too; a quote's marker shown, in an item or in none; after a line break shown, and hanging), and that every paragraph is its stretch of the source and every position maps to the source and back |
| `html.test.js` | Obsidian's links in a copy (what they show, its ` > ` included; a link to the note's file, a heading's slug after it; a heading of this document by its slug alone; a block the note's file alone; this document's block, and a heading with no slug, their text alone; read from the base) and its pictures (at their size); a copy that reads right (footnotes: the references their numbers, the notes at the end in their order, one uncited where it is; comments left out, in the text and as blocks): its text (a paragraph a line, a hard break a line, a bullet, an item's number as MaxPad writes it, cells between tabs, the front matter, the fences, a picture and a task's box left out; MaxPad's marks, and none in CommonMark) and its HTML (headings, a link, a hard break, a nested list, a task's box and no bullet, a quote's bar, code, a table's alignments and borders, a picture, a rule; a list's start and an item of two paragraphs; the formats as elements, HTML in the text as text; relative addresses made whole from a base; read back as the Markdown it was); a paste's HTML as Markdown, MaxPad's cases: a web page's headings, emphasis, links, lists, quotes, code and tables; HTML that is not well-formed; the clipboard's fragment, its addresses made whole from `SourceURL`, a script's link its text; Google Docs' styles and wrapper; Word's list paragraphs; VS Code's, and words alone, not pasted as Markdown; the document's own marks, and an `_` inside a word a `*`; a document's marks; what would be syntax escaped; a flavor's marks alone: GitHub's `~~` but no `==`, `++`, `^` or `~`, CommonMark's none, its table a paragraph a row; a document's flavor among its markers |
| `commands.test.js` | the Text menu, part 2 (Trim Trailing Space, a hard break's spaces kept; Remove Redundant White Space, an item's marker kept, not in a code span, the first of a run kept, not in code; TAB to Space; Space to TAB; Trim Trailing Space in code; EOL to Space, of lines and paragraphs, in a quote, with Trim Both); the Text menu, part 1 (Join: the caret's and the next, those selected, an item's marker and a heading's hashes, not code, not a quote's; Wrap at Column at spaces, not inside emphasis, nothing to wrap; Delete and Insert Empty Paragraphs, not inside a list; Convert Soft Line Breaks, a hard break's spaces and backslash, in a quote, none to change); the outline's section commands (a section and its lines; Demote and Promote with every heading of it; not a top-level heading promoted, nor a section with a Heading 6 demoted; Move Up and Down, the caret with its text; none of its level that way under the same heading; not past or of a heading in a quote; Delete Section, a caret in it to what followed); a table's columns resized, MaxPad's `ResizeColumns_GivesEachCellItsShare` (each cell its share, three dashes at least, in lowest terms, its colons and spacing kept; in a quote with no outer pipes; nothing for widths not one for each column or as it is; the caret after the row moved); Enter on the empty paragraph of a quote out of it (MaxPad's `ExitQuote`), Shift+Enter on a fence or a line of code (MaxPad's `SoftBreakTests`); Backspace in an empty item on its outer item's line, only its own marker (MaxPad's `TryRemoveEmptyItem`); paragraphs of different quote depths not joined, a rule not taken (MaxPad's `CanJoin`); lines of code, HTML and front matter joined by Delete and Backspace, and Backspace elsewhere only moving the caret (MaxPad's `CanJoin`); Backspace after the spaces in front of a paragraph's text, one at a time (MaxPad's `DeleteTests`); Tab and Shift+Tab at the start of a setext heading (MaxPad's `LevelTests`); every case of MaxPad's `EnterTests` of a document before and after (`ENTER_CASES`; those of its line endings and of a fence typed are elsewhere); Enter on an opening fence, MaxPad's cases (the block made at the end of one nothing closes or just typed; elsewhere the line broken); Enter in a table, MaxPad's cases (its `EnterInCell`: a row under the caret's; out of the table from the last cell of the last row, and from a blank last row, which goes); every case of MaxPad's `InlineFormattingTests` (the formats on a selection, with other constructs in it, a code span's backticks, taken off, at a caret, nothing to do, what is on, toggled twice), and its random test, that whatever the source and the selection only delimiters come and go; a caret with nothing but syntax before or after it at the start or the end of the text, for Enter, Backspace and Delete (MaxPad's `OnlySyntaxBefore` and `OnlySyntaxAfter`), and Enter in front of an item's text, a new empty item before it (its `EnterInListItem`); Tab on an empty item under the text of the item above, a blank line before it, which what is typed into it or Shift+Tab right after takes out (its `IsEmptyUnderText`); Ctrl+K in an Obsidian link (its own address: nothing; another: a link of what it shows; none: that text, escaped); each editing rule (Insert > Footnote: its label the next number no note has, its note under the notes at the end or after a blank line, after a selection, not in code; callouts made, in GitHub's form, on an empty paragraph, their kind changed, taken off by Ctrl+0 and by Quote, and the type in and round them, MaxPad's cases; Enter at the end of a callout's title, and what is typed in the empty paragraph set apart from the callout's text; Tab on bullets and numbered items among them; pipes and backslashes typed, pasted or taken out of a table cell, the row keeping its cells; a selection from the start of a heading's or an item's text taking only what it selects when deleted, cut or copied (MaxPad's rule since its revert), and the marker only with the whole text and its end; the text a selection from the very start of a line leaves on it set apart from a paragraph on the line above by Delete, Backspace, Enter and Shift+Enter, and not after a heading, a blank line, code or a table; the text that a selection of the marker alone leaves set apart the same way, and a part of the marker deleted as it is; a selection from the start of a paragraph's text to the start of a later one's taking the lines before it whole and leaving that one its marker, by Delete, Backspace and Copy, the caret at the start of its text, and one from the very start of its line, of a paragraph with nothing in front of its text or of an empty paragraph deleted as it is, with the later one's marker; text typed in a cell its row does not have making the cell, and the row's end being the end of its last cell's text where no pipe closes it; a selection across a table's cells, into a table or out of one, not typed over or deleted, and one with the whole table in it taken whole; Backspace and Delete at a line ending inside a paragraph, a quote and a list item, and at a hard break, the lines joined in one press; Backspace at the start of a quote's paragraph, a blank line put before it where it would join the line above; Delete on an empty paragraph before a heading, an item, code, a table and a rule, and on the empty last line; Enter and Shift+Enter at a line ending inside a paragraph, a quote and a list item, and at a hard break; Delete, Backspace and Enter at the end of a setext heading and of an ATX heading with closing `#`s, the underline and the `#`s staying with the heading), the formats, the paragraph types (an item with no text yet being an item to them; Ctrl+0 making any type a paragraph, an item's text set apart from a line of text above and below it, and an empty item one empty paragraph where it was, the caret in it, in MaxPad's cases), the links (made, their address changed, taken away), the pictures (their description and address escaped) and a rule, a table or a block of code put after the whole of the caret's block (code, a table, HTML, front matter; in a quote and in a list item), written with `¦` for the caret and `«...»` for a selection, as MaxPad.Editing.Tests and MarkPad's `Tests.Editing*` write theirs; a picture given a width as an img element (MaxPad's cases: a Markdown picture's address, text and title, an img's width changed and its height taken away, in a quote and a cell); an empty paragraph made a heading, an item, a task or a quote with its marker written on its line (a line ending where the line under it has text, the numbering carried on, in a quote); rows between tabs read, a pipe table of them, pasted outside a table (over a selection; not in a quote or code), and a table's cells filled from the caret's (rows added, the cells past the last column left out, a cell the row lacks made); rows between tabs as text in CommonMark; where a break waits: at a paragraph's end, before its closing syntax, after white space, with a quote's and an item's continuation; not inside the text, in a heading or over a selection; a list item made a heading or a quote out of its list (MaxPad's cases: Ctrl+1 to Ctrl+6, Ctrl+=, a task, in a quote, a quote in an item, a heading in an item at another level, the empty item under it staying one; a heading in an item made a paragraph staying the item's); a quote in an item a bullet; Ctrl+0 at once (a heading, a block of code, an item in a quote, a quote in an item, a heading in a quote split out of it, a heading, a quote and code set apart from the text round them), and again nothing |
| `view.test.js` | the view on its own: a host's fold (collapsible, starting folded, no gutter mark, its chevron after its text, a press on the chevron opening it with the caret staying, a press on its icon folding it, replaced in its place staying folded, Collapse All folding it); its editing, `TextEdit` and its replay, styles, a host doing the edits, the gutter's numbers (a table's row one, its room taken and given back) and names (outside the numbers, on their line, the host's first, a long one cut); the outline (a heading folding what it heads, the caret stepping over it, a heading replaced by its like staying collapsed, a caret put in a fold opening it); the paragraph marks (the caret before an empty paragraph's ¶ and before the ¶ of one with text, a selection drawn over both); screen reader mode (the text round the caret as shown, hidden syntax left out, a line break, the caret and a backward selection in it, five paragraphs either side, off again); `copy()`, `cut()` and `paste()` with a clipboard that writes and one that refuses (told, nothing cut or pasted, no unhandled rejection); a right-click (the text area under the pointer, the caret put outside the selection and the selection kept inside it, the menu's Copy, the text area back at the caret); `keyChord` (a letter is the one the key types on QWERTZ, AZERTY and Dvorak, a Cyrillic or a Greek layout's key and a Mac's Option with a letter the letter of its place, a digit by its place; a character typed with AltGr is no chord: Polish, German and French keys, a dead key, a Cyrillic layout's own letter, a host's Ctrl+Alt+\[); a run that hangs, after a break, drawn left of the text so that the line begins where the first does (not one inside a line, nor one with no room left of it) |
| `editor.test.js` | the outline's section commands on the editor (Demote, Move Up, one step of Undo each; what cannot be done; Select Section; Delete Section; not in a read-only document); a link to another document previewed (a Markdown file's beginning without its front matter, its heading's part, an Obsidian link's note, heading and block; none for a note not given, a heading it has not, no page's notes, the web; the editor's tooltip from `readNote`); Generate Internal Link (`internalLink`: the heading of the caret's part by its text as it reads, the second of a name `-1`, on the heading itself, the selected text, its brackets escaped, a selection over paragraphs, none before the first heading or for one of no letters, a heading given by its paragraph, not in the raw view); a link to a heading followed (the place: the selection and the scroll; `#plan` to its heading, scrolled to, `linkfollowed` with where it was; `#plan-1` the second; a heading the document has not, nothing; a note's reference; an Obsidian link of the document; a page that follows it itself; `goToPlace`; `goToHeading`, with no event); commands by typing `/` with a page's own commands (the blocks first, then the page's in its order, not the editor's others, a block once; found by its other words, with where it is and its key; one not enabled not listed; Enter taking the `/` out, the keyboard back in the text, then the command run, given the editor; none given, the editor's own); Vim keys, part 5 (the `:` line shown as it is typed, `:3` `:2` `:1` `:$` `:-1` to their lines, a key taken back, the page's command, one it does not do, Escape doing nothing, `ZZ` `ZQ` `gt` `gT`, nothing typed in the text; `/` `?` `n` `N` `*` `#` asking the page, "No search here" where it does not; `:s` on the caret's line, its pattern, replacement and flags, what was said; the ranges `%`, `2,3`, `.,$`, `.+1`, `-1,.`, `3,1` and a count; `:` in `V` and in `v` the lines selected, Normal mode after, what was said kept; the counts said, the caret on the last line replaced in, `n`, not found, `e`, `c`, `\zs`, `\u`, a flag that is none, a pattern JavaScript cannot read; an empty pattern the last looked for, `:&&` with the flags, `:s` without, `*` then `:s//` the word whole; the delimiter, a delimiter escaped, none at the end, `:substitute`, `\c` and `&&`; no page to replace, a document only read, `n` there); Vim's patterns (MaxPad's cases as JavaScript's expressions, each one JavaScript reads; `\c` and `\C`; matches, a word's edges in another script; what has no like here; the replacements, the groups, what has no like here); Vim keys, part 4 (a block by Ctrl+Q, three lines drawn and its status; `d`, `y` as a block, `I` and `$A` typed on every line, `r`, `U`, `c`); Vim keys, part 3 (`v` and its status, `w` moving its end, `o`, `d`, Normal mode after; `viw` `y`; Escape; `V` and `d`, `Vjd`; `viw` `p`; `VjJ`; `vw` `c` and Insert mode); Vim keys, part 2 (`dw` `d2w` `2dw` `x` `3x` `X` `D` `d$` `d0` `dfw` `dtw` `de` `db` `diw` `daw` `r` `3r` `~` `3~` `di(` `da"`, `cw` and `cc` then typing, `dd` `2dd` `dj`, `yy` onto the clipboard and `p` `P` a line below and above, `yw` and `P`, `J`, `x` `.` `u` Ctrl+R, `R` typing over and overwrite mode as it was, an insertion again by `.`); Vim keys, part 1 (Normal mode at first; `w` `2w` `b` `e` `$` `0` `^`, `f` `t` `F` `;` `,`, `%`, `G` `gg` `2G` `}` `{`, `j` `k`, `l` `h` within the line; a count shown; `A` `o` `O` `I` and typing, Escape back, the caret on the character typed last; a key typed as text a command; off); Obsidian's embedded notes (a heading's part, all of a note without its front matter and comments, a block, a note the page does not give a link alone; none in a quote, a list, a line of text, of a heading of the document itself, for a picture or in GitHub's flavor; drawn again as the note changed; Ctrl+click on its name relayed with the note and the heading); focus mode (off by default; the caret's paragraph and those a selection touches in focus, a table's row with its cell, nothing faded when it is off); a table's columns drawn in proportion to its delimiter row, across the text, and the view's `tablecolumnsresize` written there, drawn so, one step of Undo; front matter hidden by default (its lines folded away, a caret put there and the keys going on to the text, Backspace there changing nothing, shown and hidden again, the caret leaving it), Paragraph > Front Matter (the caret at the end of its first line; some made, one step of Undo), a page's front matter set and taken out, and the option; a table of contents (`[TOC 2]` listing the headings, its title left out, following an edit, text in a quote, inserted under a title); links by typing "[[" (this document's headings, a page's documents, a heading of one, "|" for the text, the closing "]]"); dates said in English, as MaxPad's `NaturalDates` reads them, and the list after "@" (Enter putting a date in, one step of Undo; none after a letter); Auto-correct (a typo put right with a space, punctuation and Enter, in its capitals, one step of Undo; not in code; off; a page's own list); overwrite mode (Insert on and off, typing over what follows the caret, added at a paragraph's end, a selection replaced as ever); Clear Formatting (Ctrl+Space); a format asked for on a line of no text waiting for what is typed next (MaxPad's `Pending.cs`: several, taken back, strikethrough and subscript, white space first, the delimiters' own characters, the caret moved); a fence typed above a block of code, its language too, then Enter: its own block (MaxPad's cases); Enter on a folded list item, MaxPad's `ListFoldTests` (the new item after what is folded, the item still folded, after Undo and Redo too; before its text; under an empty first line; Backspace on an empty paragraph after it); Enter in the last cell of a table out of it, one step of Undo; Tab on an empty item under the text of the item above, the blank line it puts in taken out by the first letter typed into the item or by Shift+Tab right after, and kept when something else changes first; Obsidian's links (Ctrl+click to a heading and to a block of the document; the page told of one to another note, with its names, and nothing opened; its ` > ` drawn in its link; previewed, this document's alone; its address itself at the caret); the editor in a real view, keys and typing sent to it as the browser sends them; a link previewed (GitHub's slug, a heading's part, the second of a name, the web and none nothing, cut at a word; with Ctrl the view's tooltip, no wider than 350 pixels, the link's title put away, gone when the pointer leaves); a footnote's number, raised, saying its note, Ctrl+click going to the note; the content styled by classes (no CSS of its own, a page's rule winning, the zoom, the themes); a Markdown heading edited and undone staying collapsed; the page's own toolbar buttons; a toolbar item's name written as text (markup in a name making no element and running no script, a command with no icon, `constructor`); a name that is no command shown off, with its name and a tooltip, doing nothing when clicked, still off after a read-only document and the raw view, stepped over by the keyboard, `isCommand` and `execute` agreeing, every item of the default toolbar a command; no syntax in a read-only editor, and no undo or redo in it; Ctrl+K in a link; Tab on a numbered item; screen reader mode (`auto` as the pointer is, `on` holding the formatted text, Shift+Alt+F1 switching it and saying so, `off`); the clipboard's events (copy and cut giving the text as it reads, its HTML and its Markdown, a construct with its syntax; pasted back the Markdown, from the event's data, and from its text alone the Markdown copied last, other text as itself; `copyMarkdown` the Markdown as the text; Markdown pasted, CRLF and all, one undo step; a paste into a table cell; a paste with no text -- a file on the clipboard, an empty one, Ctrl+Shift+V reading none -- leaving the selection and raising `pasteother`; no cut or paste in a read-only editor, copy still); Copy, Cut and Paste from a page's menu (the asynchronous clipboard: a `ClipboardItem` of the text as it reads and the HTML, and the Markdown where the browser keeps it; Paste the Markdown, Paste as Plain Text the text); Shift+Delete with a clipboard that refuses (the page told, nothing taken out); the frame dark on a dark background however written (a short hex, rgb, hsl, oklch, a name, a page's custom property), and in an editor made out of the page; a Mac's Cmd with the arrows, Backspace and Delete; the toolbar from the keyboard (one Tab stop, the arrows, Home, End, Alt+F10, Escape) and Escape then Tab out of the text; a file dropped on the text or the toolbar refused, a page's own listener after the editor's; Ctrl and a letter by the letter the layout types (QWERTZ's Z undoing and its Y redoing, AZERTY's Z and A, a Cyrillic layout's key by its place); AltGr and a key left to the browser to type its character, no command run, nothing of the editor's on Ctrl and Alt, with a letter or with a digit, and Ctrl and a digit the heading's key; the quote, the block of code and the line on Ctrl+Shift+Q, C and L, as the toolbar says; several edits of a page's made one step of undo (`inOneStep`: the step before them left its own, edits that leave the Markdown as it was no step, and in the raw view an edit each); a position of the view and its offset in the Markdown, there and back, in both views (`offsetAt`, `positionAt`); Delete, Backspace and Enter over a selection from the start of an item's text, what is left a paragraph of its own, and one undo taking it back with the selection; a paste of formatted text made Markdown in the document's marks, Paste as Plain Text and Ctrl+Shift+V its text; typewriter scrolling (the caret's line at the middle on a jump, a key and typing, the last line too, half the view of room below the end; off, as before); a picture clicked chosen with its frame, a corner handle dragged writing its width as one step, still chosen, a key letting it go; commands by typing "/" (the list narrowed, Enter and Tab taking a command where the "/" was, one step of Undo, Escape and typing past what matches leaving the text, nothing after a letter, in code or turned off); symbols as you type (MaxPad's sequences, whole and after a word, none inside something else; at a line's start, in a code span and in code as typed; Ctrl+Z right after; off); emoji by name (`rank` and `matches`: the name, its start, a later word and what follows it, the name without its spaces, accents aside, not inside a word; the list loaded, the keycap `#️⃣` in it; none for one letter, the one of that name first, an underscore a space, 30 at most, the one used first; in the editor: no list for one letter, the list from the second, Enter taking the emoji in place of what was typed, one step of Undo, Escape, past what matches, after a digit and in code nothing, the raw view the same, off); rows pasted outside a table and into one, before their HTML, and as text by Paste as Plain Text; a flavor's commands: in GitHub's Highlight and Underline off in the toolbar and doing nothing, Strikethrough as ever; in CommonMark's Strikethrough, the task list and the table off too; MaxPad's own, all on; the `/` list without them; the formatting bar: a selection dragged and let go shows it 12 pixels above the pointer, in its middle, held at the editor's top on the first line; its five buttons; Bold runs, the selection and the bar stay; it fades as the pointer goes away and is gone far off; a key, the selection gone and the wheel put it away; none for a click, off, read-only or in the raw view; Shift+Enter at the end of a paragraph: the break waits, the source as it was; typed after, written after the closing syntax, the breaks and the first letter one step; Backspace and Undo take it back; two of them; a move drops it; Enter drops it first; in a quote's item; a selection to the end taken out first; inside the text written at once; the view's check leaves out a waiting break's characters; in a list item, the hidden indentation of a line after a soft break takes no stop of the caret (a step left goes before the space, a step right over it, a selection too, a place inside taken to its end, typing after it) |
| `raw.test.js` | each line in the look of its kind (front matter, a heading, fences and code, a paragraph; the classes of its kind; code in the dark theme's color), following what is typed, with no step of Undo and no change of `version`, and back with Undo; the raw view's paragraphs and its map to the source (every offset there and back); looking that changes nothing; text changed in it as one undo step; a U+2028 of the document's own still one after a change in it, a place in it the same place in the source, and copied as itself; `commit()` in a long document, the caret's line staying where it was on the screen, and the view where it was scrolled to with the caret out of sight; the views switched with the caret out of sight, the line at the top of the window staying at the top, both ways; no formats in it; the paragraph numbers and types of the two views agreeing, a line's type following its text |
| `element.test.js` | `<markdown-editor>`: the Markdown in a `<template>` read as written (a quote's `>`, an `&`, its HTML); its attributes at first and changed (`readonly`, `theme`, `toolbar`, `paragraph-numbers`, `screen-reader`, `value`), `linkclick` passed on and cancelled by the page; `input` and `change` for the user's changes only (not a script's value, a reset, a `src` file), the form value after each; a form's reset bringing back the Markdown each element was given, and the form sending it; a `src` document's `load` and `error` (a 404, a server that does not answer, the document kept, no unhandled rejection) and the last `src` asked for winning over an earlier one's later answer; an element moved within the page letting go of nothing, one taken out keeping its editor and letting go a moment later of the pointer's listener and the size's observer, an attribute changed and text typed while it is out, and put back the same editor taking them up again with its theme, its caret and its history (undo and redo after the return), the form's field again; a long document scrolled, taken out and put back, scrolled to where it was, and moved at once into a narrower place, laid out for it |
| `webmark.test.js` | backlinks (`backlinksOf`: a Markdown link to the file, an Obsidian link and an embed, not the document itself; its name as a whole word in any capitals, not in code, a link or the web's; no name); a link to another Markdown file (`markdownFileOf`: its name and heading, `%20` a space, in a folder; nothing for the web, a heading of this document, a picture, an e-mail, another file); Go Back and Go Forward (`NavigationHistory`: none, back keeping the place the user is at, forward, a jump after going back forgetting what was ahead, the oldest let go); WebMark's keyboard shortcuts (`shortcuts.js`: a key written as a menu shows it and read back, what is no key; which keys can be shortcuts, not a key that types or moves, the system's, AltGr's; a key event's, a punctuation key by its place, none for a letter, a modifier or what AltGr types; each command's defaults until it is given others, a key taken from the one that had it, Reset, Reset All, what is kept, which are changed, a copy, a default that can be no key; a file of them, the commands it names, another program's, text that is none); Vim's `:s` in WebMark (`lineMatches`: the first match in each line past the syntax, every one, one over syntax its stretches either side, an empty one at each line's start before its syntax, `$` at each line's end, a line of its own, only between the indexes given, none, an empty line); the quick switcher's matching (the letters in their order, early and together first); slides (the top level between its rules, no front matter, comments or definitions, no empty one, a rule in an item parting nothing); Extract to New Document's name offered (a heading's text, a first line's, Untitled, a name a file can have) and its link (spaces and parentheses encoded);  WebMark's text module (`demo/webmark/text.js`, section 11.1): what a paragraph shows (hidden syntax and the syntax shown at the caret left out, a hard break a space), the stretches a match covers, finding with Match case and Whole word (a term is text, not a pattern), the case of letters (a line ending kept), the counts and what the status bar says of them (the selection's too, "1 word"), the line endings, and a file's bytes as text and back in UTF-8, with a byte order mark, in UTF-16 either way, and read as Windows-1252 when they are no UTF-8; a task's start day read and written as Obsidian's Tasks plugin writes it (the days a user writes, today, tomorrow, a weekday, in 3 days; none; no day); a CSV's and a TSV's rows (quotes, semicolons, tabs, a byte order mark, empty lines) and the names of such files |
| `minified.test.js` | the minified copies (section 11.1): each module's, found by the imports from `src/index.js` and WebMark's `app.js`, made from it as it is (the SHA-256 in its first line the module's), `emoji.js` copied as it is; WebMark's page loading them (its import map's `dist/` for `src/`, its own modules' `.min.js`, its `app.min.js`) |

After every command `editor.test.js` checks what MaxPad.Editing.Tests and MarkPad's `Tests.Editing*` check: the view's paragraphs are those of a fresh projection of the source (text, style and runs), and only the caret's paragraph shows syntax. Its random test does random commands (typing, Enter, Shift+Enter, Backspace, Delete, arrows, Tab, Ctrl+B) on documents of every kind, then undoes everything back to the document it began as and redoes it to the one it ended as.

A test page that the browser has not given the system's focus is told of no focus at all, so
the tests that need it send the focus events themselves.

`tools/serve.ps1` serves the folder at `http://localhost:8765/` with nothing but Windows
PowerShell (ES modules are not loaded from `file://` pages), to this machine only, and only
files inside the folder: a path is served if it begins with the folder's and a separator
(so not from a sibling folder whose name begins with this one's, `MarkdownEditor.Web2`).
Windows' HTTP layer, under `HttpListener`, already refuses a request that climbs above the
server's root (`/src/..%5C..%5C...`: 403) before the script sees it. The root, `/`, sends the
browser on to `/demo/index.html`, and a folder asked for without its last slash (`/demo`) to
the same address with it, where its `index.html` is served: a page served in place of
another address looked for what it loads beside that address, and the demo, served at `/`,
asked for `/sample.md` and loaded the server's "Not found: sample.md" as its document. The
demo now checks that answer too (2026-12-02, finding 14 of
`documents/claude-code-review-2026-12-01.md`).

The server waits for each request in steps of 100 ms (`GetContextAsync`), not in one call
that returns only when a request comes (`GetContext`), during which PowerShell does not act
on Ctrl+C: the server could be stopped only by closing its window (2026-12-02, the user:
"run-test-editor console cannot be closed with Ctrl+C or any other way than bu closing its
window"). In a console, Ctrl+C is read as a key (`TreatControlCAsInput`), as Esc is, and
stops the server between two steps; being no signal, it does not reach a batch file that ran
the server either, which goes on to its end without asking "Terminate batch job (Y/N)?".
Where its input is not a console (the browser pane's launch configuration), Ctrl+C is the
signal it was, which the steps let PowerShell act on. A port the server cannot take (another
program's) is said in one line, and the script ends with exit code 1.

`demo.bat`, at the root, opens a page of `demo/` in the default browser: the one given after the port
(`demo.bat 8765 webmark.html` opens WebMark), else the demos' page, `demo/index.html`. It first asks
for the page at `http://localhost:8765/` (or the port given as its first argument): where a server
answers, such as one another session or window started, it only opens the page. Otherwise it
runs `tools/serve.ps1` in its own window, and a PowerShell beside it opens the page as soon
as the server answers, waiting ten seconds at most; Ctrl+C or Esc stops the server, and the
batch file ends with it (a window that it opened closes), and a server that cannot start
(its port taken by another program) leaves its error on screen (`pause`).

Its history: it was `run-test.bat` (2026-12-02, the user: "create a run-test.bat in the root to run the test WebMark editor"), then `run-test-editor.bat` ("rename run-test.bat to run-test-editor.bat") and `demo-webmark.bat` (2026-12-06: "rename run-test-editor.bat to demo-webmark.bat"), which opened WebMark alone; `serve.bat` (2026-12-06: "create serve.bat in the root"), which served the folder alone, became `demo.bat` (the user, 2026-12-06: "Extract the content of demos\index.html into editor.html. Put a menu of links to the three demos (editor, tinypad, webmark) in index.html - this will be the demo landing page. Make it pretty. Rename serve.bat to demo.bat and make it display demo\index.html."), and `demo-webmark.bat` a call of it with `webmark.html`, until it was deleted (2026-12-06, the user: "delete demo-webmark.bat"). The demos' page has a tile for each demo, from the least to the most (the user, 2026-12-06: "Provide a better gradation that illustrates the growing capabilities of the editors, from TinyPad, to The Editor, to WebMark. WebMark should be the most powerful, illustrating as many features as possible, with paragraph numbers and styles, collapsible headings, dark theme, read-only, etc. The text sample in it should be more involved than the one in The Editor. On the other hand, TinyPad, should be the simplest of them, the bare minimum of editing capabilities. Also, make the fourth tile, to appear right after TinyPad, called Form Field and opening the element.html example."): TinyPad, the bare minimum; Form Field, the editor in a form (`element.html`); The Editor (`editor.html`, which was `index.html`); and WebMark, the most. Each has its step, a meter of four that fills as the demos go on, what it does in a list that grows from one to the next, and a small drawing of its window made of the page's own boxes (WebMark's dark, with numbered paragraphs, a fold mark, a callout and its panes); and a link to the tests. Light or dark as the system is, four in a row on a wide screen, two on a narrower one and one on a phone, and no animation where the system asks for less motion. The server's root goes to it.

TinyPad is the bare minimum: Undo and Redo, bold and italic, and Normal and Heading, on the bare view, with no Markdown (the tutorial's underline, its second and third headings and its saving as a `.tiny` file are left out).

------

## 14. Costs

Each edit reads and projects again only the blocks it can have changed (section 7.6); the
view is then given only what changed, and lays out only what is in view. In a document of
170 KB (6,400 lines and paragraphs), typing a character took 4 to 7 ms where reading the
whole source again took 18 to 21 ms (Chrome, on the development machine, 2026-11-04; the
same pages, `MarkdownState.incremental` on and off). Of a key near the top, the new state
took 1.7 ms (8.9 ms read whole; most of what is left is moving what follows the change), the
view's layout 2 ms, the caret and its syntax 1.3 ms, and the page's `change` listeners 1.2
ms (the demo counts the words of the whole document at every change). Loading reads it
whole: 172 KB (4,500 paragraphs) in 62 ms. What is left that grows with the document: the
lines found again, moving what follows the change, the cover of the lines by their leaves,
and comparing the paragraphs by identity -- simple loops, about a millisecond at 170 KB.

The gutter's numbers add the reading of each laid-out paragraph's baseline to every layout:
about 1 to 4 ms to a scroll's layout of that document (measured in a browser pane that was
out of sight, which slows a page several times over: the numbers are of the gutter's share,
not of the time a key takes). Measure timings with the page in sight.

**Loading the view** (2026-12-06): `VirtualTextView.js` is 164 KB, about a third of it comments, 40 KB gzipped; Chrome took 2 to 3 ms to read and run it after its download (an import of it from the local server: 5.5 ms, the download 3 ms of it). Minified (section 11.1) it is 73 KB, 22 KB gzipped. All the modules a page loads for the editor are 706 KB, 194 KB gzipped, and minified 297 KB, 106 KB gzipped (`emoji.js` aside, 164 KB, loaded the first time a name is typed after `:`).

------

## 15. Not done, and differences from MaxPad and MarkPad

- MaxPad's and MarkPad's outline panel, find and replace, stylesheet files (the raw view's too, section 9), spelling and export; code highlighting; drag and drop of text; pasting pictures; table commands beyond typing, Tab and Enter. (WebMark, the example page of section 11.1, has an outline pane and find and replace of its own, made of what the view gives a page; the editor itself has neither.)
- A document whose line endings are a mixture is saved with its first kind.
- A list marker alone after a blank line (`intro`, a blank line, `- `) is an empty list item, as the CommonMark specification reads it ("A list may start or end with an empty list item") and commonmark.js: MaxPad's and MarkPad's parsers read it as text, as Markdig does (MaxPad's test `AnEmptyItemAfterAParagraph_IsText_AsMarkdigReadsIt`), so Enter there leaves the list here and ends that paragraph there. The specification is the authority (`implementation.md`, section 4).
- Backspace at the start of a quoted paragraph of several lines (`> one`, `> two`) takes the whole paragraph out of the quote, one paragraph "one two" (`unquote`); MaxPad takes off only its first line's `>` (`TryRemoveQuoteMarker`), and "two" stays in the quote, a paragraph of its own. Kept so at the user's answer of 2026-12-15 ("A: (b)"), since MaxPad's way splits a paragraph the user only meant to take out of the quote.
- **Vim keys, in parts** (MaxPad's Tools > Vim Keys, its `VirtualTextView.Vim.cs`, `VirtualTextView.VimBlock.cs` and `VirtualTextView.VimSubstitute.cs`; MarkPad's the same), each a task of `TO-DO.md` of its name: **Part 1, Modes and Motions** (done, section 4.8): Vim's keys on and off, Normal and Insert modes, the block caret, the status, the motions with their counts; **Part 2, Operators and Changes** (done): `d` `c` `y` with a motion or a text object, `dd` `cc` `yy`, `D` `C` `Y` `s` `S` `x` `X` `r` `~`, `p` `P` with the clipboard the one register, `J`, `u` and Ctrl+R, `.`, `R`; **Part 3, Characters and Lines Selected** (done): `v` and `V`, the motions, `o`, the operators, `p`, `J` and the text objects on what is selected; **Part 4, Blocks** (done): Ctrl+V or Ctrl+Q's block, drawn by the view, with its `d` `y` `c`, `I` `A`, `r` `~` `u` `U`, `o` `O`, `$`; **Part 5, Search and the Command Line** (done): `/` `?` `n` `N` `*` `#`, the `:` line's commands, `:s` with Vim's patterns, `ZZ` `ZQ` `gt` `gT`. (First four parts, the third `v`, `V` and the block together; the block made a part of its own, 2026-12-15, as it needs a selection the view does not have yet.)
- **The Outline's commands, in parts** (MaxPad's outline panel, its manual's "The outline"; MarkPad has the same items), each a task of `TO-DO.md` of its name (2026-12-15): **Part 1, Section Commands**: the editor's commands on a heading's section (the heading and what is under it, down to the next heading of its level or a higher one), as changes of the Markdown, each one step of Undo: Promote and Demote it with every heading of its section (not a top-level heading, nor a section with a Heading 6 in it), Move Up and Move Down (before the section of its level above it, or after the one below it, under the same heading; not a heading in a quote or a list), Select, Copy, Cut and Delete Section, and Copy Heading Text; WebMark's Outline gets a right-click menu with them, Go to Heading and Generate Internal Link (2026-12-15: done). **Part 2, The Outline as an Outliner**: the pane takes the keyboard (Up and Down go from heading to heading, the text with them, Enter to the text, Part 1's keys on the heading selected there: Alt+Shift+Left, Right, Up and Down), several headings selected (Ctrl+click, Shift+click, Shift+Up and Down) for Promote, Demote, Copy, Cut and Delete, and Select when they follow one another; Edit Headline (F2, or a second click) (2026-12-15: done). **Part 3, The Outline's Tree**: a heading dragged moves its section (a line where it will go, Escape leaving it); Expand All, Collapse All, Fold and Unfold Current Level, in the tree; beside a heading, how many headings are right under it, and its paragraph's number (2026-12-15: done). (Part 2 split in two, 2026-12-15, so that each lands whole.)
- **The Text menu, in parts** (MaxPad's Text menu, its manual's "The Text menu"; MarkPad has the same items), each a task of `TO-DO.md` of its name (2026-12-15), each command a pure function of the source and the selection, one step of Undo, as the editor's commands are: **Part 1, Joining and Breaking**: Join Paragraphs, Wrap at Column, Convert Soft Line Breaks to Paragraph Breaks, Delete and Insert Empty Paragraphs, and Convert Case on the word at the caret where nothing is selected (2026-12-15: done; `src/markdown/textCommands.js`: `joinParagraphs`, as MaxPad's `CanJoin` of one block or as many quotes; `wrapAtColumn`, `breaksOf` at the last space within the column, not inside a construct, each break what Enter makes; `deleteEmptyParagraphs` and `insertEmptyParagraphs` on the blank paragraphs, in the selection or the whole document, not inside a list, a quote or a table; `convertSoftLineBreaks`, a hard break's syntax gone, a quote's blank line; the controller's `textCommand`, the editor's methods of their names, WebMark's Text menu). **Part 2, White Space**: Remove Redundant White Space and the Blank Operations (Trim Trailing, Leading, and Leading and Trailing Space, EOL to Space, Trim Both and EOL to Space, TAB to Space, Space to TAB All and Leading) (2026-12-15: done; `textCommands.js`: `blankOperation`, on each line of the text the paragraphs show, a line ending where the source's does and at a hard break, of paragraphs, headings, cells, blank lines and code, but for Remove Redundant White Space, which leaves code alone, as MaxPad's `BlankOperations` and `RedundantWhiteSpace` do; only spaces and tabs of the source change, never the Markdown's own syntax (a hard break's spaces, a list's indent) nor a code span or a picture, which are words; tab stops every four columns; `eolToSpace`, each line ending of a paragraph or a heading a space, with what marks a hard break before it and what holds the next line, and the paragraphs joined as Join Paragraphs joins them). **Part 3, Order and Prefixes**: Remove Duplicate Paragraphs, Reverse Paragraph Order, Sort Ascending and Descending, Add and Remove Prefix and Suffix.
- An editor without the focus shows no syntax (MaxPad and MarkPad show it at the caret always; section 8).
- The keys that a browser keeps are elsewhere (section 11); Ctrl+Shift+R and Shift+F12 switch the raw view both ways, MaxPad's and MarkPad's Ctrl+Shift+W and F12 being the browser's (WebMark has Ctrl+Shift+E, MaxMark's, and Shift+F12).
- Tried in Chrome only; Firefox, Safari, phone keyboards and input methods not yet.

------

## 16. Keeping this document current

This document describes the source as it is. Every change to how the editor works updates it
in the same change: what a module does, a rule of the projection or the editing, a key, an
option, an event, a test suite, a measured cost. A change that makes a section wrong is not
done until the section is right again. A change to what a user sees or a page uses (a key,
a rule of the editing, an option, a method, an event, a class) updates the
[user manual](user-manual.md) as well, and a fixed limit comes off its chapter 38.
