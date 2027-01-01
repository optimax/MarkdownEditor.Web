# MarkdownEditor.Web — Implementation

## Purpose

This is the implementation document of **MarkdownEditor.Web**. It holds the project's durable architectural assumptions, development conventions, Markdown semantics and user requirements, how it is tested and verified, what to do after each task, its known traps, and the choices not to change without asking. The general rules for agents, and the procedure for working through `TO-DO.md`, are in `AGENTS.md`: it is a copy of a master, the same in every project of the user's, and nothing in it is specific to this project.

**How the editor works is in `documents/how-the-editor-works.md`**: its layers, what each module does, the rules it follows and why, the tests and the measured costs, in numbered sections. Read the sections of it that a task touches before changing the source (section 13). It is the project's design document, in the words of `AGENTS.md`: a decision of the user's is recorded there, with its date and the user's words. What the editor does, for writers and for the pages that embed it, is in `documents/user-manual.md`.

Then read `handoff.md`, at the root: it describes the current state of the implementation and the next steps. It is the file that `AGENTS.md` calls `HANDOFF.md`: Windows does not tell the two names apart, and the file keeps its own.

This document holds only what an agent needs every time, the rules and decisions that stay stable across sessions, because `CLAUDE.md` loads it into every session; the long description of how the editor works stays in `documents`, under a name of its own (the user's decision, 2026-12-02). Until that day these rules were the project's own `AGENTS.md`, and `documents/how-the-editor-works.md` was `documents/implementation.md`: `DONE.md` and the older commit messages call them so. Sections 1 to 12 keep the numbers they had in that `AGENTS.md`. (It began as a copy of MarkdownTools' `AGENTS.md`, and was made this project's own on 2026-11-11, the user approving the proposal in `TO-DO.md`; the task is in `DONE.md`, "AGENTS.md and the Other Files Copied From MarkdownTools".)

------

# 1. Project Overview

MarkdownEditor.Web is a WYSIWYG Markdown editor for web pages, as a plain JavaScript component:
`new MarkdownEditor(element, options)`, or the `<markdown-editor>` element, which is a form
field. You edit formatted text; the document stays Markdown.

It is the web counterpart of **MaxMark**, the WPF Markdown editor in MarkdownTools, and of **MarkPad**, MaxMark's port to Delphi in `Delphi/Markdown` (both repositories are beside this one, in the user's `PROJECTS` folder): the same layers, the same rules of what each key does, and a browser version of the `VirtualTextView` control they are built on (`TRichTextEditor` in MarkPad). Where MaxMark has settled a question (an editing rule, a key, a look), follow MaxMark unless a browser makes that impossible, and say where it differs. MarkPad follows MaxMark's rules too, with MaxMark's solution as its specification; where the two differ, say so, and for a keyboard shortcut take MaxMark's convention first and MarkPad's second (the user, 2026-12-02: "Follow the conventions of MaxMark and MarkPad, in that order").

MaxMark was called MaxPad until 2026-11-21, and the older documents and the comments in the code here still call it that.

The editor is under the MIT License (`LICENSE`, its copyright The MarkdownEditor.Web Authors'; the user's decision, 2026-11-27), but for Unicode's emoji data, which has a license of its own (section 8, Rule 10).

------

# 2. Development Environment

- Plain JavaScript ES modules: no framework, no build step, no dependencies, no transpiler.
  The files in `src/` are what a page imports.
