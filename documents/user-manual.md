# MarkdownEditor.Web User Manual

MarkdownEditor.Web is an editor for Markdown documents that runs in a web page. You write as
you would in a word processor: headings look like headings, bold text is bold, a list is a
list and a table is a table. The document stays Markdown all the while: plain text that any
Markdown tool reads, that a form can submit, and that version control can compare line by
line.

The Markdown is CommonMark, the standard definition of Markdown (<https://spec.commonmark.org>), and the editor aims to comply with it: a document means in the editor what CommonMark says it means, and what the editor writes is CommonMark, so that another Markdown tool shows it the same way. The editor also reads and writes the extensions that MaxPad and MarkPad, its Windows counterparts, use: tables, task lists, front matter, highlight, underline, strikethrough, subscript and superscript. A tool that does not know them may show them as written. Appendix A lists all of it.

It is a plain JavaScript component: no framework, no build step, nothing to install. A page
puts it in with a few lines of script, or with a `<markdown-editor>` element and no script at
all.

**Who this manual is for.**

- **Getting started** (chapters 1 to 6) is for everyone: how to see the editor working, how
  to put it in a page, and a five-minute tour of it.
- **Part I, Writing** (chapters 7 to 26), is for the people who write in the editor: what
  each key does, how each kind of Markdown is made and changed, and the views that help.
- **Part II, Building it into a page** (chapters 27 to 39), is for the developers who put the
  editor in a page: its options, methods and events, the toolbar, the looks, the
  `<markdown-editor>` element, and recipes.
- **The appendices** list the stylesheet's classes, the theme's values and the toolbar's
  items.

How the editor works inside, module by module, is in
[how-the-editor-works.md](how-the-editor-works.md). This manual says what it does.

**Conventions.**

- Keys are written as on Windows: Ctrl+B. On a Mac, Cmd does what Ctrl does.
- In the examples, `¦` is the caret, and `«` and `»` are the ends of a selection. They are
  not typed.
- An example shows the Markdown the editor holds, before and after. What you see on the
  screen is that Markdown, formatted.

------

## Contents

**Getting started**

1. [What you need](#1-what-you-need)
2. [Seeing it work](#2-seeing-it-work)
3. [Putting an editor in a page](#3-putting-an-editor-in-a-page)
4. [Getting the Markdown back](#4-getting-the-markdown-back)
5. [No script at all: the element](#5-no-script-at-all-the-element)
6. [A five-minute tour](#6-a-five-minute-tour)

**Part I: Writing**

7. [What you see and what is written](#7-what-you-see-and-what-is-written)
8. [The toolbar](#8-the-toolbar)
9. [Moving, selecting and deleting](#9-moving-selecting-and-deleting)
10. [Paragraphs and line breaks](#10-paragraphs-and-line-breaks)
11. [Headings](#11-headings)
12. [Bold, italic and the other
    character formats](#12-bold-italic-and-the-other-character-formats)
13. [Lists](#13-lists)
14. [Task lists](#14-task-lists)
15. [Quotes](#15-quotes)
16. [Code](#16-code)
17. [Links](#17-links)
18. [Pictures](#18-pictures)
19. [Tables](#19-tables)
20. [Lines, front matter, HTML and the rest](#20-lines-front-matter-html-and-the-rest)
21. [Undo and redo](#21-undo-and-redo)
22. [Copy, cut and paste](#22-copy-cut-and-paste)
23. [The raw Markdown view](#23-the-raw-markdown-view)
24. [Paragraph marks, numbers, types and
    the outline](#24-paragraph-marks-numbers-types-and-the-outline)
25. [Zoom](#25-zoom)
26. [Keyboard reference](#26-keyboard-reference)

**Part II: Building it into a page**

27. [Options](#27-options)
28. [The document: value, version and
    selection](#28-the-document-value-version-and-selection)
29. [Commands](#29-commands)
30. [Events](#30-events)
31. [The toolbar: choosing items, adding
    your own](#31-the-toolbar-choosing-items-adding-your-own)
32. [Asking for addresses](#32-asking-for-addresses)
33. [Links and pictures](#33-links-and-pictures)
34. [Read-only documents](#34-read-only-documents)
35. [Looks: themes and stylesheets](#35-looks-themes-and-stylesheets)
36. [The markdown-editor element](#36-the-markdown-editor-element)
37. [Recipes](#37-recipes)
38. [Limits and what is not done yet](#38-limits-and-what-is-not-done-yet)
39. [Troubleshooting](#39-troubleshooting)

**Appendices**

- [A. Markdown reference](#a-markdown-reference)
- [B. Stylesheet classes](#b-stylesheet-classes)
- [C. Theme values](#c-theme-values)
- [D. Toolbar items](#d-toolbar-items)

------

# Getting started

## 1. What you need

- **A current browser.** The editor has been tried in Chrome. Firefox and Safari have not
  been tried yet (chapter 38).
- **A web server for your page.** The editor is a set of JavaScript modules, and browsers do
  not load modules into a page opened from a file (`file://`). Any static web server does.
- **The `src` folder** of this repository. Copy it into your site, or serve this folder as it
  is. There is no package to install, no build step and no other library. The names of the emoji (`src/emoji.js`, chapter 10.5) are Unicode's: keep `THIRD-PARTY-NOTICES.md`, which gives their license, with it. The editor is there minified too, in the `dist` folder, the same modules by the same names in about 300 KB where `src` has 700: a page can use it in place of `src` (chapter 37.12).

## 2. Seeing it work

On Windows, with nothing installed, run `demo.bat` in the repository's folder, or double-click it:

```bat
demo.bat
```

It serves the folder at `http://localhost:8765/` in its window, until you press Ctrl+C or Esc, and opens the demos' page in the default browser: a tile for each demo, from the least to the most, TinyPad, the form field, the editor and WebMark. Where a server answers at that address already, it only opens the page. `demo.bat 8800` uses another port, and `demo.bat 8765 webmark.html` opens WebMark, the example editor, in place of the demos' page (any page of the `demo` folder, given after the port). (It runs `tools/serve.ps1`, which needs nothing but Windows PowerShell.) Any other static server works as well, for example Python's:

```bash
python -m http.server 8765
```

Then open these pages:

| Page | What it shows |
| --- | --- |
| <http://localhost:8765/demo/index.html> | The demos' page: a tile for each demo, from the least to the most, each with what it does, and a link to the tests. The server's own address, `http://localhost:8765/`, goes there. |
| <http://localhost:8765/demo/tinypad.html> | TinyPad, the bare minimum: the text view the editor is built on, used on its own as a small word processor, with no Markdown: typing, undo and redo, bold, italic and a heading. |
| <http://localhost:8765/demo/element.html> | Form Field: `<markdown-editor>` as a field of a form, and what the form submits. |
| <http://localhost:8765/demo/editor.html> | The Editor, with its whole toolbar and three buttons of the page's own: collapsible headings, a dark theme and read-only. A status bar, and a Download .md button. |
| <http://localhost:8765/demo/webmark.html> | WebMark, the most of them: a whole editor round the component, made to resemble MaxMark and MarkPad, with menus, a toolbar, tabs for several documents, an outline, a tasks pane, find and replace, a status bar, and files opened and saved. It opens in the dark theme (View > Theme > System follows your system's), on a tour of what it does, with the paragraphs' numbers and types, collapsible headings, and the outline, tasks and footnotes panes shown; its toolbar switches collapsible headings, the dark theme and read-only. |
| <http://localhost:8765/test/index.html> | The tests. |

In the editor's demo, `window.editor` is the editor: you can try every method of Part II in the
browser's console.

**WebMark's find bar** (Ctrl+F, and Ctrl+H for Replace) finds the text as it is shown, as MaxMark's and MarkPad's do: the Markdown marks are left out, so `DOM is` is found in `**DOM** is`; in the raw view it looks at the Markdown. **Match case** (Aa) and **Whole word** (W) narrow it, and **Regular expression** (`.*`) looks for what you type as a regular expression: `\d+` finds numbers, `colou?r` both spellings, `^#` a `#` at the start of a paragraph. A match never runs past the end of a paragraph. The replacement can name the groups: with `(\w+)@(\w+)` found, `$2: $1` turns `jane@example` into `example: jane`; `${name}` is what a group written `(?<name>...)` found, `$&` the whole match, and `$$` a dollar sign. A pattern that is not one is said in the find bar. The three switches are remembered.

**Search > Find in Files...** (Ctrl+Shift+F) looks for a term in every tab open in WebMark at once, as it is now, unsaved changes and all (a web page has no folder of files to search). Match case, Whole word and Regular expression work as in the find bar. Each tab's Markdown is searched line by line, as the raw view shows it. The matches are listed in the **Find Results** pane, which the search shows (View > Find Results shows and hides it): each tab with how many matches it has, and under it each match, its line with the match in bold. A click on a match brings its tab to the front with the match selected. The bin clears the results, and the X closes the pane.

**File > Export As...** in WebMark writes a copy of the document as a web page (`.html`): one file, with its look in it, its headings, lists, tables, pictures, links and formatting; its title is the front matter's `title:`, or its first heading. It is a copy: the document stays as it was. **File > Print...** (Ctrl+P) prints the document through your browser's own print, whose dialog shows the pages first and can save them as a PDF; it prints the whole document, black on white, as Export As writes it (in the raw view, the Markdown). A page has the HTML as the editor's `readableHtml(markdown)`, which `index.js` exports. MaxMark's and MarkPad's other kinds, RTF, Word and e-books, are not offered: Word and the other office programs open the web page, and the print dialog saves a PDF.

**Compare > Compare with Saved Version** (F7) in WebMark shows what you have changed since the document was opened or last saved, in the text itself, as MaxMark and MarkPad do: a paragraph you added stands on light green; one you changed on light green too, its new words on a stronger green, with the paragraph as the file has it above it on light red, its words that are gone on a stronger red; one you removed on light red where it was. What you type is marked as you type it; what is on red is not the document's, and the caret does not go into it. The status bar says how much differs. **Next Difference** (Alt+Down) and **Previous Difference** (Alt+Up) go from one to the next; F7 again, or Turn Comparison Off, ends it. A document with no file has no saved version. **Compare with File...** compares with a Markdown file you pick, which is not opened, and **Compare with Open Document** with another tab, as it is when you come back to this one; one comparison at a time, the status bar naming what it is with. A page has it as the editor's `compareWith(markdown, label)`, `comparison` and `nextDifference(by)`.

**Bookmarks.** **Insert > Bookmark...** (Ctrl+Shift+F5) in WebMark marks the place at the caret by a name you give it, as MaxMark's and MarkPad's do: one word that no other bookmark of the document has (a name made from the text there is offered); give it the name of one there is already, and WebMark offers to move that one here. A paragraph with a bookmark has a small blue ribbon at the left of its first line; point at it to see the bookmark's name. **View > Bookmarks** lists them, each with the start of the text it is at: a click on one goes to it; the + on its caption makes one at the caret, the − deletes the one chosen, and the bin clears them all, after asking; a right click on one renames or deletes it. A bookmark moves with the text as you write, undo and edit the raw Markdown. Markdown has no bookmarks, so they are not in the file: in WebMark they last while the tab is open, and through File > Reload from Disk, found again by the words of their lines even where another program changed the text before them. They are not kept between visits: closing the tab or the page lets them go. MaxMark and MarkPad keep them beside the file, which a web page cannot, and open them again with it: a known difference (chapter 38).

**WebMark keeps your unsaved changes**, as MaxMark and MarkPad do: every two minutes, and whenever its page is hidden, it keeps a copy of each document's unsaved changes in the browser's own storage, never in your files. Saving a document or closing it removes its copy, and so does leaving the page once the browser has asked about the unsaved changes. If the page ends without that (the browser crashed or ended it, the computer stopped), the next WebMark you open lists what it kept and asks whether to recover it: **Yes** opens each document in a tab, with your changes, not yet saved, and one that had a file still has it, where the browser keeps a file's handle (Chrome, Edge); **No** lets the changes go. A WebMark open in another tab keeps its own, and never offers yours.

**File > AutoSave** (off to begin with) saves a document that has a file by itself, as MaxMark's and MarkPad's do: ten seconds after you stop typing, when you turn to another tab, another browser tab or another program, and when you close its tab, instead of asking. It works only where the browser saves a file into itself (Chrome, Edge), and it does not save a document with no file yet, a read-only one, one in the raw Markdown view, one made from a CSV or recovered, until you have saved it yourself once. The browser asks before the page may write a file you opened, and it asks only when you click or press a key: so a file you opened is saved by itself once you have saved it yourself. If saving fails, WebMark says so once and leaves that document until you save it. Leaving the page still asks about unsaved changes, since a page cannot finish writing a file as it closes.

**A document's own pictures**, the files beside it it points at (`notes.images/shot.png`), WebMark shows from the document's folder, as MaxMark and MarkPad show them. The browser lets it read a folder only once you have picked it, and asks again on a later visit: so until it may, a bar at the top says the pictures are in the document's folder, and its **Show Pictures** asks the browser (or for the folder, the first time) and shows them. **Insert > Image From File...** in WebMark picks a picture and puts a copy of it in the document's pictures' folder, as MaxMark and MarkPad do, by its own name; **Insert > Image...** asks for an address and copies nothing. **Pictures pasted or dropped** on a document in WebMark go into its pictures' folder, beside it and named after it, as MaxMark and MarkPad keep them: `notes.md` has `notes.images`. A screenshot or a picture copied is saved there as `pasted.png` (or `pasted-2.png`...), a picture file dropped by its own name, and the document points at it, `![pasted](notes.images/pasted.png)`, at the caret, or where you dropped it. The browser lets a page write only in a folder you pick, so the first time WebMark asks you to pick the document's folder (or one round it), and remembers it. A document never saved is asked to be saved first. In Chrome and Edge only; elsewhere a picture is refused.

**File > Open Recent** in WebMark lists the files you opened last, newest first, as MaxMark's and MarkPad's do; a file you save under a new name, or whose tab you close, goes to the top of it too. Choose one to open it again; **Reopen All Recent Files** opens each of them that is still there, the newest in front, and **Clear Recent Files** forgets them. With **Tools > Reopen last document at startup** checked (the default), WebMark opens again the documents you had open when you last left the page, each where you were in it, the one that was in front in front. **File > Quick Switcher...** (Ctrl+Shift+O) lists them too, after the open tabs. All this only where the browser lets a page keep a file (Chrome, Edge), and the browser asks before the page may read a file again on a new visit, unless you once chose to allow the site on every visit: so the documents it will not let WebMark read without asking wait for a bar at the top of the page, **Reopen the 3 documents of your last visit**, whose **Reopen** asks the browser and opens them; its X lets them go. A file that is no longer there is taken off the list (and said so).

**When another program changes the file** of a document open in WebMark, it notices within two seconds, or when you come back to the page, as MaxMark and MarkPad do (only where the browser keeps a file's handle: Chrome, Edge). With **Tools > Read changed files again without asking** checked (the default), a document with no unsaved changes is simply read again, even while you are in another tab or another program: the status bar says **Reloaded** until you change it, and a pale yellow notice at the top says so too, fading away within a few seconds once you are in the page (or click its X); for a tab behind another, the notice comes when you turn to it. A document with unsaved changes asks, once you are in the page and it is in front: **Merge** keeps both, the file's changes and yours, as one step of Undo, and shows what the merge changed against your text before it (Compare, below); **Read Again** takes the file as it is; or **Keep Mine** keeps your text, WebMark does not ask again about later changes, and **Save** asks first whether to save over the changes made outside, while AutoSave leaves the document alone. When the file has been deleted or moved, WebMark says so, and the document stays open as it is.

## 3. Putting an editor in a page

A whole page, with an editor in it:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>My editor</title>
</head>
<body>
  <div id="editor" style="height: 480px"></div>

  <script type="module">
    import { MarkdownEditor } from './src/index.js';

    const editor = new MarkdownEditor('#editor', {
      markdown: '# Hello\n\nSome **bold** text.',
    });
    editor.focus();
  </script>
</body>
</html>
```

Three things to know:

1. **Give the element a height.** The editor fills the element it is put in, and scrolls
   inside it. (It is never shorter than 200 px.) Any CSS height works: `height: 100%` in a
   flex layout, `height: 60vh`, or a fixed one.
2. **Import from where `src` is**, relative to the page: `./src/index.js`,
   `/js/markdown-editor/index.js`, or wherever you put the folder.
3. **Nothing else goes in the page.** The editor puts its own stylesheet in the page's head.

The first argument is the element, or a CSS selector of it. The second, the options, may be
left out: an empty document with the whole toolbar. Chapter 27 lists every option.

```js
const element = document.querySelector('.notes');
const editor = new MarkdownEditor(element, {
  markdown: savedNotes,
  theme: 'dark',
  toolbar: ['undo', 'redo', '|', 'strong', 'em', 'link'],
});
```

## 4. Getting the Markdown back

`value` is the document, as Markdown. Read it to save it; set it to load another document.

```js
const markdown = editor.value;   // the Markdown, a string
editor.value = '# Another one';  // loads a new document (undo starts over)
```

The editor raises `change` after every change, and `version` counts the changes: keep the
version you saved, and the document is unsaved while the two differ.

```js
let savedVersion = editor.version;

editor.addEventListener('change', () => {
  const unsaved = editor.version !== savedVersion;
  document.title = (unsaved ? '* ' : '') + 'My document';
});

async function save() {
  await fetch('/api/document', { method: 'PUT', body: editor.value });
  savedVersion = editor.version;
}
```

Loading a document from the server:

```js
const response = await fetch('notes/today.md');
editor.value = await response.text();
```

**Line endings are kept.** The editor takes the line ending of a document from its first line
(Windows CRLF, Unix LF or old Mac CR) and gives the document back in it. A document you open
and save without changing it comes back exactly as it was, byte for byte.

## 5. No script at all: the element

Load the module once, and write `<markdown-editor>` where an editor goes. Its Markdown is
written inside it, in a `<script type="text/markdown">` (so that the browser leaves it
alone). The indentation its lines share is taken off, so it can be indented with the HTML.

```html
<script type="module" src="./src/index.js"></script>

<form method="post" action="/posts">
  <input name="title" value="Release notes">

  <markdown-editor name="body" style="height: 320px">
    <script type="text/markdown">
      ## What's new

      - **Faster** loading
      - [ ] Write the *documentation*
    </script>
  </markdown-editor>

  <button>Publish</button>
</form>
```

The element is a field of its form, as a `<textarea>` is: the form submits `title` and
`body`, and `body` is the Markdown. Chapter 36 has its attributes, properties and events.

An editor that loads a file:

```html
<markdown-editor src="docs/guide.md" style="height: 70vh"></markdown-editor>
```

## 6. A five-minute tour

Open the demo (chapter 2) and try these.

1. **The syntax at the caret.** Click in the heading at the top. Its `#` shows in front of
   it: that is its Markdown. Click in another paragraph and it hides again.
2. **Bold.** Double-click a word and press Ctrl+B. The word is bold. Click in it: `**` shows
   on either side, because the document now holds `**word**`.
3. **A list.** Put the caret at the end of a paragraph, press Enter, and type `- ` and a few
   words. The paragraph is a bullet now. Press Enter for the next item; press Enter on an
   empty item to leave the list.
4. **A heading.** In a paragraph, press Ctrl+2: it is Heading 2. Ctrl+0 makes it a paragraph
   again.
5. **A table.** Click the toolbar's table button. Type in the selected cell, press Tab to go
   to the next one, and Enter to add a row.
6. **The Markdown itself.** Press Ctrl+Shift+R (or Shift+F12). The editor shows the Markdown as plain text,
   which you can edit. Press it again to go back.
7. **Undo.** Press Ctrl+Z a few times: each step comes back, all the way to the document you
   began with. Ctrl+Y redoes.

------

# Part I: Writing

## 7. What you see and what is written

### 7.1 Formatted text that stays Markdown

The editor shows each part of the document as what it means: a heading large, bold text
bold, a list with its bullets, a table as a table, a picture as the picture. The Markdown
characters that make them, the *syntax* (`#`, `**`, `-`, `|`...), are hidden.

What you change is the Markdown. Pressing Ctrl+B on a word writes `**` on either side of it;
pressing Enter at the end of a list item writes the next item's `- `. Each key does what a
word processor's would, and writes the Markdown that says it.

This Markdown:

```markdown
## Shopping

Buy **fresh** bread and:

- milk
- eggs
```

is shown as a heading, a paragraph with one bold word, and a list of two bullets, with no
`#`, `**` or `-` in sight.

### 7.2 The syntax at the caret

Where the caret is, the syntax of what it is in shows, in grey, ready to be edited:

| The caret is | What shows |
| --- | --- |
| in bold, italic, a link, a code span..., or at either end of it | its delimiters: `**`, `*`, the link's `[`, `](address)`, the backticks |
| on a heading's line | its `#` marks |
| on the first line of a list item | its marker (`-`, `1.`, `- [ ]`), where the bullet or the number was drawn |
| on a line of a quote | its `>` |
| on either fence of a block of code | both fences, and the language after the first |
| on a horizontal line | its `---`, at the text's size |

A list item's marker, and the indentation of its other lines (a line after Shift+Enter, the item's next paragraph), show left of the text, where the bullet or the number is drawn, so that the text does not move when the caret comes to its line. Where an item's text goes on to the next line of the Markdown without a line break, the editor shows the two as one line, and the indentation of the second never shows: the caret steps over it, and what you type goes after it.

The syntax that shows is text like any other: you can type in it and delete it. Put the
caret in a link and change its address; put it on a heading and delete one `#` to make it a
level higher.

The syntax shows only while the editor has the focus, so that an editor you are not using
reads as formatted text. A read-only document never shows it. (A page can change both:
chapter 27.)

### 7.3 Typing Markdown

As the document is Markdown, typing Markdown makes it. These work as you type:

| Type, at the start of a paragraph | It becomes |
| --- | --- |
| `# ` to `###### ` | a heading, of level 1 to 6 |
| `- `, `* ` or `+ ` | a bullet |
| `1. ` or `1) ` | a numbered item |
| `- [ ] ` | a task |
| `> ` | a quote |
| `---` (alone in its paragraph) | a horizontal line |
| ```` ``` ```` and Enter | a block of code |

And in the text: `**bold**`, `*italic*`, `` `code` ``, `[text](address)` and the rest
(appendix A). The moment the closing delimiter is typed, the text is formatted.

A character that Markdown reads as syntax, typed where you want the character itself, is
written with a backslash before it: `\*` is a star, `\#` at the start of a line a hash. The
backslash hides once the caret leaves it.

### 7.4 Blocks and blank lines

Markdown separates its blocks (paragraphs, headings, lists...) with a blank line. The
editor writes it for you, and does not show it: Enter at the end of a paragraph writes a
blank line and a new paragraph after it.

```markdown
The first paragraph.

The second paragraph.
```

is two paragraphs, one under the other, with no empty one between. Each further blank line
is an empty paragraph, which you see and can type in:

```markdown
The first paragraph.



The second paragraph.
```

has two empty paragraphs between the two (three blank lines: the first separates, the
other two show).

## 8. The toolbar

The editor's toolbar, from left to right. A page may show fewer of these, in another order,
and buttons of its own (the demo adds three): chapter 31.

| Button | What it does | Keys |
| --- | --- | --- |
| Undo, Redo | A step back, or forward again (chapter 21) | Ctrl+Z, Ctrl+Y |
| Paragraph or heading (a list) | The paragraph at the caret as a heading of level 1 to 6, or, Paragraph, as an ordinary paragraph, whatever it is | Ctrl+1 to Ctrl+6, Ctrl+0 |
| Bold | `**bold**` | Ctrl+B |
| Italic | `*italic*` | Ctrl+I |
| Underline | `++underline++` | Ctrl+U |
| Strikethrough | `~~strikethrough~~` | Ctrl+Shift+X |
| Highlight | `==highlight==` | Ctrl+Shift+H |
| Inline code | `` `code` `` | Ctrl+\` |
| Quote | `> ` before each line | Ctrl+Shift+Q |
| Bullet list | `- ` items | Ctrl+Shift+8, Ctrl+- |
| Numbered list | `1. `, `2. ` items | Ctrl+Shift+7 |
| Task list | `- [ ] ` items | Ctrl+Shift+9 |
| Code block | ```` ``` ```` fences around the paragraphs | Ctrl+Shift+C |
| Link | Asks for an address; the selection becomes the link's text, or the link the caret is in gets the new address | Ctrl+K |
| Picture | Asks for a picture's address, and puts the picture at the caret | |
| Table | A table of three columns and two rows after the paragraph | |
| Horizontal line | A `---` line after the paragraph | Ctrl+Shift+L |
| Paragraph marks | ¶ at the end of each paragraph, ↵ at each line break | |
| Paragraph numbers | Each paragraph's number, left of the text | |
| Paragraph types | Each paragraph's type (Heading 2, Bullet...), left of the text | |
| Markdown source | The raw Markdown view on and off (chapter 23) | Ctrl+Shift+R, Shift+F12 |
| Zoom out, Zoom in | 10% smaller or larger | Ctrl and the mouse wheel |
| The zoom (100%) | Says the zoom; a click puts it back at 100% | |

The toolbar follows the caret: the formats and the paragraph type at the caret show as
pressed, and the list shows its heading level. Undo and Redo are off when there is nothing
to undo or redo.

The buttons do not take the focus: after a click, the caret is where it was, and you go on
typing.

**From the keyboard**, Alt+F10 in the text goes to the toolbar. Left and Right go from button
to button (Home and End to the first and the last), Enter or Space presses one and goes back
to the text, and Escape goes back without pressing anything. The toolbar is one stop of Tab:
it comes back to the button last used. Since Tab is the editor's own (it indents), Escape and
then Tab leave the editor, Escape and then Shift+Tab go back to what is before it.

**With a screen reader.** In screen reader mode the editor gives a screen reader the text
round the caret, as it is shown (without the Markdown that is hidden), so that it reads the
character, the word or the line the caret goes over, and what is typed. The mode is on
where there is a mouse and off on a touch screen, whose keyboard would read that text too
and might change it. Shift+Alt+F1 switches it on or off, and the screen reader says which.
A page sets it with the `screenReader` option (chapter 27).

In a read-only document only the buttons that change the view (the marks, the numbers, the
types, the Markdown source and the zoom) are on. In the raw Markdown view only those, Undo
and Redo are.

Pointing at a button shows its name and its keys.

### 8.1 Commands by typing `/`

Type `/` at the start of a line, or after a space, and a list opens under the caret: the
blocks to put in first (Heading 1 to 6, Paragraph, the lists, Quote, Code Block, Horizontal
Line, Table, Picture), then the other commands (the formats, Link, the raw Markdown view, the
paragraph marks, numbers and types, the zoom), each with its keys. Type on to narrow it:
`/h2` leaves Heading 2, `/bul` Bullet List. Up and Down move in it; Enter, Tab or a click
takes the `/` and what you typed after it out, and does the command there, one step of Undo.
Escape, typing something it has nothing for, or moving the caret away closes it and leaves
what you typed. After a letter or a digit (`and/or`, `1/2`) and in code, `/` is only a `/`.
A page can turn it off (`slashCommands: false`, chapter 27).

A page can give the list its own commands (`pageCommands`, chapter 27): then it holds the blocks first and the page's commands after them, in place of the editor's others, as MaxMark's and MarkPad's list every command of their menus. WebMark gives every command of its menus, by name, with the menu it is in and its key beside it: `/sa` lists Save, Save As and Save All, `/find` Find, Find Next and Find Previous, and taking one does what the menu item does (Find opens the find bar, the keyboard in its box).

On an empty line, a heading's, a list's and a quote's command (from the list, the keys or the
toolbar) write their marker on it: `## `, `- `, `- [ ] `, `1. ` (carrying on the numbering of a
list above), `> `.

### 8.2 The formatting bar

When you select text with the mouse or a pen, a small bar shows just above where you let go: **Bold**, **Italic**, **Link**, **Heading 2** and **Bullet list**, as the toolbar has them. Move the pointer to it and click; the selection stays, so you can use more than one. Moving the pointer away fades it, and it is gone when the pointer is far; a key, a click in the text, or the mouse wheel puts it away at once. It is not shown in the raw Markdown view or a read-only document. A page can turn it off (`selectionBar: false`, chapter 27). MaxMark and MarkPad have the same bar, which their Tools > Options > Editing turns off. On a touch screen, **press and hold** a word: it is selected, with a handle at either end, and the bar shows over it (or under it, where there is no room above). Drag a handle to move that end of the selection; the bar goes while you drag and comes back when you let go. A finger drawn over the text moves the page, as ever, and a tap puts the caret. That is how the text boxes of phones and tablets select; MaxMark and MarkPad select with a finger drawn over the text, as with the mouse.

## 9. Moving, selecting and deleting

### 9.1 The keys

| Keys | The caret goes |
| --- | --- |
| Left, Right | a character back or on (an emoji, or a letter with its accent, is one character) |
| Ctrl+Left, Ctrl+Right | a word back or on |
| Up, Down | a line up or down, keeping its column; in a table, to the cell above or below |
| Home, End | to the start or end of the line (of a wrapped line, its own) |
| Ctrl+Home, Ctrl+End | to the start or end of the document |
| Page Up, Page Down | a screen up or down |

With Shift, each of them extends the selection instead. Ctrl+A selects the whole document,
and Escape drops the selection, leaving the caret where it was.

**Shift+End selects a paragraph whole.** On a paragraph's last line, Shift+End selects to the end of the paragraph and past it, as a word processor selects the ¶ mark: the caret is drawn just after the end. Delete or Ctrl+X then takes the whole paragraph away, the empty line between it and the next one with it, and the next paragraph comes up into its place; a list item's marker or a heading's `#` goes with its text. In the last paragraph, and in a table, Shift+End stops at the end of the text. MaxMark and MarkPad do the same.

**A triple click selects a paragraph whole, too**, as in Word: its text and its end, the caret drawn just after the end. Delete or Ctrl+X takes it away as after Shift+End. What you type or paste over it takes the place of its text, and the paragraph stays what it was: a list item stays an item, a heading a heading. In the last paragraph, in a table and just before one, a triple click selects the text alone. Here the editor differs from MaxMark and MarkPad, whose triple click selects the text alone, so that Delete after it leaves an empty paragraph in its place.

| Keys | Deletes |
| --- | --- |
| Backspace, Delete | the character before the caret, or after it (or the selection) |
| Ctrl+Backspace, Ctrl+Delete | the word before the caret, or after it |
| Shift+Delete | the selection, onto the clipboard (as Ctrl+X) |

What Backspace and Delete do at the edge of a paragraph, a list item, a quote or a heading is
in the chapters on them: they take the syntax off rather than leave it half there.

**Insert** switches overwrite mode on and off. While it is on, what you type takes the place of the characters after the caret instead of pushing them along, and the caret is a block over the character it will replace. At the end of a paragraph, or before a line break, what you type is added as usual, and selected text is replaced as usual; where the caret shows a Markdown mark (the `**` of bold text), what you type replaces the mark. MaxMark and MarkPad do the same. (Ctrl+Insert and Shift+Insert are copy and paste, as ever.) A page can set `overwrite` and listen for `overwritechange`; WebMark keeps one mode for all its tabs and says "Overwrite" in its status bar, as MaxMark does.

### 9.2 The mouse

| Mouse | Does |
| --- | --- |
| Click | puts the caret there |
| Shift+click | extends the selection to there |
| Double-click | selects a word |
| Triple-click | selects a paragraph and its end (section 9.1) |
| Drag | selects; after a double or triple click, by whole words or paragraphs |
| Ctrl+click on a link | opens the link (chapter 17) |
| Click on a task's box | checks or unchecks it (chapter 14) |

Dragging past the top or the bottom scrolls.

### 9.3 Deleting a whole construct

A selection that takes the whole text of a construct takes its syntax with it, so that no
empty `****` is left behind:

```markdown
x **«bold»** y
```

Backspace:

```markdown
x ¦ y
```

The same holds for copying: copying the selection above takes `**bold**` (chapter 22).

A selection that begins at the start of a heading's text, or of a list item's, takes only
what it selects: the heading's `#` marks and the item's marker stay.

```markdown
# «Title »here
```

Delete:

```markdown
# ¦here
```

a heading still. Cut and Copy take `Title `, and Enter and Shift+Enter over the selection
delete it the same way, then make their break. Only a selection that takes the whole text and
goes on to the next line takes the line whole, the marker with it (below).

A selection that goes on to the start of the next paragraph's text leaves that paragraph as it is, with its marker. Shift+Down from the start of a list item's text selects the item, up to the start of the next item's text, and Delete then takes the item and leaves the next one an item:

```markdown
1. «one
2. »two
3. three
```

Delete:

```markdown
2. ¦two
3. three
```

Cut and Copy take the same: the first item with its marker, and nothing of the second. It is the same before a heading, which keeps its `#` marks. A selection that starts inside the first item's text is deleted as it is selected, and what is left of the two items is one item.

While the caret is on a heading's or an item's line, its marker shows as text, and Home puts the caret before it. A selection from there takes the marker as it takes text. Deleting the marker alone, or the marker with some of the text after it, leaves a paragraph of its own: where it would be read as more of the paragraph or the item above it, the editor puts an empty line before it, as Backspace at the start of an item's text does (chapter 13.2). Deleting a part of the marker is editing the Markdown, and what is left is read as Markdown reads it. A selection from the very start of a line that goes on past the next paragraph's marker takes that marker too: to delete an item and leave the next one as it is, start the selection at the start of the item's text.

## 10. Paragraphs and line breaks

### 10.1 Enter

Enter makes a new paragraph. Where the caret is decides how:

At the end of a paragraph, an empty one after it:

```markdown
The first paragraph.¦
```

```markdown
The first paragraph.

¦
```

In the middle, the paragraph is split in two:

```markdown
One sentence. ¦Another sentence.
```

```markdown
One sentence.

¦Another sentence.
```

At the start of a paragraph, an empty paragraph before it; on an empty paragraph, one more
empty paragraph. In a list, a quote, a table or a block of code, Enter does what each of them
needs: see their chapters.

The start and the end are where the text starts and ends, whatever syntax is there: with the caret between the last word and the `**` that closes it, as a click at the end of the paragraph puts it, the caret is at the end, and Enter makes an empty paragraph after it, as MaxMark and MarkPad do. Backspace and Delete take the same places for the start and the end (10.3).

Text typed in an empty paragraph is a paragraph of its own: the blank lines around it stay,
so it does not join the paragraph before or after it.

### 10.2 Shift+Enter: a line break

Shift+Enter breaks the line without making a new paragraph. The editor writes the line break
as a backslash at the end of the line, which is how CommonMark writes one:

```markdown
Roses are red,\
violets are blue.
```

is one paragraph of two lines. (Two spaces at the end of a line are a line break too: the
editor reads them in a document, and writes a backslash itself.)

At the end of a paragraph the caret goes to the new line, and the break is written with what you type there: Markdown has no way to end a paragraph with a break (a backslash there would be shown as a backslash). Moving the caret away first, Enter, Backspace or Undo takes the break back. MaxMark and MarkPad do the same.

Shift+Enter in a heading, a table cell or an empty paragraph does nothing; in code it is
Enter.

A line ending without either is not a break: Markdown joins the lines of a paragraph with
a space.

```markdown
These two lines
are one line of text.
```

### 10.3 Joining paragraphs

Backspace at the start of a paragraph joins it to the one before:

```markdown
One sentence.

¦Another sentence.
```

```markdown
One sentence.¦Another sentence.
```

Delete at the end of a paragraph joins the next one to it. An empty paragraph before the
caret (with Backspace) or after it (with Delete) is taken away instead. Backspace does not join a paragraph into a horizontal line, a block of code or a
table: the caret goes to the end of it. Nor are paragraphs joined into a quote or out of one: Backspace at the start of a paragraph after a quote takes the caret to the quote's end, and Delete at the end of a paragraph before one does nothing. MaxMark and MarkPad do the same.

Spaces in front of a paragraph's text go first, one at a time with Backspace and all at once with Ctrl+Backspace, as the text's own do, and only then does the paragraph join the one before, as in MaxMark and MarkPad. (In a list item they are the item's, and Backspace takes the marker off.)

With nothing but syntax between the caret and the start of the text (`**¦Another**`), Backspace joins, and with nothing but syntax between it and the end (`**sentence.¦**`), Delete does, as MaxMark and MarkPad do: neither takes a `*`. Syntax on the line before, or text after on the next line of the same paragraph, is not that: there they take the character, as MaxMark's do.

Backspace or Delete in an empty paragraph takes that paragraph away, and nothing else: what
follows it stays what it is, a heading a heading and a list item an item. After Delete the
caret is at the start of what follows; after Backspace, at the end of what came before.

### 10.4 Symbols as you type

A space typed after one of these makes it the symbol it stands for:

| Type | Get | Type | Get |
| --- | --- | --- | --- |
| `->` `<-` `<->` | → ← ↔ | `=>` `<=>` | ⇒ ⇔ |
| `<=` `>=` `!=` `~=` | ≤ ≥ ≠ ≈ | `+/-` | ± |
| `--` | — | `...` | … |
| `(c)` `(r)` `(tm)` | © ® ™ | `<3` | ❤️ |
| `:)` `:(` `;)` | 🙂 🙁 😉 | `:D` `:P` `:o` | 😄 😛 😮 |

The smileys with a nose too (`:-)`). After a word, the end of it is replaced: `Wait...` is
`Wait…`, `word--` is `word—`. Never at the start of a line or of a paragraph, where `--` and
`---` are Markdown's own, nor inside something else (`x->y`, a table's `|--|`), nor in code.
Ctrl+Z right after puts back what you typed. A page can turn it off
(`symbolReplacements: false`, chapter 27).

**Auto-correct** puts common typing errors right as you type: "teh" becomes "the" as soon as a space, punctuation, Enter or Tab follows it, in your capitals ("Teh" becomes "The", "TEH" "THE"). Code is left as it is, and so is the raw Markdown. Ctrl+Z right after it takes the correction back, with the space or the punctuation that made it. The list is MaxMark's and MarkPad's: teh, hte, adn, taht, thier, wich, becuase, untill, recieve, beleive, seperate, occured, definately, accomodate, acheive, goverment, enviroment, neccessary, occassion, tommorow, truely, wierd, alot, dont, doesnt, didnt, isnt and wasnt. A page can turn it off (`autoCorrect: false`) or give its own list (`autoCorrections`, chapter 27).

### 10.5 An emoji by its name

Type `:` at the start of a line, or after a space, and two letters or more of an emoji's name: a list opens of the emoji whose names have a word starting so (`:spar` lists 💖 sparkling heart, 🎇 sparkler, ✨ sparkles and ❇️ sparkle; `:thumbs_up`, an underscore for a space, 👍 and its skin tones), the ones you have taken most on the page first, then the one of that very name, then those whose names start so. Choose with Up and Down, and press Enter or Tab, or click a line: the emoji itself takes the place of what you typed, so the document has the character, which every program shows; Ctrl+Z puts back what you typed. Escape, typing on past what matches, or moving the caret away leaves what you typed as it is; after a letter or a digit (`10:30`, `http://`) no list opens. It works in the formatted view and the raw one, not in code.

The names are Unicode's, in English, for every emoji of Unicode's version 18.0, flags, skin tones and families too, as MaxMark and MarkPad have them. They are loaded the first time a name is typed after `:` (`src/emoji.js`, about 160 KB), so that a page whose writers never do so never loads them. A page can turn it off (`emojiSuggestions: false`, chapter 27).

### 10.6 A date by typing `@`

Type `@` and say the day in English: a list opens at the caret with the dates your words could mean, each with the date it would put in. Go on typing to narrow it (`@tom` leaves tomorrow), choose with Up and Down, and press Enter or Tab, or click a line: what you typed, the `@` with it, becomes the date, as one step that Undo takes back. Escape puts the list away and leaves what you typed; nothing opens until you have typed something after the `@`, so Enter right after an `@` is still Enter. The list knows:

- `@today`, `@tomorrow`, `@yesterday`, `@now` (the date with the time);
- a day of the week: `@friday` (the first one from today on), `@this friday`, `@next friday`, `@last friday`, where a week starts on Monday;
- `@next week`, `@last month`, `@next year`;
- `@in 3 days`, `@2 weeks ago`, `@in a month`, `@in 2 hours`;
- `@end of month`, `@start of week`, `@end of next month`;
- a date written out: `@nov 9`, `@25 december`, `@march 3rd, 2027`, `@2026-12-25`;
- any of them with a time: `@tomorrow at 5pm`, `@friday 17:30`, `@today at noon`.

The date goes in as `2026-12-25`, and a time after it as `17:00`. An `@` after a letter or a digit, as in an e-mail address, opens no list, nor does one typed in code. It works in the raw Markdown view too. MaxMark and MarkPad do the same, and let their Options choose the formats; here they are fixed. A page can turn it off (`dateSuggestions: false`, chapter 27).

## 11. Headings

### 11.1 Making a heading

| To | Do |
| --- | --- |
| make the paragraph a heading of level 1 to 6 | Ctrl+1 to Ctrl+6, or the toolbar's list |
| make a heading a paragraph again | Ctrl+0, or Paragraph in the list. Ctrl+0 makes any paragraph an ordinary one at once, so that pressing it again does nothing: a heading loses its `#`, an item is taken out of its list, a quote loses a level, a block of code its fences, all of them together (`- # two`, `> - two`, `- > two` and `> # two` are each `two`). What comes out is set apart from the lines round it by blank lines, a paragraph taken out of the middle of a quote splits it, and an empty item is one empty paragraph where it was, as Enter on it leaves the list. |
| make a list item a heading | Ctrl+1 to Ctrl+6, as in any paragraph: the item comes out of its list, `- two` is `# two`, set apart from the items round it by blank lines; one Undo gives it back. In a quote it stays in the quote: `> - two` is `> # two`. A quote made of an item comes out of its list the same way (`> two`), and a quote written inside an item (`- > two`) is the item's: the type is Bullet List, and Quote makes `> two` of it. A heading in an item (`- # two`, from a file) made a paragraph by Ctrl+Shift+- stays the item's. MaxMark and MarkPad do the same. |
| go one level deeper (a paragraph becomes Heading 1) | Ctrl+Shift+= |
| go one level higher (Heading 1 becomes a paragraph) | Ctrl+Shift+- |
| go one level deeper or higher with the caret at the start of the heading's text | Tab, Shift+Tab |
| type it | `## ` at the start of the paragraph |

```markdown
Getting there¦
```

Ctrl+2:

```markdown
## Getting there¦
```

Ctrl+Shift+= (one level deeper):

```markdown
### Getting there¦
```

Ctrl+1 to Ctrl+6 are not switches: Ctrl+2 on a Heading 2 leaves it as it is. Every paragraph
the selection touches is changed.

Some browsers switch tabs with Ctrl+1 to Ctrl+6. Chrome lets the editor have them while it
has the focus. In a browser that keeps them, use the toolbar's list, or Ctrl+Shift+= and Ctrl+Shift+-,
which make the heading one level deeper or higher.

### 11.2 Writing in a heading

- **Enter** at the end of a heading starts a paragraph after it, not another heading.
- **A heading is one line.** Shift+Enter does nothing in it, and a paragraph of several lines
  made a heading has its lines joined.
- **Backspace** in an empty heading takes its `#` marks away, leaving an empty paragraph.

### 11.3 The other kind of heading

Markdown has a second way of writing headings of level 1 and 2: the text, and a line of `=`
or `-` under it.

```markdown
A title
=======

A section
---------
```

The editor reads them, shows them as headings and keeps them as they are. Changing the
level of one writes it again with `#` marks: also Tab and Shift+Tab at the start of its text, as MaxMark and MarkPad do (`A section` over `---` with Tab is `### A section`).

The line under the text stays with its heading whatever is done at the end of the text: a
paragraph joined to the heading (Delete at the end of the heading, or Backspace at the start
of the paragraph) goes into the text, above the line, and Enter at the end of the heading
starts a paragraph after the line. The same holds for a heading written with closing marks,
`# Title #`: what joins it goes before them.

## 12. Bold, italic and the other character formats

### 12.1 The formats

| Format | Keys | Markdown | Shown as |
| --- | --- | --- | --- |
| Bold | Ctrl+B | `**bold**` (or `__bold__`) | **bold** |
| Italic | Ctrl+I | `*italic*` (or `_italic_`) | *italic* |
| Underline | Ctrl+U | `++underline++` | underlined |
| Strikethrough | Ctrl+Shift+X | `~~strikethrough~~` | struck through |
| Highlight | Ctrl+Shift+H | `==highlight==` | on a highlighter's yellow |
| Inline code | Ctrl+\` | `` `code` `` | `code`, in the code font |
| Subscript | | `H~2~O` | H₂O |
| Superscript | | `x^2^` | x² |

**Clear Formatting** (Ctrl+Space) takes every format off the selected text, where it has one: bold, italic, underline, highlight, strikethrough, subscript and superscript, in one step of Undo. Inline code and links stay as they are: they are what the text is, not how it looks. MaxMark and MarkPad do the same. (Ctrl+Space switches the input method on some keyboards, which then keeps the key.)

Highlight, underline, strikethrough, subscript and superscript are extensions of Markdown (MaxPad's and MarkPad's), not CommonMark: another Markdown tool may show them as written. Highlight and underline are written as Obsidian, Typora and Markdig read them, `==highlight==` and `++underline++`.

**A document written before 2026-12-05** has its underlines as `==underline==`, which this editor now shows highlighted. To make them underlines again, replace `==` with `++` in the raw Markdown view (chapter 23): a page with a Replace, as WebMark's, does it there all at once. The editor does not do it by itself, since a `==` written in Obsidian or Typora is a highlight. (MaxMark's and MarkPad's own change, of 2026-12-03: their manuals say the same.)

Subscript and superscript have no keys or buttons: type them, or a page may add buttons for
them (chapter 31).

Ctrl+\` is the key left of 1 on most keyboards, whatever it types on yours.

### 12.2 How a format goes on and comes off

**A selection gets the format.** If all of it has it already, the format comes off instead.

```markdown
Read «this» first.
```

Ctrl+B:

```markdown
Read **«this»** first.
```

Ctrl+B again takes it off.

**The caret in a word** gives the whole word the format, and the caret stays where it was in
it:

```markdown
Read th¦is first.
```

Ctrl+B:

```markdown
Read **th¦is** first.
```

**The caret in text with the format** takes the format off what holds it:

```markdown
Read **th¦is** first.
```

Ctrl+B:

```markdown
Read th¦is first.
```

**The caret anywhere else** (after a space, at the end of a paragraph) writes a pair of
delimiters with the caret between them: what you type next is in the format.

```markdown
Read ¦
```

Ctrl+B, then type `this`:

```markdown
Read **this¦**
```

**On an empty paragraph, heading, item or cell**, where a pair of delimiters alone would be a horizontal line (`****`), the format waits for what you type next, as in Word, and the toolbar shows it on: the first letters you type there go in with the format round them, and what you type after them is in it too. Several formats can wait at once; asking for one again takes it back, and moving the caret, or anything but typing, drops them. MaxMark and MarkPad do the same.

### 12.3 Fine points

- **Spaces stay outside.** A selection that ends in a space gets its delimiters inside the
  space, as Markdown needs: `hello «world »` made bold is `hello **world** `.
- **Taking part of a format off** splits it around the part:

  ```markdown
  **one «two» three**
  ```

  Ctrl+B:

  ```markdown
  **one** «two» **three**
  ```

- **No construct is cut in two.** A selection that starts inside italic text and ends
  outside it gets its bold in pieces that fit:

  ```markdown
  *one «two* three»
  ```

  Ctrl+B:

  ```markdown
  *one **two*** **three**
  ```

- **Text with the format already** stays as it is, and the rest of the selection gets it: `**one «two** three»` made bold is `**one two** **three**`. Bold round text that has bold of its own inside takes that bold away: `«a **b** c»` is `**a b c**`.
- **Taking a format off text inside another** takes only the format asked for, and what of it is inside goes too: in `***«both»***`, Ctrl+I leaves `**both**` and Ctrl+B leaves `*both*`; `**a __«b»__ c**` made not bold is `**a** b **c**`. A selection that starts or ends inside italic text in the bold takes the whole of the italic: `**a *«b» c* d**` is `**a** *b c* **d**`.
- **Inline code** gets as many backticks as it needs to hold backticks of its own: code
  with one backtick in it is written between two, and code with two together between one.

  ```markdown
  The command is `` echo `date` ``.
  ```

  Made code, a selection with code in it becomes one code span: `«a `b` c»` is `` `a b c` ``.
- **Where there is no word**, as inside a character reference (`&am¦p;`), the caret puts nothing in.
- **Formats combine**: bold and italic is `***both***`; a link may be bold, bold text may
  hold a link.

These are MaxMark's and MarkPad's rules, and their own tests are this editor's too. Until 2026-12-15 the editor wrote broken Markdown in some of these cases (`****both****`).

## 13. Lists

### 13.1 Making a list

Ctrl+Shift+8 (bullets) or Ctrl+Shift+7 (numbers), or the toolbar's buttons, make the
paragraphs the selection touches items of a list. The same again, on items that are all of
that kind already, makes them paragraphs again.

```markdown
«Milk

Eggs»
```

Ctrl+Shift+8:

```markdown
- Milk

- Eggs
```

Ctrl+Shift+7 instead:

```markdown
1. Milk

2. Eggs
```

Or type `- ` or `1. ` at the start of a paragraph.

Bullets are drawn by depth: •, then ◦, then ▪. Numbers count on from the first item's, as
in CommonMark: a list whose items are written `3.`, `4.` and `9.` is numbered 3, 4, 5.

### 13.2 Writing in a list

**Enter at the end of an item** starts the next one; in a numbered list, with the next
number:

```markdown
1. Preheat the oven¦
```

```markdown
1. Preheat the oven
2. ¦
```

**Enter in the middle of an item** splits it into two items. With nothing but syntax after the caret (`- **Milk¦**`), it is at the end of the item: the next item comes after it.

**Enter in front of an item's text**, or before its marker, where Home puts the caret, puts a new empty item before it, with the same marker, and the caret stays with the text, as MaxMark and MarkPad do:

```markdown
- ¦Eggs
```

```markdown
- 
- ¦Eggs
```

**Enter on an empty item** ends the list: the item becomes an empty paragraph after it.

```markdown
- Milk
- ¦
```

```markdown
- Milk

¦
```

**Backspace at the start of an item's text** takes its marker off: the item becomes a
paragraph after the list. The first item of a list loses its marker and nothing else: right under a line of text, it becomes more of that text, as in MaxMark and MarkPad.

```markdown
- Milk
- ¦Eggs
```

```markdown
- Milk

¦Eggs
```

**Shift+Enter** breaks the line inside the item; the next line is part of the same item.

### 13.3 Nested lists

**A list item folds**, as a heading's part does: an item with something under it (items of its own, more paragraphs) has a chevron after its first line while the pointer is over that line, or while it is folded; a click on it folds the rest of the item away or shows it again, without changing the file. With the outline marks on (chapter 24), it has the triangle in the gutter too, and Collapse All and Expand All fold and open the items with the headings. A document opens with its lists open. MaxMark and MarkPad do the same, as Obsidian does.

**Enter on a folded item** makes the new item after what is folded, where you see it just under the item, and the item stays folded; Enter in the middle of its line takes the rest of the line to the new item. Undo and Redo leave the item folded too. Backspace on an empty paragraph right after a folded item takes the caret to the end of the item's line, not into what is folded. MaxMark and MarkPad do the same, as Obsidian does.

**Tab at the start of an item's text** moves the item into the item above it, one level
deeper, with all its lines. **Shift+Tab** there moves it back out.

```markdown
- Fruit
- ¦Apples
```

Tab:

```markdown
- Fruit
  - ¦Apples
```

A numbered item put in another starts a list of its own, numbered 1, or goes on from the numbered list that item ends with, as MaxMark and MarkPad number it; Shift+Tab gives it its
number in the outer list back:

```markdown
1. Prepare the dough
2. ¦Let it rest
```

Tab:

```markdown
1. Prepare the dough
   1. ¦Let it rest
```

**An empty item put under another's text** gets a blank line before it: Markdown lets no empty item come straight under a line of text, and reads `- Fruit` over `  - ` as a heading, "Fruit" over its underline. The first letter you type into the item takes the blank line out again, and Shift+Tab right after the Tab takes it out with the indentation. MaxMark and MarkPad do the same.

```markdown
- Fruit
- ¦
```

Tab, then "Apples":

```markdown
- Fruit
  - Apples¦
```

An item can hold paragraphs, quotes, code and lists of its own: each line is indented to
where the item's text starts.

```markdown
1. Mix the flour and the butter.

   Use cold butter: it makes the pastry flaky.

2. Add the water, a spoonful at a time.
```

## 14. Task lists

A task is a list item with a box: Ctrl+Shift+9, or the toolbar's task button, or type
`- [ ] `.

```markdown
- [ ] Write the chapter on tables
- [x] Write the chapter on lists
```

- **Click the box** to check or uncheck it; the caret stays where it was. In a read-only
  document the box cannot be changed.
- **Enter** after a task starts another one, unchecked, even after a checked one. In front of a task's text, the new task goes before it, unchecked, and a checked task keeps its check.
- A bullet made a task gets an unchecked box: `- Milk` becomes `- [ ] Milk`.

## 15. Quotes

Ctrl+Shift+Q, or the toolbar's quote button, makes the paragraphs the selection touches a
quote: `> ` in front of each line. On a quote, it takes one level of quote off.

```markdown
To be or not to be.
```

Ctrl+Shift+Q:

```markdown
> To be or not to be.
```

A quote is drawn with a bar on its left, its text in a quieter color.

- **Enter at the end of a quote's paragraph** starts another paragraph in the quote:

  ```markdown
  > The first thought.
  >
  >¦
  ```

- **Enter on an empty paragraph of a quote** leaves the quote: at its end, the empty line of the quote that the first Enter made goes too, and the quote is as it was before; in the middle of a quote, the quote is split there. MaxMark and MarkPad do the same.
- **Backspace at the start of a quote's paragraph** takes one level of quote off its lines.
  It stays a paragraph of its own: right under a line of text, a blank line is put before
  it, since without one it would be more of that text.
- **Quotes nest**: `> > ` is a quote in a quote, drawn with two bars. A quote may hold lists,
  code and headings.

```markdown
> ## A heading in a quote
>
> - with a list
> - of two items
>
> > and a quote inside it.
```

### 15.1 Callouts

A callout is a quote that says what kind of note it is: a box in the kind's color, its icon and its title at the top. The editor reads both ways other programs write one:

- Obsidian's: `> [!tip] Its title`, the title optional. A `-` or a `+` after the kind (`> [!faq]- Its title`) makes it one that folds: written `-`, it shows folded, its title alone, and written `+` open. A click on the chevron after its title, or on its icon, folds it or opens it, without changing the file; Collapse All and Expand All (chapter 24) fold and open it too. A callout with neither does not fold, as in Obsidian.
- GitHub's: `> [!NOTE]` alone on its line. A callout with no title is called by its kind: Note.

```markdown
> [!tip] Save often
> AutoSave does it for you.
```

The kinds are Obsidian's: note, abstract, info, todo, tip, success, question, warning, failure, danger, bug, example and quote, and their other names (summary, tldr, hint, important, check, done, help, faq, caution, attention, fail, missing, error, cite); one the editor does not know looks like a note. The marker of the first line shows while the caret is on that line, as a quote's `>` does. Everything else in a callout is as in a quote: Enter at the end of the title starts its text, and Enter twice leaves it. A callout in a callout is drawn in its own box, the outer one's box stopping there; a table in a callout is drawn outside its box. The raw Markdown view shows it as written. Copied (chapter 22), a callout goes to mail and Word as a box of its color with its title, as the view draws it, its text all there, folded or not; as plain text, its title is a line and its text after it.

A document in GitHub's Markdown (`markdown: gfm`, chapter 20) reads only GitHub's form, in a quote that is in no list or other quote; one in CommonMark's (`markdown: commonmark`) reads none. MaxMark and MarkPad read callouts the same way.

**Making one.** Type `/` and a kind (`/tip`, `/callout`), or use a page's command for it (WebMark's **Paragraph > Callout**, a submenu of the kinds, and its paragraph type box's **Callout**, which makes a note): the paragraphs the selection reaches become a callout of that kind, its marker on a line of its own above them, with no title (type one after the marker, or leave it called by its kind). A list item comes out of its list first, as **Quote** takes it out; a quote becomes a callout as it is; an empty paragraph becomes the marker's line, the caret after it, for the title. In a callout, another kind changes its kind, and nothing else: a marker in capitals stays in capitals. **Ctrl+0** or **Quote** on the title takes the callout off: its marker goes, and its title is an ordinary paragraph (a callout with no title loses the marker's line, and the rest stays a quote); Quote on the whole callout makes ordinary paragraphs of it all. A page can have callouts written as GitHub and Markdig write them (`> [!TIP]`) rather than as Obsidian does (`> [!tip]`, the default: `githubCallouts`, chapter 27); WebMark has it at the end of its Callout submenu. GitHub shows only its own kinds as callouts (Note, Tip, Important, Warning, Caution), and no title: any other shows there as a quote. Not in a CommonMark document. MaxMark and MarkPad make callouts the same way.

## 16. Code

### 16.1 Inline code

Ctrl+\`, or the toolbar's inline code button, makes the selection (or the word at the caret)
code: `` `like this` ``. Inside code nothing is formatted: `` `**` `` shows two stars.

Code that begins or ends with a backquote is written with more backquotes round it and a
space inside each end. The spaces are part of the marks, not of the code: they are hidden
with the backquotes, and show with them while the caret is in the code.

### 16.2 Blocks of code

Ctrl+Shift+C, or the toolbar's code block button, puts the paragraphs the selection touches in
a block of code; on a block of code, it takes the block's fences away again.

```markdown
let total = 0;
```

Ctrl+Shift+C:

````markdown
```
let total = 0;
```
````

Or type the opening fence, with a language if you want one, and press Enter: the editor
writes the closing fence for you, with an empty line between for the code.

````markdown
```js¦
````

Enter:

````markdown
```js
¦
```
````

It does so even where a block of code comes later in the document: Markdown would take that block's opening fence for the one that closes yours, and everything between for your code, but Enter right after you typed the fence (and its language) writes your own closing fence first, as MaxMark and MarkPad do. On the opening fence of a block that was there before, Enter adds a line of code; in the middle of a fence's text it breaks the line, as in any code.

A block of code is drawn in a frame, in the code font. The fences are hidden; with the caret
on either of them, both show, so that you can change the language or the fence itself.

In a block of code:

- **Enter** starts a new line of code, indented as the line it was pressed on.
- **Tab** types a tab character.
- **Shift+Enter** is Enter.
- **Backspace at the start of a line** joins it to the line above, and **Delete at the end of a line** the line below to it; at the start of the first line, or of the closing fence, Backspace takes the caret to the end of the line before. Lines of HTML and of front matter (chapter 20) join the same way. MaxMark and MarkPad do the same.
- Nothing is formatted: the text is what you type.

The language is kept as written (`js`, `python`...). The code is not colored by language
yet (chapter 38).

Markdown also takes lines indented by four spaces as code, without fences. The editor reads
and keeps them.

### 16.3 Highlighted code

A fenced block of code is shown in the colors of its language, as in MaxMark and MarkPad: its keywords, strings, comments, numbers and the like each in a color of their own. The language is the first word after the opening fence, in any case: ` ```cs `, ` ~~~ python `, ` ```{.json} `. A block that names no language, or one the editor does not know, and a block indented instead of fenced, stay in one color. Only the view changes: the Markdown is as you wrote it.

The editor knows MaxMark's languages: C#, C++ (and C), CSS, Java (and Kotlin), JavaScript, JSON, Markdown, Pascal (and Delphi), PowerShell, Python, Shell (Bash), SQL, TypeScript, XML (and HTML, XAML) and YAML, each by its usual names (`cs`, `csharp`, `py`, `js`, `html`, `sh`...). The colors are those of Visual Studio's light theme, and in the dark theme those of MaxMark's and MarkPad's dark stylesheets: their own for keywords, strings, comments, numbers and functions, and Visual Studio's dark theme's for the others, an operator in the code's own color; a page restyles them with the stylesheet's classes `mde-content-token-keyword` and the others (appendix B).

**Languages of your own** are given by the page, in MaxMark's and MarkPad's form: a language is a JSON file, as MaxMark's languages folder has them, its name, the other names a fence may give it, whether its case matters, its rules (a token and a regular expression, or a list of words) and its spans (a token, a beginning and an end, across lines, such as a block comment). One of yours with the name of one of the editor's takes its place. In WebMark, **Styles > Code Languages > Add Language File...** takes such files (several at once), keeps them in the browser and lists them under the menu's line, each with **Remove**; a file that is not a language is said so, with what is wrong with it, and left out, and one with the name of a file you have already replaces it once you say so. **Save Built-In Language** saves one of the editor's languages as its file (`csharp.json`), a good place to start one of your own from. A page gives them with the option `codeLanguages` (chapter 27).

```json
{
  "name": "Toy",
  "aliases": ["toy", "ty"],
  "ignoreCase": false,
  "spans": [
    { "token": "comment", "begin": "/\\*", "end": "\\*/" }
  ],
  "rules": [
    { "token": "comment", "pattern": "//.*" },
    { "token": "string", "pattern": "\"[^\"]*\"" },
    { "token": "keyword", "words": ["if", "else", "return"] },
    { "token": "number", "pattern": "\\b\\d+\\b" }
  ]
}
```

## 17. Links

### 17.1 Making a link

Select the text that is to be the link, press Ctrl+K (or the toolbar's link button), and give
the address:

```markdown
Read the «guide».
```

Ctrl+K, `https://example.com/guide`:

```markdown
Read the [guide](https://example.com/guide).
```

With nothing selected, the address is the link's text as well:
`[https://example.com](https://example.com)`.

An address with spaces or parentheses in it is written between `<` and `>`, as Markdown
needs: `[report](<files/annual report.pdf>)`.

The question for the address is the browser's own small dialog, unless the page gives one of
its own (chapter 32).

### 17.2 Changing a link

**Ctrl+K with the caret in a link** (or with some of its text selected) asks for the address
with the link's own in the question, and changes it. The link's text and title stay as they
are, and its text is selected afterwards.

```markdown
Read the [gu¦ide](https://example.com/guide).
```

Ctrl+K, `https://example.com/manual`:

```markdown
Read the [«guide»](https://example.com/manual).
```

**An empty answer takes the link away** and leaves its text, as text. Cancelling the
question changes nothing.

A reference link (`[text][ref]`) or an address written as its own link
(`<https://example.com>`) whose address is changed this way becomes an ordinary link,
`[text](new address)`.

You can also put the caret in the link and edit it in place: its syntax shows,
`[guide](https://example.com/guide)`, and the text and the address are edited as any other
text.

### 17.3 Following a link

**Ctrl+click** a link to open it. A web address (`http:`, `https:`) or an e-mail address
(`mailto:`) opens in a new tab, unless the page does something else with it (chapter 33). A
click without Ctrl puts the caret in the link, to edit it.

A link to a heading of the same document (`[the plan](#the-plan)`: the heading's text made small, its spaces hyphens, its punctuation left out, as GitHub names it; a second heading of the same text `-1`, a third `-2`) goes to the heading, at the top of the window, as MaxMark's and MarkPad's do. In WebMark, **Edit > Go Back** (Alt+Left, or the toolbar's left arrow) returns to where you were before, as a browser does, and **Go Forward** (Alt+Right) goes to the heading again. Each link followed adds a step, a link to another note's tab too, and so does a choice of the quick switcher: Go Back brings the tab you came from to the front, and opens its file again if you closed it and it had one. The steps are the window's, whichever tab you are in. Neither Go To nor the Outline adds one, as in MaxMark.

**WebMark's Text menu**, as MaxMark's and MarkPad's: **Convert Case to** changes the letters of the selection, or of the word the caret is in. **Join Paragraphs** makes the paragraphs the selection touches one, a space where each break was; with no selection, the caret's paragraph and the next (only paragraphs and headings with text, in the same block or as deep in quotes). **Wrap at Column...** breaks paragraphs where a line would run past the column you give, at a space (not inside bold, a link or code); each break is what Enter makes there, and Join Paragraphs puts them back together. **Delete Empty Paragraphs** and **Insert Empty Paragraphs** take out the empty paragraphs, or put one between every two blocks, in the selection or the whole document. **Convert Soft Line Breaks to Paragraph Breaks** makes every line break inside the paragraphs the selection touches (all of them, with no selection) a paragraph break, so that each line is a paragraph of its own; in a quote the new paragraphs stay in the quote. **Remove Redundant White Space** takes out the spaces and tabs at the start and the end of each line, and all but the first of those between two words, of the paragraphs the selection touches (all of them, with no selection); code is left alone. **Blank Operations**, as Notepad++ has them, work on each line of the paragraphs the selection touches, or of the whole document, lines of code too: **Trim Trailing Space**, **Trim Leading Space** and **Trim Leading and Trailing Space** take out the spaces and tabs at the ends of each line; **EOL to Space** makes each line break a space and joins the paragraphs as Join Paragraphs does, and **Trim Both and EOL to Space** trims each line first; **TAB to Space**, **Space to TAB (All)** and **Space to TAB (Leading)** turn tabs and spaces into each other, with a tab stop every four characters. The Markdown's own syntax, such as a list's indent or the spaces of a line break, and code spans are left as they are. **Remove Duplicate Paragraphs** takes out every paragraph that is the same as one before it (the same text in the same style), **Reverse Paragraph Order** puts the last first, and **Sort** puts them in the order of their text, ascending or descending, as your browser's language orders words, over the paragraphs the selection touches or the whole document: each paragraph moves with its own Markdown (its list marker, its hashes, its quote's markers), and what is between them stays where it is, the blank lines, code, rules and tables; a numbered item takes the number of the place it goes to, and where a paragraph would join a list item, a blank line goes between them. **Add Prefix...** and **Add Suffix...** ask for a text and put it at the start (after a list's marker, a quote's markers or a heading's hashes) or at the end of each paragraph the selection touches, or the caret's; **Remove Prefix...** and **Remove Suffix...** take it from each that starts or ends with it. Each is one step of Undo, and a page has them as the editor's `joinParagraphs()`, `wrapAtColumn(column)`, `deleteEmptyParagraphs()`, `insertEmptyParagraphs()`, `convertSoftLineBreaks()`, `blankOperation(operation)`, `eolToSpace(trim)`, `removeDuplicateParagraphs()`, `reverseParagraphOrder()`, `sortParagraphs(descending, locales)` and `affix(text, atEnd, add)`.

**View > Backlinks**, in WebMark, lists the other open tabs that link to the one in front, as MaxMark's and MarkPad's list the documents of its folder: under **Linked mentions** each link to it (a Markdown link to its file, `[the plan](Project%20Plan.md#goals)`, an Obsidian link `[[Project Plan]]` or an embed `![[Project Plan]]`), and under **Unlinked mentions** each place where another tab names it without a link (its name without the extension, as a whole word, in any capitals, outside links and code), each by its tab's name with the line it is on. A click goes there; **Link** beside an unlinked mention makes it a link to this document in that tab, one step that Undo there takes back, and this tab stays in front.

**A link to another document**, `[the plan](notes.md#plan)`, is the page's to follow (`linkclick`). WebMark goes to the tab of that name, `notes.md` or `Notes`, its folders aside, in capitals or not, and in it to the heading the link names, as MaxMark and MarkPad open the file in a tab of their own; where no tab has that name, it says so (a page opens no file of your computer by itself). Go Back comes back.

**The Outline's right-click menu**, in WebMark, works on the heading you right-click and its **section**: the heading and everything under it, down to the next heading of its level or higher, as MaxMark's and MarkPad's. **Go to Heading** goes to it; **Generate Internal Link** copies a link to it; **Promote** and **Demote** make it a heading one level up or down, and every heading of its section with it (a Heading 1 is not promoted, and a section with a Heading 6 in it is not demoted); **Move Up** and **Move Down** move the whole section before the section of the same level above it, or after the one below it, under the same heading (a heading inside a quote or a list is not moved); **Select Section** selects it; **Copy Section** and **Cut Section** copy or cut it as a copy or a cut of it selected would (your selection is left as it was after a copy); **Delete Section** deletes it; **Copy Heading Text** copies the heading's text. Each change is one step that Undo takes back. A click on a heading of the Outline picks it and goes to it, the keyboard staying in the Outline: **Up** and **Down** go from heading to heading, the text with them, **Enter** takes you to the text, **Ctrl**+click picks several headings and **Shift**+click (or Shift+Up and Down) a run of them; the keys **Alt+Shift+Left** and **Right** Promote and Demote, **Alt+Shift+Up** and **Down** Move, **Ctrl+C** and **Ctrl+X** Copy and Cut, **Ctrl+Z** undoes. Promote, Demote, Copy, Cut and Delete take every heading picked, apart or not; Select when they follow one another; Move one. **Edit Headline** (F2, or a second click on the heading picked) edits a heading's text in its row: Enter, or a click elsewhere, puts the change in, only what you changed replaced so that the rest keeps its formatting, and Escape leaves it. The Outline is a tree: the arrow beside a heading closes it and opens it again, **Expand All** and **Collapse All** (in its caption and its menu) open and close every heading, and **Fold** and **Unfold Current Level** those of that heading's level and deeper (the document is left as it is). Beside a heading is its paragraph's number, while the paragraph numbers are shown, and how many headings are right under it, in parentheses. **Drag a heading** to move its whole section anywhere else: a line between the headings shows where it will go (before the heading below the line, or at the end of the document), and letting go puts it there, its headings keeping their levels; Escape while dragging leaves it where it was. A page has them as the editor's `promoteSection`, `demoteSection`, `moveSection`, `selectSection` and `deleteSection` (chapter 28).

**Generate Internal Link**, on WebMark's right-click menu of the text, copies a link to the heading of the part the caret is in: the heading it is on, or the last one before it. Its text is the selected text, or else the heading's. Paste it anywhere to link to that part; the status bar says "Link copied". The Outline's right-click menu has it too, for the heading you right-click. As MaxMark's and MarkPad's.

**A link previewed.** Hold Ctrl and rest the pointer on a link to see what it leads to, in a tooltip: for a link to a heading of this document (`[the plan](#the-plan)`, the heading's text made small, its spaces hyphens, its punctuation left out, as GitHub names it), the heading and the text of its part, down to the next heading of its level, 400 characters at most. The tooltip fades away as soon as the pointer leaves the link or Ctrl is let go. A link to another document, `[the plan](notes.md#plan)` or Obsidian's `[[Notes#Plan]]`, shows the beginning of that document, or its heading's part, or its block, where the page gives the document (`readNote`, chapter 27; WebMark gives its open tabs, as they are now): a page reads no file of your computer, where MaxMark and MarkPad read the file. A link to the web shows nothing.

### 17.4 Other ways of writing links

| Markdown | What it is |
| --- | --- |
| `[text](https://example.com "A title")` | A link with a title. |
| `<https://commonmark.org>` | An address that is its own link (the `<` and `>` hidden). |
| `<team@example.com>` | An e-mail address that is its own link. |
| `[text][spec]` and, on a line of its own, `[spec]: https://spec.commonmark.org` | A reference link: the address is defined once, elsewhere in the document. The definition shows as written. |

An address written out, without `<` and `>`, is a link too, as in MaxMark and MarkPad and on GitHub: one that starts with `http://`, `https://`, `ftp://`, `mailto:`, `tel:` or `www.`, after a space, the start of a line or a `(`, up to the next space. A full stop, a comma or other punctuation at its end is not part of it, nor a `)` that closes no `(` inside it: `(see https://example.com/a_(b)).` links `https://example.com/a_(b)`. `www.example.com` goes to `http://www.example.com`. An e-mail address alone, `team@example.com`, is text: write `mailto:team@example.com`, or `<team@example.com>`. A format put on part of the address goes round all of it. In a CommonMark document (chapter 20) such an address is text, as CommonMark reads it.

### 17.5 Footnotes

A footnote is a reference in the text, `[^label]`, and its note, `[^label]: Its text`, anywhere in the document, a paragraph of its own; a note's later paragraphs are indented by four spaces:

```markdown
Markdown has footnotes.[^why]

[^why]: Because a note can say more than the text should.

    Its second paragraph.
```

The notes are numbered 1, 2, 3 in the order of their first references. A reference shows as its note's number, raised; rest the pointer on it to read the note, and Ctrl+click it to go to the note. A note shows as its number, then its text, indented as a list item's; one that nothing refers to shows with no number. The brackets and the label show while the caret is in them, as a link's syntax does; the raw Markdown view shows them as written. In MaxMark's flavor only, as MaxMark and MarkPad read them: a document in GitHub's or CommonMark's Markdown (chapter 20) has none.

**Copied** (chapter 22), the references are their numbers, raised for mail and Word, and the notes go at the end, in the order of their numbers, after a line; as plain text, each note after its number (`1. `). A note nothing refers to stays where it is.

**Listed:** WebMark's **View > Footnotes** lists the notes in the order of their numbers, each its number and its text; a click goes to the note's first reference, a double click to the note. (MaxMark's and MarkPad's pane is under the documents.)

**Inserting one:** type `/footnote`, or use a page's command for it (WebMark's **Insert > Footnote**; `insertFootnote()`, chapter 29): a reference goes in at the caret, after a selection, labelled with the next number no note has, and its note, empty, at the end of the document, under the notes there or a blank line after the text; the caret goes there to type it. One step of Undo. Not in code. MaxMark and MarkPad have the same, on Ctrl+Alt+F, which the editor does not take: Ctrl and Alt is AltGr, and types a character on many keyboards.

### 17.6 Obsidian's links

Notes written in Obsidian link to each other with double brackets, and the editor shows those links as Obsidian, MaxMark and MarkPad do, in MaxMark's flavor (a document in GitHub's or CommonMark's Markdown, chapter 20, shows the brackets as they are):

```text
[[Notes]]                shows   Notes
[[Notes|my notes]]       shows   my notes
[[Notes#Plan]]           shows   Notes > Plan
[[Notes#^summary]]       shows   Notes > ^summary
[[#Plan]]                shows   Plan
```

The brackets, the `#` and what is not shown appear while the caret is in the link, to edit it. In a table, write the `|` before the link's own text as `\|`, as Obsidian does.

**Ctrl+click** a link to a heading or a paragraph of the same document, `[[#Plan]]` or `[[#^summary]]`, to go there: to the heading of that name (in capitals or not, its punctuation aside), or to the paragraph that ends with `^summary`. A link to another note is the page's to follow: it is told the address of the note's file and Obsidian's names for the note, the heading and the block (chapter 33). WebMark goes to the tab of that name, `Notes.md` or `Notes`, and in it to the heading or the paragraph, and says so where no tab has that name; MaxMark and MarkPad open the note's file, found in the document's folder or in the folders under it. Hold Ctrl and rest the pointer on a link of the same document to see what it leads to (17.3).

**Ctrl+K** in such a link shows its address as itself, `[[Notes#Plan]]`: give it another to make it a standard Markdown link of the text it shows, or none to leave that text. WebMark's **Copy Link Address** copies it as `[[Notes#Plan]]`, and its Links pane lists it as it shows. The editor itself writes standard Markdown links. A copy (chapter 22) has such a link as a link to its note's file, `Notes.md#plan`.

**Obsidian's embedded notes.** A note embedded alone on its line, with a `!` before the brackets, shows the note's text in a box under its name, as Obsidian, MaxMark and MarkPad show it:

```text
![[Notes]]              all of Notes
![[Notes#Plan]]         the part of Notes under its heading Plan
![[Notes#^summary]]     the paragraph of Notes that ends with ^summary
```

A browser page has no folder of notes: the page gives the editor its notes by their names (`readNote`, chapter 27), and WebMark gives it its other open tabs, by their names. The box shows the note's text as the editor shows any text, to read: its front matter and its comments left out, and of a long note its first 50 paragraphs and how many more there are. The name at the top of the box is a link: **Ctrl+click** it to go to the note (WebMark: to its tab, at the heading). Nothing in the box is edited: the note is edited in its own document. The embed's own line, `![[Notes#Plan]]`, shows while the caret is on it, to change what the box shows. The box shows the note as it was when the line was last changed or the page drew the embeds again (`refreshEmbeds()`; WebMark, as a tab comes to the front). An embed in a line of text, in a quote, a list or a table, of the document itself, or in a document in GitHub's or CommonMark's Markdown, is the link it is; of a note the page does not give, the box is its name alone. Unlike MaxMark's and MarkPad's, the caret does not go through the box's lines and Copy does not copy them, a note embedded in the note shows as its `![[...]]`, and Word count and Find already leave the box out.

### 17.7 A link by typing `[[`

Type two opening brackets: a list opens at the caret with the documents the page offers (WebMark: the other open tabs). Type some of a name to narrow it, choose with Up and Down, and press Enter or Tab, or click a line: what you typed becomes a standard link to that document, `[Notes](Notes.md)`, one step of Undo. Escape puts the list away and leaves the brackets as typed.

- **A heading:** after a document's name, type `#` for its headings: `[[Notes#Plan` makes `[Plan](Notes.md#plan)`. `[[#` alone lists the headings of the document you are in: `[Plan](#plan)`.
- **Your own text for the link:** type it after a `|`: `[[Notes|see my notes` makes `[see my notes](Notes.md)`.
- **Typing the closing `]]`** takes the document or the heading you named in full; anything else stays as you typed it (an Obsidian link, chapter 17.6). The title you typed is the link's text: `[[notes]]` makes `[notes](Notes.md)`.

MaxMark and MarkPad do the same with the documents of the folder, its folders too, and offer to make a new document for a title none has; a page has no folders, and offers what it knows. Not in code. A page can turn it off (`linkSuggestions: false`), and gives the list its documents (`linkDocuments`, chapter 27).

## 18. Pictures

**Obsidian's pictures**, `![[picture.png]]`, show as pictures too, in MaxMark's flavor: at their own size, at a width (`![[picture.png|300]]`) or at a size (`![[picture.png|300x200]]`), read from where the page reads its pictures (chapter 33). A note embedded, `![[Some note]]`, is shown as it is written. MaxMark and MarkPad show them alike, and find the file in the document's folder.

The toolbar's picture button asks for a picture's address and puts the picture at the
caret:

```markdown
![](images/harbour.jpg)
```

The picture is shown in the document. The text between the brackets is its description, for
those who cannot see it: put the caret on the picture, its Markdown shows, and type the
description there.

```markdown
![The harbour at dawn](images/harbour.jpg)
```

- A paragraph that holds only a picture shows it centered.
- A relative address (`images/harbour.jpg`) is loaded from where the page says the
  document's pictures are (chapter 33).
- **A picture of a size of its own** is written as HTML, as GitHub, VS Code, Typora and
  Obsidian read it: `<img src="images/chart.png" alt="Chart" width="320">`. The editor shows
  an `<img>` alone (in a line of text, or on a line of its own) as a picture at that width,
  its height in proportion; `height` alone, the width in proportion; both, both. A size in
  pixels (`320` or `320px`); a percentage is not one. Its HTML shows with the caret in it, as a
  picture's Markdown does. Any other HTML is shown as it is written.
- **Resizing a picture:** click it, and it has a frame with eight handles. Drag one to make
  the picture wider or narrower; its height follows in proportion. When you let go, the
  picture's Markdown is written as an `<img>` of that width (`![Chart](chart.png)` becomes
  `<img src="chart.png" alt="Chart" width="320">`), one step of Undo. A key or a click
  elsewhere lets the picture go.
- **Copy Picture**, on WebMark's right-click menu of a picture (which has Cut and Copy too, and chooses the picture), puts the picture itself on the clipboard, as PNG, so that other programs paste it as a picture (Copy puts its Markdown there); an SVG is copied drawn at twice its size. The status bar says "Picture copied". A picture of another site that does not let the page read it cannot be copied, and WebMark says so. As MaxMark's and MarkPad's, which copy it as a bitmap too.
- Pictures cannot be pasted or dropped into the document yet (chapter 38): a picture is an
  address.

## 19. Tables

### 19.1 Making a table

The toolbar's table button puts a table of three columns and two rows after the paragraph
at the caret, with the first heading selected, ready to be typed over:

```markdown
| Column 1 | Column 2 | Column 3 |
| --- | --- | --- |
|  |  |  |
|  |  |  |
```

The first row is the heading row, drawn in bold on a shaded background. The `---` row under
it says that this is a table, and is not shown.

A table can also be pasted as Markdown, or written in the raw Markdown view (chapter 23). It
cannot be typed line by line in the formatted view, as Enter makes a new paragraph at the end
of each line.

**Rows copied from a spreadsheet** (Excel, Google Sheets, LibreOffice), or any text whose
lines have their cells between tabs, are pasted as a table: its first row the header, a blank
line before and after it. Pasted with the caret in a table, they fill its cells from the one
the caret is in, across and down; rows are added where the table has too few, and cells past
its last column are left out. Either is one step of Undo. Ctrl+Shift+V pastes the rows as
they are, as text. In code, a quote or a list item they are pasted as text too.

### 19.2 Writing in a table

| Keys | In a table |
| --- | --- |
| Tab | to the next cell, its text selected; in the last cell, a new row at the end |
| Shift+Tab | to the cell before, its text selected |
| Enter | a new row under the caret's row (under the heading row, from a heading), the caret in its first cell; in the last cell of the last row, out of the table, into an empty paragraph after it; in an empty last row, the row goes, and you are out of the table, as Enter on an empty item ends a list (MaxMark and MarkPad do the same) |
| Up, Down | to the cell above or below |

- A `|` typed or pasted in a cell is written `\|`, so that it is text and not the edge of a
  cell (each of `||` too).
- Nothing typed or taken out of a cell moves its edges. A `\` left or typed right before the
  cell's edge gets a space after it (the cell's padding), so that it shows as `\` and does
  not make the edge text; Backspace on the `\` of a `\|` in a cell does nothing, since a cell
  cannot hold a bare `|`.
- A cell is one line: a line break typed or pasted into it becomes a space.
- Spaces typed at the end of a cell show while the caret is after them.
- A row written with fewer cells than the table has columns shows the cells it lacks empty.
  Typing in one of them writes it into the row, with the `|` marks the row lacked.
- A selection that reaches from one cell into another, or from a cell out of the table, is
  not typed over, deleted or cut: that would take the edges of the cells with it. (Cut still
  copies it.) Bold and the other formats go on each cell's text. To take a table out, select
  from before it to after it.

### 19.3 Alignment, and what is not done yet

A column's alignment is written in the `---` row: `:---` to the left, `:---:` centered,
`---:` to the right.

```markdown
| Item | Price |
| :--- | ---: |
| Bread | 2.40 |
| Butter | 3.15 |
```

**Rows, columns and alignment**, as MaxMark and MarkPad have them: a page has them as the editor's methods (chapter 29), and WebMark in its **Table** menu and in the **Table** submenu of the right-click menu, for the cell clicked. **Insert Table Row Above** and **Below** put in an empty row beside the caret's, with the caret in it (nothing goes above the header row). **Insert Table Column Left** and **Right** put in an empty column beside the caret's. **Align Column Left**, **Center** and **Right** align the caret's column, and **Align Column by Style** takes its alignment away, its cells aligned as the stylesheet says; the column keeps its width (`---` becomes `:-:`). **Delete Row** (Ctrl+Shift+Backspace in WebMark) takes away the rows the selection touches, never the header row; **Delete Column** the caret's column, never the last one; **Delete Table** the whole table. Each is one step of Undo.

**Convert Text to Table...** makes the paragraphs the selection touches (the caret's, without one) the cells of a table with the columns you ask for, row by row: the first row is its header, and empty cells fill the last row. A cell is a paragraph's text as it is written, its lines joined; a heading keeps its words. Paragraphs in a list, a quote or a table are not converted. **Convert Table to Text** does the opposite: each cell of the caret's table becomes a paragraph again, row by row, and an empty cell makes none, so that after Convert Text to Table it gives back the very text there was; a table in a list or a quote is left as it is. A page has them as the editor's `convertTextToTable(columns)` and `convertTableToText()`.

**Select Table** selects the whole table the caret is in: what you type or paste then takes its place; Backspace, Delete and Cut take it away; Copy copies its Markdown. **Select Table Row** selects the caret's row, from its first cell to its last; a click just left of a row, where the pointer becomes an arrow pointing right, selects that row. **Select Table Column** selects the caret's column, its cells whole; a click just above a column, where the pointer becomes an arrow pointing down, selects that column. Copy then copies the cells, one to a line; Delete, Backspace and Cut empty them (Undo puts their text back); typing, or a click anywhere, goes on from the start of the column's first cell. A page has them as the editor's `selectTable()`, `selectTableRow()` and `selectTableColumn()`.

### 19.4 Column widths

A table spans the width of the text, and its columns share it as the cells of its `---` row are long: `|---|-----|-|` makes the second column five times as wide as the third, and the first three times as wide. Colons count too, so `| :---: | -: |` is five to two. A table with `---` in every column has its columns equal.

To make a column wider or narrower, drag the line between it and the next one with the mouse: over the line the pointer becomes a double arrow, and a blue line shows where it will go. Near where the two columns would be 1:1, 2:1, 3:1 or 4:1 (either way about), the line snaps there and turns magenta; Escape drops it. The editor then writes the `---` row again, its dashes shared as the columns are now drawn, in lowest terms with three dashes at least: columns of 1:2 are `| --- | ------ |`. Undo takes it back. Not in a read-only document. MaxMark and MarkPad do the same.

## 20. Lines, front matter, HTML and the rest

**A table of contents.** Insert > Table of Contents in WebMark, Table of Contents in the `/` list, or `[TOC]` typed on a line of its own, at the top level, puts in a table of contents: the editor shows it as the list of the document's headings, each on a line of its own, set in by its level, in the links' color; Ctrl+click on a line goes to its heading. The list follows your edits of the headings. The Markdown keeps only `[TOC]`, as Typora writes it; with the caret on its line, `[TOC]` shows, to edit or delete. `[TOC 2]` lists the headings of the second level and deeper, `[TOC 2-4]` those of the second to the fourth; Insert puts `[TOC 2]` in a document whose first heading is its only Heading 1, a title. A heading just above it, with nothing but empty lines between, is its own title, and is not listed. In a quote or a list, or with other text on its line, it is just text. MaxMark and MarkPad do the same; their stylesheets' `tableOfContents`, and an export's list, are not here.

**A horizontal line**: Ctrl+Shift+L, or the toolbar's button, puts one after the paragraph at
the caret; or type `---` (or `***`, or `___`) alone in a paragraph. With the caret in a block
of code or in a table, the line goes after the whole block or table, as a new table or a new
block of code does.

```markdown
The end of one part.

---

The start of the next.
```

`---` right under a line of text, with no blank line between, makes that text a heading
instead (chapter 11.3). The editor's Enter always leaves a blank line, so a `---` typed in a
new paragraph is a line.

**Front matter** is a block of YAML at the very start of a document, between two `---`
lines, that many tools read for a title, a date or tags. The editor keeps it, and does not show it: its lines take no room, and the caret steps over them, as in MaxMark and MarkPad. A page shows it with the `showFrontMatter` option or property (chapter 29), and WebMark with **View > YAML Front Matter**, which it remembers; shown, it is lines of a code font, which you edit as text. The raw Markdown view shows it always. Find does not look in front matter that is out of sight.

```markdown
---
title: Release notes
date: 2026-11-04
---

# Release notes
```

**The Markdown a document is written in.** A line `markdown: gfm` in the front matter says
the document is written for GitHub: it is read with GitHub's extensions alone (tables, task
lists, `~~strikethrough~~`), and `==text==`, `++text++`, `~text~` and `x^2^` are shown as
typed, as GitHub shows them. `markdown: commonmark` reads it as CommonMark alone, with no
tables, task lists or other extensions. Any other value, or none, reads it with all of the
editor's (MaxMark's and MarkPad's, which do the same).

```markdown
---
markdown: gfm
---
```

**Making and editing it.** WebMark's **Paragraph > Front Matter** shows the front matter and puts the caret at the end of its first line; a document with none gets some first, a line `title: ` at its top to fill in (one step of Undo). WebMark's **File > Properties...** shows the front matter in a box of its own: what is left there when you click OK is the document's front matter, one step of Undo, and emptied, the document has none. Above the box, **Written in** says the Markdown the document is written in: choose another and its `markdown:` line is written in the box, and a line you type there chooses it. WebMark's own takes the line out. A page does the same with `editFrontMatter()` and the `frontMatter` property (chapter 29). MaxMark and MarkPad have the same.

In such a document, the commands that would write marks its flavor does not have are off, in the toolbar, in the list that `/` opens, and in WebMark's menus and its paragraph type box: in GitHub's, Highlight, Underline, Subscript and Superscript; in CommonMark, Strikethrough, the table and the task list too. What you paste from a web page, Word or a mail program is written with the marks the flavor has, the rest as plain text: in CommonMark, a table becomes a paragraph for each of its rows, its cells between ` | `, and rows copied from a spreadsheet are pasted as the text they are. MaxMark and MarkPad do the same.

**HTML** in a document is kept and shown as written, in its own color, not rendered: a block
of HTML on lines of its own, or a tag in the text (`<kbd>Ctrl</kbd>`). The editor never
turns HTML into what it would look like in a browser.

**Character entities**, `&copy;` or `&nbsp;`, are shown as written too. In a link's address
and in its title they are read, as Markdown has it: an address written with `&amp;` opens
with `&`. The ones read there are the numbered ones (`&#38;`) and `&amp;`, `&lt;`, `&gt;`,
`&quot;`, `&apos;` and `&nbsp;`; any other name is taken as it is written (chapter 38).

**Comments** are text for you while you write, which a copy leaves out (chapter 22), as MaxMark's and MarkPad's printing and exports do. The editor reads both ways of writing one: Obsidian's, between two pairs of percent signs, `%%like this%%`, in a paragraph's text or as lines of their own, from a line that begins with `%%` to the one that closes it (blank lines and all); and HTML's, `<!-- like this -->`, which other programs read too. A comment shows in a quieter look, in italics; its `%%`, or its `<!--` and `-->`, show while the caret is on them. A document in GitHub's Markdown or CommonMark reads only HTML's. MaxMark and MarkPad do the same.

## 21. Undo and redo

Ctrl+Z undoes, Ctrl+Y (or Ctrl+Shift+Z) redoes, as many steps as there were. The toolbar's
first two buttons do the same. The browser's own Edit menu's Undo and Redo do too.

A step is what you would expect to undo at once:

- a word typed (a space and the next letter begin another step);
- a run of Backspace, or of Delete;
- one Enter, one format, one paste, one change of a paragraph's type;
- the text typed over a selection, together with the selection it took.

Undo and redo put the caret and the selection back where they were.

Loading another document (a page setting its `value`) starts the history over.

## 22. Copy, cut and paste

**A copy keeps its formats.** Ctrl+C copies the selection as the Markdown it is, and formatted:

```markdown
Some «**bold** and *italic*» text.
```

puts on the clipboard `**bold** and *italic*`, the Markdown, for Notepad, a code editor or a chat, which take plain text; the same formatted, for mail and Word, where it arrives with its bold and italic; and the Markdown again, in a format of the editor's own, which this editor's paste takes first, so that pasting it into another document, or back into this one, keeps its formats. Selecting just the word in `**bold**` takes `**bold**`: a construct whose whole text is selected is copied with its syntax.

**The text as it reads, in place of the Markdown.** A page can have Copy give programs that take plain text the text as you read it, `bold and italic`, without Markdown's marks (`copyTextAsItReads`, chapter 27); mail and Word still get it formatted, and a paste here its Markdown. WebMark has the choice in **Tools > Copy gives programs that take plain text**: **The Markdown** (to begin with) or **The text as it reads**, for every tab, remembered. (MaxMark and MarkPad give the same choice in Tools > Options > Editing, the Markdown to begin with.)

As it reads, a heading has no `#`, a list item has its bullet (`•`) or its number (`2.`) before it, a table's cells have tabs between them, and a paragraph is a line. Pictures, a task's box, the front matter and the fences of a block of code are left out; a quote is its text. Formatted, the headings, lists, quotes, code, tables, links, pictures and rules are kept, a task with its box. (MaxMark's and MarkPad's copy, in their formatted view, is the same, in their Pro editions.)

An Obsidian link (chapter 17.6) is copied as it shows, `Notes > Plan`, and formatted, as a link to its note's file, as MaxMark and MarkPad copy and export it: `[[Notes#Plan]]` to `Notes.md#plan`, `[[#Plan]]` to `#plan` in the same document, `[[Notes#^summary]]` to `Notes.md` (no file has a place of a block's), and `[[#^summary]]` as its text alone. An Obsidian picture, `![[cat.png|300]]`, is its picture at its size.

Where the browser keeps no format of a page's own beside the text and the HTML, a paste in an editor of the same page still takes the Markdown, when the clipboard's text is the text last copied there. Pasted into an editor of another page, it is then the formatted text that is read back as Markdown (below).

In the raw Markdown view, Copy puts the Markdown alone on the clipboard, as its text, as it is. A page can have the formatted view copy so too (`copyMarkdown`, chapter 27).

**Pasting reads Markdown.** Ctrl+V pastes the clipboard's text, and the editor reads it as
Markdown: a pasted `## Heading` is a heading, a pasted table is a table.

```markdown
Paragraph.¦
```

Enter, then paste

```markdown
| a | b |
| --- | --- |
| 1 | 2 |
```

and the document has a table.

**Rows copied from a spreadsheet** are pasted as a table, or into the table the caret is in
(chapter 19.1).

**Pasting formatted text makes Markdown of it.** Text copied from a web page, Word, Google
Docs or a mail program is pasted as Markdown: its headings, bold, italic, underline,
strikethrough, links, lists, quotes, code and tables are kept, written with the marks your
document already uses (`_` or `*`, `-`, `*` or `+`, `1.` or `1)`). Pictures on the web are
kept as pictures of their addresses. What says no more than its plain text (words alone,
or Markdown copied from a program that colors it, as VS Code does) is pasted as its text.

**Ctrl+Shift+V pastes the plain text**, without its formats, whatever was copied: a copy from this editor its plain text, the Markdown (read as Markdown, as any text pasted here) or the text as it reads. A page
may offer it in a menu too (WebMark's Edit > Paste as Plain Text). A clipboard that holds no
text (a copied picture, a file) pastes nothing, and a selection stays as it is.

Ctrl+X cuts (as does Shift+Delete). Pasted in a table cell, line breaks become spaces.

**The right-click menu** has the browser's Cut, Copy, Paste and Delete, and they do what the
keys do. A right-click outside the selection first puts the caret where it was clicked, as a
click does; one inside the selection keeps it, to cut or copy it. (The menu's Select All
selects nothing of the document: use Ctrl+A.)

## 23. The raw Markdown view

Ctrl+Shift+R or Shift+F12, or the toolbar's Markdown source button, shows the document as the Markdown
it is: plain text in the code font, every `#`, `*` and `|` in sight. Press it again to go
back to the formatted view.

- **Looking changes nothing.** The caret and the selection stay where they were, the text on
  the screen stays where it was, and going back leaves the document and its undo history as
  they were. With the caret on the screen, its line stays where it was; scrolled away from the
  caret, the line at the top of the window stays at the top, so that you go on reading where
  you were.
- **You can edit the Markdown there**, as plain text: typing, Enter (a new line), Backspace,
  Delete, Tab, copy, cut and paste. Undo and redo work there an edit at a time.
- **What you changed becomes the document when you go back**, as one step: one Ctrl+Z in
  the formatted view brings back the document as it was before you opened the raw view.
- **The formats are off there**: the toolbar's formatting buttons and keys do nothing.
- The caret's line has a light band behind it.
- **Each line looks like the kind of block it begins**: in the dark theme, as in MaxMark's and MarkPad's, headings are bold (the first two larger), and a block of code, its fences and the front matter each have a color of their own; in the light theme every line looks the same. A page restyles them by their classes (`.mde-content-raw-h1`, `.mde-content-raw-code-block`...: appendix B). What you type changes a line's look a moment after you stop.
- With the paragraph numbers or types on (chapter 24), each line is numbered and named as the
  paragraph it begins is in the formatted view.

The raw view is the place for what the formatted view does not do yet: a table's columns
and alignment, a list's numbering, a link reference's definition.

## 24. Paragraph marks, numbers, types and the outline

These change what is shown, not the document. They can be switched on in a read-only
document too.

**Paragraph marks** (the toolbar's ¶ button): a ¶ at the end of each paragraph and a ↵ at
each line break, to see where paragraphs end and lines break. The caret at the end of a
paragraph is before its ¶, in an empty paragraph too, and a selection that goes past the end
of a paragraph takes its ¶ in.

**Paragraph numbers** (the toolbar's # button): each paragraph's number in a column left of
the text. A table's row counts as one paragraph. The raw Markdown view numbers its lines the
same way, so a number points to the same place in both views.

**Paragraph types** (the button beside #): each paragraph's type, left of the text: Heading 1
to Heading 6, Paragraph, Bullet, List (a numbered item), Check (a task), List item (a further
paragraph of an item), Quote, Quote item, Code, Code fence, Table header, Table row, Rule,
Image, HTML, Definition, Front matter, Front matter fence, Empty paragraph, Other.

**The outline: collapsible headings.** When the page offers it (the demo's button with the
triangles), a small triangle beside each heading folds away what the heading heads: every
paragraph down to the next heading of the same level or a higher one. Click the triangle
again to open it.

```text
# Chapter one     ← folding it hides everything down to "Chapter two"
## Section 1.1    ← folding it hides its text, down to "Section 1.2"
Text...
## Section 1.2
Text...
# Chapter two
```

- A folded part is still in the document, and saved with it: it is only not shown.
- The caret steps over a folded part. If something puts the caret inside one (an undo, a
  page's command), the part opens.
- Switching the outline off opens every folded heading.

## 25. Zoom

| To | Do |
| --- | --- |
| zoom in or out by about 2% a notch | Ctrl and the mouse wheel over the document |
| zoom in or out by 10% | the toolbar's zoom buttons |
| go back to 100% | click the zoom's percentage in the toolbar |

The zoom goes from 25% to 500%. It scales the document, not the toolbar or the rest of the
page; the browser's own page zoom is not touched by Ctrl and the wheel over the document.

**Typewriter scrolling** holds the line you are writing at the middle of the editor: as you
type, and as the arrow keys and the other keys move the caret, the document scrolls so that
the caret's line stays there, the last line of the document too. A click or the mouse wheel
scrolls as usual, and the next key brings the line back. It is off unless the page turns it
on (`typewriterScrolling`, chapter 27); WebMark has it in its View menu.

**Focus mode** makes the paragraph you are writing stand out and fades the rest of the document: with text selected, the paragraphs it touches stand out, and in a table the row you are in. It works in both views. It is off unless the page turns it on (`focusMode`, chapter 27); WebMark has it in its View menu, **Focus Mode** (Ctrl+Shift+D), and remembers it. MaxMark and MarkPad have the same, on the same key.

## 26. Keyboard reference

**Formats and paragraphs**

| Keys | What they do |
| --- | --- |
| Ctrl+B | Bold |
| Ctrl+I | Italic |
| Ctrl+U | Underline |
| Ctrl+Shift+H | Highlight |
| Ctrl+Shift+X | Strikethrough |
| Ctrl+\` | Inline code |
| Ctrl+Space | Clear Formatting |
| Insert | Overwrite mode on or off |
| Ctrl+K | A link |
| Ctrl+1 to Ctrl+6 | Heading 1 to 6 |
| Ctrl+0 | An ordinary paragraph, whatever the paragraph is (a heading, an item, a quote, code) |
| Ctrl+Shift+= | One heading level deeper (a paragraph becomes Heading 1) |
| Ctrl+Shift+- | One heading level higher (Heading 1 becomes a paragraph) |
| Ctrl+Shift+7 | Numbered list |
| Ctrl+Shift+8, Ctrl+- | Bullet list |
| Ctrl+Shift+9 | Task list |
| Ctrl+Shift+Q | Quote |
| Ctrl+Shift+C | Code block |
| Ctrl+Shift+L | Horizontal line |

**Writing**

| Keys | What they do |
| --- | --- |
| Enter | A new paragraph; in a list, a new item; on an empty item, out of the list; in a table, a new row |
| Shift+Enter | A line break in the paragraph |
| Tab, Shift+Tab | At the start of an item's text: a level in or out; at the start of a heading's text: a level deeper or higher; in a table: the next or previous cell; elsewhere: a tab |
| Backspace, Delete | The character before or after; at a block's edge, its syntax off, or a join |
| Ctrl+Backspace, Ctrl+Delete | The word before or after |
| Ctrl+Z | Undo |
| Ctrl+Y, Ctrl+Shift+Z | Redo |
| Ctrl+C, Ctrl+X, Ctrl+V | Copy, cut (the Markdown, or the text as it reads, and the same formatted), paste (as Markdown; formatted text made Markdown) |
| Shift+Delete | Cut |
| Ctrl+Insert, Shift+Insert | Copy, paste: Windows' own keys for them, as MaxMark's and MarkPad's (the browser makes them Copy and Paste, on Windows and Linux) |
| Ctrl+Shift+V | Paste as plain text |

**Moving and viewing**

| Keys | What they do |
| --- | --- |
| Arrows, Home, End, Page Up, Page Down | Move (chapter 9); with Shift, select |
| Ctrl+Left, Ctrl+Right | A word back or on |
| Ctrl+Home, Ctrl+End | The start or end of the document |
| Ctrl+A | Select all |
| Escape | Drop the selection |
| Escape, then Tab or Shift+Tab | Leave the editor (Tab alone is the editor's) |
| On a Mac: Cmd+Left, Cmd+Right | The start or end of the line; with Shift, select |
| On a Mac: Cmd+Up, Cmd+Down | The start or end of the document; with Shift, select |
| On a Mac: Cmd+Backspace, Cmd+Delete | Delete to the start or the end of the line |
| Alt+F10 | To the toolbar (Escape comes back) |
| Shift+Alt+F1 | Screen reader mode on or off (chapter 8) |
| Ctrl+Shift+R, Shift+F12 | The raw Markdown view on or off |
| Ctrl and the mouse wheel | Zoom |

**Why these keys.** They are MaxPad's and MarkPad's, the Windows editors this one follows, except where a browser keeps a key for itself: Ctrl+Shift+T, Ctrl+\[ and Ctrl+\] are the browser's, so the lists are on the keys Google Docs uses (Ctrl+Shift+7, 8 and 9). The editor takes Ctrl+Shift+R while it has the focus, so the browser does not reload the page, and Ctrl+Shift+C, the browser's key to open its developer tools on an element (F12 opens them still). MaxMark and MarkPad switch the raw view with F12 too, which the browser keeps: here it is Shift+F12.

**In Firefox, Ctrl+Shift+Q quits the browser** (it asks first). It is Firefox's own key and a
page is not given it: make a quote with the toolbar's button there.

**Other keyboards.** A letter's key is the key that types the letter on your keyboard:
Ctrl+Z is the key marked Z, wherever it is (a German keyboard has Z and Y the other way
round, a French one has A where others have Q). On a keyboard that types no Latin letters
(Russian, Greek), the keys are those in the same places as on a US keyboard. The digits'
keys are the digits' whatever they type without Shift.

**Keys of your own, in WebMark.** **Tools > Keyboard Shortcuts...** lists every command of WebMark's menus with its keys, as MaxMark's and MarkPad's do. Select one, press keys in the box under the list (it says which command has them now), and **Assign** them to it: they are taken from the command that had them. **Remove** takes a command's keys away, **Reset** gives it back its own, and **Reset All to Defaults** gives every command its own again. **Save As...** saves every command's keys in a file, and **Load...** takes them from such a file, saved in this browser or another. **OK** keeps what you changed, in this browser, and the menus and the toolbar's tooltips show the keys as they are now. A command whose keys are not its own has them in bold, with its own beside them under **Default**; check **Changed only** to list just those. A key can be one with Ctrl or Alt, a function key (F1 to F24), or Shift+Delete or Shift+Insert, but not Ctrl and Alt with a letter or a character (that is AltGr, which types characters in many layouts). The keys that move the caret, Enter, Tab and Escape are not listed and stay as they are, and the browser keeps some keys a page is never given (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab). **Help > Keyboard Shortcuts** lists the keys as they are, to read.

**AltGr types.** On Windows, AltGr is Ctrl and Alt together, and many keyboard layouts type a
character with it: the Polish ł is AltGr+L and ć is AltGr+C, the Spanish @ is AltGr+2, the
French @ is AltGr+0. Such a key always types its character, and no command of the editor's
is on Ctrl and Alt with any key, so that none is in the way of a character on any keyboard.

**Vim keys.** A page can give the keyboard the keys of the Vim editor (`vimKeys`, chapter 27); WebMark has them in **Tools > Vim Keys**, for every tab, remembered, and its status bar says their mode. They work in modes. In **Normal** mode, where the text starts, the keys are commands that move the caret, and the caret is a block on the character a command works on; `i`, `a`, `I`, `A`, `o` and `O` go to **Insert** mode, where the keys type as ever, and **Escape** (or Ctrl+\[) comes back, the caret on the character typed last. A count before a command does it that many times (`3w`).

| Keys | What they do |
| --- | --- |
| `h` `j` `k` `l`, the arrows, Space, Backspace | Left, down, up, right; Space right, Backspace left. |
| `w` `b` `e`, `W` `B` `E` | The next word, the word before, the end of the word; of words of anything but spaces. |
| `0` `^` `$` `g_` | The start of the line, its first character that is not a space, its end, its last that is not. |
| `gg` `G`, a number and `G` | The first paragraph, the last, the one of that number. |
| `{` `}` | A paragraph back, a paragraph on. |
| `f` `t` `F` `T` and a character, `;` `,` | To that character in the line, or just short of it; again, and the other way. |
| `%` | The bracket that pairs with this one (or the next in the line). |
| `H` `M` `L` | The top, the middle and the bottom of what is on the screen. |
| `+` `-` `_`, Enter | The next line's first character, the line before's, this one's; Enter as `+`. |
| Ctrl+F, Ctrl+D, Ctrl+B, Ctrl+U | A page down, or up (where the page has not given the key a command of its own: WebMark's Ctrl+F is Find). |
| `zz` `zt` `zb` | The caret's line to the middle of the window, its top, its bottom. |
| `i` `a` `I` `A` | Type before the caret, after it, at the start of the line, at its end. |
| `o` `O` | Open a paragraph below, or above, and type. |
| `d` `c` `y` and a motion | Delete, change (delete and type), or yank (copy): `dw`, `c$`, `y2j`, `d3w` or `3dw`. |
| ... or a text object | `iw` `aw` a word (with the space after it), `ip` `ap` the paragraph, `i"` `a"` `i'` `i(` `a(` `ib` `i[` `i{` `iB` `i<` what is inside quotes or brackets (with them). |
| `dd` `cc` `yy`, `D` `C` `Y`, `s` `S` | The same for the whole line (a count for more lines), to its end, or one character. |
| `x` `X` `r` `~` | Delete the character, the one before; replace it with the next key typed; change its case. |
| `p` `P` | Paste after the caret, or before it; whole lines (`yy`, `dd`) below the paragraph's line or above it. |
| `J` | Join the next line to this one, a space between them. |
| `u`, Ctrl+R | Undo, redo (the document's own). |
| `.` | The last change again (with a count, that many times). |
| `R` | Type over the text (Replace mode), until Escape. |
| Ctrl+V (or Ctrl+Q) | Select a block: the same columns of several lines. Then `d`, `y` or `c`; `I` or `A` to type before it or after it on every line (Escape types it in the others); `r`, `~`, `u`, `U`; `o` and `O` for the other corners; `$` to the lines' ends. Ctrl+Q where the page's Ctrl+V pastes (WebMark's). |
| `v` `V` | Select characters, or whole lines (Visual modes): the motions move what is selected; then `d`, `c`, `y`, `p` (in place of it), `J`, a text object (`iw`, `ip`...), or `o` for the other end. Escape, or the same key again, leaves it. |
| `/` `?`, a text and Enter | Search for it towards the end, or towards the start (the page's search: WebMark's Find, the match selected). |
| `n` `N`, `*` `#` | The last search again, or the other way; the word at the caret, towards the end or the start. |
| `:`, a command and Enter | A command of the `:` line (below). With something selected it starts as `:'<,'>`, its lines. |
| `ZZ` `ZQ`, `gt` `gT` | As `:x` and `:q!`; the next tab and the one before (the page's). |

A line is a line on the screen: a long paragraph wrapped into several lines is that many, for `0`, `^`, `$`, `f` and `t`, `dd`, `cc`, `yy`, `D`, `I` and `A`, and `j` and `k` move by them; `o` and `O`, and whole lines pasted, go after or before the paragraph's own line, as a line opened in the middle of a wrapped paragraph would split it, and `J` joins those lines. **The clipboard is the one register**: what you yank or delete is on the clipboard (as the text reads; its Markdown comes back with it when it is pasted here), and `p` pastes what the clipboard has. The browser may ask once whether the page may read the clipboard; where it may not, `p` pastes what you yanked or deleted last, in any tab. There are no named registers. These are MaxMark's and MarkPad's keys. What you yank of a block is pasted as its lines, not as a block (MaxMark and MarkPad paste a block).

**The `:` line.** `:`, `/` and `?` open a line in the status bar, where what you type goes: Enter does it, Backspace takes a key back, Escape leaves it. A number goes to the paragraph of that number (`:12`), `$` to the last, `+3` and `-2` that many lines on and back. `:s/old/new/` replaces the first `old` in the line with `new`; after it `g` replaces every one in the line, `i` finds them in any case, `n` only counts them. A range before it says which lines: `%` all of them, `2,5` those paragraphs, `.,$` from here to the end, `'<,'>` what was selected (`:` typed with something selected puts it there). The pattern is Vim's: `.` any character, `*` any number of what is before it, `\+` one or more, `\(` `\)` a group, `\|` or, `\<` `\>` a word's edges, `^` `$` the line's ends, `\c` in any case, `\v` for fewer backslashes; in the replacement `&` is what was found and `\1` a group. Any character that is not a letter or a digit can stand in for `/` (`:s#/#-#`). `:s` alone, or `:&`, does the last one again (`:&&` with its `g` and `i`); an empty pattern is the last you looked for, so `*` and then `:s//new/` replaces the word at the caret. The status bar says what came of it ("3 substitutions on 2 lines"), and the caret goes to the last line changed; `u` takes it all back. The text it looks in is the text as it is shown, as Find's is, a line of a paragraph between its line breaks at a time. The other commands are the page's: in WebMark `:w` saves, `:q` closes the tab (asking about unsaved changes, as `:q!` does too), `:wq` and `:x` save and close it, `:wa` saves all, `:qa` closes every tab (a page cannot close the browser's window), `:e` opens a document, `:tabnew` makes a new one, `:tabn` and `:tabp` go to the next tab and the one before, `:noh` takes the color off the matches, and `:help` opens this manual. WebMark's `/` and `?` search as its Find does, with its Match case and Whole word, for what you typed as text (not as a pattern); so do `*` and `#`, for the word at the caret as text, not as a whole word only, as MaxMark and MarkPad do.

------

# Part II: Building it into a page

Everything in this part is in `src/index.js`:

```js
import {
  MarkdownEditor, DEFAULT_TOOLBAR, LIGHT_THEME, DARK_THEME,
} from './src/index.js';
```

Importing it also defines the `<markdown-editor>` element (chapter 36).

## 27. Options

`new MarkdownEditor(target, options)`. Every option may be left out.

| Option | Default | What it is |
| --- | --- | --- |
| `markdown` | `''` | The document to start with. |
| `theme` | `'light'` | `'light'`, `'dark'`, or a theme object (chapter 35). |
| `toolbar` | `true` | `true` for the whole toolbar, `false` for none, or a list of items and your own buttons (chapter 31). |
| `slashCommands` | `true` | A list of commands when `/` is typed at the start of a line or after a space (chapter 8.1). Also a property. |
| `pageCommands` | none | The page's own commands for the `/` list, listed after the blocks in place of the editor's others (chapter 8.1): `[{ label, detail, also, run(editor), enabled() }]`, or a function giving them as `/` is typed. `detail` is shown beside the name (where the command is, its key); `also` holds other words it is found by; one whose `enabled()` says false is not listed, nor one of a block's name. Taken, the `/` and what followed it are taken out, the keyboard is put back in the text, and `run` is called, given the editor. Also a property. |
| `symbolReplacements` | `true` | `->` made → and the other symbols as a space is typed after them (chapter 10.4). Also a property. |
| `autoCorrect` | `true` | Common typing errors put right as they are typed (chapter 10.4). Also a property. |
| `autoCorrections` | MaxMark's 28 | Auto-correct's list: `[typo, correction]` pairs, a typo one word, matched whatever its capitals. Also a property. |
| `emojiSuggestions` | `true` | A list of emoji when `:` and two letters of a name are typed at the start of a line or after a space (chapter 10.5). Also a property. |
| `dateSuggestions` | `true` | A list of dates when `@` and a day said in English are typed (chapter 10.6). Also a property. |
| `linkSuggestions` | `true` | A list of links when `[[` is typed (chapter 17.7). Also a property. |
| `readNote` | none | `(name) => markdown`: the Markdown of a note by its name, or null, for Obsidian's embedded notes, `![[Notes]]` (chapter 17.6). Also a property. |
| `linkDocuments` | none | The documents `[[` offers: `[{ name, headings }]` (`name` as the link writes it, `Notes.md`), or a function giving them. |
| `selectionBar` | `true` | A small bar of formats above a selection made with the mouse (chapter 8.2). Also a property. |
| `copyMarkdown` | `false` | Copy and Cut put the Markdown alone on the clipboard, as its text, without the copy formatted for mail and Word (chapter 22). Also a property. |
| `copyTextAsItReads` | `false` | Copy and Cut give programs that take plain text the text as it reads, `bold`, not the Markdown, `**bold**` (chapter 22). Also a property. |
| `githubCallouts` | `false` | A callout made here is written as GitHub writes one, `> [!TIP]`, not as Obsidian does, `> [!tip]` (chapter 15.1). Also a property. |
| `readOnly` | `false` | The document can be read, selected and copied, not changed (chapter 34). |
| `revealSyntax` | `true` | Show the syntax at the caret. `false` never shows it. |
| `revealUnfocused` | `false` | Show the syntax at the caret while the editor does not have the focus too. |
| `showFormattingMarks` | `false` | ¶ at each paragraph's end, ↵ at each line break. |
| `showParagraphNumbers` | `false` | Each paragraph's number, left of the text. |
| `showParagraphTypes` | `false` | Each paragraph's type, left of the text. |
| `showOutline` | `false` | Collapsible headings: the triangles beside them (chapter 24). |
| `screenReader` | `'auto'` | Screen reader mode (chapter 8): `'on'`, `'off'`, or `'auto'`, on with a mouse and off on a touch screen. Also a property. |
| `typewriterScrolling` | `false` | The caret's line held at the middle as you type (chapter 25). Also a property. |
| `focusMode` | `false` | Every paragraph but the one being written faded (chapter 25). Also a property. |
| `loadPicture` | none | `async (address) => url`: where a picture of the document is shown from, for an address the page cannot load it by (a file beside the document, say): a URL, or null (chapter 33). Also a property. |
| `savePicture` | none | `async ({ bytes, type, name, kind }) => address`: a picture pasted or dropped, kept where the page keeps its files; the answer its address, or `{ address, text, url }`, or null (chapter 33). Without it, pictures are refused. Also a property. |
| `codeLanguages` | none | Languages of the page's own for blocks of code (chapter 16.3), a list, each in MaxMark's and MarkPad's JSON form: the text of one of their language files (comments and trailing commas allowed, as they read them), or the object it is, `{ name, aliases, ignoreCase, rules, spans }`. One of the name of a built-in language takes its place. Also a property: setting it shows the code again in them, and throws for one that is no language (a `TypeError` in MaxMark's words, a `SyntaxError` for a pattern that is no regular expression), keeping the languages it had. `parseCodeLanguage(json)` tells whether a file is a language, and `builtInLanguageFiles()` gives the built-in ones as their files (`{ fileName, json, language }`), both exported. |
| `vimKeys` | `false` | The keys of the Vim editor (chapter 26). Also a property; `vimMode` and `vimStatus` say where they are, and the `vimstatuschange` event tells of a change. A search, the commands of the `:` line and `:s`'s replacing are the page's: the `vimsearch`, `vimcommand` and `vimsubstitute` events (chapter 30). |
| `showFrontMatter` | `false` | Front matter shown: off, its lines are folded away and the caret steps over them (chapter 20). Also a property. |
| `rawMode` | `false` | Start in the raw Markdown view. |
| `imageBase` | the page | The URL that relative picture addresses are read from (chapter 33). |
| `openLinks` | `true` | Ctrl+click opens a web or e-mail link in a new tab. |
| `prompt` | `window.prompt` | `async (question, value) => answer`: asks for a link's or a picture's address (chapter 32). |
| `onChange` | | `(editor) => {}`, called after every change, as the `change` event. |
| `label` | `'Markdown editor'` | The name screen readers give the editor. |
| `padding` | `[16, 24, 24, 24]` | The room around the text, in px: top, right, bottom, left (as CSS). |

A note-taking editor with a short toolbar and the paragraph numbers on:

```js
const notes = new MarkdownEditor('#notes', {
  markdown: localStorage.getItem('notes') ?? '',
  toolbar: ['undo', 'redo', '|', 'block', '|', 'strong', 'em', '|',
    'bullet', 'task', '|', 'numbers'],
  showParagraphNumbers: true,
  onChange: (editor) => localStorage.setItem('notes', editor.value),
});
```

Most options are properties too, which can be changed at any time: `readOnly`, `theme`,
`imageBase`, `rawMode`, `showFormattingMarks`, `showParagraphNumbers`,
`showParagraphTypes`, `showOutline`, `typewriterScrolling`, `focusMode`, `showFrontMatter`, `toolbarItems` (the toolbar), `zoom` and `overwrite` (overwrite mode, chapter 9.1).

```js
editor.readOnly = true;
editor.theme = 'dark';
editor.showParagraphNumbers = true;
editor.zoom = 1.25;   // 125%
```

## 28. The document: value, version and selection

| Member | What it is |
| --- | --- |
| `value` | The Markdown, in the document's own line endings. Setting it loads a new document: the caret at the start, the undo history cleared, the raw view left. |
| `getMarkdown()`, `setMarkdown(text)` | The same as reading and setting `value`. |
| `version` | A number that changes with every change of the document. |
| `selection` | `{ anchor, caret }`: where the selection starts and where the caret is, as offsets in the Markdown. |
| `select(anchor, caret)` | Selects from `anchor` to `caret` (or puts the caret at `anchor`), and scrolls it into view. |
| `promoteSection(p)`, `demoteSection(p)`, `moveSection(p, by)`, `selectSection(p)`, `deleteSection(p)`, `sectionsMarkdown(p)`, `moveSectionTo(p, before)` | `moveSectionTo` puts the section before the heading at paragraph `before` (the paragraph count: at the end), as a heading dragged in an outline. `p` one paragraph, or a list for several headings (Promote, Demote, Delete, the Markdown of several apart; Select of several that follow one another). The outline's commands on the section of the heading at the view's paragraph `p` (the heading and what is under it, down to the next heading of its level or higher): Promote and Demote it with every heading of its section, Move it Up (`by` -1) or Down (1) past the section of its level, under the same heading, select it, delete it; one step of Undo each; false where it cannot be done (a Heading 1 promoted, a Heading 6 in it demoted, nothing of its level that way, a heading in a quote or a list moved, the raw view, a read-only document). |
| `goToHeading(slug)` | The caret to the heading a link's slug names (`plan` for `#plan`, `plan-1` the second of that name), at the top of the window, as following the link does: for a page that follows another document's link to this one. False where there is none, or in the raw view. |
| `internalLink(paragraph)` | Generate Internal Link: a Markdown link to the heading of the part the caret is in (the heading it is on, or the last before it), its text the selected text or else the heading's, `[The plan](#the-plan)`; given a heading's paragraph of the view (as an outline lists it), a link to that heading. `null` in the raw view, before the first heading, or for a heading with no letters or digits. The page puts it on the clipboard. |
| `place`, `goToPlace(place)` | Where the user is, `{ anchor, caret, scrollTop }`: the selection and how far the text is scrolled; `goToPlace` comes back to it, the keyboard in the text. `linkfollowed` (chapter 30) gives the place a link was followed from, for a Go Back of the page's. |
| `blockType` | The type of the paragraph at the caret (below). |
| `frontMatter` | The front matter's YAML, its lines between the `---` lines joined by "\n"; `null` for none. Set, it is the document's front matter, one step of Undo: emptied (`''` or `null`), the document has none; a document with none gets it at its top (chapter 20). `hasFrontMatter` says whether there is any. |
| `paragraphNumber` | The number of the paragraph at the caret, as the paragraph numbers count: for a status bar. |
| `focus()` | Gives the editor the focus. |
| `focusToolbar()` | Gives the toolbar the focus, at its button last used (Alt+F10; chapter 8). |
| `destroy()` | Takes the editor out of the page. |
| `disconnect()`, `connect()` | For an editor made with `new MarkdownEditor` whose element the page takes out and may put back: `disconnect()` once it is out, so that an editor never put back is freed; `connect()` once it is back, which lays it out again and scrolls it to where it was. The `<markdown-editor>` element calls them itself (chapter 36.3). |

**Offsets** count the characters of the Markdown from 0, with each line ending counted as one
character ("\n"), whatever the document's own line endings are.

```js
editor.value = 'Hello, world.';
editor.select(7, 12);          // selects "world"
editor.selection;              // { anchor: 7, caret: 12 }
editor.select(13);             // the caret at the end
```

A selection made backward, from right to left, has its `anchor` after its `caret`.

**`blockType`** is one of `'paragraph'`, `'h1'` to `'h6'`, `'bullet'`, `'number'`,
`'task'`, `'quote'`, `'callout'`, `'code'`, `'table'`, `'rule'`, `'html'`, `'front-matter'` (the document's front matter, which looks like a block of code and is none: Code Block does nothing there), `'blank'` (an empty
paragraph), and `'markdown'` in the raw view.

**Unsaved changes.** Keep the `version` you saved:

```js
let saved = editor.version;
const isUnsaved = () => editor.version !== saved;

saveButton.addEventListener('click', async () => {
  await upload(editor.value);
  saved = editor.version;
});
```

## 29. Commands

Each of these does what its key or toolbar button does. They do nothing in a read-only
document or in the raw Markdown view.

| Method | What it does |
| --- | --- |
| `toggleInline(format)` | `'strong'`, `'em'`, `'underline'`, `'strike'`, `'highlight'`, `'code'`, `'sub'` or `'sup'`, on or off (chapter 12). |
| `clearInline()` | Clear Formatting (Ctrl+Space): every format of how the selected text looks taken off, one step of Undo; code and links stay (chapter 12). False if there was nothing to take off. |
| `isInline(format)` | Whether the selection (or the caret) is in that format. |
| `setBlockType(type)` | The paragraphs the selection touches made `'paragraph'`, `'h1'` to `'h6'`, `'quote'`, `'bullet'`, `'number'`, `'task'` or `'code'`; the same type again makes them paragraphs. |
| `setHeadingLevel(level)` | Headings of `level` 1 to 6, or paragraphs for 0 (headings alone). Not a switch. |
| `makeParagraph()` | What the caret is in made an ordinary paragraph, whatever its type: Ctrl+0 (chapter 11.1). |
| `insertFootnote()` | A reference to a new footnote at the caret, and its note at the end of the document, where the caret goes (chapter 17.5). |
| `makeCallout(kind)` | The paragraphs the selection touches made a callout of `kind` (`'note'`, `'tip'`, `'warning'`... any other a note), or the callout they are in one of that kind (chapter 15.1). `calloutKind` says the kind of the one the caret is in, or null; `CALLOUT_KINDS` (exported) lists the kinds, their colors and their icons. |
| `stepHeadingLevel(by)` | One level deeper (`1`) or higher (`-1`). |
| `insertTable(columns, rows)` | A table after the paragraph (3 and 2 if not given). |
| `tableInfo` | The caret's table: `{ row, column, rows, columns, alignment, canDeleteRows, canDeleteColumn }`, `row` 0 for the header, or null outside one (chapter 19.3). |
| `insertTableRow(above)`, `insertTableColumn(right)` | An empty row below the caret's (above it), an empty column left of it (right of it). |
| `alignTableColumn(alignment)` | The caret's column aligned: `'left'`, `'center'`, `'right'`, or `''` by the stylesheet. |
| `convertTextToTable(columns)`, `convertTableToText()`, `tableConversions` | The paragraphs the selection touches made the cells of a table, row by row; the caret's table made paragraphs again; and whether each can be done here, `{ textToTable, tableToText }`. |
| `selectTable()`, `selectTableRow()`, `selectTableColumn()` | The caret's table selected whole (typed over or deleted as one), its row, or its column (its cells copied one to a line, or emptied). |
| `deleteTableRows()`, `deleteTableColumn()`, `deleteTable()` | The rows the selection touches (never the header), the caret's column (never the last), the whole table. |
| `insertRule()` | A horizontal line after the paragraph. |
| `insertToc()` | A table of contents, `[TOC]` (or `[TOC 2]` under a title), after the paragraph (chapter 20). |
| `refreshEmbeds()` | The embedded notes drawn again as `readNote` gives them now (chapter 17.6): after a note changed. |
| `editFrontMatter()` | Paragraph > Front Matter: the front matter shown (`showFrontMatter`) and the caret at the end of its first line; a document with none gets a line `title: ` at its top first, the caret at its end, one step of Undo (chapter 20). |
| `insertCodeBlock(language)` | An empty block of code after the paragraph, with its language; with a selection, the selected paragraphs in a block. |
| `insertLink(address, title)` | The selection made a link to `address` (with a title, if given); in a link, its address changed instead, and an empty address takes the link away (chapter 17.2). |
| `refreshPictures()` | `loadPicture` asked again for the pictures it gave no URL for (chapter 33). |
| `insertPictures(files)` | Pictures the page has as files (ones the user picked, say) handed to `savePicture` and put in at the caret, as pictures pasted are (chapter 33); their `kind` is `'insert'`. A promise, settled once they are in. |
| `insertImage(address, description)` | A picture at the caret. The description is text (a `]` in it is written `\]`), and an address with a space, a parenthesis or an angle bracket is written in angle brackets, as a link's is. |
| `promptLink()`, `promptImage()` | Ask for the address (chapter 32), then as above. |
| `undo()`, `redo()` | A step back or forward. `canUndo` and `canRedo` say whether there is one. |
| `inOneStep(edits)` | Several edits, made in the function `edits`, as one step of undo: one undo takes them all back (chapter 37.11). In the raw Markdown view they stay an edit each. |
| `bookmarks` | The document's bookmarks, as MaxMark's and MarkPad's: names at places in the Markdown (offsets with "\n" line endings) that move with its text as it is typed, undone and edited in the raw view. `add(name, offset)` (false for a name another has, whatever its case), `move(name, offset)`, `rename(name, newName)`, `remove(name)` and `clear()` change them and raise `change`; `has(name)` and `items` (`{ name, offset }`s, in order) read them. A paragraph with one has a blue ribbon left of its first line, which says their names under the pointer. They are not written in the Markdown nor undone, and a document loaded (`value`) has none: the page keeps them where it wants. `keptBookmarks(text, bookmarks)` and `placedBookmarks(json, text)`, which `index.js` exports, keep them with the words of their lines and find them again in a text changed before them. |
| `compareWith(markdown, label)`, `comparison`, `nextDifference(by)` | Compare, as MaxMark's and MarkPad's: the document against `markdown` (its saved version), what changed shown in the text, marked again as it changes, until `compareWith(null)`; `comparison` gives `{ label, changed, added, removed, endings }`; `nextDifference(1)` and `(-1)` take the caret to the next or previous place that differs. |
| `offsetAt(position)`, `positionAt(offset)` | A position of the text view, `{ paragraph, index }`, as an offset in the Markdown (what `select` takes), and back (chapter 37.11). |
| `toggleRawMode()` | The raw Markdown view on or off (also the `rawMode` property). |
| `collapseAll()`, `expandAll()` | Fold every heading (only with `showOutline` on), or open them all. |
| `zoomIn()`, `zoomOut()`, `resetZoom()` | 10% larger, smaller, or 100%. |
| `execute(name)` | Any of these by its toolbar name (below). |

`execute(name)` runs a command by name, as the toolbar does: `'undo'`, `'redo'`,
`'strong'`, `'em'`, `'underline'`, `'strike'`, `'highlight'`, `'code'`, `'sub'`, `'sup'`,
`'paragraph'`, `'h1'` to `'h6'`, `'quote'`, `'bullet'`, `'number'`, `'task'`,
`'codeblock'`, `'rule'`, `'table'`, `'link'`, `'image'`, `'marks'`, `'numbers'`,
`'types'`, `'outline'`, `'raw'`, `'zoomin'`, `'zoomout'`, `'zoom'`, `'collapseAll'` and
`'expandAll'`. An unknown name throws an error; `MarkdownEditor.isCommand(name)` says
beforehand whether a name is one of these.

Examples:

```js
// A heading from a button of the page's own
document.querySelector('#make-title').addEventListener('click', () => {
  editor.setHeadingLevel(1);
  editor.focus();
});

// A 4 x 3 table
editor.insertTable(4, 3);

// A code block for Python
editor.insertCodeBlock('python');

// The word at the caret as code
editor.toggleInline('code');

// The selection as a link, with a title
editor.insertLink('https://commonmark.org', 'CommonMark');

// Whatever a menu item names
menu.addEventListener('select', (event) => editor.execute(event.detail));
```

A button of the page's own takes the focus when it is clicked: call `editor.focus()` after
the command, or make the button not take it (`mousedown` → `preventDefault()`), as the
editor's own buttons do. Buttons in the editor's toolbar (chapter 31) do this by themselves.

## 30. Events

The editor is an `EventTarget`: `editor.addEventListener(name, listener)`.

| Event | When | `event.detail` |
| --- | --- | --- |
| `change` | after every change of the document | |
| `selectionchange` | after the caret or the selection moves | |
| `modechange` | after the raw Markdown view is switched on or off | |
| `zoomchange` | after the zoom changes | |
| `overwritechange` | after overwrite mode is switched on or off (Insert, or `overwrite` set) | |
| `toolbarclick` | after a click on a button of the page's own in the toolbar | `name`, `item` |
| `linkclick` | on a Ctrl+click on a link; cancelable | `href`, `title`, and `wiki` for an Obsidian link to another note (chapter 33) |
| `linkfollowed` | after a link was followed to a place of the document: a heading, a footnote's note, an Obsidian link's heading or block | `from`: where the user was, a `place` (chapter 28), for a page's Go Back |
| `clipboardunavailable` | when Shift+Delete or Ctrl+Shift+V could not use the clipboard (the browser did not allow the page to write or read it): nothing was cut or pasted | |
| `vimstatuschange` | after Vim's keys (`vimKeys`) change mode, or `vimStatus` changes | |
| `vimsearch` | on a search of Vim's keys: `/` or `?` and a text, `n`, `N`, `*`, `#`; cancelable: a page that searches calls `preventDefault()`, else the status bar says there is no search | `text` (null for the last search again), `forward`, `wholeWord` (`*` and `#`) |
| `vimcommand` | on a command of Vim's `:` line that is not a line's number or `:s`, and on `ZZ` (`x`), `ZQ` (`q!`), `gt` (`tabnext`) and `gT` (`tabprevious`); cancelable: a page that does it calls `preventDefault()`, else the status bar says it is no command | `command`, without the `:` |
| `vimsubstitute` | on Vim's `:s`; cancelable: a page that replaces calls `preventDefault()` and sets what came of it in `detail`, which the status bar says | `start`, `end` (the lines of the range, as positions), `regExp` (the pattern as a regular expression, with `g` and `u`), `replace(match)` (the text for a match `regExp` found), `everyMatch`, `countOnly`; the page sets `count`, `lines`, `last` (the position of the last match) and `problem` |

A status bar, as the demo's:

```js
const status = document.querySelector('#status');

function showStatus() {
  const words = editor.value.split(/\s+/).filter(Boolean).length;
  const where = editor.paragraphNumber
    ? `paragraph ${editor.paragraphNumber} · ` : '';
  status.textContent = `${where}${editor.blockType} · ${words} words`;
}

editor.addEventListener('change', showStatus);
editor.addEventListener('selectionchange', showStatus);
editor.addEventListener('modechange', showStatus);
showStatus();
```

`change` comes once for each change, after the document has changed: reading `value` in it
gives the new document.

## 31. The toolbar: choosing items, adding your own

### 31.1 Choosing the editor's items

`toolbar: true` shows `DEFAULT_TOOLBAR`:

```js
['undo', 'redo', '|', 'block', '|', 'strong', 'em', 'underline', 'strike',
  'highlight', 'code', '|', 'quote', 'bullet', 'number', 'task', 'codeblock',
  '|', 'link', 'image', 'table', 'rule', '|', 'marks', 'numbers', 'types',
  'raw', '|', 'zoomout', 'zoom', 'zoomin']
```

`'|'` is a separator. A list of your own shows those items, in that order. Appendix D says
what each one is. One more item, `'outline'` (collapsible headings on and off), is not in
the default list: a page that wants to offer it adds it.

An item may be the name of any command `execute` takes (chapter 29): one the editor has no
icon for, such as `'h2'` or `'sub'`, is a button of its name. A name that is no command, a
misspelt `'bolld'`, is shown too, so that you see it: as a button that is off and stays off,
with its name for its text and a tooltip that says the name is no command.
`MarkdownEditor.isCommand(name)` says whether a name is a command's.

```js
// Only the formats
new MarkdownEditor('#comment', {
  toolbar: ['strong', 'em', 'code', '|', 'link', 'bullet'],
});

// The default toolbar, and the outline at the end
new MarkdownEditor('#book', {
  toolbar: [...DEFAULT_TOOLBAR, '|', 'outline'],
  showOutline: true,
});

// The default toolbar without the view buttons
const formatting = DEFAULT_TOOLBAR.filter(
  (item) => !['marks', 'numbers', 'types', 'raw'].includes(item));
new MarkdownEditor('#simple', { toolbar: formatting });

// No toolbar
new MarkdownEditor('#bare', { toolbar: false });
```

`toolbarItems` is the list, to read or to set at any time; setting it builds the toolbar
again.

```js
editor.toolbarItems = ['undo', 'redo'];
editor.toolbarItems = DEFAULT_TOOLBAR;
editor.toolbarItems = [];   // no toolbar
```

### 31.2 Adding buttons of your own

A button of your own is an object in the list, beside the editor's names:

| Field | What it is |
| --- | --- |
| `name` | A name of your own, given back in the `toolbarclick` event. |
| `title` | The button's tooltip, and its name for screen readers. |
| `icon` | An SVG: a whole `<svg>` element, or what goes inside a 24 x 24 one drawn in strokes, as the editor's icons are. |
| `label` | Text, for a button with no icon. |
| `onClick(editor, event)` | What a click does. |
| `pressed(editor)` | `true` or `false`: the button is a switch, shown pressed or not. |
| `enabled(editor)` | `false` while it cannot be clicked. |
| `keepFocus` | `false` to leave the focus where the click put it (the editor takes it back by default). |

It looks like the editor's buttons, the caret stays in the editor, and `pressed` and
`enabled` are asked again whenever the toolbar is brought up to date: after every change and
every move of the caret.

A Save button, off while there is nothing to save:

```js
let saved = 0;
const saveButton = {
  name: 'save',
  title: 'Save (Ctrl+S)',
  icon: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h8V3"/>' +
    '<rect x="8" y="13" width="8" height="5"/>',
  enabled: (editor) => editor.version !== saved,
  onClick: async (editor) => {
    await upload(editor.value);
    saved = editor.version;
    editor.refreshToolbar();
  },
};

const editor = new MarkdownEditor('#editor', {
  toolbar: [saveButton, '|', ...DEFAULT_TOOLBAR],
});
saved = editor.version;
editor.refreshToolbar();
```

A switch, as the demo's read-only button:

```js
const lock = {
  name: 'readonly',
  title: 'Read-only',
  icon: '<rect x="4" y="11" width="16" height="10" rx="2"/>' +
    '<path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  pressed: (editor) => editor.readOnly,
  onClick: (editor) => (editor.readOnly = !editor.readOnly),
};
```

Buttons with text, for subscript and superscript:

```js
const sub = { label: 'x₂', title: 'Subscript',
  onClick: (editor) => editor.toggleInline('sub') };
const sup = { label: 'x²', title: 'Superscript',
  onClick: (editor) => editor.toggleInline('sup') };

new MarkdownEditor('#editor', {
  toolbar: [...DEFAULT_TOOLBAR.slice(0, 10), sub, sup,
    ...DEFAULT_TOOLBAR.slice(10)],
});
```

(The first ten items of the default list end with the inline code button.)

An icon may be a whole SVG of your own, in colors of its own:

```js
const star = {
  name: 'star', title: 'Star this note',
  icon: '<svg viewBox="0 0 24 24"><path fill="gold" stroke="none" ' +
    'd="M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z"/></svg>',
  onClick: () => toggleStar(),
};
```

When the state that `pressed` or `enabled` reads changes outside the editor, call
`editor.refreshToolbar()` to show it.

Every click on a button of your own also raises `toolbarclick`, so one listener can handle
all of them:

```js
editor.addEventListener('toolbarclick', (event) => {
  analytics.track('toolbar', event.detail.name);
});
```

## 32. Asking for addresses

The link and picture commands ask for an address with the browser's `window.prompt`. Give
the `prompt` option to ask in a dialog of your own. It is called with the question and the
value to start with, and returns the answer (or a promise of it); `null` or an empty answer
cancels.

```html
<dialog id="ask">
  <form method="dialog">
    <label><span id="ask-question"></span> <input id="ask-value"></label>
    <button value="ok">OK</button>
    <button value="cancel" formnovalidate>Cancel</button>
  </form>
</dialog>
```

```js
const dialog = document.querySelector('#ask');

function ask(question, value) {
  document.querySelector('#ask-question').textContent = question;
  const input = document.querySelector('#ask-value');
  input.value = value;
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok' ? input.value : null);
    }, { once: true });
  });
}

const editor = new MarkdownEditor('#editor', { prompt: ask });
```

The questions are `'Link address:'` (starting with `https://`, or the address of the link the
caret is in) and `'Picture address:'`. An answer of just `https://` makes no link; an empty
answer, with the caret in a link, takes the link away.

A picture picker of your own, that uploads a file and gives its address:

```js
const editor = new MarkdownEditor('#editor', {
  prompt: async (question, value) => {
    if (question !== 'Picture address:') return window.prompt(question, value);
    const file = await pickFile('image/*');   // your own file picker
    if (!file) return null;
    return uploadAndGetUrl(file);            // your own upload
  },
});
```

## 33. Links and pictures

**Links.** A Ctrl+click on a link raises `linkclick`, with the link's `href` and `title`.
Unless a listener calls `preventDefault()`, a link to `http:`, `https:` or `mailto:` opens in
a new tab; other links do nothing. `openLinks: false` opens none.

**Obsidian's links** (chapter 17.6): one to another note, `[[Notes#Plan]]`, raises `linkclick` too. Its `href` is the address a Markdown link to the same place would have, `Notes.md#plan` (the note's name with `.md`, and the heading's name as GitHub writes it: small letters, hyphens for its spaces, its punctuation left out), and its `wiki` is Obsidian's names, `{ note: 'Notes', heading: 'Plan', block: null }`, for a page that finds notes as Obsidian does: by their names, wherever they are. `[[Notes#^summary]]` has `block: 'summary'` (and `href` `Notes.md#^summary`); `[[Notes|my notes]]` has `heading: null`. One to a heading or a paragraph of the same document is followed by the editor itself, and raises nothing.

```js
editor.addEventListener('linkclick', (event) => {
  const { wiki } = event.detail;
  if (wiki) {
    event.preventDefault();
    openNote(wiki.note, wiki.heading, wiki.block); // your own
  }
});
```

Links between the pages of an application, handled by its own router:

```js
editor.addEventListener('linkclick', (event) => {
  const { href } = event.detail;
  if (href.startsWith('/') || href.startsWith('#')) {
    event.preventDefault();
    router.navigate(href);
  }
});
```

**Pictures.** A picture with a relative address (`images/cat.png`) is loaded from
`imageBase`, or from the page's own address when there is none. Set it to where the
document's pictures are, usually the folder the document came from:

```js
const url = new URL('docs/guide.md', location.href);
editor.value = await (await fetch(url)).text();
editor.imageBase = new URL('./', url).href;   // docs/
```

A whole address (`https://...`, `data:...`) is loaded as it is, and one that starts with `/`
from the site's root. The `<markdown-editor>` element's `src` sets the base to the file's
folder by itself.

**Pictures the page shows.** A picture whose address the page cannot load it by (a file beside a document read from the disk, which a page cannot open by its address) is shown where the page gives `loadPicture`: a function given the picture's address, as the Markdown has it, which answers with a URL to show it from (`URL.createObjectURL` of the file, say), or null, for the address to be loaded as ever. It is asked once for each address; `refreshPictures()` asks again for those it gave nothing for (once the page can read the folder, say).

**Pictures pasted or dropped.** A page that keeps pictures gives the editor `savePicture`, a function that is given each picture pasted (a screenshot, a picture copied, picture files copied) or dropped on the text, and keeps it where the page keeps its files: it uploads it, puts it in its storage, writes it beside the document. It answers with the picture's address, and the editor puts the picture in at the caret, or where it was dropped, as one step of Undo, as MaxMark and MarkPad put in theirs:

```js
const editor = new MarkdownEditor(element, {
  savePicture: async ({ bytes, type, name, kind }) => {
    const answer = await fetch('/pictures', { method: 'POST', body: bytes,
      headers: { 'Content-Type': type, 'X-Name': name } });
    return (await answer.json()).address;   // 'pictures/shot.png'
  },
});
```

`bytes` is the picture (a `Uint8Array`), `type` its kind (`image/png`), `name` its file's name ("image.png" for a picture of the clipboard, as the browser names it) and `kind` `'paste'`, `'drop'`, or `'insert'` for pictures a page gives `insertPictures(files)` (a picture the user picked, say). The answer may be `{ address, text, url }` too: the text a reader sees in the picture's place (else the name of its file), and a URL to show it from while the document is open, for an address the page cannot load it from (`URL.createObjectURL` of its bytes, say). Null leaves it out. A paste with text is pasted as text, as ever; Undo takes the picture out of the text, and leaves what the page made of it. Without `savePicture`, a picture is not pasted, and files dropped on the text are refused, so that the browser does not open them in place of the page.

## 34. Read-only documents

`readOnly: true` (or `editor.readOnly = true`) makes the document one that is read, not
changed: no typing, no formats, no undo or redo (by key, by button, by the browser's Edit
menu, or by `undo()` and `redo()`). Selecting and copying still work, Ctrl+click still
follows links, and the view buttons (marks, numbers, types, the raw view, the zoom) still
work. The syntax at the caret is not shown, so the document reads as formatted text.

The undo history is kept: an editor made read-only and then editable again undoes what was
done before.

A viewer for Markdown, with no toolbar:

```js
new MarkdownEditor('#preview', {
  markdown: article,
  readOnly: true,
  toolbar: false,
});
```

A page that shows a document and lets its owner edit it:

```js
editButton.addEventListener('click', () => {
  editor.readOnly = !editor.readOnly;
  editButton.textContent = editor.readOnly ? 'Edit' : 'Done';
  if (!editor.readOnly) editor.focus();
});
```

## 35. Looks: themes and stylesheets

The look of the document comes from a stylesheet the editor puts in the page, which the page's own stylesheet covers: MaxMark's and MarkPad's stylesheet files are not read, the page's CSS being the editor's stylesheet. There are three ways to change it, from the simplest:

1. **A theme**: `'light'`, `'dark'`, or an object of values over one of them.
2. **Custom properties** in your own CSS: `--mde-heading-color` and the rest.
3. **Rules of your own** for the editor's classes: `.mde-content-h1` and the rest.

### 35.1 Themes

```js
new MarkdownEditor('#editor', { theme: 'dark' });

editor.theme = 'light';

// A few values of your own, over the light theme
editor.theme = {
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontSize: 18,
  headingColor: '#8b0000',
  linkColor: '#2e7d32',
};

// Over the dark theme
editor.theme = { base: 'dark', linkColor: '#ffcc00' };
```

A theme object needs only the values it changes. Appendix C lists them all; `LIGHT_THEME`
and `DARK_THEME` hold the two themes' values.

The theme also colors the editor's frame and toolbar, from its background, text and link
colors.

The dark theme when the system is dark:

```js
const dark = matchMedia('(prefers-color-scheme: dark)');
const followSystem = () => (editor.theme = dark.matches ? 'dark' : 'light');
dark.addEventListener('change', followSystem);
followSystem();
```

### 35.2 The document's width

The document is at most 720 px wide at 100% (45 times the font size) and centered in the
editor; a wider editor has room on either side. To change it:

```js
editor.theme = { documentWidth: 900 };   // at most 900 px
editor.theme = { documentWidth: 0 };     // as wide as the editor
editor.theme = { centered: false };      // at the left
```

Or in your CSS:

```css
.mde-content { --mde-document-width: 40em; }   /* in em, it zooms */
.mde-content-page { margin: 0; }               /* at the left */
```

### 35.3 Your own stylesheet

The editor's stylesheet is in a CSS cascade layer of its own, `mde`. **Any rule of your own
stylesheet, outside a layer, wins over it**, however simple its selector: restyle only what
you want, and the rest stays as it is.

```css
/* Red, larger first headings with no line under them */
.mde-content-h1 { font-size: 2.4em; color: #8b0000; border-bottom-width: 0; }

/* Links in green */
.mde-content { --mde-link-color: #2e7d32; }

/* Inline code in a frame */
.mde-content-code { border: 1px solid #ccc; }

/* Quotes in italics */
.mde-content-in-quote { font-style: italic; }

/* More room between paragraphs */
.mde-content-p { margin-bottom: 1em; }

/* Table headings in the heading color */
.mde-content-table-header { color: var(--mde-heading-color); }
```

**Use em for sizes**, as the editor's own stylesheet does: they grow and shrink with the
zoom. A size in px stays the same at every zoom.

**The classes.** The editor's content is `.mde-content` (with `.mde-dark` in the dark
theme). Each paragraph is `.mde-content-para` and one of its kind: `.mde-content-p`,
`.mde-content-h1` to `-h6`, `.mde-content-bullet`, `.mde-content-code-block`... Runs of text
are `.mde-content-code`, `.mde-content-link`, `.mde-content-strike`... Appendix B lists them
all.

**The custom properties** are set on `.mde-content`: the theme's colors and fonts
(`--mde-heading-color`, `--mde-font-family`...), `--mde-font-size` (the base size, 16px),
`--mde-document-width` and others (appendix C). Set them there, or on an element around the
editor:

```css
.mde-content {
  --mde-font-family: "Iowan Old Style", Georgia, serif;
  --mde-font-size: 17px;
  --mde-heading-color: #333;
  --mde-code-background: #fdf6e3;
}

.mde-content.mde-dark {
  --mde-heading-color: #ddd;
}
```

A value given in a theme object wins over the same custom property in a stylesheet.

**The frame and the toolbar** are `.mde` and `.mde-toolbar`. Their rules are not in the
layer, so yours need a more specific selector, such as the element's id:

```css
#editor .mde { border: none; border-radius: 0; }
#editor .mde-toolbar { background: transparent; }
```

**Two editors that look different**: put them in elements of their own and scope the rules.

```css
#notes .mde-content { --mde-font-size: 14px; }
#article .mde-content-h1 { font-family: Georgia, serif; }
```

The editor's stylesheet is also exported, as text (`MARKDOWN_CSS`), with
`injectMarkdownStylesheet()` that puts it in the page, for a page that wants to see it or
put it in itself.

## 36. The markdown-editor element

`<markdown-editor>` is the editor as an element of the page, for pages written in HTML. It
is defined when `src/index.js` is imported (or `src/element.js`).

```html
<script type="module" src="./src/index.js"></script>
```

### 36.1 Its Markdown

The first of these that it has:

1. its `value` attribute: `<markdown-editor value="# Hello">`;
2. a `<script type="text/markdown">` or a `<template>` inside it;
3. its own text.

Of what is inside it, the first and last blank lines are taken off, and the indentation its
lines share.

A `<script type="text/markdown">` keeps the Markdown exactly as written. A `<template>` is
read by the page's HTML parser first: its text comes back as written (`>`, `&`, `<` and the
HTML in it), but an entity such as `&lt;` comes back as `<`, and an autolink such as
`<https://example.com>` is taken for an HTML tag.

```html
<markdown-editor style="height: 240px">
  <script type="text/markdown">
    # A title

    Some *text*.
  </script>
</markdown-editor>
```

Or a file, with `src`:

```html
<markdown-editor src="notes/today.md" style="height: 60vh"></markdown-editor>
```

### 36.2 Attributes

| Attribute | What it does |
| --- | --- |
| `name` | Its name as a field of a form. |
| `src` | A Markdown file to load; its folder is where its pictures are loaded from. |
| `value` | The Markdown to start with. |
| `theme` | `light` or `dark`. |
| `toolbar` | `false` for none, or the names of the items wanted, in order, separated by spaces or commas: `toolbar="undo redo \| strong em"`. |
| `readonly` | Read-only (chapter 34). |
| `image-base` | Where relative picture addresses are loaded from. |
| `paragraph-numbers` | The paragraph numbers on. |
| `paragraph-types` | The paragraph types on. |
| `outline` | Collapsible headings on. |
| `screen-reader` | `auto` (the default), `on` or `off`: screen reader mode (chapter 8). |
| `copy-markdown` | Copy and Cut put the Markdown alone on the clipboard, as its text (chapter 22). |
| `copy-text-as-it-reads` | Copy and Cut give programs that take plain text the text as it reads, not the Markdown (chapter 22). |
| `front-matter` | The front matter shown (chapter 20); without it, it is hidden. |

Changing an attribute (except `name` and `value`) changes the editor at once:

```js
const element = document.querySelector('markdown-editor');
element.setAttribute('theme', 'dark');
element.toggleAttribute('readonly');
element.setAttribute('src', 'notes/tomorrow.md');
```

### 36.3 Properties, events and forms

- `value`: the Markdown; set it to load another document.
- `editor`: the `MarkdownEditor` inside it, for everything in Part II.
- `form` and `name`: its form and its name.
- `focus()`: gives it the focus.
- Events, which bubble: `input` and `change` after every change the user makes (as a
  `<textarea>`'s, not when a script sets `value`, a form is reset or a `src` file arrives:
  `element.editor`'s own `change` is raised for those too), and `linkclick` (as in
  chapter 33).
- `load` when the `src` file has been loaded (`event.detail.src`), and `error` when it could
  not be (`event.detail.src`, `event.detail.status`: the server's answer, such as 404, or
  `null` when there was none; `event.detail.error`). They do not bubble, as an `<img>`'s do
  not. After an `error` the editor keeps the document it had. When `src` is changed again
  before a file has come, only the last file asked for is loaded.

```js
element.addEventListener('error', (event) => {
  status.textContent = `Could not load ${event.detail.src}`;
});
```

```js
const element = document.querySelector('markdown-editor[name="body"]');

element.addEventListener('change', () => {
  preview.textContent = element.value;
});

element.editor.theme = { base: 'dark', fontSize: 15 };
element.editor.toolbarItems = [...DEFAULT_TOOLBAR, '|', 'outline'];
```

**Taking the element out of the page** (`element.remove()`, or a page that replaces what it
shows) keeps its editor: `editor` is the same object, and when the element is put back, at
once or much later, it is as it was left, with its text, its undo history, its caret, how
far it was scrolled and anything a script set on `editor`. While it is out its `value` can
be read and set and its attributes changed, as in the page. An element that is never put
back, and that the page no longer holds, is freed with its editor: nothing needs to be
called for that.

In a form, it is submitted under its `name` with its Markdown, as a `<textarea>` is; a reset
of the form brings back the Markdown it started with (its `value` attribute, what is written
in it, or its `src` file), as a `<textarea>` goes back to its text.

```html
<form id="post">
  <markdown-editor name="body" toolbar="strong em link | bullet number"
                   style="height: 200px"></markdown-editor>
  <button>Send</button>
</form>

<script type="module">
  document.querySelector('#post').addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    console.log(data.get('body'));   // the Markdown
  });
</script>
```

## 37. Recipes

### 37.1 Save as you type

```js
const KEY = 'draft';
const editor = new MarkdownEditor('#editor', {
  markdown: localStorage.getItem(KEY) ?? '# New draft\n',
});

let timer = 0;
editor.addEventListener('change', () => {
  clearTimeout(timer);
  timer = setTimeout(() => localStorage.setItem(KEY, editor.value), 500);
});
```

### 37.2 A warning before leaving with unsaved changes

```js
let saved = editor.version;
window.addEventListener('beforeunload', (event) => {
  if (editor.version !== saved) event.preventDefault();
});
```

### 37.3 Ctrl+S to save

The editor's text view has a map of keys, `editor.view.keymap`, keyed by the chord as
`'Ctrl+S'`, `'Ctrl+Shift+S'` or `'Alt+Enter'`. A key bound there is the page's: the browser
does not save the page.

```js
editor.view.keymap.set('Ctrl+S', () => {
  save();
});
```

A key bound there replaces the editor's own key of that chord, if it had one. (Return
`false` from the function to let the key go on to the editor and the browser.)

### 37.4 Download the document as a file

```js
function download(filename = 'document.md') {
  const blob = new Blob([editor.value], { type: 'text/markdown' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}
```

### 37.5 Open a file from the computer

```html
<input type="file" id="open" accept=".md,.markdown,.txt">
```

```js
document.querySelector('#open').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  if (file) editor.value = await file.text();
});
```

### 37.6 Insert text at the caret

The commands of chapter 29 write Markdown of their own. To put text of yours in the
document, as one undo step, use the controller underneath (`editor.controller`): its
`replace(start, end, text)` replaces a stretch of the Markdown.

```js
function insertAtCaret(markdown) {
  if (editor.readOnly || editor.rawMode) return;
  const { anchor, caret } = editor.selection;
  const start = Math.min(anchor, caret), end = Math.max(anchor, caret);
  editor.controller.replace(start, end, markdown);
  editor.focus();
}

insertAtCaret(`*Signed, ${user.name}, ${new Date().toLocaleDateString()}*`);
```

The text is read as Markdown: a `**name**` inserted this way is bold.

### 37.7 A comment box

A small editor with a few formats, as a field of a form:

```html
<markdown-editor name="comment" toolbar="strong em code link bullet"
                 style="height: 180px"></markdown-editor>
```

### 37.8 Several editors on one page

Each `new MarkdownEditor` is an editor of its own, with its own document, history, toolbar
and options. They share the stylesheet. Only the editor with the focus shows the syntax at
its caret.

```js
const editors = [...document.querySelectorAll('.md-field')].map(
  (element) => new MarkdownEditor(element, {
    markdown: element.dataset.markdown ?? '',
    toolbar: ['strong', 'em', 'link'],
  }));
```

### 37.9 Show the Markdown beside the editor

```js
const source = document.querySelector('#source');   // a <pre>
const show = () => (source.textContent = editor.value);
editor.addEventListener('change', show);
show();
```

### 37.10 A long document

The editor lays out only the paragraphs near what is in view, and reads again only the part
of the document an edit can change: in a document of 170 KB (6,400 lines), a key takes a few
milliseconds. Nothing needs to be done for it.

### 37.11 Find and replace of your own

The editor has no find bar of its own yet. A page can make one from the text view, `editor.view`, as WebMark, the example `demo/webmark.html`, does (`demo/webmark/app.js` and `text.js`): a paragraph's runs say what is text and what is Markdown syntax out of sight (`hidden`), `setHighlights` marks the matches, `select` selects one, and `typeOver` replaces it as you would by selecting it and typing. Inside `inOneStep`, a whole Replace All is one step of undo.

```js
// Replaces every `term` in the text that is shown.
function replaceAll(term, replacement) {
  const view = editor.view, matches = [];
  for (let p = 0; p < view.paragraphCount; p++) {
    let index = 0;
    for (const run of view.getParagraph(p).runs) {
      let at = run.hidden ? -1 : run.text.indexOf(term);
      for (; at >= 0; at = run.text.indexOf(term, at + term.length)) {
        matches.push({ paragraph: p, start: index + at });
      }
      index += run.text.length;
    }
  }
  editor.inOneStep(() => {
    for (const { paragraph, start } of matches.reverse()) {
      view.typeOver({ paragraph, index: start },
                    { paragraph, index: start + term.length },
                    replacement);
    }
  });
}
```

The last match is replaced first, so that the ones before it stay where they were found. This finds a term inside one run of text; WebMark also finds one that runs over a change of format ("DOM is" in `**DOM** is`), and leaves out the syntax that the caret's paragraph shows (runs whose `styleId` has `syntax` in it).

To change the Markdown at a place of the view yourself, `offsetAt(position)` gives the place's offset for `editor.controller.replace` (chapter 37.6), and `positionAt(offset)` is the way back.

### 37.12 The editor minified

The `dist` folder is the `src` folder minified: the same modules, by the same names, in the same folders, doing the same. The editor's modules are about 300 KB there, 700 KB in `src` (106 KB and 194 KB as a server's gzip sends them). `emoji.js`, the names of the emoji, is in it as it is in `src` (164 KB, loaded the first time a name is typed after `:`).

A page can import from `dist` in place of `src`:

```js
import { MarkdownEditor } from './dist/index.js';
```

Or, keeping its imports as they are, it can have the browser take each module from `dist` with an import map, before its first module script:

```html
<script type="importmap">
  { "imports": { "./src/": "./dist/" } }
</script>
```

WebMark does so. Each file of `dist` has a source map, which shows a browser's developer tools the module of `src` it was made from, where `src` is beside `dist`.

## 38. Limits and what is not done yet

- **Browsers.** Tried in Chrome. Firefox, Safari, the keyboards of phones and tablets, and
  input methods (for Chinese, Japanese, Korean...) have not been tried, though the code for
  them is there. On a Mac, Cmd should do what Ctrl does, and Cmd with the arrows, Backspace
  and Delete what a Mac's do (chapter 26); that has been tried only by a test, not on a Mac.
  Screen reader mode (chapter 8) has been tried by tests, not yet with a screen reader.
- **Extensions that type for you**, as Google Input Tools in Chrome does (its Polish or Russian keyboard, say), type in the editor as the keyboard does; one that also replaces letters it typed before, as a transliteration does, needs screen reader mode for that, which is on by itself where there is a mouse. This has been tried with a script that does what the extension does, not with the extension itself.
- **Vim keys** (chapter 26) are MaxMark's and MarkPad's: no named registers, marks, macros or indenting (`m`, `q`, `@`, `"`, `>`, `<`), no `=`, `!`, `&`, `K` or `U` in Normal mode; `:s` does not ask about each replacement (`c`), nor change the case or break the line in its replacement, nor match across lines, nor take `\zs`, `\ze` or `\@`. A search and the `:` line's other commands are the page's to do (WebMark does them); `:e` opens what you pick, not a file it names.
- **Touch screens:** a finger puts the caret where it taps, moves the page when it is drawn over the text, as on any web page, and selects a word when it presses and holds, with handles to drag (chapter 8.2); in MaxMark and MarkPad a finger drawn over the text selects, as the mouse does. A pen selects as the mouse does. Neither has been tried on a touch screen or with a pen: only by the events a browser sends for them.
- **Bookmarks** (chapter 2) last in WebMark while the tab is open; MaxMark and MarkPad keep them beside the file, and bring them back when it is opened again. A page keeps them as it will (the editor's `bookmarks`, chapter 29).
- **Pictures** are pasted or dropped in only where the page keeps them (`savePicture`, chapter 33): the editor has no place of its own to keep them. Text cannot be dragged and dropped. Another file dropped on the editor is refused, so that the browser does not open it in place of the page. A page that takes drops on the editor itself (a document opened, say) listens for `dragover` on an element round it, sets `event.dataTransfer.dropEffect` to `'copy'` there, and is then given the `drop`. Undo takes a picture out of the text and leaves its file, which MaxMark's and MarkPad's Undo delete.
- **Deleting the first item of a numbered list that is right under a paragraph**, with no empty line between them, leaves the items after it as text of that paragraph: Markdown starts a numbered list under a paragraph only with the number 1. Put an empty line between the paragraph and the list first.
- **Deleting the first paragraph of a list item that has a second one**, selected up to the start of the second, leaves the second with its indentation. Under an item numbered 10 or more that is four spaces, and the paragraph is then shown as code: take the spaces off in the raw Markdown view.
- **No find and replace of the editor's own**, or spelling. A page can make its own find and replace (chapter 37.11), as WebMark (`demo/webmark.html`) does. What is exported is a web page (`readableHtml`) and the browser's printing; not RTF, Word or e-books, as MaxMark and MarkPad also write.
- **Mixed line endings:** a document whose lines end in more than one way is saved with the
  line ending of its first line.
- **Character entities in a link's address or title** are read only when they are numbered
  (`&#38;`) or one of `&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;` and `&nbsp;`. Markdown reads
  every name HTML has (`&copy;`, `&eacute;`...); the editor takes the others as written.

## 39. Troubleshooting

**Nothing shows, or the editor is a thin strip.** The element it is in has no height: give it
one (chapter 3). A `height: 100%` needs a parent with a height too.

**The page is blank, and the console says the module could not be loaded.** The page was
opened as a file (`file://`). Serve it with a web server (chapter 2). Also check the path in
the `import`.

**`MarkdownEditor: no element to put the editor in.`** The selector found nothing: the
script ran before the element was in the page, or the selector is wrong. A
`<script type="module">` runs after the page is read, so put the element before it.

**The syntax does not show at the caret.** The editor does not have the focus (click in it),
or it is read-only, or the page gave `revealSyntax: false`.

**Ctrl+1 switches the browser's tab.** Some browsers keep Ctrl+1 to Ctrl+6. Use the toolbar's
list, or Ctrl+Shift+= and Ctrl+Shift+-.

**Ctrl+Alt and a key does nothing, or types a character.** On Windows Ctrl+Alt is AltGr, which
many keyboards type characters with, so the editor has no command there (chapter 26). The
headings are on Ctrl+1 to Ctrl+6, the quote, the code block and the line on Ctrl+Shift+Q, C
and L.

**Ctrl+Shift+Q asks whether to quit, in Firefox.** It is Firefox's own key. Use the toolbar's
quote button there (chapter 26).

**Ctrl+Shift+C does not open the browser's developer tools.** The editor takes the key for a
block of code while it has the focus. Press F12, or click outside the editor first.

**A picture does not show.** Its address is relative and the editor looks for it in the
wrong place: set `imageBase` (chapter 33). Check the address in the browser's network
panel.

**Ctrl+click on a link does nothing.** It is not a web or e-mail address nor a heading of the document (a relative link opens nothing by itself: handle `linkclick`), the document has no heading of that name, or the page gave `openLinks: false`,
or a pop-up blocker stopped the new tab. An Obsidian link to a heading or a paragraph of the same document goes nowhere when the document has no heading of that name, or no paragraph that ends with that `^name`.

**My CSS does not change the editor.** For the document's look, check the class (appendix B)
in the browser's element inspector: each paragraph shows its classes there. For the frame
and the toolbar, use a more specific selector (chapter 35.3). A theme object's value wins
over the same custom property in a stylesheet.

**The text pasted in has lost its formatting.** It was pasted with Ctrl+Shift+V, which
pastes the plain text, or the program it was copied from put no formats on the clipboard.
Formatting copied from this editor or another Markdown document is Markdown, and is kept.
**Or it was pasted with Markdown's marks in it** (`**`, `#`): it was copied from a program
that puts its text on the clipboard as HTML too, and says nothing in it that its plain text
does not; the text is pasted as it is.

**Typing `*` made the following text italic.** A `*` that pairs with another is emphasis.
Type `\*` for a star.

------

# Appendices

## A. Markdown reference

What the editor reads and writes: CommonMark, and these extensions of MaxPad's and MarkPad's: tables, task lists, front matter, highlight, underline, strikethrough, subscript and superscript, and addresses written out as links.

| To get | Write |
| --- | --- |
| A heading, level 1 to 6 | `# Title` to `###### Title` |
| A heading, level 1 or 2 (the other way) | `Title` with `===` or `---` on the next line |
| A paragraph | text; a blank line before the next one |
| A line break | `\` at the end of the line (or two spaces) |
| Bold | `**bold**` or `__bold__` |
| Italic | `*italic*` or `_italic_` |
| Bold italic | `***both***` |
| Underline | `++underline++` |
| Highlight | `==highlight==` |
| Strikethrough | `~~strikethrough~~` |
| Subscript | `H~2~O` |
| Superscript | `x^2^` |
| Inline code | `` `code` `` |
| A link | `[text](https://example.com)` |
| A link with a title | `[text](https://example.com "Title")` |
| A reference link | `[text][ref]`, and `[ref]: https://example.com` on a line of its own |
| An address as a link | `<https://example.com>`, or `https://example.com` written out (not in CommonMark) |
| A picture | `![description](images/picture.png)` |
| A bullet | `- item` (or `* item`, `+ item`) |
| A numbered item | `1. item` (or `1) item`) |
| A task | `- [ ] to do`, `- [x] done` |
| A nested item | the item indented to the text of the one above |
| A quote | `> text` |
| A block of code | ```` ``` ```` (or `~~~`) lines around it, with the language after the first |
| A block of code (the other way) | each line indented by four spaces |
| A horizontal line | `---`, `***` or `___` alone on a line |
| A table | `\| a \| b \|` rows, with `\| --- \| --- \|` under the first |
| Front matter | `---` lines around YAML, at the very start; hidden until it is asked for |
| A character that is syntax, as itself | `\` before it: `\*`, `\#`, `\[` |
| HTML | as in HTML; kept and shown as written |

A complete example, which you can paste into the editor:

````markdown
---
title: An example
---

# A heading

A paragraph with **bold**, *italic*, ++underlined++, ==highlighted==, ~~struck~~ and `code`
text, H~2~O and x^2^, a [link](https://commonmark.org "CommonMark") and
<https://example.com>.\
A second line of the same paragraph.

## Lists

- a bullet
  - a nested bullet
- [ ] a task
- [x] a task done

1. first
2. second

> A quote,
>
> > and a quote in it.

## Code

```js
function hello(name) {
  return `Hello, ${name}!`;
}
```

## A table

| Name | Price |
| :--- | ---: |
| Bread | 2.40 |
| Butter | 3.15 |

---

![A picture](https://commonmark.org/help/images/favicon.png)
````

## B. Stylesheet classes

**The content:** `.mde-content` (and `.mde-dark` in the dark theme) holds the custom
properties; `.mde-content-page` is the document's column, its width and its place.

**Paragraphs.** Every paragraph is `.mde-content-para`, and one of these:

| Class | The paragraph |
| --- | --- |
| `.mde-content-p` | a paragraph |
| `.mde-content-blank` | an empty paragraph |
| `.mde-content-heading` and `.mde-content-h1` to `-h6` | a heading of that level |
| `.mde-content-bullet` | a bullet item |
| `.mde-content-numbered` | a numbered item |
| `.mde-content-task` | a task item |
| `.mde-content-image` | a paragraph that is only a picture |
| `.mde-content-rule` | a horizontal line |
| `.mde-content-code-block` | a line of code (`.mde-content-code-indented` too, without fences) |
| `.mde-content-code-fence` | a fence of a block of code (`.mde-content-code-fence-close` too, the closing one) |
| `.mde-content-html-block` | a line of an HTML block |
| `.mde-content-definition` | a line of link reference definitions |
| `.mde-content-front-matter` | a line of front matter (`.mde-content-front-matter-fence` too, its `---`) |
| `.mde-content-table-header` | a cell of a table's heading row |
| `.mde-content-table-cell` | a cell of a table's other rows |
| `.mde-content-other` | anything else |
| `.mde-content-raw` | a paragraph of the raw Markdown view; with `.mde-content-raw-` and its kind, as the formatted view's classes name it (`-raw-heading` and `-raw-h1`, `-raw-code-block`, `-raw-code-fence`, `-raw-front-matter`, `-raw-bullet`...): a line of that kind |

In quotes and lists, a paragraph also has:

| Class | When |
| --- | --- |
| `.mde-content-in-quote` and `.mde-content-q1` to `-q9` | in a quote, at that depth (deeper ones as 9) |
| `.mde-content-in-list` and `.mde-content-l1` to `-l9` | in a list, at that depth |

**Runs of text:**

| Class | The text |
| --- | --- |
| `.mde-content-link` | a link |
| `.mde-content-code` | inline code |
| `.mde-content-underline` | underlined |
| `.mde-content-highlight` | highlighted (on `--mde-mark-background`) |
| `.mde-content-token-keyword`, `-type`, `-string`, `-comment`, `-number`, `-function`, `-constant`, `-preprocessor`, `-attribute`, `-tag`, `-property`, `-variable`, `-operator` | a token of highlighted code (chapter 16.3), in MaxMark's and MarkPad's colors |
| `.mde-content-strike` | struck through |
| `.mde-content-sub`, `.mde-content-sup` | subscript, superscript |
| `.mde-content-html` | inline HTML |
| `.mde-content-syntax` | the syntax shown at the caret |
| `.mde-content-rule-syntax` | a horizontal line's `---`, shown at the caret |
| `.mde-content-concealed` | syntax kept in place but not drawn (an empty item's marker) |
| `.mde-content-task-box` | a task's box (`.mde-content-task-done` too, checked) |

Bold and italic have no classes of their own: they are the text's own `font-weight` and
`font-style`.

**Tables:** `.mde-content-table` is a table, `.mde-content-td` a cell's frame (the cell's text
is a paragraph, above).

**The frame:** `.mde` (the editor), `.mde-toolbar` (the toolbar, its `button`s, `select` and
`.mde-sep` separators), `.mde-body` (what is under the toolbar).

Examples:

```css
/* Second-level headings in small capitals */
.mde-content-h2 { font-variant: small-caps; }

/* A checked task in grey: its whole paragraph */
.mde-content-task:has(.mde-content-task-done) { color: #888; }

/* Blocks of code on a darker background */
.mde-content-code-block, .mde-content-code-fence {
  background-color: #272822; color: #f8f8f2;
}
```

## C. Theme values

The values of a theme object (`theme: { ... }`), the light theme's in the second column,
and the custom property each one sets. Sizes are in px at 100%, and zoom with the text.

| Value | Light theme | Custom property | What it is |
| --- | --- | --- | --- |
| `fontFamily` | `"Segoe UI", system-ui, ...` | `--mde-font-family` | the text's font |
| `fontSize` | `16` | `--mde-font-size` | the text's size, which every other size follows |
| `codeFontFamily` | `Consolas, "Cascadia Mono", ...` | `--mde-code-font-family` | the font of code |
| `color` | `#1f2328` | `--mde-color` | the text |
| `background` | `#ffffff` | `--mde-background` | the background (a dark one, however written, makes the frame and the toolbar dark too) |
| `headingColor` | `#203287` | `--mde-heading-color` | headings, and the lines under them |
| `linkColor` | `#0066cc` | `--mde-link-color` | links, and checked boxes |
| `syntaxColor` | `#808080` | `--mde-syntax-color` | the syntax shown at the caret |
| `quietColor` | `#6a737d` | `--mde-quiet-color` | quotes, fences, definitions, front matter, empty boxes |
| `htmlColor` | `#8250df` | `--mde-html-color` | HTML |
| `codeBackground` | `#f5f6f8` | `--mde-code-background` | blocks of code |
| `codeFrameColor` | `#dddddd` | `--mde-code-frame-color` | the frame of a block of code |
| `inlineCodeBackground` | `#f0f1f3` | `--mde-inline-code-background` | inline code |
| `quoteBarColor` | `#c8cdd4` | `--mde-quote-bar-color` | the bar beside a quote |
| `ruleColor` | `#2032aa` | `--mde-rule-color` | horizontal lines |
| `tableBorderColor` | `#d9dce1` | `--mde-table-border-color` | the lines of a table |
| `tableHeaderBackground` | `#f0f2f5` | `--mde-table-header-background` | a table's heading row |
| `selectionColor` | `rgba(51, 144, 255, 0.28)` | `--mde-selection-color` | the selection |
| `caretColor` | `#000000` | `--mde-caret-color` | the caret |
| `highlightColor` | `rgba(255, 213, 0, 0.45)` | `--mde-highlight-color` | highlighted text |
| `currentLineColor` | `#fffbdd` | `--mde-current-line-color` | the caret's line in the raw view |
| `documentWidth` | `720` | `--mde-document-width` | the document's greatest width; 0 for none |
| `centered` | `true` | `--mde-document-margin` | the document centered, or at the left |
| `listIndent` | `28` | `--mde-list-indent` | the indent of each level of a list |
| `paragraphSpacing` | `8` | `--mde-paragraph-spacing` | the room under a paragraph |
| `headingLines` | `[3, 2, 1, 0.5, 0, 0]` | `--mde-h1-line` to `--mde-h6-line` | the line under each level of heading, 0 for none |
| `paragraphNumberColor` | `#ab2899` | `--mde-paragraph-number-color` | the paragraph numbers |
| `paragraphTypeColor` | `#137a10` | `--mde-paragraph-type-color` | the paragraph types |
| `gutterFontSize` | `12` | (none) | the size of the numbers and types |

The dark theme changes the colors only; `DARK_THEME` has its values.

A sepia theme:

```js
editor.theme = {
  background: '#f4ecd8',
  color: '#3b2f1e',
  headingColor: '#5b3a1a',
  linkColor: '#8a4b08',
  codeBackground: '#ebe0c8',
  inlineCodeBackground: '#e6d9bd',
  quoteBarColor: '#cbb994',
  ruleColor: '#5b3a1a',
  fontFamily: 'Georgia, serif',
  fontSize: 17,
};
```

## D. Toolbar items

The names a `toolbar` list (or the element's `toolbar` attribute) takes:

| Name | The item |
| --- | --- |
| `undo`, `redo` | Undo, Redo |
| `block` | The list of Paragraph and Heading 1 to 6 |
| `strong`, `em`, `underline`, `strike`, `highlight`, `code` | Bold, Italic, Underline, Strikethrough, Highlight, Inline code |
| `quote`, `bullet`, `number`, `task`, `codeblock` | Quote, Bullet list, Numbered list, Task list, Code block |
| `link`, `image`, `table`, `rule` | Link, Picture, Table, Horizontal line |
| `marks`, `numbers`, `types` | Paragraph marks, Paragraph numbers, Paragraph types |
| `outline` | Collapsible headings on and off (not in the default toolbar) |
| `raw` | The raw Markdown view |
| `zoomout`, `zoom`, `zoomin` | Zoom out, the zoom (a click: 100%), Zoom in |
| `\|` | A separator |