- Browsers: tried in Chrome (the Claude desktop app's browser pane). Firefox, Safari, phones
  and input methods are not tried yet: say so rather than assume.
- Windows 11 is the development machine. `tools/serve.ps1` serves the folder at
  `http://localhost:8765/` with nothing but Windows PowerShell (ES modules are not loaded from
  `file://` pages); `.claude/launch.json` starts it for Claude's browser. `demo.bat`, at the
  root, runs it in its window and opens the demos' page, `demo/index.html`, in the default browser, for
  the user (the user, 2026-12-06: "Rename serve.bat to demo.bat and make it display demo\index.html"), and
  `demo.bat 8765 webmark.html` opens WebMark so. It opens a window on the user's desktop: an agent uses the launch
  configuration, or `tools/serve.ps1`, instead.

- **Scripts are batch files** (the user, 2026-12-06: "don't make .ps1 files - make .bat"): a script or a tool made for the project is a `.bat`, its work done with what Windows has (`curl.exe`, `tar.exe`, `certutil.exe`), and where cmd cannot do it, with a PowerShell command it builds and runs (`powershell -NoProfile -Command`), as `demo.bat` does. `tools/serve.ps1`, a web server, was there before.
- **The modules minified** (the user, 2026-12-06: "produce a minified `VirtualTextView.js` and install that in the editor example", of the minifier: "esbuild", and then: "minify all js files that make sense to minify"): `tools/minify.bat` minifies every module of `src/` into `dist/`, by the same name in the same folder, and each of WebMark's (`demo/webmark/`) beside it as `.min.js`, each with a source map, with esbuild; WebMark loads them in the modules' place (an import map in `demo/webmark.html`). Not the tests, which test the modules; and `src/emoji.js`, Unicode's names as data with their notice, is copied into `dist/` as it is. esbuild 0.28.2 (MIT) is a tool, not part of the editor: the script downloads its Windows program from npm's registry the first time, uses it only if it is the one the registry's integrity hash names, and keeps it in `tools/esbuild/`, which git ignores. Nothing of esbuild's is in what it makes. The files in `src/` stay what a page imports, as they are written, or `dist/` in their place; the minified copies are made from them and committed.

Do not introduce a framework, a bundler, TypeScript, npm packages or any other dependency
unless the user asks for it. esbuild, above, is the one the user asked for.

------

# 3. Core Product Principle

**The Markdown source is the authority.** The parse tree (`markdown/parser.js`) is read from
it, the view shows a projection of it (`markdown/projection.js`), and every edit is a change
of the source worked out by a pure function of the source and the selection
(`markdown/commands.js`, `formatting.js`, `blocks.js`), after which the source is read again
and the view given the paragraphs that changed. The view's own editing never runs for
Markdown.

An "open then save" of an *unedited* document is byte-identical, line endings included.

Edited blocks written again keep the author's own stylistic choices (their markers, their
fences, their emphasis characters) wherever the edit does not have to change them.

------

# 4. Markdown Standard

**CommonMark is the authoritative source of Markdown behavior, and Markdig's interpretation of CommonMark is its reference**, as it is for MaxMark and for MarkPad, whose own parser reads Markdown as Markdig does. The extensions are theirs: pipe tables, task lists, YAML front matter, `==highlight==`, `++underline++`, `~~strikethrough~~`, `~subscript~` and `^superscript^`, and addresses written out as links, as Markdig's autolinks extension reads them (the user's answer (a) of 2026-12-15).

When Markdown interpretation is ambiguous, check the CommonMark specification, commonmark.js
(which the parser follows) and Markdig before inventing semantics of the editor's own.

------

# 5. Line Ending Handling

The editor works with CRLF, LF and CR documents alike: it reads them with "\n" and gives the
document back in its own line endings. Be especially careful when translating between:

- view positions (`{ paragraph, index }`) and source offsets,
- a line ending inside a paragraph (one character of the view: a space, or U+2028),
- clipboard text, which may have any line ending,
- `value`, and what the element submits in a form.

------

# 6. Testing

The tests run in the browser: start `tools/serve.ps1` (or the `markdown-editor-web` launch
configuration), then open `http://localhost:8765/test/index.html`.

- `?suites=parser,commands` runs some of the suites; `?steps=150` makes the random test
  (random commands, undone and redone) longer.
- The results are also in `window.testResults` (`passed`, `failed`, `failures`), for a script
  that drives the page.
- `?minified` runs them on the minified modules (section 2), as WebMark loads them.
- Before a change is committed, the suites it could affect pass (`?suites=`), and every suite only for a change that reaches across them (`AGENTS.md`, section 7). Run the longer random test (`?steps=150`) for changes to the parser, the projection, the commands or the controller.
- Timings are only good with the browser pane in sight: a page out of sight runs as a
  background page, several times slower, and with no animation frames at all.

The general rules for tests are in `AGENTS.md`, section 7.

------

# 7. Regression Areas

These are the areas of this project to consider under `AGENTS.md`, section 8.

Before changing rendering or
editing, inspect every layer it passes through (parser, projection, commands, controller,
view), and consider its effect on:

- the map between the view and the source (caret, selection, syntax shown at the caret),
- Enter, Shift+Enter, Backspace, Delete and Tab, in every kind of block,
- undo and redo,
- the clipboard (copy giving Markdown, paste reading it),
- formatting, inline and by paragraph,
- tables (a cell's pipes),
- the raw Markdown view,
- incremental parsing (a change read again in part must give what a whole reading gives),
- the `<markdown-editor>` element and its form value.

------

# 8. Source Modification Rules

The rules are in `AGENTS.md`, section 9. Two of them have a form of this project's own, given here under the numbers they have there.

## Rule 1 — Verify Browser APIs

Check a browser API against what the browsers in use support before using it. Do not provide
an API that is not there and correct it later.

## Rule 10 — Third-Party Code

The editor redistributes nothing of anyone else's but Unicode's emoji data (`src/emoji.js`, the names of the emoji for `:`: the user's answer (a) of 2026-12-05 to "Emoji by Name"), whose license `THIRD-PARTY-NOTICES.md` reproduces. Anything more (a dependency, a copied file), the user decides first, and its entry in `THIRD-PARTY-NOTICES.md` comes with it: the component, its version, what uses it, and its license as it is at that version.

------

# 9. Documentation

- **`documents/how-the-editor-works.md`** describes how the editor works. Every change to how it
  works updates it in the same change (2026-11-03, the user: "Keep this document in sync as
  changes are implemented"): a module, a rule of the projection or the editing, a key, an
  option, an event, a test suite, a measured cost.
- **`documents/user-manual.md`** says what the editor does. A change to what a user sees or a
  page uses updates it too; its chapter 38 lists the known limits, and a fix takes its entry
  off.
- **`README.md`** keeps its tables of options, members, events and keys current.
- **MarkPad beside MaxMark.** Wherever a document here mentions MaxMark (or MaxPad, its old name), it mentions MarkPad too (2026-12-02, the user: "Whenever MaxMark is mentioned, MarkPad should be, too"; asked whether in the editor's own documents as well as in what they say of WebMark: "Yes, those too"). Say of MarkPad only what its manual or its source shows (`Delphi/Markdown`: `MarkPad/Documents/user-manual-markpad.md`, `MarkPad/implementation.md`, `MarkPad/Source`, `RichText/Source`, `MarkdownParser/Source`); where MarkPad differs from MaxMark, or was not checked, say that instead. Words of the user's that are quoted stay as they were said. The comments in the source, which name MaxPad alone for the C# classes and files they cite, stay as they are (2026-12-02, the user, asked whether they should name MarkPad too: "Leave the comments").

------

# 10. Deliverable Rules

When returning changes as a ZIP, follow `AGENTS.md`, section 10. For this project:

1. Keep the folder hierarchy, with the **MarkdownEditor.Web root folder itself** in the
   archive:

   ```text
   MarkdownEditor.Web.202611111500.zip
   └── MarkdownEditor.Web/
       └── src/
           └── ChangedFile.js
   ```

2. Leave out `.git`, `.claude` (Claude Code's local settings and its worktrees) and
   `node_modules`.

------

# 11. Verification

There is no build. After changing the source:

- run the suites the change could affect (section 6), and report test failures, and errors in the browser's console, separately;
- for what a user sees, look at it in the browser (`demo/editor.html`, `demo/element.html`),
  and say what was tried there;
- do not claim interactive behavior was tested unless it was exercised in the browser;
- say what was not tried (another browser, a phone, a screen reader, a Mac).

------

# 12. Things Not to Change Without Asking

These add to the list in `AGENTS.md`, section 13.

- Plain JavaScript with no framework, build step or dependency (the minified copies of section 2 are made from the modules, and nothing needs them in order to run).
- The source-is-authority design: the projection of the source, edits as changes of the
  source, the view's own editing unused for Markdown.
- The CommonMark baseline and MaxMark's and MarkPad's extensions.
- The browser test runner.
- Major keyboard conventions (MaxMark's and MarkPad's keys; suggest where a convention differs from what is commonly accepted).
- The public API: the options, properties, methods and events of `MarkdownEditor`, and the
  attributes, properties and events of `<markdown-editor>`, beyond additions.
- Rendering the Markdown as HTML (`contenteditable`, `innerHTML` of the document) in place of
  the view.

------

# 13. Starting an Agent Session

Besides what `AGENTS.md`, section 1, asks for before changing source:

1. Read `handoff.md`, and the sections of `documents/how-the-editor-works.md` the task touches.
2. Check CommonMark (and Markdig, commonmark.js) for questions of Markdown.
3. Run the suites the task will touch for a baseline.

------

# 14. After Each Task

Before committing each task, run the suites the change could affect (`tools/serve.ps1`, then `test/index.html?suites=...`; with `?steps=150` too for a change to the parser, the projection, the commands or the controller): each of them passes. Run every suite only for a change that reaches across them, and none that the change cannot have affected (the user, 2026-12-29, for every project; `AGENTS.md`, section 7). There is nothing to build or publish (sections 6 and 11), but for the minified modules: after a change to a module of `src/` or `demo/webmark/`, run `tools/minify.bat`, commit what it makes with the change (the `minified` suite fails until then), and run the same suites on them too (`?minified`), with the `minified` suite.

------

# 15. Known Traps

### Git Writes the Working Files With CRLF

Git writes the working files with CRLF line endings on checkout: a scripted edit has to allow
`\r\n`.

### Git Bash's `sed -i` Writes a CRLF File Back With LF

`sed -i` in Git Bash wrote `demo/webmark/app.js`, `test/editor.test.js` and `TO-DO.md` back with LF line endings (2026-12-05). Git stores the same either way, but the working file is no longer like the others: edit with the edit tool, or with a script that keeps the file's own line endings.