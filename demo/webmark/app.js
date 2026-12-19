// WebMark, the example editor: a page round MarkdownEditor made to resemble MaxMark and MarkPad, the two Markdown
// editors for Windows whose windows are laid out alike (MaxMark, which MarkdownEditor.Web is the web counterpart of:
// MarkdownTools, MaxMark/MainWindow.xaml and Documents/user-manual-maxmark.md; MarkPad: Delphi/Markdown,
// MarkPad/Documents/user-manual-markpad.md). It is an example and no product, and it is neither of them: it has a
// name of its own, which the user chose (2026-12-02: "Don't call the sample editor MaxMark! This will be confusing"),
// and where it names MaxMark it names MarkPad too (the user: "Whenever MaxMark is mentioned, MarkPad should be,
// too"). Its menus, toolbar, tabs, panes, find bar and status bar are theirs, in their order, as far as a page can
// have them: every item here does something, and what they have and the editor on the web does not is left out
// (Help > About lists it).
//
// Each open document is a MarkdownEditor of its own, with no toolbar: it keeps its history, its caret and its place
// while another is in front (the one in front is in the page; the others are out of it, `disconnect()`ed). The page's
// commands use the editor's public members, and its view (`editor.view`) for what a window asks of its text view:
// the text as it is shown (find, the outline, the counts), `typeOver` to change it as the user would, and
// `setHighlights` for the matches.

import {
    MarkdownEditor, lineEndingOf, pos, comparePositions, samePosition, SOFT_BREAK, pipeTable, withFlavor, flavorIn,
    CALLOUT_KINDS, calloutTitle, textStartOf, wikiParagraph, readableHtml, mergeTexts, headingSlug, keptBookmarks,
    placedBookmarks, parseCodeLanguage, builtInLanguageFiles,
} from '../../src/index.js';
import { Menus } from './menus.js';
import { showDialog, tell, choose, ask, askFor, tableOf, dialogOpen } from './dialogs.js';
import * as files from './files.js';
import { ShortcutAssignments, shortcutOf } from './shortcuts.js';
import { openDatabase, RecoveryStore } from './recovery.js';
import { PlacesStore, withRecent, withoutRecent, missingText, reopenText } from './recent.js';
import {
    shownOf, stretchesOf, stretchesBetween, shownBefore, isSyntax, findIn, convertCase, countsOf, countsSaid, ENDING_NAMES,
    withLineEnding, decodeBytes, encodeText, SAVED_ENCODINGS, taskStartOf, parseDay, withTaskStart, dayOf, csvRows,
    regexReplacement, findInDocuments, PAGE_CSS, htmlPage, pageTitleOf, printedMarkdown,
    tableFileKind, extractName, linkToFile, slidesOf, switchMatch, lineMatches, NavigationHistory, Stillness, markdownFileOf,
    backlinksOf,
} from './text.js';

const APP_NAME = 'WebMark';
const $ = (id) => document.getElementById(id);

function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

// ---- Settings: how the window looks, kept in the browser between visits ---------------------------------------------

// (WebMark, the last and the most of the demos, opens with as much shown as it has: paragraph numbers and types,
// collapsible headings, and the outline, tasks and footnotes panes -- the user, 2026-12-06: "WebMark should be the most
// powerful, illustrating as many features as possible, with paragraph numbers and styles, collapsible headings, dark
// theme, read-only, etc." -- and in the dark theme: "start WebMark in dark mode". Only what a visitor changes is kept,
// so that a default changed later reaches whoever has not chosen otherwise; until then every setting was kept, under
// 'webmark-settings', which is no longer read.)
const SETTINGS_KEY = 'webmark-settings-2';
const DEFAULTS = {
    theme: 'dark', width: 800, centered: true, zoom: 1, toolbar: true, statusBar: true, outline: true, links: false,
    images: false, marks: false, numbers: true, types: true, outlineMarks: true, matchCase: false, wholeWord: false,
    regex: false,
    sideWidth: 260, typewriter: false, wordCount: true, tasks: true, githubCallouts: false, footnotes: true, backlinks: false,
    results: false, bookmarks: false,
    frontMatter: false, focus: false, vim: false, keys: null, autoSave: false, reloadWithoutAsking: true,
    reopenLast: true, // (MaxMark's Reopen last document at startup, on to begin with)
    copyTextAsItReads: false, // (MaxMark's Copy gives programs that take plain text: the Markdown, to begin with)
};
const settings = { ...DEFAULTS };
// (Edit > Go Back and Go Forward: where the user was before each link followed to a place, in any tab, and before each
// choice of the quick switcher -- one history for the window, so that Go Back goes back through links into other tabs
// too, as a browser does: MaxMark's `_jumps`, the user's of 2026-09-28; a place is a tab and the editor's `place` in it)
const jumps = new NavigationHistory();
try {
    localStorage.removeItem('webmark-settings');
    const kept = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}');
    for (const key of Object.keys(DEFAULTS)) if (typeof kept?.[key] === typeof DEFAULTS[key]) settings[key] = kept[key];
} catch {
    // (settings that cannot be read, or a page that is allowed no storage: the built-in ones)
}

function keep(changes) {
    Object.assign(settings, changes);
    const changed = Object.fromEntries(Object.entries(settings).filter(([key, value]) => value !== DEFAULTS[key]));
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(changed));
    } catch {
        // (they last while the page is open)
    }
}

// ---- The documents -------------------------------------------------------------------------------------------------

const docs = [];
let active = null;
let untitled = 0;
let busy = false; // (while many edits are made at once: the window is brought up to date after the last)

const ed = () => active.editor;
const canEdit = () => !ed().readOnly;
const canFormat = () => !ed().readOnly && !ed().rawMode;
const isDirty = (doc) => doc.editor.version !== doc.savedVersion || doc.ending !== doc.savedEnding;
// (a document's own line ending is read from its text once for each version of it, not at every move of the caret)
function endingOf(doc) {
    if (doc.ending) return doc.ending;
    if (doc.ownEnding?.version !== doc.editor.version) {
        doc.ownEnding = { version: doc.editor.version, ending: lineEndingOf(doc.editor.value) };
    }
    return doc.ownEnding.ending;
}

const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => settings.theme === 'dark' || (settings.theme === 'system' && darkQuery.matches);
const editorTheme = () => ({
    ...(isDark() ? { base: 'dark' } : {}), documentWidth: settings.width, centered: settings.centered,
});

function applyTheme() {
    document.documentElement.dataset.theme = isDark() ? 'dark' : 'light';
    for (const doc of docs) doc.editor.theme = editorTheme();
}
darkQuery.addEventListener('change', applyTheme);

// (overwrite mode, Insert: the same for every tab, as MaxMark's; the status bar says "Overwrite" while it is on)
let overwrite = false;

function applyViewSettings(editor) {
    editor.showFormattingMarks = settings.marks;
    editor.showParagraphNumbers = settings.numbers;
    editor.showParagraphTypes = settings.types;
    if (editor.showOutline !== settings.outlineMarks) editor.showOutline = settings.outlineMarks;
    editor.typewriterScrolling = settings.typewriter;
    editor.githubCallouts = settings.githubCallouts;
    editor.showFrontMatter = settings.frontMatter;
    editor.focusMode = settings.focus;
    editor.vimKeys = settings.vim;
    editor.copyTextAsItReads = settings.copyTextAsItReads;
}

/** Opens a document in a tab of its own, and brings it to the front. */
function createDoc(file) {
    const { name, text = '', handle = null, encoding = 'UTF-8', readOnly = false, imageBase = null, source = null,
        stamp = null } = file;
    const host = el('div', 'doc');
    $('documents').append(host);
    const editor = new MarkdownEditor(host, {
        markdown: text, toolbar: false, theme: editorTheme(), readOnly, imageBase: imageBase ?? undefined,
        prompt: (question, value) => ask(question, value),
        showFormattingMarks: settings.marks, showParagraphNumbers: settings.numbers, showParagraphTypes: settings.types,
        showOutline: settings.outlineMarks, typewriterScrolling: settings.typewriter,
        githubCallouts: settings.githubCallouts, showFrontMatter: settings.frontMatter, focusMode: settings.focus,
        vimKeys: settings.vim, copyTextAsItReads: settings.copyTextAsItReads, codeLanguages: languageTexts,
        // (a picture pasted or dropped: kept beside the document, as MaxMark keeps it; and those it points at shown
        // from its folder)
        savePicture: (picture) => keepPicture(docs.find((each) => each.editor === editor), picture),
        loadPicture: (address) => ownPicture(docs.find((each) => each.editor === editor), address),
        pageCommands: () => menuCommands(),
        // ("[[" lists the other open tabs, and their headings, as MaxMark's lists the documents of the folder)
        linkDocuments: () => docs.filter((other) => other.editor !== editor)
            .map((other) => ({ name: other.name, headings: other.editor.headings })),
        // ("![[Note]]" shows the open tab of that name, as MaxMark's the note's file: MaxMark's embedded notes)
        readNote: (name) => docs.find((other) => other.editor !== editor && noteName(other.name) === noteName(name))
            ?.editor.value ?? null,
    });
    editor.overwrite = overwrite;
    const doc = {
        name, handle, encoding, source, imageBase, editor, host, ending: null, savedEnding: null,
        savedVersion: editor.version, id: crypto.randomUUID(), copied: null,
        stamp, keptOutside: false, reloaded: null, notice: null, // (its file as last read or written: Part 4's)
        savedText: handle ? text : null, // (the text as its file was opened or saved last: Compare with Saved Version)
    };
    const mine = (handler) => () => {
        if (doc === active && !busy) handler();
    };
    editor.addEventListener('change', mine(() => {
        refresh();
        later();
    }));
    editor.addEventListener('selectionchange', mine(() => {
        if (find.open && editor.view.hasFocus) find.origin = editor.view.selection?.start ?? editor.view.caret;
        refresh();
        markCurrentHeading();
        countSelectionSoon();
    }));
    editor.addEventListener('modechange', mine(() => {
        refresh();
        later();
    }));
    // (a bookmark made, renamed or taken away: the Bookmarks pane at once)
    editor.bookmarks.addEventListener('change', mine(() => rebuildPanes()));
    // (overwrite mode holds for every tab until Insert is pressed again, as MaxMark's and MarkPad's)
    editor.addEventListener('overwritechange', () => {
        overwrite = editor.overwrite;
        for (const other of docs) other.editor.overwrite = overwrite;
        $('status-overwrite').textContent = overwrite ? 'Overwrite' : '';
    });
    // (Vim's keys: their mode in the status bar, MaxMark's)
    editor.addEventListener('vimstatuschange', mine(() => ($('status-vim').textContent = editor.vimStatus)));
    // (what Vim's keys ask of the window, as MaxMark's do: a search, a command of the ":" line, ":s")
    editor.addEventListener('vimsearch', (event) => {
        if (doc !== active) return;
        event.preventDefault();
        vimFind(event.detail);
    });
    editor.addEventListener('vimcommand', (event) => {
        const command = doc === active ? vimCommandOf(event.detail.command) : null;
        if (!command) return;
        event.preventDefault();
        setTimeout(() => act(command)); // (once the key is done with, as MarkPad's: a tab it closes holds that editor)
    });
    editor.addEventListener('vimsubstitute', (event) => {
        if (doc !== active) return;
        event.preventDefault();
        vimSubstitute(event.detail);
    });
    editor.addEventListener('zoomchange', mine(() => {
        keep({ zoom: editor.zoom });
        refresh();
    }));
    editor.addEventListener('clipboardunavailable', () => tell('The clipboard could not be used',
        'The browser did not let this page use the clipboard. Ctrl+X, Ctrl+C and Ctrl+V in the text always work.'));
    editor.addEventListener('linkclick', (event) => {
        // (an Obsidian link to another note, or a standard link to another Markdown file: to its tab)
        const file = event.detail.wiki ? null : markdownFileOf(event.detail.href);
        if (!event.detail.wiki && !file) return;
        event.preventDefault();
        if (file) followDocument(file);
        else followNote(event.detail.wiki);
    });
    // (a link followed to a place of the document: where it was, for Go Back -- MaxMark's LinkService.Followed)
    editor.addEventListener('linkfollowed', (event) => {
        if (doc !== active) return;
        jumps.visit({ doc, place: event.detail.from });
        refresh();
    });
    // (a right click: the view has put the caret where it was clicked; the menu is MaxMark's and MarkPad's, not the
    // browser's -- on a picture, the picture's, the picture chosen and selected, as MaxMark's)
    host.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        menuPicture = pictureOf(editor, event.target);
        if (menuPicture) {
            const { paragraph, start, after } = menuPicture;
            editor.view.select(pos(paragraph, start), pos(paragraph, after));
            editor.view.chosenPicture = { paragraph, after };
        }
        menus.openAt(event.clientX, event.clientY, menuPicture ? pictureMenu : contextMenu);
    });
    host.addEventListener('mousemove', (event) => showLinkUnder(doc, event.clientX, event.clientY));
    host.addEventListener('mouseleave', () => ($('status-link').textContent = ''));
    docs.push(doc);
    addTab(doc);
    activate(doc);
    return doc;
}

function activate(doc) {
    if (doc === active) return;
    const previous = active;
    if (active) {
        active.editor.view.setHighlights(null);
        active.place = active.editor.place; // (where it is, while it is behind: the last visit's documents)
        active.editor.disconnect();
        active.host.remove();
    }
    active = doc;
    if (!doc.host.isConnected) $('documents').append(doc.host);
    doc.editor.connect();
    doc.editor.refreshEmbeds(); // (the notes it embeds as their tabs are now)
    doc.editor.zoom = settings.zoom;
    doc.editor.focus();
    goBackTo(doc);
    refresh();
    later(0);
    if (previous) saveByItself(previous); // (another tab come to the front: AutoSave)
    if (doc.notice) showNotice(doc); // (what was read again while it was behind, said now)
    if (doc.compared) recompare(doc); // (the tab or the file it is compared with, as it is now)
    showPicturesBar(); // (its pictures, where they wait for its folder)
    checkFile(doc); // (and what waited for it to come to the front, asked)
}

function newDoc() {
    return createDoc({ name: `Untitled ${++untitled}` });
}

/** Closes a document's tab: asks first when it has unsaved changes (AutoSave saves it instead). False when it stays open. */
async function closeDoc(doc) {
    await saveByItself(doc); // (AutoSave: saved, not asked about)
    if (isDirty(doc)) {
        activate(doc);
        const answer = await choose('Unsaved changes', `Save the changes to ${doc.name}?`, [
            { label: 'Save', value: 'save' }, { label: 'Don\'t Save', value: 'discard' }, { label: 'Cancel', value: '' }]);
        if (answer === 'save') {
            if (!(await save(doc))) return false;
        } else if (answer !== 'discard') {
            return false;
        }
    }
    const index = docs.indexOf(doc);
    if (index < 0) return true;
    doc.closing = true; // (its changes saved or let go: never saved by itself as it goes)
    putFirst(doc.handle); // (the file closed last at the top of the recent files: MaxMark's PutFirstInRecentFiles)
    docs.splice(index, 1);
    doc.tab.remove();
    doc.host.remove();
    const wasActive = doc === active;
    if (wasActive) active = null;
    letCopyGo(doc); // (its changes saved, or let go)
    doc.editor.destroy();
    if (wasActive) {
        if (docs.length) activate(docs[Math.min(index, docs.length - 1)]);
        else newDoc();
    } else {
        refresh();
    }
    return true;
}

// ---- Files ---------------------------------------------------------------------------------------------------------

// A CSV's or a TSV's text as Markdown: a document of one table, its first row the header.
function tableMarkdown(text, kind) {
    const rows = csvRows(text, kind === 'tsv');
    return rows.length ? pipeTable(rows) + '\n' : '';
}

/**
 * Opens files as `files.pickFiles` gives them, each in a tab of its own, or brings its tab to the front where it is open
 * already; each opened put first in the recent files, unless `remember` is false. The documents, one for each file.
 */
async function openPicked(list, remember = true) {
    const shown = [];
    for (const file of list) {
        let open = null;
        for (const doc of docs) {
            if (file.handle && await files.sameFile(doc.handle ?? doc.table?.handle, file.handle)) open = doc;
        }
        if (open) {
            activate(open);
            shown.push(open);
            continue;
        }
        const { text, encoding } = decodeBytes(file.bytes);
        // (the empty document the window starts with gives its place to the first file opened)
        const empty = docs.length === 1 && !active.handle && !active.source && !isDirty(active) && active.editor.value === ''
            ? active : null;
        const kind = tableFileKind(file.name);
        if (kind) {
            // (a CSV or a TSV opened is a Markdown document of one table, data.csv a changed data.md: Save asks where
            // to write it and leaves the file opened as it is, and Reload from Disk reads that again -- MaxMark's
            // a239087)
            const doc = createDoc({ name: file.name.replace(/\.[^.]+$/, '.md'), text: tableMarkdown(text, kind) });
            doc.table = { handle: file.handle, kind };
            doc.stamp = file.handle ? file.stamp ?? null : null;
            doc.savedVersion = -1;
            refresh();
            shown.push(doc);
        } else {
            // (a file that is not UTF-8 is not saved back into itself: it is saved as UTF-8, where the user says)
            const handle = encoding === 'Windows-1252' ? null : file.handle;
            shown.push(createDoc({ name: file.name, text, encoding, handle, stamp: handle ? file.stamp ?? null : null }));
        }
        if (remember) putFirst(file.handle);
        if (empty) await closeDoc(empty);
        if (encoding === 'Windows-1252') {
            await tell('Not a UTF-8 file', `${file.name} is not UTF-8, so it was read as Windows-1252.\n\n` +
                'Saving it asks for a file to save to, and writes UTF-8: the file you opened is left as it is.');
        }
    }
    return shown;
}

async function open() {
    await openPicked(await files.pickFiles());
}

function bytesFor(doc) {
    const value = doc.editor.value;
    const text = doc.ending ? withLineEnding(value, doc.ending) : value;
    return encodeText(text, SAVED_ENCODINGS.includes(doc.encoding) ? doc.encoding : 'UTF-8');
}

// A document written: saved as it was when the writing began (`version`, `ending`), so that what was typed while it was
// being written stays unsaved; it may be saved by itself again, and its copy for recovery goes once nothing is unsaved.
function saved(doc, version = doc.editor.version, ending = doc.ending) {
    doc.savedVersion = version;
    doc.savedEnding = ending;
    if (!SAVED_ENCODINGS.includes(doc.encoding)) doc.encoding = 'UTF-8';
    doc.autoSaveLeft = false;
    doc.recovered = false;
    doc.keptOutside = false; // (the file is the document's now: a change made outside was saved over)
    doc.reloaded = null;
    doc.savedText = doc.editor.value; // (and compared with, the file now the document: nothing marked)
    if (doc.compared?.kind === 'saved') doc.editor.compareWith(doc.savedText, 'the saved version');
    if (!isDirty(doc)) letCopyGo(doc);
    refresh();
}

// The file a document was written to, as it is now: so that a change made outside after this one is told from it.
async function stampWritten(doc, handle) {
    doc.stamp = (await files.stampOf(handle)) ?? doc.stamp;
}

async function writeTo(doc, handle) {
    try {
        await files.write(handle, bytesFor(doc));
        return true;
    } catch (error) {
        await tell('Not saved', `${doc.name} could not be saved: ${error?.message ?? error}`);
        return false;
    }
}

/** Saves a document into its file, or asks where when it has none. True when it was saved. */
async function save(doc = active) {
    if (!doc.handle) return saveAs(doc);
    // (MaxMark's ConfirmOverwrite: the file changed outside since it was read or saved, whether to write over it)
    if ((doc.keptOutside || await changedOutside(doc)) && await choose(APP_NAME,
        `${doc.name} has been changed outside ${APP_NAME} since it was read or saved.\n\nSave over those changes?`,
        [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]) !== 'yes') return false;
    const { version } = doc.editor, { ending } = doc;
    if (!(await writeTo(doc, doc.handle))) return false;
    await stampWritten(doc, doc.handle);
    saved(doc, version, ending);
    return true;
}

async function saveAs(doc = active) {
    const name = /\.[a-z0-9]+$/i.test(doc.name) ? doc.name : `${doc.name}.md`;
    const { version } = doc.editor, { ending } = doc;
    if (files.savesInPlace) {
        const handle = await files.pickSave(name);
        if (!handle || !(await writeTo(doc, handle))) return false;
        doc.handle = handle;
        doc.name = handle.name;
        doc.source = null;
        doc.table = null;
        await stampWritten(doc, handle);
        putFirst(handle);
    } else {
        files.download(name, bytesFor(doc)); // (this browser saves no file in place: it is downloaded)
        doc.name = name;
    }
    saved(doc, version, ending);
    return true;
}

// ---- Exporting and printing (MaxMark's File > Export As, a web page; File > Print) -----------------------------------

// A document as a web page (`htmlPage`): its HTML as a copy has it (the editor's `readableHtml`: its headings, lists,
// tables, pictures, links and formats, the Markdown's own syntax and what is never read out of it), its look in it, its
// title the front matter's `title:` or its first heading. Pictures and links written relative to the address it came
// from (the tour's) are made whole; a file's stay as they are written, a page knowing no folder.
function pageBodyOf(doc) {
    const editor = doc.editor;
    const markdown = editor.value.replace(/\r\n?/g, '\n'); // (as the editor reads it: "\n" its line endings)
    return readableHtml(markdown, { flavor: editor.flavor, base: doc.imageBase ?? null });
}

// File > Export As... (MaxMark's, of its kinds a web page, one file): a copy of the document, which stays on its own
// Markdown, as changed as it was; written where the user says, or downloaded where the browser saves no file in place.
async function exportAs(doc = active) {
    const editor = doc.editor;
    const title = pageTitleOf(editor.value, editor.headings[0], doc.name);
    const bytes = encodeText(htmlPage(pageBodyOf(doc), title), 'UTF-8');
    const name = doc.name.replace(/\.[^.]+$/, '') + '.html';
    if (!files.savesInPlace) {
        files.download(name, bytes, 'text/html');
        return;
    }
    const handle = await files.pickSave(name, doc.handle, 'page');
    if (!handle) return;
    try {
        await files.write(handle, bytes);
    } catch (error) {
        await tell('Not exported', `${name} could not be written: ${error?.message ?? error}`);
    }
}

// File > Print... (Ctrl+P; MaxMark's): through the browser's own print, whose dialog shows the pages before they print
// and can save them as a PDF (what MaxMark's Print Preview and Export as PDF do). The view lays out only what is in sight,
// so the whole document is put in a page of its own for printing (`print-area`), as Export As writes it, or in the raw
// view its Markdown as text, and that alone is printed (webmark.html's print stylesheet), black on white.
function printDoc() {
    const editor = ed(), style = el('style'), article = el('article');
    style.textContent = PAGE_CSS;
    article.innerHTML = editor.rawMode ? printedMarkdown(editor.value.replace(/\r\n?/g, '\n')) : pageBodyOf(active);
    $('print-area').replaceChildren(style, article);
    window.print();
}
window.addEventListener('afterprint', () => $('print-area').replaceChildren());

// MaxMark's Edit > Extract to New Document... (its 1088a28, as Obsidian's): the selection moved into a document of its
// own and a standard link to it left in its place. MaxMark writes it in this document's folder; a page knows no folder,
// so the save dialog opens there (its `startIn`), named as MaxMark offers, and the link is to that name in this folder.
// Off until this document is a file of the computer, and where the browser has no save dialog of its own. The new
// document opens in a tab; this one keeps the link as a change Undo takes back.
async function extractToDocument() {
    const doc = active, editor = doc.editor;
    const { anchor, caret } = editor.selection;
    const start = Math.min(anchor, caret), end = Math.max(anchor, caret);
    if (start === end || !doc.handle || editor.rawMode) return;
    const markdown = editor.controller.state.source.slice(start, end);
    const handle = await files.pickSave(extractName(markdown) + '.md', doc.handle);
    if (!handle) return;
    const text = markdown.replace(/\n/g, endingOf(doc));
    await files.write(handle, encodeText(text, 'UTF-8'));
    editor.controller.replace(start, end, linkToFile(handle.name));
    createDoc({ name: handle.name, text, handle });
}

// MaxMark's File > Quick Switcher... (Ctrl+Shift+O; its 9bda3c0, as Obsidian's): a box over the top of the page that
// finds a document by its name as you type, among the tabs (the one in front last; MaxMark lists its recent files and
// its book's or folder's too, which a page does not know), the best matches first, their letters in bold. "name#head"
// lists that document's headings, "#" alone the one in front's; Enter or a click goes there, Tab puts the document's
// name in the box, Shift+Enter makes a new document of the name typed (a tab, its name its heading), Escape closes.
function quickSwitcher() {
    const box = document.createElement('div');
    box.className = 'switcher';
    const input = document.createElement('input');
    input.setAttribute('aria-label', 'Find a document or a heading');
    const list = document.createElement('div');
    list.className = 'switcher-list';
    list.setAttribute('role', 'listbox');
    box.append(input, list);
    document.body.append(box);
    let items = [], marked = 0;
    const nameOf = (name) => name.replace(/\.(md|markdown|txt|text)$/i, '');
    const named = (doc) => nameOf(doc.name);
    const close = () => {
        box.remove();
        ed().focus();
    };
    // (after the tabs, the recent files that are not open in one, each once, as MaxMark's lists them: read as the
    // switcher opens, the browser telling a file by its handle)
    let recentOnes = [];
    (async () => {
        await null; // (after the box is drawn the first time, below)
        const open = docs_().map((doc) => doc.handle ?? doc.table?.handle).filter(Boolean), list = [];
        for (const entry of recent) {
            let seen = false;
            for (const handle of [...open, ...list.map((each) => each.handle)]) {
                if (await files.sameFile(handle, entry.handle)) seen = true;
            }
            if (!seen) list.push(entry);
        }
        recentOnes = list;
        if (box.isConnected) render();
    })();
    // (a choice is a step Go Back comes back from, where it is another tab or a heading: MaxMark's SwitchTo)
    const from = here();
    const go = async (item) => {
        close();
        if (!item) return;
        if (item.entry) {
            // (a recent file: opened as File > Open Recent opens it)
            const before = active;
            await openRecent(item.entry);
            if (active !== before) jumps.visit(from);
            refresh();
            return;
        }
        activate(item.doc);
        if (item.offset !== undefined) item.doc.editor.select(item.offset);
        if (item.doc !== from.doc || item.offset !== undefined) jumps.visit(from);
        refresh();
    };
    const render = () => {
        const typed = input.value, hash = typed.indexOf('#');
        const docs = [...docs_().filter((doc) => doc !== active), active];
        if (hash >= 0) {
            const name = typed.slice(0, hash).trim();
            const doc = name ? docs.map((each) => ({ each, m: switchMatch(named(each), name) })).filter((x) => x.m)
                .sort((x, y) => x.m.score - y.m.score)[0]?.each : active;
            const state = doc?.editor.controller.state;
            items = !state ? [] : state.paragraphs.filter((p) => p.kind === 'heading').map((p) => ({
                doc, label: p.runs.filter((run) => run.owner === null).map((run) => run.text).join(''),
                offset: p.contentStart,
            })).map((item) => ({ ...item, m: switchMatch(item.label, typed.slice(hash + 1)) })).filter((item) => item.m)
                .sort((x, y) => x.m.score - y.m.score);
        } else {
            items = [...docs.map((doc) => ({ doc, label: named(doc), detail: 'open' })),
                ...recentOnes.map((entry) => ({ entry, label: nameOf(entry.name) }))]
                .map((item) => ({ ...item, m: switchMatch(item.label, typed) }))
                .filter((item) => item.m).sort((x, y) => (typed ? x.m.score - y.m.score : 0));
        }
        marked = Math.min(marked, Math.max(0, items.length - 1));
        list.replaceChildren(...items.map((item, i) => {
            const row = document.createElement('div');
            row.className = 'switcher-item';
            row.setAttribute('role', 'option');
            row.setAttribute('aria-selected', String(i === marked));
            [...item.label].forEach((letter, k) => {
                const span = document.createElement(item.m.at.includes(k) ? 'b' : 'span');
                span.textContent = letter;
                row.append(span);
            });
            if (item.detail) row.append(el('small', null, item.detail)); // (a tab's: "open", as MaxMark's)
            row.addEventListener('mousedown', (event) => event.preventDefault());
            row.addEventListener('click', () => go(item));
            return row;
        }));
        if (!items.length && typed.trim() && hash < 0) list.textContent = `Shift+Enter: a new document "${typed.trim()}"`;
    };
    input.addEventListener('input', () => {
        marked = 0;
        render();
    });
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') close();
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            marked = Math.max(0, Math.min(items.length - 1, marked + (event.key === 'ArrowDown' ? 1 : -1)));
            render();
        } else if (event.key === 'Tab') {
            if (items[marked] && !input.value.includes('#')) input.value = items[marked].label;
            render();
        } else if (event.key === 'Enter' && event.shiftKey) {
            const name = input.value.trim();
            const same = docs_().find((doc) => named(doc).toLowerCase() === name.toLowerCase());
            const known = recentOnes.find((entry) => nameOf(entry.name).toLowerCase() === name.toLowerCase());
            if (same) go({ doc: same });
            else if (known) go({ entry: known });
            else if (name) {
                close();
                createDoc({ name: name + '.md', text: `# ${name}\n` });
                jumps.visit(from);
                refresh();
            }
        } else if (event.key === 'Enter') go(items[marked]);
        else return;
        event.preventDefault();
        event.stopPropagation();
    });
    input.addEventListener('blur', () => setTimeout(() => box.isConnected && !box.contains(document.activeElement) && close()));
    render();
    input.focus();
}
const docs_ = () => docs;

// MaxMark's View > Present as Slides (its 222a27f and 1238532, as Obsidian's): the document full screen, a slide at a time,
// from the one the caret is in, each shown by an editor of its own that only shows it, large and in the middle, its
// number at the bottom right. Right, Down, Space, Page Down, Enter, a click or the wheel towards you: the next; Left, Up,
// Page Up, Backspace, a right click or the wheel away: the one before; Home and End: the first and the last; Escape:
// back to the document as it was. A list item folds there as in the view.
function presentSlides() {
    const doc = active, editor = doc.editor;
    const source = editor.rawMode ? editor.value.replace(/\r\n?/g, '\n') : editor.controller.state.source;
    const slides = slidesOf(source);
    if (!slides.length) return;
    const caret = editor.rawMode ? 0 : editor.selection.caret;
    let index = Math.max(0, slides.findIndex((slide) => caret <= slide.end));
    const stage = document.createElement('div');
    stage.className = 'slides';
    const host = document.createElement('div');
    host.className = 'slide';
    const counter = document.createElement('div');
    counter.className = 'slide-number';
    stage.append(host, counter);
    document.body.append(stage);
    const shown = new MarkdownEditor(host, {
        markdown: '', toolbar: false, readOnly: true, revealSyntax: false, selectionBar: false, slashCommands: false,
        theme: editorTheme(), imageBase: editor.imageBase ?? undefined, padding: [24, 32, 24, 32],
    });
    shown.zoom = 1.5;
    const show = (at) => {
        index = Math.max(0, Math.min(slides.length - 1, at));
        shown.value = source.slice(slides[index].start, slides[index].end);
        counter.textContent = `${index + 1} / ${slides.length}`;
    };
    const keys = (event) => {
        const step = { ArrowRight: 1, ArrowDown: 1, ' ': 1, PageDown: 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1,
            Backspace: -1 }[event.key];
        if (event.key === 'Escape') close();
        else if (event.key === 'Home') show(0);
        else if (event.key === 'End') show(slides.length - 1);
        else if (step) show(index + step);
        else return;
        event.preventDefault();
        event.stopPropagation();
    };
    const close = () => {
        document.removeEventListener('keydown', keys, true);
        if (document.fullscreenElement === stage) document.exitFullscreen().catch(() => {});
        shown.destroy();
        stage.remove();
        editor.focus();
    };
    stage.addEventListener('click', (event) => event.target.closest('.vtv-fold-mark') || show(index + 1));
    stage.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        show(index - 1);
    });
    stage.addEventListener('wheel', (event) => show(index + Math.sign(event.deltaY)), { passive: true });
    stage.addEventListener('fullscreenchange', () => document.fullscreenElement || close());
    document.addEventListener('keydown', keys, true);
    show(index);
    stage.requestFullscreen?.().catch(() => {}); // (where the browser will not, the page's own window, as full)
}

/** Saves every document with unsaved changes. True when they all were. */
async function saveAll() {
    for (const doc of [...docs]) if (isDirty(doc) && !(await save(doc))) return false;
    return true;
}

/** Closes every tab, each asking as Close Tab asks; stops at one kept open. True when they all were closed. */
async function closeAll() {
    for (const doc of [...docs]) if (!(await closeDoc(doc))) return false;
    return true;
}

async function reload() {
    const doc = active;
    if (!watchedHandle(doc)) return;
    if (isDirty(doc)) {
        const answer = await choose('Reload from Disk', `Read ${doc.name} again, and lose the changes made here?`,
            [{ label: 'Reload', value: 'reload' }, { label: 'Cancel', value: '' }]);
        if (answer !== 'reload') return;
    }
    await readAgain(doc);
}

// The file a document is read from (a CSV opened: the CSV, which Reload from Disk reads again), or null.
const watchedHandle = (doc) => doc.handle ?? doc.table?.handle ?? null;

/** A document's file read again, as it is now: the document is the file's, and nothing is unsaved. False if not read. */
async function readAgain(doc) {
    const table = !doc.handle && doc.table?.handle ? doc.table : null;
    let read;
    try {
        read = await files.readFile(doc.handle ?? table.handle);
    } catch (error) {
        await tell('Not read', `${doc.name} could not be read: ${error?.message ?? error}`);
        return false;
    }
    const { text, encoding } = decodeBytes(read.bytes);
    // (its bookmarks found again in the text read by the words of their lines, as MaxMark's in its file's)
    const bookmarks = doc.editor.bookmarks, kept = keptBookmarks(doc.editor.controller.state.source, bookmarks.items);
    doc.editor.value = table ? tableMarkdown(text, table.kind) : text;
    for (const { name, offset } of placedBookmarks(kept, doc.editor.controller.state.source)) bookmarks.add(name, offset);
    doc.encoding = table ? 'UTF-8' : encoding;
    doc.ending = doc.savedEnding = null;
    doc.savedVersion = table ? -1 : doc.editor.version;
    doc.stamp = read.stamp;
    doc.keptOutside = false;
    doc.reloaded = null;
    doc.savedText = doc.editor.value;
    if (doc.compared?.kind === 'saved') doc.editor.compareWith(doc.savedText, 'the saved version');
    if (!isDirty(doc)) letCopyGo(doc);
    refresh();
    later(0);
    return true;
}

async function openHelp(name, address, readOnly) {
    const url = new URL(address, import.meta.url).href; // (an address beside this script, whatever page loads it)
    const open = docs.find((doc) => doc.source === url);
    if (open) return activate(open);
    const response = await fetch(url);
    if (!response.ok) return tell('Not found', `${name} could not be read from ${url}: ${response.status}.`);
    createDoc({ name, text: await response.text(), readOnly, source: url, imageBase: new URL('./', url).href });
    return undefined;
}

// (the Markdown a document can be written in, as File > Properties names it: MaxMark's "Markdown Flavor: Chosen in
// Properties", its aa59676, and MarkPad's)
const FLAVOR_NAMES = [
    ['maxmark', `${APP_NAME}'s own`], ['gfm', 'GitHub\'s (gfm)'], ['commonmark', 'CommonMark alone (commonmark)'],
];

async function properties() {
    const doc = active, editor = doc.editor, view = editor.view;
    const { characters, words } = countsOf(shownTextOf(view));
    const rows = [
        ['Name', doc.name],
        ['Saved in', doc.handle ? 'A file on this computer (a browser does not tell a page its folder)' : 'No file yet'],
        ['Encoding', doc.encoding],
        ['Line endings', ENDING_NAMES[endingOf(doc)]],
        ['Paragraphs', String(view.getParagraphNumber(view.paragraphCount - 1))],
        ['Words', words.toLocaleString('en-US')],
        ['Characters', characters.toLocaleString('en-US')],
        ['Unsaved changes', isDirty(doc) ? 'Yes' : 'No'],
        ['Read-only', editor.readOnly ? 'Yes' : 'No'],
    ];
    // The front matter, the YAML between the "---" lines at the top of the document, in a box of its own, and Written
    // in, the flavor its `markdown:` line says: a flavor chosen rewrites that line in the box, and a line typed there
    // chooses it (MaxMark's PropertiesDialog, its user's of 2026-09-22, and MarkPad's). OK makes the document's front
    // matter what the box says, one step of Undo; emptied, the document has none. Off in a read-only document and in
    // the raw view, whose text is the source as it is.
    const off = editor.readOnly || editor.rawMode;
    const yamlBox = el('textarea');
    yamlBox.value = editor.frontMatter ?? '';
    yamlBox.spellcheck = false;
    yamlBox.readOnly = off;
    const flavorBox = el('select');
    for (const [value, label] of FLAVOR_NAMES) flavorBox.append(new Option(label, value));
    flavorBox.value = flavorIn(yamlBox.value);
    flavorBox.disabled = off;
    flavorBox.addEventListener('change', () => (yamlBox.value = withFlavor(yamlBox.value, flavorBox.value)));
    yamlBox.addEventListener('input', () => (flavorBox.value = flavorIn(yamlBox.value)));
    const field = el('label', 'dialog-field');
    field.append(el('span', null, 'Written in'), flavorBox);
    const yamlField = el('label', 'dialog-field');
    yamlField.append(el('span', null, 'Front matter (YAML)'), yamlBox);
    const note = el('p', 'dialog-note', 'Emptied, the document has none.');
    const content = el('div');
    content.append(tableOf(['Property', 'Value'], rows), field, yamlField, note);
    const answer = await showDialog({
        title: 'Properties', content, buttons: [{ label: 'OK', value: 'ok' }, { label: 'Cancel', value: '' }],
    });
    if (answer !== 'ok' || off || doc.editor !== editor) return;
    editor.frontMatter = yamlBox.value;
}

// (leaving the page with unsaved changes: the browser asks)
window.addEventListener('beforeunload', (event) => {
    if (docs.some(isDirty)) event.preventDefault();
});

// ---- Recovery: copies of the unsaved changes (MaxMark's RecoveryService) --------------------------------------------

// Every two minutes, each document with changes not copied since is copied into the browser's storage, with its file's
// name and handle, and one whose changes were all undone has its copy taken away; so too whenever the page is hidden,
// since a browser may end a hidden page without a word (what a crash is to MaxMark), and at an error nobody expected.
// Saving a document, or closing it, takes its copy away, and leaving the page properly (the browser having asked about
// unsaved changes) every copy of this page. The next page offers what one that did not close properly left.
const RECOVERY_MINUTES = 2;
let recovery = null; // (the store, once it is open: none where the browser keeps nothing)
const database = openDatabase(); // (WebMark's: its copies for recovery, and its places: below)
const recoveryOpened = database.then(async (db) => {
    if (!db) return null;
    const store = new RecoveryStore(db);
    await store.hold();
    return (recovery = store);
});

const copyVersion = (doc) => `${doc.editor.version} ${doc.ending}`;

/** Copies each document's unsaved changes not copied since (each copy begun before this returns). */
function keepCopies() {
    if (!recovery) return;
    for (const doc of docs) {
        if (!isDirty(doc)) {
            letCopyGo(doc);
            continue;
        }
        if (doc.copied === copyVersion(doc)) continue;
        doc.copied = copyVersion(doc);
        recovery.write({
            id: doc.id, name: doc.name, text: doc.editor.value, ending: doc.ending, encoding: doc.encoding,
            handle: doc.handle ?? null, source: doc.source ?? null, imageBase: doc.imageBase ?? null, stamp: doc.stamp,
        });
    }
}

/** A document's copy taken away: its changes saved, or let go. */
function letCopyGo(doc) {
    if (!doc.copied) return;
    doc.copied = null;
    recovery?.delete(doc.id);
}

setInterval(keepCopies, RECOVERY_MINUTES * 60 * 1000);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') keepCopies();
});
window.addEventListener('error', keepCopies);
window.addEventListener('unhandledrejection', keepCopies);
// (the page closed properly, not kept to come back to: its copies go; a page the browser ends leaves them)
window.addEventListener('pagehide', (event) => {
    if (!event.persisted) recovery?.endSession();
});

// ---- Recent documents (MaxMark's File > Open Recent and Tools > Reopen last document at startup) --------------------

// The files opened last, newest first (MaxMark's recent files): each file opened, or saved under a new name, put first,
// and so too a file whose tab is closed; fifteen at most. They are kept in the browser's storage by their handles
// (recent.js), so only where the browser gives those (Chrome and Edge), and read again whenever the page is come back
// to (another WebMark may have changed them). The documents open as the page is left or hidden (a browser may end a
// hidden page) are kept too, each with where it was, and which was in front; the next visit opens them again, with
// Tools > Reopen last document at startup (on at first, as MaxMark's): at once those the browser lets the page read,
// and the others at a click on a bar at the top of the page, since the browser asks the user first, and only at a
// click or a key (the user's answer (a) of 2026-12-16 to "Recent Documents"). A file a page may not read is never read.
let places = null; // (the store, once it is open: none where the browser keeps nothing)
let recent = []; // (the recent files as last read or written: what File > Open Recent lists)
let waiting = []; // (the last visit's documents that wait for the bar's click: still the last ones, if the page is left)
let waitingFront = null; // (and the one of them that was in front)
const placesOpened = database.then((db) => (places = db ? new PlacesStore(db) : null));
let recentChanges = Promise.resolve();

/** Changes the recent files as `change(list)` says (asynchronously), from the list the storage holds now. */
function changeRecent(change) {
    recentChanges = recentChanges.then(async () => {
        const store = await placesOpened;
        const list = store ? await store.read('recent', []) : recent;
        recent = await change(Array.isArray(list) ? list.filter((entry) => entry?.handle) : []);
        await store?.write('recent', recent);
    }).catch(() => {});
    return recentChanges;
}

/** A file's handle put first in the recent files (none where there is no handle). */
function putFirst(handle) {
    if (handle) changeRecent((list) => withRecent(list, { name: handle.name, handle }, files.sameFile));
}

/** The recent files read again, as another WebMark may have changed them. */
function readRecent() {
    return changeRecent((list) => list);
}

readRecent();
window.addEventListener('focus', readRecent);

/** File > Open Recent's items (MaxMark's RecentFilesMenu): a file each, Reopen All and Clear; "(none)" with none. */
function recentItems() {
    if (!recent.length) return [item('(none)', () => {}, { enabled: () => false })];
    return [
        ...recent.map((entry, index) => item(`_${index + 1}  ${entry.name}`, () => openRecent(entry))),
        '-',
        item('_Reopen All Recent Files', reopenAllRecent),
        item('_Clear Recent Files', () => changeRecent(() => [])),
    ];
}

/** A recent file opened (MaxMark's OpenRecent): one that is gone is taken off the list, and said so. */
async function openRecent(entry) {
    const file = await files.reopen(entry.handle);
    if (file?.gone) {
        await changeRecent((list) => withoutRecent(list, entry.handle, files.sameFile));
        await tell('Open Recent', `${entry.name} no longer exists.`);
    } else if (file) {
        await openPicked([file]);
    }
}

/**
 * File > Open Recent > Reopen All Recent Files (MaxMark's ReopenRecentFiles.Run): every file of the list that is still
 * there, the oldest first, so that the newest is in front at the end; those gone taken off the list, and one message
 * says so; the list keeps its order. A file the browser does not let the page read is left, and stays on the list.
 */
async function reopenAllRecent() {
    const opened = [], gone = [];
    for (const entry of [...recent].reverse()) {
        const file = await files.reopen(entry.handle);
        if (file?.gone) gone.push(entry);
        else if (file) opened.push(file);
    }
    await openPicked(opened, false);
    if (!gone.length) return;
    await changeRecent(async (list) => {
        for (const entry of gone) list = await withoutRecent(list, entry.handle, files.sameFile);
        return list;
    });
    await tell('Open Recent', missingText(gone.map((entry) => entry.name)));
}

/** Where a document is: the editor's place in front; behind, where it was when it went there, or the last visit's. */
const placeOf = (doc) => (doc === active ? doc.editor.place : doc.returnTo ?? doc.place ?? doc.editor.place);

/** A document reopened goes back to where it was the first time it is shown (MaxMark's `ReturnTo`). */
function goBackTo(doc) {
    if (!doc.returnTo) return;
    const place = doc.returnTo;
    doc.returnTo = null;
    doc.editor.goToPlace(place);
}

/**
 * The documents open now kept as the last ones (MaxMark's RememberDocuments): each tab's that has a file (not one made
 * from a CSV until it has been saved), in the tabs' order, with where it is and which is in front; and after them those
 * of the last visit that still wait for the bar's click.
 */
function rememberDocuments() {
    if (!places) return;
    const documents = [];
    let front = -1;
    for (const doc of docs) {
        if (!doc.handle) continue;
        if (doc === active) front = documents.length;
        documents.push({ name: doc.handle.name, handle: doc.handle, place: placeOf(doc) });
    }
    if (front < 0 && waitingFront) front = documents.length + waiting.indexOf(waitingFront);
    places.write('last', { documents: [...documents, ...waiting], front });
}

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') rememberDocuments();
});
window.addEventListener('pagehide', rememberDocuments);

/**
 * Opens the documents of the last visit that the browser lets the page read, asking it first where `ask` is true, each
 * going back to where it was, the one that was in front (`front`) in front; the tour gives them its place, unless it has
 * been changed. Those gone are let go, as MaxMark lets them go; those the browser does not let the page read are given
 * back.
 */
async function reopenDocuments(documents, front, ask) {
    const left = [], opened = [];
    for (const entry of documents) {
        const file = await files.reopen(entry.handle, ask);
        if (!file) left.push(entry);
        else if (!file.gone) opened.push({ entry, file });
    }
    if (!opened.length) return left;
    const tourDoc = docs.find((doc) => doc.source === tourUrl && !isDirty(doc));
    let shown = null;
    for (const { entry, file } of opened) {
        const before = new Set(docs);
        const [doc] = await openPicked([file], false);
        if (!doc) continue;
        if (entry.place && !before.has(doc)) doc.returnTo = entry.place; // (not one open already: it stays where it is)
        if (entry === front || !shown) shown = doc;
    }
    if (shown && docs.includes(shown)) {
        activate(shown);
        goBackTo(shown); // (where it was in front already)
    }
    if (tourDoc && docs.includes(tourDoc) && docs.length > 1 && !isDirty(tourDoc)) await closeDoc(tourDoc);
    return left;
}

/** The bar of the last visit's documents that wait for the browser's leave: shown with those, hidden with none. */
function showWaiting(left) {
    waiting = left;
    if (!left.includes(waitingFront)) waitingFront = null;
    $('reopenbar').hidden = !left.length;
    $('reopen-text').textContent = left.length ? reopenText(left.map((entry) => entry.name)) : '';
    $('reopen-text').title = left.map((entry) => entry.name).join('\n');
}

$('reopen-yes').addEventListener('click', async () => {
    const front = waitingFront;
    showWaiting(await reopenDocuments(waiting, front, true));
    if (waiting.length) waitingFront = waiting.includes(front) ? front : null;
});
$('reopen-close').addEventListener('click', () => showWaiting([]));

/**
 * When the page opens, after what a page that did not close properly left has been offered: with Tools > Reopen last
 * document at startup, the documents open when the page was last left (MaxMark's StartDocuments), at once those the
 * browser lets the page read, and a bar for the others.
 */
async function reopenLastDocuments() {
    const store = await placesOpened;
    if (!store || !settings.reopenLast || !files.savesInPlace) return;
    const last = await store.read('last');
    const documents = Array.isArray(last?.documents) ? last.documents.filter((entry) => entry?.handle) : [];
    if (!documents.length) return;
    const front = documents[last.front] ?? null;
    waitingFront = front;
    showWaiting(await reopenDocuments(documents, front, false));
}

// ---- Files changed by another program (MaxMark's ExternalChanges) ---------------------------------------------------

// A page is never told that a file changed, so each document's file is looked at (`files.stampOf`: its time and length)
// every two seconds, and when the page is shown or given the focus again. A file changed where nothing here can be lost
// (the document has no unsaved changes) is read again at once, with Tools > Read changed files again without asking,
// even behind another tab or another program: Reloaded in the status bar, and a notice that fades. Anything else -- a
// question, a file deleted or moved -- waits until the page has the focus and the document is in front (MaxMark's
// `ReadsInTheBackground`). A change not read again is kept (`keptOutside`): the next ones are only taken note of, Save
// asks before writing over it, and AutoSave leaves the document, until the file is read again or saved over.
const CHECK_SECONDS = 2;
const NOTICE_SECONDS = 3; // (MaxMark's AlertFadeSeconds, as they are at first)
let checking = false;

/** Whether a document's file has changed outside since it was last read or written (not when it is gone). */
async function changedOutside(doc) {
    const handle = watchedHandle(doc);
    if (!handle || !doc.stamp) return false;
    const now = await files.stampOf(handle);
    return !!now && !now.gone && !files.sameStamp(now, doc.stamp);
}

const inFront = (doc) => doc === active && document.visibilityState === 'visible' && document.hasFocus();

/** Looks at a document's file, and does what a change of it calls for, as MaxMark's `CheckExternalChange` does. */
async function checkFile(doc) {
    const handle = watchedHandle(doc);
    if (!handle || !doc.stamp || doc.closing || doc.asking || !docs.includes(doc)) return;
    const now = await files.stampOf(handle);
    if (!now || files.sameStamp(now, doc.stamp) || doc.asking) return;
    const kind = now.gone ? 'deleted' : 'changed';
    if (doc.keptOutside && kind === 'changed') { // (told once: the next ones are only taken note of)
        doc.stamp = now;
        return;
    }
    const background = kind === 'changed' && !isDirty(doc) && settings.reloadWithoutAsking;
    if (dialogOpen() || (!inFront(doc) && !background)) return; // (later: when it can be asked)
    doc.stamp = now;
    if (kind === 'deleted') {
        await tell(APP_NAME, `${doc.name} has been deleted or moved outside ${APP_NAME}.`);
        return;
    }
    doc.keptOutside = true; // (until it is read again: meanwhile Save asks, and AutoSave leaves it)
    if (background) {
        if (await readAgain(doc)) {
            doc.reloaded = doc.editor.version;
            doc.notice = `${doc.name} was changed outside ${APP_NAME} and has been reloaded.`;
            if (doc === active) showNotice(doc);
            refresh();
        }
        return;
    }
    doc.asking = true;
    // (with unsaved changes and the file as it was known, a third answer, the first: Merge keeps both -- MaxMark's)
    if (isDirty(doc) && doc.savedText !== null && !doc.editor.readOnly && !doc.table) {
        const answer = await choose(APP_NAME, `${doc.name} has changed outside ${APP_NAME}, and you have unsaved changes ` +
            'here.\n\nMerge keeps both: the file\'s changes and yours, shown against your text to keep or to undo. Read ' +
            'Again takes the file as it is, and your changes are lost. Keep Mine keeps your text, to save over the file ' +
            'later.',
        [{ label: 'Merge', value: 'merge' }, { label: 'Read Again', value: 'read' }, { label: 'Keep Mine', value: '' }]);
        doc.asking = false;
        if (answer === 'merge') await mergeWithFile(doc);
        else if (answer === 'read') await readAgain(doc);
        else doc.stamp = (await files.stampOf(handle)) ?? doc.stamp;
        return;
    }
    const question = isDirty(doc)
        ? `${doc.name} has changed outside ${APP_NAME}, and you have unsaved changes here.\n\n` +
            'Read it again and lose your changes?'
        : `${doc.name} has changed outside ${APP_NAME}. Read it again?`;
    const answer = await choose(APP_NAME, question, [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]);
    doc.asking = false;
    if (answer === 'yes') await readAgain(doc);
    else doc.stamp = (await files.stampOf(handle)) ?? doc.stamp; // (the file as it is now, whatever was written meanwhile)
}

// Merge (MaxMark's MergeWithFile, its TextMerge): from the file as it was last read or saved, what either took out is
// gone and what either put in is there, as one step of Undo; the document then has the file's changes, so Save writes
// over it without asking, and the merge is shown against the text before it (Compare), until it is turned off.
async function mergeWithFile(doc) {
    let read;
    try {
        read = await files.readFile(doc.handle);
    } catch (error) {
        await tell('Merge', `${APP_NAME} could not read ${doc.name} to merge it.\n\n${error?.message ?? error}`);
        return;
    }
    const lines = (text) => text.replace(/\r\n?/g, '\n');
    const mine = lines(doc.editor.value), theirs = lines(decodeBytes(read.bytes).text);
    const merged = mergeTexts(lines(doc.savedText), mine, theirs);
    doc.editor.controller.replace(0, doc.editor.controller.state.source.length, merged);
    doc.savedText = theirs;
    doc.stamp = read.stamp;
    doc.keptOutside = false;
    compareDoc(doc, { kind: 'merge' }, mine, 'your text before the merge');
    doc.notice = `${doc.name} was changed outside ${APP_NAME}: its changes and yours are merged, shown against your text.`;
    if (doc === active) showNotice(doc);
    refresh();
}

async function checkFiles() {
    if (checking) return;
    checking = true;
    try {
        for (const doc of [...docs]) await checkFile(doc);
    } finally {
        checking = false;
    }
}

/** Says over the document in front what its notice says; it fades away once the page has the focus, or at its X. */
function showNotice(doc) {
    const message = doc.notice;
    doc.notice = null;
    $('documents').querySelector('.notice')?.remove();
    const notice = el('div', 'notice');
    const close = el('button', null, '\u00d7');
    close.type = 'button';
    close.title = 'Close';
    close.addEventListener('mousedown', (event) => event.preventDefault()); // (the caret stays in the text)
    close.addEventListener('click', () => notice.remove());
    notice.append(el('span', null, message), close);
    $('documents').append(notice);
    const fade = () => setTimeout(() => {
        notice.classList.add('fading');
        setTimeout(() => notice.remove(), 700);
    }, NOTICE_SECONDS * 1000);
    if (document.hasFocus()) fade();
    else window.addEventListener('focus', fade, { once: true });
}

setInterval(checkFiles, CHECK_SECONDS * 1000);
window.addEventListener('focus', checkFiles);
window.addEventListener('focus', () => active?.compared?.kind === 'file' && recompare(active));
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkFiles();
});

// ---- AutoSave (MaxMark's AutoSaveService) --------------------------------------------------------------------------

// While File > AutoSave is on, the document in front is saved by itself ten seconds after it last changed, when another
// tab comes to the front, when the page is hidden or another program turned to, and when its tab is closed, instead of
// asking -- but only when saving it asks nothing (MaxMark's `CanSaveUnasked`): never a document with no file (its copy
// for recovery keeps it), a read-only one, one in the raw Markdown view, one made from a CSV or from a file that is not
// UTF-8 until it is saved where the user says, one recovered until it is saved by hand, nor one whose file the browser
// does not let the page write yet (it asks only at a click or a key: saved by the user once, a document is saved by
// itself from then on). A save that fails says so once, and that document is left until the user saves it. Leaving the
// page still asks about unsaved changes: a page cannot finish writing a file as it goes.
const AUTOSAVE_SECONDS = 10;
const stillness = new Stillness(AUTOSAVE_SECONDS * 1000);
let autoSaving = false; // (one at a time: a message of one's failure up is no time for another)

const canSaveUnasked = (doc) => settings.autoSave && files.savesInPlace && isDirty(doc) && !!doc.handle &&
    !doc.editor.readOnly && !doc.editor.rawMode && !doc.autoSaveLeft && !doc.closing && !doc.recovered &&
    !doc.keptOutside;

/** Saves a document by itself, if AutoSave is on and saving it asks nothing. True if it was saved. */
async function saveByItself(doc) {
    if (!canSaveUnasked(doc) || autoSaving || dialogOpen() || !(await files.mayWrite(doc.handle))) return false;
    // (as it is once the browser has answered; nor one whose file changed outside: Save asks about that)
    if (!canSaveUnasked(doc) || autoSaving || await changedOutside(doc)) return false;
    autoSaving = true;
    const { version } = doc.editor, { ending } = doc;
    try {
        await files.write(doc.handle, bytesFor(doc));
    } catch (error) {
        doc.autoSaveLeft = true; // (it says why; not again until it is saved otherwise)
        autoSaving = false;
        await tell('Not saved', `AutoSave could not save ${doc.name}: ${error?.message ?? error}\n\n` +
            'It is left as it is until you save it yourself.');
        return false;
    }
    autoSaving = false;
    await stampWritten(doc, doc.handle);
    saved(doc, version, ending);
    return true;
}

setInterval(() => {
    if (active && stillness.tick(active, active.editor.version, Date.now())) saveByItself(active);
}, 1000);
window.addEventListener('blur', () => active && saveByItself(active)); // (another program turned to)
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && active) saveByItself(active);
});

/**
 * When the page opens: what a page that did not close properly left, offered (MaxMark's `Offer`). Yes opens each in a
 * tab of its own, unsaved, its file (where it had one) its file, which Save writes, and copies it at once in this page's
 * session; No lets them go.
 */
async function offerRecovery() {
    const found = await (await recoveryOpened)?.interrupted() ?? [];
    if (!found.length) return;
    const when = (time) => new Date(time).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
    const answer = await choose('Recover Documents', `${APP_NAME} closed without saving changes to:\n\n` +
        found.map((copy) => `${copy.name}, as it was at ${when(copy.savedAt)}`).join('\n\n') +
        '\n\nRecover them? Each opens in a tab, unsaved, to save or not. No lets them go.',
    [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]);
    for (const copy of found) {
        if (answer === 'yes') {
            const doc = createDoc({
                name: copy.name, text: copy.text, handle: copy.handle ?? null, encoding: copy.encoding ?? 'UTF-8',
                source: copy.source ?? null, imageBase: copy.imageBase ?? null,
            });
            doc.ending = copy.ending ?? null;
            doc.savedVersion = -1; // (unsaved)
            doc.recovered = true; // (not saved by itself: its file may have changed since; Save asks first)
            doc.stamp = copy.stamp ?? null; // (its file as the page that left it knew it: a change since is told)
        }
        recovery.delete(copy.id);
    }
    keepCopies();
    refresh();
}

// A file dropped on the documents is opened. (The editor refuses drops on its text; a page round it that takes them
// says so in its own `dragover`, after the editor's.)
const dropZone = $('documents');
const hasFiles = (event) => [...(event.dataTransfer?.types ?? [])].includes('Files');
dropZone.addEventListener('dragover', (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    dropZone.classList.add('drop');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drop'));
dropZone.addEventListener('drop', (event) => {
    dropZone.classList.remove('drop');
    if (!hasFiles(event)) return;
    event.preventDefault();
    act(async () => openPicked(await files.filesOfDrop(event.dataTransfer)));
});

// ---- Editing commands of the page's own ----------------------------------------------------------------------------

/** Types `text` at the caret, over the selection, as the user would. */
function insertText(text) {
    const view = ed().view;
    if (!view.caret || !canEdit()) return;
    const { start, end } = view.selection ?? { start: view.caret, end: view.caret };
    view.typeOver(start, end, text);
}

const two = (number) => String(number).padStart(2, '0');

function insertDateTime() {
    const now = new Date();
    const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    insertText(`${date} ${two(now.getHours())}:${two(now.getMinutes())}`);
}

const SPECIAL_CHARACTERS = [
    ['—', 'Em Dash'], ['–', 'En Dash'], ['…', 'Ellipsis'], ['“', 'Left Double Quotation Mark'],
    ['”', 'Right Double Quotation Mark'], ['‘', 'Left Single Quotation Mark'], ['’', 'Right Single Quotation Mark'],
    ['©', 'Copyright Sign'], ['®', 'Registered Sign'], ['™', 'Trade Mark Sign'], ['§', 'Section Sign'],
    ['°', 'Degree Sign'],
    ['×', 'Multiplication Sign'], ['÷', 'Division Sign'], ['±', 'Plus-Minus Sign'], ['←', 'Leftwards Arrow'],
    ['→', 'Rightwards Arrow'], ['€', 'Euro Sign'],
];

// Table > Convert Text to Table... (MaxMark's): how many columns, as Insert Table asks.
async function convertTextToTable() {
    const size = await askFor('Convert Text to Table',
        [{ name: 'columns', label: 'Columns', type: 'number', value: 3, min: 1, max: 20 }], 'Convert');
    if (size) ed().convertTextToTable(size.columns);
}

async function insertTable() {
    const size = await askFor('Insert Table', [
        { name: 'columns', label: 'Columns', type: 'number', value: 3, min: 1, max: 20 },
        { name: 'rows', label: 'Rows, under the heading\'s', type: 'number', value: 2, min: 1, max: 100 },
    ], 'Insert');
    if (size) ed().insertTable(size.columns, size.rows);
}

const linkAtCaret = () => {
    const view = ed().view;
    return view.caret ? view.getHyperlinkAt(view.caret) ?? (view.caret.index > 0
        ? view.getHyperlinkAt(pos(view.caret.paragraph, view.caret.index - 1)) : null) : null;
};

// The address Copy Link Address copies: the link's; an Obsidian link's itself, [[Note#Heading]], as MaxMark's and
// MarkPad's.
const linkAddressAtCaret = () => {
    const link = linkAtCaret()?.link;
    return link?.wiki ? ed().controller.linkAtCaret()?.destination ?? link.target : link?.target;
};

/**
 * An Obsidian link to another note followed (the editor's `linkclick`, its `detail.wiki`: `{ note, heading, block }`):
 * to the tab of that name, ".md" or not, in capitals or not, and in it to the heading or the block, as MaxMark and
 * MarkPad go to a note's file (a page opens no file by itself: WebMark goes to the tabs it has open).
 */
// A note's name as a tab's is matched to it: the last part of a path, with no ".md", in capitals or not.
const noteName = (name) => name.split(/[\\/]/).pop().replace(/\.(md|markdown|txt|text)$/i, '').trim().toLowerCase();

/**
 * A standard link to another Markdown file followed (`[x](notes.md#plan)`, `markdownFileOf`): to the tab of that name,
 * its folders aside, ".md" or not, in capitals or not, and in it to the heading, as MaxMark opens the file in a tab of
 * its own and goes to the heading (a page opens no file by itself: WebMark goes to the tabs it has open). A step Go
 * Back comes back from.
 */
function followDocument({ name, heading }) {
    const doc = docs.find((each) => noteName(each.name) === noteName(name));
    if (!doc) {
        tell('No such document', `There is no tab called "${name.split(/[\\/]/).pop()}". A link to another document goes ` +
            'to the tab of that name, where one is open.');
        return;
    }
    const from = here();
    activate(doc);
    jumps.visit(from);
    refresh();
    if (heading && !doc.editor.goToHeading(heading)) {
        tell('No such place', `There is no heading "#${heading}" in ${doc.name}.`);
    }
}

function followNote(wiki) {
    const doc = docs.find((each) => noteName(each.name) === noteName(wiki.note));
    if (!doc) {
        tell('No such note', `There is no tab called "${wiki.note}". A link to a note goes to the tab of that name, ` +
            'where one is open.');
        return;
    }
    const from = here();
    activate(doc);
    jumps.visit(from); // (a step Go Back comes back from, as MaxMark's for a note's file opened)
    refresh();
    if (!wiki.heading && !wiki.block) return;
    const state = doc.editor.controller.state;
    const at = wikiParagraph(state, wiki);
    if (at === null) {
        tell('No such place', wiki.block ? `There is no block "^${wiki.block}" in ${doc.name}.`
            : `There is no heading called "${wiki.heading}" in ${doc.name}.`);
        return;
    }
    doc.editor.select(textStartOf(state.paragraphs[at]));
}

// The raw Markdown view shows the document a block to a paragraph, its lines parted by U+2028: how many lines of the
// Markdown are before each paragraph, counted once for each version of the text.
let rawLines = { view: null, version: -1, before: [], count: 0 };
function rawLinesOf(view) {
    if (rawLines.view !== view || rawLines.version !== view.version) {
        const before = [];
        let count = 0;
        for (let p = 0; p < view.paragraphCount; p++) {
            before.push(count);
            count += view.getParagraphText(p).split(SOFT_BREAK).length;
        }
        rawLines = { view, version: view.version, before, count };
    }
    return rawLines;
}

/** The line of the Markdown a position of the raw view is on, and its place in that line, both from 1. */
function rawPlaceOf(view, position) {
    const text = view.getParagraphText(position.paragraph).slice(0, position.index);
    return {
        line: rawLinesOf(view).before[position.paragraph] + text.split(SOFT_BREAK).length,
        column: position.index - text.lastIndexOf(SOFT_BREAK),
    };
}

/** The position of the raw view where line `line` of the Markdown (from 1) starts. */
function rawStartOfLine(view, line) {
    const { before } = rawLinesOf(view);
    let p = before.length - 1;
    while (p > 0 && before[p] >= line) p--;
    const lines = view.getParagraphText(p).split(SOFT_BREAK);
    const within = Math.max(0, Math.min(lines.length - 1, line - 1 - before[p]));
    return pos(p, lines.slice(0, within).reduce((sum, each) => sum + each.length + 1, 0));
}

async function goTo() {
    const editor = ed(), view = editor.view, raw = editor.rawMode;
    const last = raw ? rawLinesOf(view).count : view.getParagraphNumber(view.paragraphCount - 1);
    const now = !view.caret ? 1 : raw ? rawPlaceOf(view, view.caret).line : editor.paragraphNumber;
    const answer = await askFor('Go To', [{
        name: 'number', label: `${raw ? 'Line' : 'Paragraph'} number (1 to ${last})`, type: 'number', value: now, min: 1,
        max: last,
    }], 'Go To');
    if (!answer) return;
    let place;
    if (raw) {
        place = rawStartOfLine(view, answer.number);
    } else {
        let index = 0;
        while (index < view.paragraphCount - 1 && view.getParagraphNumber(index) < answer.number) index++;
        place = pos(index, 0);
    }
    view.setCaret(place);
    view.scrollToMiddle(place);
}

/**
 * The selection's text in another case (`convertCase`'s kinds). Only the text changes: the Markdown syntax in it (the
 * marks, a link's address) stays as it is, and so does every line of the Markdown -- a line ending inside a paragraph
 * is a space of the text the view shows, and typing over it would join the lines. So the formatted view's text is
 * changed in the Markdown itself, at the places the view says are text (`offsetAt`), in one replacement; the raw
 * view's, where each line is a paragraph, is typed over.
 */
function changeCase(kind) {
    const editor = ed(), view = editor.view;
    if (!canEdit()) return;
    // (with nothing selected, the word the caret is in: MaxMark's)
    if (!view.selection && view.caret) {
        const text = view.getParagraphText(view.caret.paragraph), isWord = (c) => /[\p{L}\p{N}_']/u.test(c ?? '');
        let from = view.caret.index, to = from;
        while (from > 0 && isWord(text[from - 1])) from--;
        while (to < text.length && isWord(text[to])) to++;
        if (from === to) return;
        view.select(pos(view.caret.paragraph, from), pos(view.caret.paragraph, to));
    }
    const selection = view.selection;
    if (!selection) return;
    const raw = editor.rawMode;
    const source = raw ? null : editor.value.replace(/\r\n?/g, '\n');
    // (where the text changes: offsets in the Markdown, or in the raw view places of the view)
    const edits = [];
    for (let p = selection.start.paragraph; p <= selection.end.paragraph; p++) {
        const paragraph = view.getParagraph(p), shown = shownOf(paragraph);
        const text = paragraph.runs.map((run) => run.text).join('');
        const from = p === selection.start.paragraph ? selection.start.index : 0;
        const to = p === selection.end.paragraph ? selection.end.index : text.length;
        const base = raw ? 0 : editor.offsetAt(pos(p, 0));
        let first = true;
        for (const stretch of stretchesBetween(shown, from, to)) {
            const before = first || stretch.at === 0 ? '' : shown.text[stretch.at - 1];
            first = false;
            const start = base + stretch.start, end = base + stretch.end;
            const old = raw ? text.slice(start, end) : source.slice(start, end);
            const now = convertCase(kind, old, before);
            if (now === old) continue;
            edits.push(raw ? { start: pos(p, start), end: pos(p, end), text: now, same: now.length === old.length }
                : { start, end, text: now, same: now.length === old.length });
        }
    }
    if (!edits.length) return;
    if (raw) {
        allAtOnce(() => {
            for (let k = edits.length - 1; k >= 0; k--) view.typeOver(edits[k].start, edits[k].end, edits[k].text);
        });
    } else {
        const from = edits[0].start, to = edits[edits.length - 1].end;
        let text = '', at = from;
        for (const edit of edits) {
            text += source.slice(at, edit.start) + edit.text;
            at = edit.end;
        }
        editor.controller.replace(from, to, text + source.slice(at, to));
    }
    if (edits.every((edit) => edit.same)) view.select(selection.start, selection.end);
}

// Many edits as one step of undo, the window brought up to date once, after the last of them.
function allAtOnce(edits) {
    const editor = ed();
    busy = true;
    try {
        editor.view.batch(() => editor.inOneStep(edits));
    } finally {
        busy = false;
    }
    refresh();
    later(0);
}

function setLineEnding(ending) {
    active.ending = ending === lineEndingOf(ed().value) && active.savedEnding === null ? null : ending;
    refresh();
}

// ---- Find and replace ----------------------------------------------------------------------------------------------

// What is found is the text as it is shown: the Markdown syntax is out of sight and is not searched, so "DOM is" is
// found in "**DOM** is" (in the raw view, where the Markdown is what is shown, it is searched). A match is within one
// paragraph: { paragraph, stretches }, its runs of text between syntax.
const find = { open: false, matches: [], origin: null, said: null };
const findText = $('find-text'), replaceText = $('replace-text'), findCount = $('find-count');

const startOf = (match) => pos(match.paragraph, match.stretches[0].start);
const endOf = (match) => pos(match.paragraph, match.stretches[match.stretches.length - 1].end);

function showFind(replacing) {
    const view = ed().view;
    const wasOpen = find.open;
    find.open = true;
    $('findbar').hidden = false;
    $('replace-row').hidden = !replacing && (!wasOpen || $('replace-row').hidden);
    find.origin = view.selection?.start ?? view.caret ?? pos(0, 0);
    find.said = null;
    const selection = view.selection;
    if (selection && selection.start.paragraph === selection.end.paragraph) {
        const shown = shownOf(view.getParagraph(selection.start.paragraph));
        const picked = shown.text.slice(shownBefore(shown, selection.start.index), shownBefore(shown, selection.end.index));
        if (picked && picked.length <= 200) findText.value = picked;
    }
    findText.focus();
    findText.select();
    search(true);
    refresh();
}

function hideFind() {
    if (!find.open) return;
    find.open = false;
    find.matches = [];
    $('findbar').hidden = true;
    ed().view.setHighlights(null);
    ed().focus();
}

function search(select) {
    const view = ed().view, term = findText.value, matches = [];
    const options = { matchCase: settings.matchCase, wholeWord: settings.wholeWord, regex: settings.regex };
    find.error = null;
    try {
        if (term) findIn('', term, options); // (a pattern that is none is said in the find bar: MaxMark's)
    } catch (error) {
        find.error = error?.message ?? String(error);
    }
    if (term && !find.error) {
        // (not in front matter that is out of sight, where a match could not be shown: MaxMark's IsHiddenFrontMatter)
        const hidden = !ed().showFrontMatter && !ed().rawMode;
        for (let p = 0; p < view.paragraphCount; p++) {
            if (hidden && view.getParagraph(p).styleId?.startsWith('front-matter')) continue;
            const shown = shownOf(view.getParagraph(p));
            if (!settings.regex && shown.text.length < term.length) continue;
            for (const match of findIn(shown.text, term, options)) {
                const stretches = stretchesOf(shown, match.start, match.end);
                if (stretches.length) matches.push({ paragraph: p, stretches, found: match.match });
            }
        }
    }
    find.matches = matches;
    view.setHighlights(matches.flatMap((match) => match.stretches.map(
        (stretch) => ({ start: pos(match.paragraph, stretch.start), end: pos(match.paragraph, stretch.end) }))));
    if (select && matches.length) {
        const from = find.origin ?? pos(0, 0);
        const index = matches.findIndex((match) => comparePositions(startOf(match), from) >= 0);
        selectMatch(index < 0 ? 0 : index);
    } else {
        showCount();
    }
}

function currentMatch() {
    const selection = ed().view.selection;
    if (!selection) return -1;
    return find.matches.findIndex(
        (match) => samePosition(startOf(match), selection.start) && samePosition(endOf(match), selection.end));
}

function selectMatch(index) {
    const match = find.matches[index];
    ed().view.select(startOf(match), endOf(match));
    showCount(index);
}

// What the find bar says beside its buttons: which match of how many is selected, or `find.said`, what Replace All
// did, until the next thing looked for.
function showCount(index = currentMatch()) {
    const count = find.matches.length;
    findCount.classList.toggle('none', !find.said && !!findText.value && count === 0);
    findCount.title = find.error ?? '';
    findCount.textContent = find.said ?? (!findText.value ? '' : find.error ? 'Not a regular expression'
        : count === 0 ? 'No matches' : index >= 0 ? `${index + 1} of ${count}`
            : `${count} ${count === 1 ? 'match' : 'matches'}`);
}

// What takes a match's place: the replacement as it is, or with Regular expression on, its groups put in ($1, ${name}).
const replacementOf = (match) => (settings.regex && match.found ? regexReplacement(replaceText.value, match.found)
    : replaceText.value);

/** To the next match (`by` 1) or the one before (-1), from the selection, round the ends of the document. */
function findStep(by) {
    if (!find.open) return showFind(false);
    find.said = null;
    search(false);
    return stepToMatch(by);
}

function stepToMatch(by) {
    const matches = find.matches;
    if (!matches.length) return undefined;
    const view = ed().view, caret = view.caret ?? pos(0, 0);
    const { start, end } = view.selection ?? { start: caret, end: caret };
    let index;
    if (by > 0) {
        index = matches.findIndex((match) => comparePositions(startOf(match), end) >= 0);
        if (index < 0) index = 0;
    } else {
        index = matches.length - 1;
        while (index >= 0 && comparePositions(endOf(matches[index]), start) > 0) index--;
        if (index < 0) index = matches.length - 1;
    }
    return selectMatch(index);
}

// A match replaced as the user would replace it: the replacement typed over its first run of text, and its other runs
// (past a ** or a link's end, say) deleted, so that the syntax between them is the editor's to keep or to take.
function replaceMatch(view, match, text) {
    const p = match.paragraph;
    for (let k = match.stretches.length - 1; k > 0; k--) {
        view.typeOver(pos(p, match.stretches[k].start), pos(p, match.stretches[k].end), '');
    }
    view.typeOver(pos(p, match.stretches[0].start), pos(p, match.stretches[0].end), text);
}

function replaceOne() {
    if (!canEdit()) return;
    search(false);
    const index = currentMatch();
    if (index < 0) {
        findStep(1);
        return;
    }
    const editor = ed(), match = find.matches[index];
    if (match.stretches.length > 1) allAtOnce(() => replaceMatch(editor.view, match, replacementOf(match)));
    else replaceMatch(editor.view, match, replacementOf(match));
    findStep(1);
}

// Vim's "/text", "?text", * and #, and n and N (MaxMark's SearchService.Find): the text becomes the find bar's, up or not,
// so that Find Next and Find Previous go on from it, and the next match is selected, towards the end of the document or
// towards its start; null looks for the bar's own again. As MaxMark's and MarkPad's, * and # look for the word as text,
// not as a whole word only.
function vimFind({ text, forward }) {
    if (text !== null && text !== findText.value) findText.value = text;
    if (!findText.value) return;
    find.said = null;
    search(false);
    stepToMatch(forward ? 1 : -1);
}

// Vim's ":s" (MaxMark's SearchService.Substitute): in each line of the range, the first match -- or every one --
// replaced as Replace All replaces, as one step of undo; or only counted (`lineMatches`). What came of it is said in
// what is given.
function vimSubstitute(asked) {
    const editor = ed(), view = editor.view, found = [];
    const hidden = !editor.showFrontMatter && !editor.rawMode; // (as Find: not in front matter out of sight)
    let lines = 0;
    const last = Math.min(asked.end.paragraph, view.paragraphCount - 1);
    for (let p = Math.max(0, asked.start.paragraph); p <= last; p++) {
        const paragraph = view.getParagraph(p);
        if (hidden && paragraph.styleId?.startsWith('front-matter')) continue;
        const from = p === asked.start.paragraph ? asked.start.index : 0;
        const to = p === asked.end.paragraph ? asked.end.index : Infinity;
        const matched = lineMatches(paragraph, from, to, asked.regExp, asked.everyMatch);
        lines += matched.lines;
        for (const each of matched.matches) found.push({ ...each, paragraph: p, with: asked.replace(each.match) });
    }
    [asked.count, asked.lines] = [found.length, lines];
    if (!found.length || asked.countOnly) return;
    asked.last = pos(found[found.length - 1].paragraph, found[found.length - 1].index);
    const changes = found.filter((each) => each.stretches.length || each.with.length);
    if (!changes.length) return;
    allAtOnce(() => { // (the last first, so that the ones before it are still where they were)
        for (let k = changes.length - 1; k >= 0; k--) {
            const change = changes[k], at = pos(change.paragraph, change.index);
            if (change.stretches.length) replaceMatch(view, change, change.with);
            else view.typeOver(at, at, change.with);
        }
    });
    if (find.open) search(false);
}

function replaceAll() {
    if (!canEdit()) return;
    search(false);
    const matches = find.matches, view = ed().view;
    if (!matches.length) return;
    allAtOnce(() => {
        for (let k = matches.length - 1; k >= 0; k--) replaceMatch(view, matches[k], replacementOf(matches[k]));
    });
    find.said = `${matches.length} replaced`;
    search(false);
}

findText.addEventListener('input', () => {
    find.said = null;
    search(true);
});
findText.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    findStep(event.shiftKey ? -1 : 1);
});
replaceText.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    replaceOne();
});
const findSwitch = (button, setting) => button.addEventListener('click', () => {
    keep({ [setting]: !settings[setting] });
    button.setAttribute('aria-pressed', String(settings[setting]));
    find.said = null;
    search(true);
});
findSwitch($('find-case'), 'matchCase');
findSwitch($('find-word'), 'wholeWord');
findSwitch($('find-regex'), 'regex'); // (MaxMark's Regular expression, beside Whole word)
$('find-case').setAttribute('aria-pressed', String(settings.matchCase));
$('find-word').setAttribute('aria-pressed', String(settings.wholeWord));
$('find-regex').setAttribute('aria-pressed', String(settings.regex));
$('find-next').addEventListener('click', () => findStep(1));
$('find-previous').addEventListener('click', () => findStep(-1));
$('find-close').addEventListener('click', hideFind);
$('replace-one').addEventListener('click', replaceOne);
$('replace-all').addEventListener('click', replaceAll);
// (the find bar's buttons leave the keyboard where it is, in the box being typed in or in the text)
for (const button of $('findbar').querySelectorAll('button')) {
    button.addEventListener('mousedown', (event) => event.preventDefault());
}

// ---- The panes: the outline, the links and the pictures of the document in front -----------------------------------

let headings = [];

/** The whole text as it is shown, a line for each paragraph. */
function shownTextOf(view) {
    const lines = [];
    for (let p = 0; p < view.paragraphCount; p++) lines.push(shownOf(view.getParagraph(p)).text);
    return lines.join('\n');
}

function paneRow(text, detail, title, go) {
    const row = el('div', 'pane-row', text);
    if (detail) row.append(el('small', null, detail));
    row.title = title;
    row.addEventListener('mousedown', (event) => event.preventDefault());
    row.addEventListener('click', go);
    return row;
}

// ---- Compare (MaxMark's Compare menu) -------------------------------------------------------------------------------

// Compare > Compare with Saved Version (F7; MaxMark's): the document against the text its file had when it was opened or
// saved last (`savedText`), shown in the text by the editor (`compareWith`), each tab its own; F7 again turns it off.
// Off for a document with no file, which has no saved version.
function toggleCompare() {
    const editor = ed();
    if (editor.comparison) stopComparing(active);
    else if (active.savedText !== null) compareDoc(active, { kind: 'saved' }, active.savedText, 'the saved version');
    refresh();
}

// A tab compared with one thing at a time (`compared`: { kind: 'saved' | 'file' | 'tab', handle, stamp, other }).
function compareDoc(doc, compared, text, label) {
    doc.compared = { ...compared, text };
    doc.editor.compareWith(text, label);
}

function stopComparing(doc) {
    doc.compared = null;
    doc.editor.compareWith(null);
    refresh();
}

// Compare > Compare with File... (MaxMark's): a Markdown file picked and compared with, not opened; its name in the
// status bar. Written while compared with, it is read again when the page comes back (`recompare`).
async function compareWithFile() {
    const [file] = await files.pickFiles('documents');
    if (!file) return;
    compareDoc(active, { kind: 'file', handle: file.handle, stamp: file.stamp ?? null, name: file.name },
        decodeBytes(file.bytes).text, file.name);
    refresh();
}

// Compare > Compare with Open Document (MaxMark's): another tab, as it is now, compared with again whenever this one
// comes to the front.
function compareWithTab(other) {
    compareDoc(active, { kind: 'tab', other }, other.editor.value, other.name);
    refresh();
}

// What a tab is compared with, again as it is now: another tab's text, or a file written since (one that cannot be read
// said so in the status bar, the marks as they were).
async function recompare(doc) {
    const compared = doc.compared;
    if (compared?.kind === 'tab' && docs.includes(compared.other)) {
        doc.editor.compareWith(compared.other.editor.value, compared.other.name);
    } else if (compared?.kind === 'file' && compared.handle) {
        const now = await files.stampOf(compared.handle);
        if (now?.gone || now === null) {
            doc.editor.compareWith(compared.text, `${compared.name} (it cannot be read)`);
        } else if (!files.sameStamp(now, compared.stamp)) {
            compared.stamp = now;
            compared.text = decodeBytes(await files.readHandle(compared.handle)).text;
            doc.editor.compareWith(compared.text, compared.name);
        }
    }
    if (doc === active) refresh();
}

// What the status bar says of a comparison (MaxMark's): what it is with, and how much differs.
function compareSaid(comparison) {
    if (!comparison) return '';
    const { label, changed, added, removed, endings } = comparison;
    const counts = [[changed, 'changed'], [added, 'added'], [removed, 'removed']].filter(([n]) => n)
        .map(([n, word]) => `${n} ${word}`);
    return `Compared with ${label}: ` + (counts.length ? counts.join(', ')
        : endings ? 'the same but for line endings or blank lines' : 'the same');
}

// ---- Find in Files (MaxMark's Search > Find in Files, its Find Results pane) ----------------------------------------

// Search > Find in Files... (Ctrl+Shift+F): a term looked for in every open tab at once, as it is now, unsaved changes
// and all (a page has no folder of files: MaxMark's choice of the documents open in tabs), its Markdown line by line, as
// the raw view shows it, with Match case, Whole word and Regular expression as the find bar has them (and keeps them).
// The matches are listed in the Find Results pane, which the search shows: each document with how many it has, and
// under it each match, its line with the match in bold; a click brings its tab to the front with the match selected.
// The bin clears the results; the X closes the pane, and View > Find Results brings it back, the results with it.
let findResults = null; // ({ term, found: [{ doc, name, matches }] }, or null: none)
const SWITCHES = { matchCase: 'find-case', wholeWord: 'find-word', regex: 'find-regex' };

async function findInFiles() {
    const { anchor, caret } = ed().selection, value = ed().value.replace(/\r\n?/g, '\n');
    const selected = ed().rawMode ? '' : value.slice(Math.min(anchor, caret), Math.max(anchor, caret));
    const term = el('input');
    term.type = 'text';
    term.spellcheck = false;
    term.value = selected && !selected.includes('\n') && selected.length <= 200 ? selected : findText.value;
    const box = (label, setting) => {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = settings[setting];
        const wrap = el('label', 'dialog-check');
        wrap.append(input, document.createTextNode(' ' + label));
        return { wrap, input, setting };
    };
    const boxes = [box('Match case', 'matchCase'), box('Whole word', 'wholeWord'), box('Regular expression', 'regex')];
    const field = el('label', 'dialog-field');
    field.append(el('span', null, 'Find in the open tabs'), term);
    const content = el('div');
    content.append(field, ...boxes.map((each) => each.wrap));
    const answer = await showDialog({ title: 'Find in Files', content, focus: term,
        buttons: [{ label: 'Find', value: 'find' }, { label: 'Cancel', value: '' }] });
    if (answer !== 'find' || !term.value) return;
    keep(Object.fromEntries(boxes.map((each) => [each.setting, each.input.checked])));
    for (const [setting, id] of Object.entries(SWITCHES)) $(id).setAttribute('aria-pressed', String(settings[setting]));
    const options = { matchCase: settings.matchCase, wholeWord: settings.wholeWord, regex: settings.regex };
    let found;
    try {
        found = findInDocuments(docs.map((doc) => ({ name: doc.name, text: doc.editor.value })), term.value, options);
    } catch (error) {
        await tell('Find in Files', `"${term.value}" is not a regular expression: ${error?.message ?? error}`);
        return;
    }
    findResults = { term: term.value, found: found.map((each) => ({ ...each, doc: docs[each.index] })) };
    setView({ results: true });
    showResults();
}

// The Find Results pane: the documents, each with its count, and under each its matches, the match in bold.
function showResults() {
    const list = $('results-list');
    list.replaceChildren();
    if (!findResults) return list.append(el('div', 'pane-note', 'Search > Find in Files looks in every open tab.'));
    const count = findResults.found.reduce((sum, each) => sum + each.matches.length, 0);
    if (!count) return list.append(el('div', 'pane-note', `"${findResults.term}" is in no open tab.`));
    for (const { doc, name, matches } of findResults.found) {
        list.append(el('div', 'pane-title', `${name} (${matches.length})`));
        for (const match of matches) {
            const lead = match.text.length - match.text.trimStart().length;
            const from = Math.max(lead, match.start - 60);
            const row = el('div', 'pane-row result-row');
            row.append(document.createTextNode((from > lead ? '\u2026' : '') + match.text.slice(from, match.start)),
                el('b', null, match.text.slice(match.start, match.end)),
                document.createTextNode(match.text.slice(match.end, match.end + 120)));
            row.title = `${name}, line ${match.line + 1}`;
            row.addEventListener('mousedown', (event) => event.preventDefault());
            row.addEventListener('click', () => {
                if (!docs.includes(doc)) return; // (its tab closed since)
                activate(doc);
                doc.editor.select(match.offset + match.start, match.offset + match.end);
                doc.editor.focus();
            });
            list.append(row);
        }
    }
    return undefined;
}

$('results-clear').addEventListener('mousedown', (event) => event.preventDefault());
$('results-clear').addEventListener('click', () => {
    findResults = null;
    showResults();
});
showResults();

// A task in the Tasks pane (MaxMark's View > Tasks): its box, which checks it or not and goes nowhere, and its text,
// which a click goes to; its right-click menu, Hide Until.
// MaxMark's View > Footnotes (its 8427343; the pane under its documents, here among the panes at the side): the notes
// a reference cites, in the order of their numbers, each its number and its text; a click goes to its first
// reference, a double click to the note itself (MaxMark's Go to Note).
function footnoteRows(editor) {
    const doc = editor.controller.state.doc;
    const firsts = new Map();
    const walk = (nodes) => {
        for (const node of nodes ?? []) {
            if (node.type === 'footnote_ref' && !firsts.has(node.label)) firsts.set(node.label, node.start);
            else if (node.children) walk(node.children);
        }
    };
    for (const leaf of doc.leaves) {
        walk(leaf.inlines);
        for (const row of leaf.rows ?? []) for (const cell of row.cells ?? []) walk(cell.inlines);
    }
    const notes = [...(doc.footnotes ?? new Map())].filter(([, note]) => note.number).sort(([, a], [, b]) => a.number - b.number);
    return notes.map(([label, note]) => {
        const leaves = [];
        const collect = (block) => (block.children.length ? block.children.forEach(collect) : leaves.push(block));
        note.children.forEach(collect);
        const text = leaves.map((leaf) => doc.source.slice(doc.lines[leaf.firstLine].start, doc.lines[leaf.lastLine].end)
            .replace(/^\[\^[^\]]+\]:[ \t]*/, '').trim()).join(' ');
        const row = el('div', 'pane-row');
        row.append(el('span', 'pane-detail', String(note.number) + '  '), el('span', null, text || '(empty)'));
        row.title = 'Click: its first reference. Double click: the note.';
        row.addEventListener('mousedown', (event) => event.preventDefault());
        row.addEventListener('click', () => {
            if (firsts.has(label)) editor.select(firsts.get(label));
            editor.focus();
        });
        row.addEventListener('dblclick', () => {
            const at = editor.controller.noteOffset(label);
            if (at !== null) editor.select(at);
            editor.focus();
        });
        return row;
    });
}

function taskRow(task) {
    const editor = ed(), view = editor.view;
    const row = el('div', 'pane-row task-row' + (task.box.done ? ' done' : ''));
    row.title = task.text;
    const box = el('input');
    box.type = 'checkbox';
    box.checked = task.box.done;
    box.tabIndex = -1;
    box.title = task.box.done ? 'Done: click to mark it not done' : 'Click to mark it done';
    box.disabled = editor.readOnly;
    box.addEventListener('mousedown', (event) => event.preventDefault());
    box.addEventListener('click', (event) => {
        event.stopPropagation(); // (the box checks the task, and does not go to it)
        event.preventDefault();
        act(() => toggleTask(task));
    });
    row.append(box, el('span', null, task.text));
    row.addEventListener('mousedown', (event) => event.preventDefault());
    row.addEventListener('click', () => {
        const at = pos(task.paragraph, task.box.index + 3);
        view.setCaret(at);
        view.scrollToMiddle(at);
        editor.focus();
    });
    row.addEventListener('contextmenu', (event) => {
        event.preventDefault();
        menus.openAt(event.clientX, event.clientY, [
            item('Hide _Until...', () => hideUntil(task), { enabled: canEdit }),
        ]);
    });
    return row;
}

// Where a task's box is in the source: its offset, and the source; null where it is not "[ ]" or "[x]" there.
function taskBoxAt(task) {
    const editor = ed();
    const offset = editor.offsetAt(pos(task.paragraph, task.box.index));
    const source = editor.controller.state.source;
    return /^\[[ xX]\]$/.test(source.slice(offset, offset + 3)) ? { offset, source } : null;
}

// A task checked, or not, as a click on its box in the text does: one step of Undo, the selection where it was.
function toggleTask(task) {
    const editor = ed(), found = editor.readOnly ? null : taskBoxAt(task);
    if (!found) return;
    const { offset, source } = found;
    const { anchor, caret } = editor.selection;
    editor.controller.replace(offset, offset + 3, source[offset + 1] === ' ' ? '[x]' : '[ ]', caret);
    editor.select(anchor, caret);
}

// Hide Until (MaxMark's, its user's answer (a)): the day a task is hidden until, written at the end of its line as
// Obsidian's Tasks plugin writes a start day, "🛫 2026-12-10", in place of one there; nothing takes it off.
async function hideUntil(task) {
    const answer = await ask('Hide the task until (2026-12-10, tomorrow, friday, in 3 days; empty to show it):',
        task.start ?? '', 'Hide Until');
    if (answer === null) return;
    const day = parseDay(answer);
    if (day === null) {
        await tell('Hide Until', `"${answer.trim()}" is no day: the task is as it was.`);
        return;
    }
    const editor = ed(), found = taskBoxAt(task);
    if (!found) return;
    const { offset, source } = found;
    const lineStart = source.lastIndexOf('\n', offset - 1) + 1;
    const lineEnd = source.indexOf('\n', offset) < 0 ? source.length : source.indexOf('\n', offset);
    const line = source.slice(lineStart, lineEnd), written = withTaskStart(line, day);
    if (written === line) return;
    const { anchor, caret } = editor.selection;
    const moved = (at) => (at <= lineStart ? at : at >= lineEnd ? at + written.length - line.length
        : Math.min(at, lineStart + written.length));
    editor.controller.replace(lineStart, lineEnd, written, moved(caret));
    editor.select(moved(anchor), moved(caret));
}

function rebuildPanes() {
    const editor = ed(), view = editor.view, raw = editor.rawMode;
    const lists = { outline: $('outline-list'), links: $('links-list'), images: $('images-list'),
        tasks: $('tasks-list'), footnotes: $('footnotes-list'), backlinks: $('backlinks-list'),
        bookmarks: $('bookmarks-list') };
    for (const list of Object.values(lists)) list.replaceChildren();
    headings = [];
    if (raw) {
        for (const name of Object.keys(lists)) {
            if (settings[name]) lists[name].append(el('div', 'pane-note', 'Shown in the formatted view.'));
        }
        return;
    }
    const links = [], images = [], tasks = [];
    const wantRuns = settings.links || settings.images || settings.tasks;
    const today = dayOf(new Date());
    for (let p = 0; p < view.paragraphCount; p++) {
        const level = settings.outline ? view.getOutlineLevel(p) : 0;
        if (!level && !wantRuns) continue;
        const paragraph = view.getParagraph(p);
        if (level) headings.push({ paragraph: p, level, text: shownOf(paragraph).text.trim() || '(no text)' });
        if (!wantRuns) continue;
        let index = 0, box = null;
        for (const run of paragraph.runs) {
            const length = run.text.length;
            if (!box && /(^|\+)task(-done)?(\+|$)/.test(run.styleId ?? '')) {
                box = { index, done: /(^|\+)task-done(\+|$)/.test(run.styleId) };
            }
            if (run.image && settings.images) images.push({ paragraph: p, index, length, image: run.image });
            // (an Obsidian link is one, its parts and the " > " between them, though its "#" is syntax between them)
            const last = links[links.length - 1];
            const same = (link) => last && last.paragraph === p && last.link === link;
            if (settings.links && run.before?.link && same(run.before.link)) last.text += run.before.text;
            if (run.link && !isSyntax(run) && settings.links) {
                if (last && last.paragraph === p && (last.end === index || same(run.link)) &&
                    last.link.target === run.link.target) {
                    last.end = index + length;
                    last.text += run.text;
                } else {
                    links.push({ paragraph: p, start: index, end: index + length, text: run.text, link: run.link });
                }
            }
            index += length;
        }
        // (a task item: listed by its text, unless its start day is still to come -- hidden until then)
        if (box && settings.tasks) {
            const text = shownOf(paragraph).text.replace(/^\s*\[[ xX]\]\s*/, '').trim();
            const start = taskStartOf(text);
            if (!start || start <= today) tasks.push({ paragraph: p, box, text: text || '(no text)', start });
        }
    }
    const select = (from, to) => () => {
        view.select(from, to);
        view.scrollToMiddle(to);
        editor.focus();
    };
    // (the headings picked that are headings still)
    outline.picked = new Set([...outline.picked].filter((p) => headings.some((heading) => heading.paragraph === p)));
    // (the tree, MaxMark's: each heading's headings right under it, and whether one above it is closed)
    const above = [];
    for (const heading of headings) {
        while (above.length && above[above.length - 1].level >= heading.level) above.pop();
        heading.parent = above[above.length - 1] ?? null;
        heading.children = 0;
        if (heading.parent) heading.parent.children++;
        heading.hidden = above.some((each) => outline.closed.has(outlineKey(each)));
        above.push(heading);
    }
    for (const heading of headings) {
        // (beside it, the number of its paragraph while the paragraph numbers are shown, and how many headings are under it)
        const said = [settings.numbers ? String(view.getParagraphNumber(heading.paragraph)) : '',
            heading.children ? `(${heading.children})` : ''].filter(Boolean).join(' ');
        const row = paneRow(heading.text, said || null, heading.text, (event) => pickHeading(heading, event));
        row.style.paddingLeft = `${24 + (heading.level - 1) * 14}px`;
        row.hidden = heading.hidden;
        const closed = outline.closed.has(outlineKey(heading));
        const twisty = el('span', 'outline-twisty', heading.children ? (closed ? '▸' : '▾') : '');
        twisty.addEventListener('click', (event) => {
            event.stopPropagation();
            setClosed([heading], !outline.closed.has(outlineKey(heading)));
        });
        row.prepend(twisty);
        row.addEventListener('pointerdown', (event) => beginOutlineDrag(heading, event));
        row.classList.toggle('picked', outline.picked.has(heading.paragraph));
        // (its right-click menu, MaxMark's Outline's: the commands on the headings picked, this one if it is not)
        row.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            if (!outline.picked.has(heading.paragraph)) pickOnly(heading.paragraph);
            menus.openAt(event.clientX, event.clientY, outlineMenu(heading));
        });
        heading.row = row;
        lists.outline.append(row);
    }
    for (const link of links) {
        lists.links.append(paneRow(link.text || link.link.target, link.link.target, link.link.target,
            select(pos(link.paragraph, link.start), pos(link.paragraph, link.end))));
    }
    for (const picture of images) {
        const name = picture.image.alt || picture.image.src;
        lists.images.append(paneRow(name, picture.image.alt ? picture.image.src : null, picture.image.src,
            select(pos(picture.paragraph, picture.index), pos(picture.paragraph, picture.index + picture.length))));
    }
    // (the tasks not done first, then those done, each in the document's order)
    for (const task of [...tasks.filter((task) => !task.box.done), ...tasks.filter((task) => task.box.done)]) {
        lists.tasks.append(taskRow(task));
    }
    if (settings.footnotes) for (const row of footnoteRows(editor)) lists.footnotes.append(row);
    if (settings.backlinks) lists.backlinks.append(...backlinkRows());
    if (settings.bookmarks) lists.bookmarks.append(...bookmarkRows());
    const none = { outline: 'No headings.', links: 'No links.', images: 'No pictures.', tasks: 'No tasks.',
        footnotes: 'No footnotes.', backlinks: 'No other tab links to this one.',
        bookmarks: 'There are no bookmarks in this document.' };
    for (const name of Object.keys(lists)) {
        if (settings[name] && !lists[name].firstChild) lists[name].append(el('div', 'pane-note', none[name]));
    }
    markCurrentHeading();
}

// The Backlinks pane (MaxMark's View > Backlinks, as Obsidian's): the other open tabs that link to the one in front,
// under Linked mentions, and those that name it without a link, under Unlinked mentions, each by its tab's name with the
// line it is on (`backlinksOf`); a click goes to it there; Link makes an unlinked mention a link to this document, in
// that tab, one step of Undo there, this tab staying in front. A page reads no folder: the open tabs are the documents.
function backlinkRows() {
    const others = docs.filter((doc) => doc !== active)
        .map((doc) => ({ id: doc, name: doc.name, source: doc.editor.controller.state.source }));
    const { linked, unlinked } = backlinksOf(active.name, others);
    const rows = [];
    const rowOf = (mention, link) => {
        const row = paneRow(mention.id.name, mention.line, mention.line, () => {
            const from = here();
            activate(mention.id);
            mention.id.editor.select(mention.start, mention.end);
            jumps.visit(from);
            refresh();
        });
        if (link) {
            const button = el('button', 'pane-link', 'Link');
            button.type = 'button';
            button.title = `Makes "${mention.text}" a link to ${active.name} there`;
            button.addEventListener('mousedown', (event) => event.preventDefault());
            button.addEventListener('click', (event) => {
                event.stopPropagation();
                const address = linkToFile(active.name).replace(/^\[.*\]/, '');
                const text = mention.text.replace(/([[\]\\])/g, '\\$1');
                mention.id.editor.controller.replace(mention.start, mention.end, `[${text}]${address}`);
                rebuildPanes();
                refresh();
            });
            row.prepend(button);
        }
        return row;
    };
    if (linked.length) {
        rows.push(el('div', 'pane-title', 'Linked mentions'), ...linked.map((mention) => rowOf(mention, false)));
    }
    if (unlinked.length) {
        rows.push(el('div', 'pane-title', 'Unlinked mentions'), ...unlinked.map((mention) => rowOf(mention, canEdit())));
    }
    return rows;
}

// ---- Pictures pasted or dropped (MaxMark's pictures' folder) -----------------------------------------------------

// A picture pasted or dropped on a document is kept as MaxMark keeps it (the user's answer (a) of 2026-12-16 to the
// second question of "Pictures Pasted or Dropped"): a file in the document's pictures' folder, beside it and named
// after it (`notes.md` has `notes.images`), `pasted.png` (or `pasted-2.png`...) for a picture of the clipboard, and a
// file by its own name (`shot-2.png` where `shot.png` is there); the document points at it, `notes.images/pasted.png`,
// and shows it from its bytes while it is open (a page cannot load a file by its address). A page may write only in a
// folder the user picks, so the first time WebMark asks for the document's folder, and remembers it: the browser's
// storage keeps the folders picked (`'folders'` of the places), and a document in one of them, or in a folder under
// one, needs no asking again. Only where the browser lets a page write files (Chrome and Edge), and for a document with
// a file: one never saved is asked to be saved first, as MaxMark asks; elsewhere a picture is refused, and said so.
const PICTURE_FOLDERS = 20; // (the folders picked kept, the last first)
let pictureFolders = null; // (as the storage keeps them: read the first time they are needed)

async function keptFolders() {
    if (!pictureFolders) {
        const list = await (await placesOpened)?.read('folders', []) ?? [];
        pictureFolders = Array.isArray(list) ? list.filter((folder) => folder?.kind === 'directory') : [];
    }
    return pictureFolders;
}

/** The folder a document's file is in, as the page may write it: one picked before, or one the user picks now. */
async function folderOf(doc) {
    if (doc.folder && await files.folderHolding(doc.folder, doc.handle) && await files.mayWriteFolder(doc.folder)) {
        picturesShown(doc); // (those it waited for, now that WebMark may read the folder)
        return doc.folder;
    }
    for (const folder of await keptFolders()) {
        const holding = await files.folderHolding(folder, doc.handle);
        if (holding && await files.mayWriteFolder(folder)) {
            doc.folder = holding;
            picturesShown(doc);
            return holding;
        }
    }
    const stem = doc.handle.name.replace(/\.[^.]*$/, '');
    const answer = await choose('Pictures', `A picture goes into ${stem}.images, a folder beside ${doc.name}. A page ` +
        `may write only in a folder you pick: pick the folder ${doc.name} is in (or one round it), which ${APP_NAME} ` +
        'remembers.', [{ label: 'Pick Folder...', value: 'pick' }, { label: 'Cancel', value: '' }]);
    if (answer !== 'pick') return null;
    return pickDocumentFolder(doc, 'readwrite');
}

// The folder of a document picked (or one round it), to write in or (`mode` 'read') read: the one that holds the
// document, the folder picked remembered, the pictures the document waits for shown; null, said, where it holds none.
async function pickDocumentFolder(doc, mode) {
    const folder = await files.pickFolder(doc.handle, mode);
    if (!folder) return null;
    const holding = await files.folderHolding(folder, doc.handle);
    if (!holding) {
        await tell('Pictures', `${doc.name} is not in ${folder.name}, nor in a folder under it. Pick the folder it is in.`);
        return null;
    }
    const kept = [];
    for (const other of await keptFolders()) if (!(await files.sameFile(other, folder))) kept.push(other);
    pictureFolders = [folder, ...kept].slice(0, PICTURE_FOLDERS);
    (await placesOpened)?.write('folders', pictureFolders);
    doc.folder = holding;
    picturesShown(doc);
    return holding;
}

// A document's own pictures (MaxMark shows them from the disk): the editor's `loadPicture` asks for each address it
// draws, and one relative to the document (`notes.images/shot.png`, `%20` a space; not one that goes above its folder)
// is read from the document's folder, where WebMark has it and the browser lets the page read it without asking (a
// folder picked for pictures this visit, or one the user lets the site use on every visit), and shown from its bytes.
// Where WebMark may not read it yet, the document waits (`picturesWait`), and a bar at the top of the page offers to
// show them: a click asks the browser for a folder kept from before, or for the document's folder to be picked.
async function ownPicture(doc, address) {
    if (!doc?.handle || !files.writesFolders || /^(?:[a-z][a-z0-9+.-]*:|[/\\#?])/i.test(address)) return null;
    let path;
    try {
        path = decodeURI(address.replace(/[?#].*$/, '')).split(/[/\\]/).filter((part) => part && part !== '.');
    } catch {
        return null;
    }
    if (!path.length || path.includes('..')) return null;
    const folder = await readableFolderOf(doc, false);
    if (!folder) {
        doc.picturesWait = true;
        if (doc === active) showPicturesBar();
        return null;
    }
    const file = await files.fileIn(folder, path);
    return file ? URL.createObjectURL(file) : null;
}

/** The folder that holds a document, among those known, that the page may read (asking the browser first, with `ask`). */
async function readableFolderOf(doc, ask) {
    for (const folder of [...(doc.folder ? [doc.folder] : []), ...await keptFolders()]) {
        const holding = await files.folderHolding(folder, doc.handle);
        if (holding && await files.mayUseFolder(folder, 'read', ask)) return (doc.folder = holding);
    }
    return null;
}

/** A document's pictures read from its folder, now that WebMark may: those it waited for asked for again. */
function picturesShown(doc) {
    if (!doc.picturesWait) return;
    doc.picturesWait = false;
    doc.editor.refreshPictures();
    if (doc === active) showPicturesBar();
}

/** The bar that offers to show the pictures of the document in front: shown while it waits for its folder. */
function showPicturesBar() {
    const doc = active, waiting = !!doc?.picturesWait && !doc.picturesLeft;
    $('picturesbar').hidden = !waiting;
    if (waiting) $('pictures-text').textContent = `The pictures of ${doc.name} are in its folder, which ${APP_NAME} ` +
        'may not read yet.';
}

$('pictures-show').addEventListener('click', async () => {
    const doc = active;
    if (!doc?.picturesWait) return;
    if (await readableFolderOf(doc, true)) picturesShown(doc);
    else await pickDocumentFolder(doc, 'read');
});
$('pictures-close').addEventListener('click', () => {
    if (active) active.picturesLeft = true; // (not offered again for it)
    showPicturesBar();
});

const PICTURE_EXTENSIONS = { 'image/jpeg': '.jpg', 'image/svg+xml': '.svg', 'image/x-icon': '.ico' };

/**
 * A picture pasted or dropped on a document (the editor's `savePicture`): written into its pictures' folder, and its
 * address, its text and the URL it is shown from given back; null, said where it is not for the user's own choice,
 * where it cannot be kept.
 */
async function keepPicture(doc, picture) {
    if (!doc) return null;
    if (!files.writesFolders) {
        await tell('Pictures', `A picture is kept in a folder beside its document, as MaxMark and MarkPad keep it, and ` +
            'this browser does not let a page write there: pictures can be pasted or dropped in Chrome and Edge.');
        return null;
    }
    if (!doc.handle) {
        // (MaxMark's PictureFolderOrSave: a document never saved has no folder for its pictures)
        if (await choose(APP_NAME, 'This document has no file yet, and its pictures are saved beside it.\n\nSave it now?',
            [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]) !== 'yes' || !(await saveAs(doc)) || !doc.handle) {
            return null;
        }
    }
    const folder = await folderOf(doc);
    if (!folder) return null;
    const stem = doc.handle.name.replace(/\.[^.]*$/, '');
    // (a picture of the clipboard, which the browser names "image.png": pasted.png, as MaxMark's; a file by its name)
    const own = !(picture.kind === 'paste' && /^image\.\w+$/i.test(picture.name ?? ''));
    const dot = own ? picture.name.lastIndexOf('.') : -1;
    const name = own ? (dot > 0 ? picture.name.slice(0, dot) : picture.name) : 'pasted';
    const extension = own && dot > 0 ? picture.name.slice(dot)
        : PICTURE_EXTENSIONS[picture.type] ?? '.' + (picture.type.split('/')[1] ?? 'png').replace(/\W.*/, '');
    try {
        const pictures = await folder.getDirectoryHandle(stem + '.images', { create: true });
        const file = await files.newFileIn(pictures, name, extension);
        await files.write(file, picture.bytes);
        return {
            address: `${stem}.images/${file.name}`,
            // (what a reader sees: the name of the picture dropped, of the copy for one of the clipboard -- MaxMark's)
            text: own ? name : file.name.replace(/\.[^.]*$/, ''),
            url: URL.createObjectURL(new Blob([picture.bytes], { type: picture.type })),
        };
    } catch (error) {
        await tell('Pictures', `The picture could not be saved in ${stem}.images.\n\n${error?.message ?? error}`);
        return null;
    }
}

// The MIME types of the pictures Insert > Image From File... picks, by their extensions (what MaxMark's Insert takes).
const PICTURE_TYPES = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.bmp': 'image/bmp',
    '.tif': 'image/tiff', '.tiff': 'image/tiff', '.webp': 'image/webp', '.svg': 'image/svg+xml',
};

/**
 * Insert > Image From File... (MaxMark's): a picture picked, kept as a picture dropped is (`keepPicture`, through the
 * editor's `insertPictures`): copied into the document's pictures' folder, by its own name, and put in at the caret.
 */
async function insertImageFromFile() {
    const [file] = await files.pickFiles('picture');
    if (!file) return;
    const extension = /\.[^.]+$/.exec(file.name)?.[0].toLowerCase() ?? '';
    await ed().insertPictures([new File([file.bytes], file.name, { type: PICTURE_TYPES[extension] ?? 'image/png' })]);
}

// ---- Code languages of one's own (MaxMark's Styles > Code Languages) ---------------------------------------------

// MaxMark's languages folder, as a page can have one (the user's answer (a) of 2026-12-16 to "Languages of the User's
// Own"): Styles > Code Languages > Add Language File... takes languages' JSON files, as MaxMark's are written, which
// WebMark keeps in the browser's storage (`localStorage`, `webmark-languages`: each file's name and text, in the order
// of their names, as MaxMark reads its folder) and lists, each with Remove; a file of the name of one kept already
// takes its place, once the user says so, and one that is no language is said so, with why, and left out. Every tab's
// editor is given their texts (`codeLanguages`), one of a built-in language's name taking its place. Save Built-In
// Language gives one of the built-in languages as its file, to start one of one's own from.
const LANGUAGES_KEY = 'webmark-languages';
let ownLanguages = []; // ([{ fileName, json, name }]: the files kept, each with its language's name)
let languageTexts = []; // (their texts, as the editors are given them)

/** The languages kept taken up: `list` of `{ fileName, json }`, those that are languages, in their files' order. */
function takeLanguages(list) {
    const named = [];
    for (const file of list) {
        try {
            named.push({ fileName: file.fileName, json: file.json, name: parseCodeLanguage(file.json).name });
        } catch {
            // (no language: never kept, so none is here unless the storage was changed by another hand)
        }
    }
    ownLanguages = named.sort((a, b) => (a.fileName.toLowerCase() < b.fileName.toLowerCase() ? -1 : 1));
    languageTexts = ownLanguages.map((file) => file.json);
}

try {
    const kept = JSON.parse(localStorage.getItem(LANGUAGES_KEY) ?? '[]');
    if (Array.isArray(kept)) takeLanguages(kept.filter((file) => typeof file?.fileName === 'string' &&
        typeof file?.json === 'string'));
} catch {
    // (none kept, or a page allowed no storage: the built-in languages alone)
}

/** Keeps `list` as the languages of one's own, and gives them to every tab; false (and said) where it cannot be kept. */
async function keepLanguages(list) {
    try {
        localStorage.setItem(LANGUAGES_KEY, JSON.stringify(list.map(({ fileName, json }) => ({ fileName, json }))));
    } catch (error) {
        await tell('Code Languages', `The browser did not let ${APP_NAME} keep the languages: ${error?.message ?? error}`);
        return false;
    }
    takeLanguages(list);
    for (const doc of docs) doc.editor.codeLanguages = languageTexts;
    refresh();
    return true;
}

/** Styles > Code Languages > Add Language File...: languages' files picked, each kept where it is a language. */
async function addLanguageFile() {
    const picked = await files.pickFiles('language');
    if (!picked.length) return;
    let list = [...ownLanguages];
    const problems = [];
    for (const file of picked) {
        const json = decodeBytes(file.bytes).text;
        try {
            parseCodeLanguage(json);
        } catch (error) {
            problems.push(`${file.name}: ${error.message}`);
            continue;
        }
        const same = list.find((own) => own.fileName.toLowerCase() === file.name.toLowerCase());
        if (same && same.json !== json && await choose('Code Languages',
            `You have a language file named ${file.name} already (${same.name}). Replace it with this one?`,
            [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]) !== 'yes') continue;
        list = [...list.filter((own) => own !== same), { fileName: file.name, json }];
    }
    await keepLanguages(list);
    if (problems.length) {
        await tell('Code Languages', (problems.length === 1 ? 'This file is no language, and is left out:'
            : 'These files are no languages, and are left out:') + '\n\n' + problems.join('\n'));
    }
}

/** A language of one's own let go (its file, wherever it came from, as it is). */
function removeLanguage(file) {
    return keepLanguages(ownLanguages.filter((own) => own !== file));
}

/**
 * Styles > Code Languages > Save Built-In Language > (a language): the built-in language's file as MaxMark has it
 * (`csharp.json`), saved where the user says, or downloaded where the browser saves no file in place.
 */
async function saveBuiltInLanguage(file) {
    const bytes = new TextEncoder().encode(file.json);
    if (!files.savesInPlace) {
        files.download(file.fileName, bytes, 'application/json');
        return;
    }
    const handle = await files.pickSave(file.fileName, null, 'language');
    if (!handle) return;
    try {
        await files.write(handle, bytes);
    } catch (error) {
        await tell('Code Languages', `${file.fileName} could not be written: ${error?.message ?? error}`);
    }
}

/** Styles > Code Languages' items: Add, the built-in ones to save, and those of one's own, each with Remove. */
function languageItems() {
    return [
        item('_Add Language File...', addLanguageFile),
        { label: '_Save Built-In Language', items: () => builtInLanguageFiles()
            .map((file) => item(file.language.name, () => saveBuiltInLanguage(file), { plain: true })) },
        '-',
        ...(ownLanguages.length ? ownLanguages.map((file) => ({
            label: `${file.name} (${file.fileName})`, plain: true,
            items: [item('_Remove', () => removeLanguage(file))],
        })) : [item('(none of your own)', () => {}, { enabled: () => false })]),
    ];
}

// ---- Bookmarks (MaxMark's View > Bookmarks and Insert > Bookmark...) ---------------------------------------------

// The Bookmarks pane (MaxMark's BookmarkService): the document's bookmarks (the editor's `bookmarks`), each by its
// name and the start of the text it is at; a click goes to one, and chooses it. Its caption makes one at the caret,
// deletes the one chosen and clears them all; a right click on one renames or deletes it. Markdown keeps no bookmarks:
// they last while the tab is open, and through Reload from Disk, found again by their lines (MaxMark keeps them beside
// the file, in a stream of its own, which a page has no way to). The raw Markdown view lists none.
let bookmarkChosen = null; // (the name of the one chosen in the pane)

const canBookmark = () => !ed().rawMode && !ed().readOnly;
const sameName = (name, other) => name.toUpperCase() === other.toUpperCase();

// The text a paragraph of the view shows from `from` to `to` (its end), its syntax left out, as one line.
function shownPart(paragraph, from, to = Infinity) {
    let text = '', index = 0;
    for (const run of paragraph.runs) {
        const end = index + run.text.length;
        if (!isSyntax(run) && end > from && index < to) {
            text += run.text.slice(Math.max(0, from - index), Math.min(run.text.length, to - index));
        }
        index = end;
    }
    return text.replace(/[\u2028\ufffc]/g, ' ').trim();
}

function bookmarkRows() {
    const editor = ed(), view = editor.view, length = editor.controller.state.source.length;
    if (!editor.bookmarks.items.some((item) => sameName(item.name, bookmarkChosen ?? ''))) bookmarkChosen = null;
    return editor.bookmarks.items.map((bookmark) => {
        const at = editor.positionAt(Math.min(bookmark.offset, length));
        const row = paneRow(bookmark.name, shownPart(view.getParagraph(at.paragraph), at.index).slice(0, 60) || null,
            bookmark.name, () => {
                bookmarkChosen = bookmark.name;
                view.select(at, at);
                view.scrollToMiddle(at);
                editor.focus();
                rebuildPanes();
            });
        row.classList.toggle('picked', bookmarkChosen === bookmark.name);
        row.addEventListener('contextmenu', (event) => {
            event.preventDefault();
            bookmarkChosen = bookmark.name;
            rebuildPanes();
            menus.openAt(event.clientX, event.clientY, [
                item('_Rename...', () => renameBookmark(bookmark.name), { enabled: canEdit }),
                item('_Delete', () => ed().bookmarks.remove(bookmark.name), { enabled: canEdit }),
            ]);
        });
        return row;
    });
}

/**
 * New Bookmark (Insert > Bookmark..., Ctrl+Shift+F5; the pane's +; MaxMark's): a bookmark at the caret, or the start
 * of the selection, by the name asked for, one made from the text there offered; by the name of one there is already,
 * that one moved there, if the user says so. False if not made.
 */
async function newBookmark() {
    const editor = ed(), view = editor.view;
    if (!canBookmark() || !view.caret) return false;
    const selection = view.selection, start = selection?.start ?? view.caret;
    const there = selection && selection.start.paragraph === selection.end.paragraph
        ? shownPart(view.getParagraph(start.paragraph), start.index, selection.end.index)
        : shownPart(view.getParagraph(start.paragraph), start.index);
    const offered = uniqueBookmark(headingSlug(/[\p{L}\p{N}]/u.test(there) ? there : 'bookmark'));
    const offset = editor.offsetAt(start);
    const name = await askBookmarkName('New Bookmark', offered, null, true);
    if (name === null) return false;
    bookmarkChosen = name;
    return editor.bookmarks.has(name) ? editor.bookmarks.move(name, offset) : editor.bookmarks.add(name, offset);
}

/** Renames the bookmark of that name by the name asked for; false if not. */
async function renameBookmark(name) {
    const bookmarks = ed().bookmarks, bookmark = bookmarks.items.find((item) => sameName(item.name, name));
    const newName = bookmark ? await askBookmarkName('Rename Bookmark', bookmark.name, bookmark.name) : null;
    if (newName === null || newName === bookmark.name) return false;
    bookmarkChosen = newName;
    return bookmarks.rename(bookmark.name, newName);
}

/** Clear All Bookmarks: every bookmark of the document taken away, after asking, as no Undo brings them back. */
async function clearBookmarks() {
    const count = ed().bookmarks.items.length;
    if (!count) return false;
    const them = count === 1 ? 'the bookmark' : `all ${count} bookmarks`;
    const answer = await choose('Clear All Bookmarks', `Clear ${them} of this document? Undo does not bring them back.`,
        [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]);
    return answer === 'yes' && ed().bookmarks.clear() > 0;
}

// The name the user gives a bookmark, asked with `offered` in the box; null if they cancelled, or it cannot be one (a
// message says why): one word -- no spaces, no "#" -- that no other bookmark has, whatever its case. With `offerMove`,
// one that another bookmark has is that bookmark's own name if the user says to move it (null if not).
async function askBookmarkName(title, offered, renaming, offerMove = false) {
    const typed = await ask('Name:', offered, title);
    if (typed === null) return null;
    const name = typed.trim(), bookmarks = ed().bookmarks;
    const taken = bookmarks.has(name) && !sameName(name, renaming ?? '');
    const problem = !name ? 'A bookmark needs a name.'
        : /[\s#]/u.test(name) ? `"${name}" cannot be a bookmark's name: it is one word, with no #.`
        : taken && !offerMove ? `There is a bookmark named ${name} in this document already.`
        : null;
    if (problem) {
        await tell(title, problem);
        return null;
    }
    if (!taken) return name;
    const existing = bookmarks.items.find((item) => sameName(item.name, name)).name;
    const answer = await choose(title, `There is a bookmark named ${existing} in this document already.\n\nMove it here?`,
        [{ label: 'Yes', value: 'yes' }, { label: 'No', value: '' }]);
    return answer === 'yes' ? existing : null;
}

// `name`, or with "-1", "-2"... after it until no bookmark has it.
function uniqueBookmark(name) {
    let unique = name;
    for (let n = 1; ed().bookmarks.has(unique); n++) unique = `${name}-${n}`;
    return unique;
}

for (const id of ['bookmark-new', 'bookmark-delete', 'bookmark-clear']) {
    $(id).addEventListener('mousedown', (event) => event.preventDefault());
}
$('bookmark-new').addEventListener('click', () => act(newBookmark));
$('bookmark-delete').addEventListener('click', () => act(() => bookmarkChosen && ed().bookmarks.remove(bookmarkChosen)));
$('bookmark-clear').addEventListener('click', () => act(clearBookmarks));

// The heading the caret is under, marked in the outline.
function markCurrentHeading() {
    const caret = active?.editor.view.caret;
    let current = null;
    for (const heading of headings) {
        if (caret && heading.paragraph <= caret.paragraph) current = heading;
        heading.row?.classList.remove('current');
    }
    current?.row?.classList.add('current');
    current?.row?.scrollIntoView({ block: 'nearest' });
}

for (const button of document.querySelectorAll('.pane header button[data-pane]')) {
    button.addEventListener('click', () => setView({ [button.dataset.pane]: false }));
}
// (the Outline's caption: Expand All and Collapse All, of the tree, not the document -- MaxMark's)
$('outline-expand').addEventListener('click', () => setClosed(headings, false));
$('outline-collapse').addEventListener('click', () => setClosed(headings, true));

// (the bar between the panes and the documents, dragged, makes the panes wider or narrower)
$('splitter').addEventListener('pointerdown', (event) => {
    const splitter = event.currentTarget, from = event.clientX, width = $('side').getBoundingClientRect().width;
    splitter.setPointerCapture(event.pointerId);
    const move = (moved) => {
        const wanted = Math.max(140, Math.min(window.innerWidth * 0.6, width + moved.clientX - from));
        $('side').style.width = `${Math.round(wanted)}px`;
    };
    const done = () => {
        splitter.removeEventListener('pointermove', move);
        keep({ sideWidth: Math.round($('side').getBoundingClientRect().width) });
    };
    splitter.addEventListener('pointermove', move);
    splitter.addEventListener('pointerup', done, { once: true });
    splitter.addEventListener('pointercancel', done, { once: true });
    event.preventDefault();
});

// ---- The tabs ------------------------------------------------------------------------------------------------------

const addButton = el('div', 'tab add', '+');
addButton.title = 'New';
addButton.addEventListener('mousedown', (event) => event.preventDefault());
addButton.addEventListener('click', () => act(newDoc));
$('tabs').append(addButton);

function addTab(doc) {
    const tab = el('div', 'tab'), label = el('span'), close = el('button', null, '×');
    tab.setAttribute('role', 'tab');
    close.type = 'button';
    close.title = 'Close';
    tab.append(label, close);
    tab.addEventListener('mousedown', (event) => {
        event.preventDefault(); // (the keyboard stays in the text; a middle click scrolls nothing)
        if (event.button === 0 && event.target !== close) activate(doc);
    });
    tab.addEventListener('auxclick', (event) => {
        if (event.button === 1) act(() => closeDoc(doc));
    });
    close.addEventListener('click', () => act(() => closeDoc(doc)));
    doc.tab = tab;
    doc.tabLabel = label;
    $('tabs').insertBefore(tab, addButton);
}

function stepTab(by) {
    activate(docs[(docs.indexOf(active) + by + docs.length) % docs.length]);
}

// ---- The toolbar ---------------------------------------------------------------------------------------------------

// (drawn as the editor's own are: strokes in a 24 by 24 square)
const ICONS = {
    new: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    open: '<path d="M3 8V6a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v1"/><path d="M3 9h18l-2 10H5z"/>',
    // (a diskette: a square, 16 by 16, with its cut corner, its shutter and its label)
    save: '<path d="M4 4h12l4 4v12H4z"/><path d="M8 4v4h7V4"/><path d="M8 20v-6h8v6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    back: '<path d="M20 12H5"/><path d="m11 6-6 6 6 6"/>', // (MaxMark's arrows)
    forward: '<path d="M4 12h15"/><path d="m13 6 6 6-6 6"/>',
    find: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.9-4.9"/>',
    replace: '<circle cx="8" cy="8" r="5"/><path d="m11.5 11.5 3 3"/><path d="M3 19h17"/><path d="m17 16 3 3-3 3"/>',
    strong: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z"/><path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    em: '<path d="M19 4h-9"/><path d="M14 20H5"/><path d="M15 4 9 20"/>',
    underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><path d="M4 21h16"/>',
    strike: '<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><path d="M4 12h16"/>',
    highlight: '<path d="M14 3l7 7-10 10H6v-5z"/><path d="M4 22h16"/>',
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>' +
        '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    bullet: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/>' +
        '<circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    number: '<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/>' +
        '<path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    collapse: '<path d="m6 11 6-6 6 6"/><path d="m6 19 6-6 6 6"/>',
    expand: '<path d="m6 5 6 6 6-6"/><path d="m6 13 6 6 6-6"/>',
    outline: '<path d="m4 6 3 3 3-3"/><path d="M13 7h7"/><path d="m5 14 3 3-3 3"/><path d="M13 17h7"/>',
    dark: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    zoomout: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>',
    zoomin: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/><path d="M11 8v6"/>',
};

// (the paragraph type box: what can be chosen, and what the caret can be on besides)
const TYPES = [
    ['paragraph', 'Paragraph'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'], ['h4', 'Heading 4'],
    ['h5', 'Heading 5'], ['h6', 'Heading 6'], ['bullet', 'Bullet List'], ['number', 'Numbered List'], ['task', 'Task List'],
    ['quote', 'Quote'], ['callout', 'Callout'], ['code', 'Code Block'],
];
const SHOWN_TYPES = [['table', 'Table'], ['rule', 'Horizontal Line'], ['html', 'HTML'], ['front-matter', 'Front Matter'],
    ['markdown', 'Raw Markdown']];

function setType(type) {
    const editor = ed(), current = editor.blockType;
    if (type === current) return;
    if (/^h[1-6]$/.test(type)) editor.setHeadingLevel(+type[1]);
    else if (type === 'paragraph') editor.makeParagraph();
    else editor.setBlockType(type);
}

// (a format the document's flavor has not, `markdown: gfm` or `commonmark`, is off: MaxMark's "Markdown Flavor", part 2)
const hasMarks = (name) => () => canFormat() && ed().hasMarks(name);

// MaxMark's Table menu after Insert Table, in its order ("Table commands, in parts"), on the caret's table: the Table
// menu's (`keys`: with Delete Row's Ctrl+Shift+Backspace) and the right-click menu's Table submenu, for the cell clicked.
const caretTable = () => (canFormat() ? ed().tableInfo : null);
function tableItems(keys) {
    const inTable = () => !!caretTable();
    const align = (label, alignment) => item(label, () => ed().alignTableColumn(alignment),
        { enabled: inTable, checked: () => caretTable()?.alignment === alignment });
    return [
        item('Con_vert Text to Table...', convertTextToTable,
            { enabled: () => hasMarks('table')() && ed().tableConversions.textToTable }),
        item('Convert Table to Te_xt', () => ed().convertTableToText(),
            { enabled: () => canFormat() && ed().tableConversions.tableToText }),
        '-',
        item('Insert Table Row _Above', () => ed().insertTableRow(true), { enabled: () => (caretTable()?.row ?? 0) > 0 }),
        item('Insert Table Row _Below', () => ed().insertTableRow(false), { enabled: inTable }),
        item('Insert Table Column _Left', () => ed().insertTableColumn(false), { enabled: inTable }),
        item('Insert Table Column _Right', () => ed().insertTableColumn(true), { enabled: inTable }),
        '-',
        align('Align Column _Left', 'left'),
        align('Align Column _Center', 'center'),
        align('Align Column _Right', 'right'),
        align('Align Column b_y Style', ''),
        '-',
        item('_Select Table', () => ed().selectTable(), { enabled: inTable }),
        item('Select Table Ro_w', () => ed().selectTableRow(), { enabled: inTable }),
        item('Select Table Col_umn', () => ed().selectTableColumn(), { enabled: inTable }),
        '-',
        // (its key, where it does nothing, goes on to the text, as a disabled command's does in MaxMark: Ctrl+Backspace)
        item('_Delete Row', () => ed().deleteTableRows(), {
            enabled: () => !!caretTable()?.canDeleteRows,
            ...(keys ? { key: 'Ctrl+Shift+Backspace', fallsThrough: true } : {}),
        }),
        item('Delete _Column', () => ed().deleteTableColumn(), { enabled: () => !!caretTable()?.canDeleteColumn }),
        item('Delete _Table', () => ed().deleteTable(), { enabled: inTable }),
    ];
}
// (a button's `command`: the menus' command it is, whose keys its tooltip names as they are now, as MaxMark's do;
// `note`, what the tooltip says after them)
const inline = (format, title, icon, command) => ({
    icon, title, command, run: () => ed().toggleInline(format), enabled: hasMarks(format),
    pressed: () => ed().isInline(format),
});
const TOOLBAR = [
    { icon: 'new', title: 'New', command: 'File > New', run: newDoc },
    { icon: 'open', title: 'Open', command: 'File > Open', run: open },
    { icon: 'save', title: 'Save', command: 'File > Save', run: () => save() },
    '|',
    { icon: 'undo', title: 'Undo', command: 'Edit > Undo', run: () => ed().undo(), enabled: () => canEdit() && ed().canUndo },
    { icon: 'redo', title: 'Redo', command: 'Edit > Redo', run: () => ed().redo(), enabled: () => canEdit() && ed().canRedo },
    '|',
    { icon: 'back', title: 'Go Back', command: 'Edit > Go Back', run: goBack, enabled: canGoBack },
    { icon: 'forward', title: 'Go Forward', command: 'Edit > Go Forward', run: goForward, enabled: canGoForward },
    '|',
    { icon: 'find', title: 'Find', command: 'Search > Find', run: () => showFind(false) },
    { icon: 'replace', title: 'Replace', command: 'Search > Replace', run: () => showFind(true) },
    '|',
    'type',
    inline('strong', 'Bold', 'strong', 'Format > Bold'),
    inline('em', 'Italic', 'em', 'Format > Italic'),
    inline('underline', 'Underline', 'underline', 'Format > Underline'),
    inline('strike', 'Strikethrough', 'strike', 'Format > Strikethrough'),
    inline('highlight', 'Highlight', 'highlight', 'Format > Highlight'),
    inline('code', 'Inline code', 'code', 'Format > Inline code'),
    { icon: 'link', title: 'Hyperlink', command: 'Insert > Hyperlink', run: () => ed().promptLink(), enabled: canFormat },
    {
        icon: 'bullet', title: 'Bullet List', command: 'Paragraph > Bullet List', run: () => ed().setBlockType('bullet'),
        enabled: canFormat,
        pressed: () => ed().blockType === 'bullet',
    },
    {
        icon: 'number', title: 'Numbered List', command: 'Paragraph > Ordered List', run: () => ed().setBlockType('number'),
        enabled: canFormat, pressed: () => ed().blockType === 'number',
    },
    '|',
    {
        text: 'MD', title: 'Raw Markdown', command: 'View > Raw Markdown Toggle', note: 'off: WYSIWYG',
        run: () => ed().toggleRawMode(), pressed: () => ed().rawMode,
    },
    '|',
    {
        text: '<p>', className: 'mono', title: 'Show paragraph types', run: () => setView({ types: !settings.types }),
        pressed: () => settings.types,
    },
    {
        text: '#', title: 'Show paragraph numbers', run: () => setView({ numbers: !settings.numbers }),
        pressed: () => settings.numbers,
    },
    {
        text: '¶', title: 'Show paragraph markers', command: 'View > Paragraph markers',
        run: () => setView({ marks: !settings.marks }),
        pressed: () => settings.marks,
    },
    '|',
    {
        icon: 'outline', title: 'Collapsible headings: the marks that fold a heading\'s part away',
        run: () => setView({ outlineMarks: !settings.outlineMarks }), pressed: () => settings.outlineMarks,
    },
    {
        icon: 'collapse', title: 'Collapse All: every heading\'s part folded away', run: () => ed().collapseAll(),
        enabled: () => settings.outlineMarks && !ed().rawMode,
    },
    {
        icon: 'expand', title: 'Expand All: every part folded away shown again', run: () => ed().expandAll(),
        enabled: () => settings.outlineMarks && !ed().rawMode,
    },
    '|',
    {
        icon: 'dark', title: 'Dark theme', run: () => {
            // (the system's theme where it is the one asked for: following it, as View > Theme > System does)
            const dark = !isDark();
            keep({ theme: dark === darkQuery.matches ? 'system' : dark ? 'dark' : 'light' });
            applyTheme();
        },
        pressed: () => isDark(),
    },
    { icon: 'lock', title: 'Read-only', run: () => (ed().readOnly = !ed().readOnly), pressed: () => ed().readOnly },
    '|',
    { icon: 'zoomout', title: 'Zoom out', run: () => ed().zoomOut() },
    { text: '100%', className: 'zoom', title: 'Reset zoom', run: () => ed().resetZoom(), zoom: true },
    { icon: 'zoomin', title: 'Zoom in', run: () => ed().zoomIn() },
];

let typeBox = null;
const toolbarButtons = [];

// A button's tooltip: its name, and its command's keys as they are now ("Bold (Ctrl+B)"), with its note after them.
function toolbarTitle(item) {
    const said = [item.command ? shortcuts.keysOf(item.command).join(', ') : '', item.note ?? ''].filter(Boolean);
    return said.length ? `${item.title} (${said.join('; ')})` : item.title;
}

function buildToolbar() {
    const bar = $('toolbar');
    for (const item of TOOLBAR) {
        if (item === '|') {
            bar.append(el('span', 'separator'));
        } else if (item === 'type') {
            typeBox = el('select');
            typeBox.title = 'Paragraph type';
            typeBox.setAttribute('aria-label', 'Paragraph type');
            for (const [value, label] of TYPES) typeBox.append(new Option(label, value));
            for (const [value, label] of SHOWN_TYPES) {
                typeBox.append(Object.assign(new Option(label, value), { disabled: true }));
            }
            typeBox.addEventListener('change', () => {
                setType(typeBox.value);
                ed().focus();
                refresh();
            });
            bar.append(typeBox);
        } else {
            const button = el('button', item.className ?? null);
            button.type = 'button';
            button.title = toolbarTitle(item);
            button.setAttribute('aria-label', button.title);
            if (item.icon) button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[item.icon]}</svg>`;
            else button.textContent = item.text;
            button.addEventListener('mousedown', (event) => event.preventDefault()); // (the caret stays in the text)
            button.addEventListener('click', () => act(item.run));
            toolbarButtons.push({ item, button });
            bar.append(button);
        }
    }
}

// ---- The window: its title, its tabs, its toolbar and its status bar, as the document in front is now ---------------

function setView(changes) {
    keep(changes);
    for (const doc of docs) applyViewSettings(doc.editor);
    layoutWindow();
    refresh();
    later(0);
}

function layoutWindow() {
    $('toolbar').hidden = !settings.toolbar;
    $('statusbar').hidden = !settings.statusBar;
    $('pane-outline').hidden = !settings.outline;
    $('pane-links').hidden = !settings.links;
    $('pane-images').hidden = !settings.images;
    $('pane-tasks').hidden = !settings.tasks;
    $('pane-footnotes').hidden = !settings.footnotes;
    $('pane-backlinks').hidden = !settings.backlinks;
    $('pane-bookmarks').hidden = !settings.bookmarks;
    $('pane-results').hidden = !settings.results;
    const side = settings.outline || settings.links || settings.images || settings.tasks || settings.footnotes ||
        settings.backlinks || settings.bookmarks || settings.results;
    $('side').hidden = $('splitter').hidden = !side;
    $('side').style.width = `${settings.sideWidth}px`;
}

function refresh() {
    if (!active) return;
    const doc = active, editor = doc.editor, view = editor.view, dirty = isDirty(doc);
    // (what the status bar's state said, "Link copied", until the caret moves or the document changes: MaxMark's)
    if (stateSaid && (stateSaid.doc !== doc || stateSaid.version !== editor.version ||
        stateSaid.caret !== editor.selection.caret)) {
        stateSaid = null;
        $('status-state').textContent = '';
        $('status-state').title = '';
    }
    document.title = `${dirty ? '* ' : ''}${doc.name}${editor.readOnly ? ' [Read-Only]' : ''} — ${APP_NAME}`;
    for (const each of docs) {
        const text = `${isDirty(each) ? '* ' : ''}${each.name}`;
        if (each.tabLabel.textContent !== text) each.tabLabel.textContent = text;
        each.tab.title = each.name;
        each.tab.setAttribute('aria-selected', String(each === doc));
    }
    for (const { item, button } of toolbarButtons) {
        button.disabled = item.enabled ? !item.enabled() : false;
        if (item.pressed) button.setAttribute('aria-pressed', String(!!item.pressed()));
        if (item.zoom) button.textContent = `${Math.round(editor.zoom * 100)}%`;
    }
    const type = editor.blockType;
    typeBox.value = [...TYPES, ...SHOWN_TYPES].some(([value]) => value === type) ? type : 'paragraph';
    typeBox.disabled = !canFormat();
    typeBox.querySelector('option[value="task"]').disabled = !editor.hasMarks('task'); // (CommonMark has no task list)
    typeBox.querySelector('option[value="callout"]').disabled = !editor.hasMarks('callout'); // (nor callouts)
    $('replace-one').disabled = $('replace-all').disabled = replaceText.disabled = !canEdit();

    $('status-compare').textContent = compareSaid(editor.comparison);
    // (Reloaded where it would say nothing, until the document changes: its file read again, changed outside)
    $('status-modified').textContent = dirty ? 'Modified' : doc.reloaded === editor.version ? 'Reloaded' : '';
    $('status-vim').textContent = editor.vimStatus;
    const caret = view.caret;
    let where = '';
    if (caret && editor.rawMode) {
        const { line, column } = rawPlaceOf(view, caret);
        where = `Line ${line}, column ${column}`;
    } else if (caret) {
        const column = shownBefore(shownOf(view.getParagraph(caret.paragraph)), caret.index) + 1;
        where = `Paragraph ${editor.paragraphNumber}, column ${column}`;
    }
    $('status-position').dataset.where = where;
    showPosition();
    $('status-encoding').textContent = `${doc.encoding} / ${ENDING_NAMES[endingOf(doc)]}`;
    $('status-file').textContent = doc.name;
    $('status-file').title = doc.handle ? 'A file on this computer' : 'Not saved in a file yet';
}

// (what the status bar's state says, and where: `sayState`)
let stateSaid = null;

/** Says what a command did where the status bar says the state ("Link copied"), until the caret moves or the text changes. */
function sayState(text, title = '') {
    const editor = ed();
    stateSaid = { doc: active, version: editor.version, caret: editor.selection.caret };
    $('status-state').textContent = text;
    $('status-state').title = title;
}

// Generate Internal Link (MaxMark's, on the text's right-click menu and the Outline's): a Markdown link to the heading of
// the part the caret is in, or to the heading of the Outline right-clicked (`paragraph`), its text the selected text or
// the heading's, on the clipboard (the editor's `internalLink`); the status bar says "Link copied".
async function copyInternalLink(paragraph = null) {
    const link = ed().internalLink(paragraph);
    if (!link) {
        await tell('Generate Internal Link', paragraph !== null
            ? 'This heading has no letters or digits to name it by, so no link can go to it.'
            : 'There is no heading before the caret to link to (a link in Markdown goes to a heading), or it has no ' +
                'letters or digits to name it by.');
        return;
    }
    try {
        await navigator.clipboard.writeText(link);
    } catch {
        await tell('The clipboard could not be used', 'The browser did not let this page put the link on the clipboard.');
        return;
    }
    sayState('Link copied', link);
}

// (the document's words, counted a little after the last change, and the selection's counts, or null)
let documentWords = 0;
let selected = null;

function showPosition() {
    $('status-position').textContent = $('status-position').dataset.where ?? '';
}

// The counts, MaxMark's: "1,234 words", and with a selection "56 of 1,234 words (310 characters)"; none with View >
// Word Count off (MaxMark's Tools > Options > View).
function showCounts() {
    $('status-counts').hidden = !settings.wordCount;
    $('status-counts').textContent = settings.wordCount ? countsSaid(documentWords, selected) : '';
}

// (what takes a pass over the document is done a little after the last change, once: the panes, the counts, the
// matches of an open find bar)
let laterTimer = 0;
function later(delay = 250) {
    clearTimeout(laterTimer);
    laterTimer = setTimeout(() => {
        if (!active) return;
        documentWords = countsOf(shownTextOf(ed().view)).words;
        rebuildPanes();
        if (find.open) search(false);
        countSelection();
    }, delay);
}

// The selection's words and characters, of the text as it is shown (in the raw view, the Markdown's).
function countSelection() {
    const view = active?.editor.view, selection = view?.selection;
    selected = null;
    if (selection) {
        const pieces = [];
        for (let p = selection.start.paragraph; p <= selection.end.paragraph; p++) {
            const shown = shownOf(view.getParagraph(p));
            const from = p === selection.start.paragraph ? shownBefore(shown, selection.start.index) : 0;
            const to = p === selection.end.paragraph ? shownBefore(shown, selection.end.index) : shown.text.length;
            pieces.push(shown.text.slice(from, Math.max(from, to)));
        }
        selected = countsOf(pieces.join('\n'));
    }
    showPosition();
    showCounts();
}

let selectionTimer = 0;
function countSelectionSoon() {
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(countSelection, 120);
}

// The link under the pointer, at the status bar's right.
let linkFrame = 0;
function showLinkUnder(doc, x, y) {
    if (linkFrame || doc !== active) return;
    linkFrame = requestAnimationFrame(() => {
        linkFrame = 0;
        const view = doc.editor.view, under = document.elementFromPoint(x, y);
        const at = under && doc.host.contains(under) ? view.positionFromPoint(x, y) : null;
        $('status-link').textContent = (at && view.getHyperlinkAt(at)?.link.target) || '';
    });
}

// ---- Go Back and Go Forward ------------------------------------------------------------------------------------------

// (the steps: `jumps`, at the top)
function here() {
    return { doc: active, place: active.editor.place };
}

function canGoBack() {
    return !ed().rawMode && jumps.canGoBack;
}

function canGoForward() {
    return !ed().rawMode && jumps.canGoForward;
}

/** Edit > Go Back (Alt+Left): to where the user was before the last link followed. */
function goBack() {
    const jump = jumps.back(here());
    return jump ? returnTo(jump) : undefined;
}

/** Edit > Go Forward (Alt+Right): to where Go Back came from. */
function goForward() {
    const jump = jumps.forward(here());
    return jump ? returnTo(jump) : undefined;
}

// Back at a place: its tab in front -- or its file opened again where the tab is gone -- and the caret, the selection
// and the scroll as they were (MaxMark's Return); said so where there is no going back.
async function returnTo(jump) {
    let doc = docs.includes(jump.doc) ? jump.doc : null;
    if (!doc && jump.doc.handle) {
        let bytes;
        try {
            bytes = await files.readHandle(jump.doc.handle);
        } catch {
            await tell('Go Back', `The document you came from is not there any more.\n\n${jump.doc.name}`);
            return;
        }
        await openPicked([{ name: jump.doc.handle.name, bytes, handle: jump.doc.handle }]);
        doc = active;
    }
    if (!doc) {
        await tell('Go Back', 'The document you came from is closed, and it had no file to open again.');
        return;
    }
    activate(doc);
    doc.editor.goToPlace(jump.place);
    refresh();
}

// ---- Vim's ":" line --------------------------------------------------------------------------------------------------

// A command of Vim's ":" line (and ZZ, ZQ, gt, gT), done by the window's own commands, so that each asks what it always
// asks: ":q!" closes the tab as ":q" does, with the question about unsaved changes (MaxMark's RunVimCommand). Null for
// one WebMark has not. A page cannot close the browser's window: ":qa" closes every tab, which leaves a new one.
function vimCommandOf(command) {
    switch (command) {
        case 'w': case 'write':
            return () => save();
        case 'wa': case 'wall':
            return saveAll;
        case 'q': case 'q!': case 'quit': case 'quit!': case 'close': case 'bd': case 'bdelete':
            return () => closeDoc(active);
        case 'wq': case 'x': case 'xit': case 'wq!': case 'x!':
            return async () => {
                const doc = active;
                await save(doc);
                if (!isDirty(doc)) await closeDoc(doc);
            };
        case 'qa': case 'qall': case 'qa!': case 'qall!':
            return closeAll;
        case 'wqa': case 'wqall': case 'xa': case 'xall':
            return async () => (await saveAll()) && closeAll();
        case 'e': case 'edit':
            return open;
        case 'new': case 'enew': case 'tabnew': case 'tabe': case 'tabedit':
            return newDoc;
        case 'tabnext': case 'tabn': case 'bn': case 'bnext':
            return () => stepTab(1);
        case 'tabprevious': case 'tabp': case 'tabN': case 'bp': case 'bprevious':
            return () => stepTab(-1);
        case 'noh': case 'nohlsearch':
            return () => (find.open ? hideFind() : ed().view.setHighlights(null));
        case 'h': case 'help':
            return () => openHelp('user-manual.md', '../../documents/user-manual.md', true);
        default:
            return null;
    }
}

// ---- The menus -----------------------------------------------------------------------------------------------------

// A command run from a menu, a button or a key: what goes wrong in it is said, not lost.
async function act(command) {
    try {
        await command();
    } catch (error) {
        console.error(error);
        await tell('That did not work', String(error?.message ?? error));
    }
    refresh();
}

// A menu's item. `key` is shown beside it, and is the page's to answer, wherever the keyboard is; a key the editor
// answers itself, in the text, is `shown` only.
const item = (label, run, more = {}) => ({ label, run: () => act(run), ...more });
// (`editorBlock`: one of the blocks the editor's own "/" list has first, which `menuCommands` leaves out)
const block = (label, type, shown) => item(label, () => ed().setBlockType(type), {
    shown, enabled: hasMarks(type), checked: () => [type, type === 'quote' ? 'callout' : type].includes(ed().blockType),
    editorBlock: true,
});
const heading = (level) => item(`Heading ${level}`, () => ed().setHeadingLevel(level),
    { shown: `Ctrl+${level}`, enabled: canFormat, checked: () => ed().blockType === `h${level}`, editorBlock: true });
const format = (label, name, shown) => item(label, () => ed().toggleInline(name),
    { shown, enabled: hasMarks(name), checked: () => ed().isInline(name) });
const switchOf = (label, setting, more = {}) => item(label, () => setView({ [setting]: !settings[setting] }),
    { checked: () => settings[setting], ...more });
const width = (label, pixels) => item(label, () => {
    keep({ width: pixels });
    applyTheme();
}, { checked: () => settings.width === pixels });
const theme = (label, name) => item(label, () => {
    keep({ theme: name });
    applyTheme();
}, { checked: () => settings.theme === name });
const letterCase = (label, kind) => item(label, () => changeCase(kind), { enabled: canEdit });
// (Wrap at Column's: the column asked for last, offered next, as MaxMark's)
let wrapColumn = 80;
async function askWrapColumn() {
    const answer = await ask('Break lines longer than this many characters', String(wrapColumn), 'Wrap at Column');
    if (answer === null) return;
    const column = Number(answer.trim());
    if (!Number.isInteger(column) || column < 1) {
        await tell('Wrap at Column', `"${answer}" is not a column: give a whole number from 1.`);
        return;
    }
    wrapColumn = column;
    ed().wrapAtColumn(column);
}
// Text > Add Prefix..., Add Suffix..., Remove Prefix... and Remove Suffix... (MaxMark's `AskAffix`): the text asked for,
// starting from the one asked last.
const lastAffix = { prefix: '', suffix: '' };
async function askAffix(atEnd, add) {
    const label = add ? `The text to put at the ${atEnd ? 'end' : 'start'} of each paragraph`
        : `The text to take from the ${atEnd ? 'end' : 'start'} of each paragraph that ${atEnd ? 'ends' : 'starts'} with it`;
    const kind = atEnd ? 'suffix' : 'prefix';
    const answer = await ask(label, lastAffix[kind], (add ? 'Add ' : 'Remove ') + (atEnd ? 'Suffix' : 'Prefix'));
    if (!answer) return;
    lastAffix[kind] = answer;
    ed().affix(answer, atEnd, add);
}
const lineEnding = (label, ending) => item(label, () => setLineEnding(ending),
    { checked: () => endingOf(active) === ending });
const hasSelection = () => ed().view.hasSelection;
const folds = () => settings.outlineMarks && !ed().rawMode;

const MENUS = [
    { label: '_File', items: [
        item('_New', newDoc),
        '-',
        item('_Open...', open, { key: 'Ctrl+O' }),
        // (MaxMark's: the files opened last, where the browser keeps their handles)
        { label: 'Open _Recent', items: recentItems },
        item('_Quick Switcher...', quickSwitcher, { key: 'Ctrl+Shift+O' }),
        item('_Close Tab', () => closeDoc(active)),
        '-',
        item('_Save', () => save(), { key: 'Ctrl+S' }),
        item('Save _As...', () => saveAs(), { key: 'Ctrl+Shift+S' }),
        item('Expo_rt As...', () => exportAs()), // (MaxMark's: here a web page)
        item('Save A_ll', saveAll, { enabled: () => docs.some(isDirty) }),
        // (MaxMark's File > AutoSave: only where the browser saves a file into itself)
        item('A_utoSave', () => keep({ autoSave: !settings.autoSave }),
            { checked: () => settings.autoSave, enabled: () => files.savesInPlace }),
        // (F5, MaxPad's key for it since its cfed45b, in place of the browser's reload of the page: Ctrl+R still is)
        item('Re_load from Disk', reload, { key: 'F5', enabled: () => !!(active.handle ?? active.table?.handle) }),
        item('Rea_d-Only', () => (ed().readOnly = !ed().readOnly), { checked: () => ed().readOnly }),
        '-',
        // (MaxMark's File > Print; its Print Preview and Export as PDF are the browser's print dialog's)
        item('_Print...', printDoc, { key: 'Ctrl+P' }),
        '-',
        item('Propert_ies...', properties),
    ] },
    { label: '_Edit', items: [
        item('_Undo', () => ed().undo(), { shown: 'Ctrl+Z', enabled: () => canEdit() && ed().canUndo }),
        item('_Redo', () => ed().redo(), { shown: 'Ctrl+Y', enabled: () => canEdit() && ed().canRedo }),
        '-',
        item('Cu_t', () => ed().view.cut(), { shown: 'Ctrl+X', enabled: () => canEdit() && hasSelection() }),
        item('_Copy', () => ed().view.copy(), { shown: 'Ctrl+C', enabled: hasSelection }),
        item('_Paste', () => ed().view.paste(), { shown: 'Ctrl+V', enabled: canEdit }),
        item('E_xtract to New Document...', extractToDocument,
            { enabled: () => canEdit() && hasSelection() && !ed().rawMode && !!active.handle && files.savesInPlace }),
        item('Paste as Plai_n Text', () => ed().view.paste({ plain: true }), { shown: 'Ctrl+Shift+V', enabled: canEdit }),
        item('Select _All', () => ed().view.selectAll(), { shown: 'Ctrl+A' }),
        '-',
        item('_Go To...', goTo, { key: 'Ctrl+G' }),
        // (MaxMark's Edit > Go Back and Go Forward: through the links followed, in any tab)
        item('Go _Back', goBack, { key: 'Alt+Left', enabled: canGoBack }),
        item('Go For_ward', goForward, { key: 'Alt+Right', enabled: canGoForward }),
    ] },
    { label: '_Search', items: [
        item('_Find...', () => showFind(false), { key: 'Ctrl+F' }),
        item('_Replace...', () => showFind(true), { key: 'Ctrl+H' }),
        '-',
        item('Find _Next', () => findStep(1), { key: 'F3' }),
        item('Find _Previous', () => findStep(-1), { key: 'Shift+F3' }),
        '-',
        item('Find in F_iles...', findInFiles, { key: 'Ctrl+Shift+F' }), // (MaxMark's: here, the open tabs)
    ] },
    { label: '_View', items: [
        item('Zoom _in', () => ed().zoomIn()),
        item('Zoom _out', () => ed().zoomOut()),
        item('_Actual size', () => ed().resetZoom()),
        '-',
        item('Present as _Slides', presentSlides, { key: 'Shift+F5' }),
        item('_Full screen', () => (document.fullscreenElement ? document.exitFullscreen()
            : document.documentElement.requestFullscreen()), { checked: () => !!document.fullscreenElement }),
        '-',
        { label: 'Document _Width', items: [
            width('_Fit to Window', 0), '-', width('_600 pixels', 600), width('_800 pixels', 800),
            width('_1000 pixels', 1000), width('1_200 pixels', 1200),
        ] },
        item('_Center Document', () => {
            keep({ centered: !settings.centered });
            applyTheme();
        }, { checked: () => settings.centered }),
        // (MaxMark's View > Focus Mode, its Ctrl+Shift+D: the paragraph being written stands out; remembered)
        switchOf('Focus Mo_de', 'focus', { key: 'Ctrl+Shift+D' }),
        switchOf('Type_writer Scrolling', 'typewriter'),
        '-',
        // (and Shift+F12, MaxMark's F12, which the browser keeps for its developer tools: the user, 2026-12-06)
        item('Raw _Markdown Toggle', () => ed().toggleRawMode(),
            { key: 'Ctrl+Shift+E', alsoKey: 'Shift+F12', checked: () => ed().rawMode }),
        item('WYSIWYG _View', () => (ed().rawMode = false), { checked: () => !ed().rawMode }),
        item('Raw Markdown Vi_ew', () => (ed().rawMode = true), { checked: () => ed().rawMode }),
        '-',
        item('Ne_xt Tab', () => stepTab(1), { enabled: () => docs.length > 1 }),
        item('Previous Ta_b', () => stepTab(-1), { enabled: () => docs.length > 1 }),
        '-',
        switchOf('O_utline', 'outline', { key: 'F9' }), // (MaxMark's F9)
        switchOf('Link_s', 'links'),
        switchOf('Ima_ges', 'images'),
        switchOf('Tas_ks', 'tasks'),
        switchOf('Foot_notes', 'footnotes'),
        // (MaxMark's View > Backlinks: the other tabs that link to this one, or name it)
        switchOf('Back_links', 'backlinks'),
        // (MaxMark's View > Bookmarks: the document's bookmarks, to go back to)
        switchOf('_Bookmarks', 'bookmarks'),
        // (MaxMark's View > Find Results: what Find in Files found, kept until cleared)
        switchOf('Find _Results', 'results'),
        '-',
        switchOf('Paragraph t_ypes', 'types'),
        switchOf('Paragraph _numbers', 'numbers'),
        switchOf('Paragraph _markers', 'marks', { key: 'F8' }),
        switchOf('Outline Mar_ks', 'outlineMarks'),
        switchOf('_Toolbar', 'toolbar'),
        switchOf('_Status bar', 'statusBar'),
        switchOf('Wor_d Count', 'wordCount', { enabled: () => settings.statusBar }),
        // (MaxMark's View > YAML Front Matter, its user's of 2026-09-23: off, front matter is folded away; remembered)
        switchOf('YAML F_ront Matter', 'frontMatter', { enabled: () => ed().hasFrontMatter }),
        '-',
        item('Co_llapse All', () => ed().collapseAll(), { enabled: folds }),
        item('Ex_pand All', () => ed().expandAll(), { enabled: folds }),
        '-',
        { label: 'T_heme', items: [theme('_System', 'system'), theme('_Light', 'light'), theme('_Dark', 'dark')] },
    ] },
    { label: '_Insert', items: [
        item('_Hyperlink...', () => ed().promptLink(), { shown: 'Ctrl+K', enabled: canFormat }),
        item('Remove Hyperlin_k', () => ed().insertLink(''), { enabled: () => canFormat() && !!linkAtCaret() }),
        // (MaxMark's Insert > Image From File...: copied beside the document, as a picture dropped is)
        item('Image From Fi_le...', insertImageFromFile, { enabled: canEdit }),
        item('_Image...', () => ed().promptImage(), { enabled: canFormat, editorBlock: true }),
        item('_Checkbox', () => ed().setBlockType('task'), { enabled: hasMarks('task'), editorBlock: true }),
        item('Hori_zontal Rule', () => ed().insertRule(), { shown: 'Ctrl+Shift+L', enabled: canFormat, editorBlock: true }),
        item('Table of C_ontents', () => ed().insertToc(), { enabled: canFormat, editorBlock: true }),
        item('_Table...', insertTable, { enabled: hasMarks('table'), editorBlock: true }),
        '-',
        // (MaxMark's Insert > Bookmark..., on its Ctrl+Shift+F5, which the browser would take for a reload)
        item('_Bookmark...', newBookmark, { key: 'Ctrl+Shift+F5', enabled: canBookmark }),
        item('_Date and Time', insertDateTime, { key: 'Alt+Shift+D', enabled: canEdit }), // (Word's key, as MaxPad's)
        // (MaxMark's Insert > Footnote, its d001a3e; its Ctrl+Alt+F not taken: AltGr is Ctrl and Alt)
        item('_Footnote', () => ed().insertFootnote(), { enabled: hasMarks('footnote') }),
        { label: 'Special Ch_aracter', items: SPECIAL_CHARACTERS.map(([character, name]) => ({
            label: `${character}   ${name}`, plain: true, key: character === '—' ? 'Ctrl+M' : undefined,
            enabled: canEdit, run: () => act(() => insertText(character)),
        })) },
    ] },
    { label: '_Paragraph', items: [
        item('Increase Heading Level', () => ed().stepHeadingLevel(1), { shown: 'Ctrl+Shift+=', enabled: canFormat }),
        item('Decrease Heading Level', () => ed().stepHeadingLevel(-1), { shown: 'Ctrl+Shift+-', enabled: canFormat }),
        '-',
        heading(1), heading(2), heading(3), heading(4), heading(5), heading(6),
        '-',
        item('Paragraph', () => ed().makeParagraph(), { shown: 'Ctrl+0', enabled: canFormat, editorBlock: true }),
        '-',
        block('Code Fences', 'code', 'Ctrl+Shift+C'),
        '-',
        block('Quote', 'quote', 'Ctrl+Shift+Q'),
        // (MaxMark's Paragraph > Callout, its 1c37607: its kinds, the one the caret is in checked; and how a callout made
        // here is written, which MaxMark's Tools > Options > Editing says)
        { label: 'Ca_llout', items: [
            ...CALLOUT_KINDS.map(({ name }) => item(calloutTitle(name), () => ed().makeCallout(name),
                { enabled: hasMarks('callout'), checked: () => ed().calloutKind === name })),
            '-',
            item('Written as _GitHub Writes It', () => setView({ githubCallouts: !settings.githubCallouts }),
                { checked: () => settings.githubCallouts }),
        ] },
        '-',
        block('Ordered List', 'number', 'Ctrl+Shift+7'),
        block('Bullet List', 'bullet', 'Ctrl+Shift+8, Ctrl+-'),
        block('Task List', 'task', 'Ctrl+Shift+9'),
        '-',
        // (MaxMark's Paragraph > Front Matter: some made in a document with none; shown, and the caret put in it)
        item('Front Matter', () => {
            setView({ frontMatter: true });
            ed().editFrontMatter();
        }, { enabled: canFormat, checked: () => ed().hasFrontMatter }),
    ] },
    { label: '_Table', items: [
        item('_Insert Table...', insertTable, { enabled: hasMarks('table'), editorBlock: true }),
        ...tableItems(true),
    ] },
    { label: 'F_ormat', items: [
        format('_Bold', 'strong', 'Ctrl+B'),
        format('_Italic', 'em', 'Ctrl+I'),
        format('_Underline', 'underline', 'Ctrl+U'),
        format('_Strikethrough', 'strike', 'Ctrl+Shift+X'),
        format('_Highlight', 'highlight', 'Ctrl+Shift+H'),
        format('Inline _code', 'code', 'Ctrl+`'),
        '-',
        format('Subscr_ipt', 'sub'),
        format('Su_perscript', 'sup'),
        '-',
        // (MaxMark's and MarkPad's Format > Clear Formatting)
        item('Clear _Formatting', () => ed().clearInline(), { shown: 'Ctrl+Space', enabled: canFormat }),
    ] },
    { label: 'Te_xt', items: [
        { label: '_Convert Case to', items: [
            letterCase('_UPPERCASE', 'upper'), letterCase('_lowercase', 'lower'), letterCase('_Title Case', 'title'),
            letterCase('_rEVERSE cASE', 'reverse'),
        ] },
        // (MaxMark's Text menu, in its order, "The Text menu, in parts": each one step of Undo)
        '-',
        item('_Join Paragraphs', () => ed().joinParagraphs(), { enabled: canFormat }),
        item('_Wrap at Column...', askWrapColumn, { enabled: canFormat }),
        '-',
        item('_Delete Empty Paragraphs', () => ed().deleteEmptyParagraphs(), { enabled: canFormat }),
        item('_Insert Empty Paragraphs', () => ed().insertEmptyParagraphs(), { enabled: canFormat }),
        // (on each line, the Markdown's own syntax and code spans left as they are)
        item('Remove Redundant White _Space', () => ed().blankOperation('redundant'), { enabled: canFormat }),
        { label: '_Blank Operations', items: [
            item('Trim _Trailing Space', () => ed().blankOperation('trimTrailing'), { enabled: canFormat }),
            item('Trim _Leading Space', () => ed().blankOperation('trimLeading'), { enabled: canFormat }),
            item('Trim Leading _and Trailing Space', () => ed().blankOperation('trimBoth'), { enabled: canFormat }),
            item('_EOL to Space', () => ed().eolToSpace(false), { enabled: canFormat }),
            item('Trim B_oth and EOL to Space', () => ed().eolToSpace(true), { enabled: canFormat }),
            '-',
            item('TA_B to Space', () => ed().blankOperation('tabsToSpaces'), { enabled: canFormat }),
            item('_Space to TAB (All)', () => ed().blankOperation('spacesToTabs'), { enabled: canFormat }),
            item('Space to TAB (Lead_ing)', () => ed().blankOperation('leadingSpacesToTabs'), { enabled: canFormat }),
        ] },
        '-',
        item('Remove D_uplicate Paragraphs', () => ed().removeDuplicateParagraphs(), { enabled: canFormat }),
        item('Re_verse Paragraph Order', () => ed().reverseParagraphOrder(), { enabled: canFormat }),
        item('Convert Soft _Line Breaks to Paragraph Breaks', () => ed().convertSoftLineBreaks(), { enabled: canFormat }),
        { label: 'S_ort', items: [
            item('Sort Paragraphs in _Ascending Order', () => ed().sortParagraphs(false), { enabled: canFormat }),
            item('Sort Paragraphs in _Descending Order', () => ed().sortParagraphs(true), { enabled: canFormat }),
        ] },
        '-',
        item('Add _Prefix...', () => askAffix(false, true), { enabled: canFormat }),
        item('Add Su_ffix...', () => askAffix(true, true), { enabled: canFormat }),
        item('_Remove Prefix...', () => askAffix(false, false), { enabled: canFormat }),
        item('Remove Suffi_x...', () => askAffix(true, false), { enabled: canFormat }),
        '-',
        { label: '_EOL Conversion', items: [
            lineEnding('_Windows (CRLF)', '\r\n'), lineEnding('_Unix (LF)', '\n'), lineEnding('_Macintosh (CR)', '\r'),
        ] },
    ] },
    // (MaxMark's Styles menu, of which a page has the languages of code: Y, as the menus' S is Search's)
    { label: 'St_yles', items: [
        { label: '_Code Languages', items: languageItems },
    ] },
    // (MaxMark's Tools menu: what changes how the keyboard and the window work)
    { label: 'Too_ls', items: [ // (L: the menus' T and O are Table's and Format's)
        // (MaxMark's: the documents of the last visit opened again; no access key, as there)
        item('Reopen last document at startup', () => keep({ reopenLast: !settings.reopenLast }),
            { checked: () => settings.reopenLast, enabled: () => files.savesInPlace }),
        // (MaxMark's: a file another program changed read again, where nothing here is lost; no access key, as there)
        item('Read changed files again without asking', () => keep({ reloadWithoutAsking: !settings.reloadWithoutAsking }),
            { checked: () => settings.reloadWithoutAsking, enabled: () => files.savesInPlace }),
        // (MaxMark's Tools > Options > Editing, its 616c901: what Copy gives Notepad and the like, the Markdown to begin
        // with -- its user's "BUG: Copy and Paste Loses Formatting", 2026-12-18; mail and Word take the copy formatted
        // either way; no access key, as there)
        { label: 'Copy gives programs that take plain text', items: [
            item('The _Markdown: **bold**, # Title', () => setView({ copyTextAsItReads: false }),
                { checked: () => !settings.copyTextAsItReads }),
            item('The _text as it reads: bold, Title', () => setView({ copyTextAsItReads: true }),
                { checked: () => settings.copyTextAsItReads }),
        ] },
        // (MaxMark's Tools > Vim Keys: for every tab, remembered; their mode in the status bar)
        switchOf('_Vim Keys', 'vim'),
        '-',
        // (MaxMark's Tools > Keyboard Shortcuts: every command's keys, changed and kept)
        item('_Keyboard Shortcuts...', editShortcuts),
    ] },
    // (MaxMark's Compare menu: with the saved version here; F7 again turns it off)
    { label: '_Compare', items: [
        item('Compare with _Saved Version', toggleCompare,
            { key: 'F7', enabled: () => active.savedText !== null, checked: () => !!ed().comparison }),
        item('Compare with _File...', compareWithFile),
        { label: 'Compare with Open _Document', items: () => docs.filter((doc) => doc !== active)
            .map((doc) => item(doc.name, () => compareWithTab(doc))) },
        item('Turn Comparison _Off', () => stopComparing(active), { enabled: () => !!ed().comparison }),
        '-',
        item('_Next Difference', () => ed().nextDifference(1), { key: 'Alt+Down', enabled: () => !!ed().comparison }),
        item('_Previous Difference', () => ed().nextDifference(-1), { key: 'Alt+Up', enabled: () => !!ed().comparison }),
    ] },
    { label: '_Window', items: () => docs.map((doc) => ({
        label: `${isDirty(doc) ? '* ' : ''}${doc.name}`, plain: true, checked: () => doc === active,
        run: () => act(() => activate(doc)),
    })) },
    { label: '_Help', items: [
        item('_Getting Started', () => openHelp('sample.md', '../sample.md', false)),
        item('_User Manual', () => openHelp('user-manual.md', '../../documents/user-manual.md', true), { key: 'F1' }),
        item('_Keyboard Shortcuts', keyboardShortcuts),
        '-',
        item(`_About ${APP_NAME}`, about),
    ] },
];
// (the keys the menus show: the page's own, or the editor's)
const walk = (items, visit, path = []) => {
    for (const each of typeof items === 'function' ? [] : items) {
        if (each === '-') continue;
        const name = each.plain ? each.label : each.label.replace('_', '');
        if (each.items) walk(each.items, visit, [...path, name]);
        else visit(each, [...path, name]);
    }
};
// What "/" lists after the editor's blocks (its `pageCommands`): every command of the menus, by its name, with where it is
// and its key, as MaxMark's list has in Pro (its CommandSuggestions). Not the blocks the editor lists first, nor the
// special characters, a list of things to put in, as MaxMark leaves its own out.
function menuCommands() {
    const out = [];
    for (const menu of MENUS) {
        walk(menu.items, (each, path) => {
            if (each.plain || each.editorBlock) return;
            const where = path.slice(0, -1).join(' > ');
            out.push({
                label: path[path.length - 1].replace(/\.\.\.$/, ''), detail: each.key ? `${where} · ${each.key}` : where,
                run: each.run, enabled: each.enabled,
            });
        }, [menu.label.replace('_', '')]);
    }
    return out;
}

// Every command of the menus, for its keys (MaxMark's KeyboardShortcuts.FromMenus): known and called by its path in
// them ("Format > Bold", without "..."), its defaults the keys its item has -- the page's own (`key`, and `alsoKey`, a
// second one), or those the editor answers itself in the text (`shown`: `editorKeys`).
const SHORTCUT_COMMANDS = [];
for (const menu of MENUS) {
    walk(menu.items, (each, path) => {
        let id = path.map((name) => name.replace(/\.\.\.$/, '')).join(' > ');
        while (SHORTCUT_COMMANDS.some((command) => command.id === id)) id += ' (2)';
        const defaults = [...(each.key ?? each.shown ?? '').split(', '), each.alsoKey].filter(Boolean);
        each.editorKeys = !each.key && !!each.shown;
        SHORTCUT_COMMANDS.push({ id, text: id, defaults, item: each });
    }, [menu.label.replace('_', '')]);
}
// (MaxMark's Tools > Keyboard Shortcuts: the keys a visitor gave the commands, in place of their own, kept)
let shortcuts = new ShortcutAssignments(SHORTCUT_COMMANDS, settings.keys);

// The keys the menus show beside their items, and the toolbar's tooltips: each command's as they are now.
function showShortcutKeys() {
    for (const command of SHORTCUT_COMMANDS) command.item.key = shortcuts.keysOf(command.id).join(', ') || undefined;
    for (const { item, button } of toolbarButtons) {
        button.title = toolbarTitle(item);
        button.setAttribute('aria-label', button.title);
    }
}
showShortcutKeys();

// The Outline's right-click menu (MaxMark's): on the headings picked and their sections -- a heading and what is under
// it, down to the next heading of its level or a higher one -- each change one step of Undo (the editor's section
// commands). Several: Promote, Demote, Copy, Cut and Delete take them all, Select when they follow one another, Move one.
const outlineMenu = (heading) => {
    const one = () => outline.picked.size === 1;
    return [
        item('_Go to Heading', () => toHeading(heading, true), { key: 'Enter' }),
        item('_Edit Headline', () => editHeadline(heading), { key: 'F2', enabled: () => one() && canFormat() }),
        item('_Generate Internal Link', () => copyInternalLink(heading.paragraph), { enabled: () => !ed().rawMode }),
        '-',
        item('_Promote', () => sectionLevels(-1), { key: 'Alt+Shift+Left', enabled: canFormat }),
        item('_Demote', () => sectionLevels(1), { key: 'Alt+Shift+Right', enabled: canFormat }),
        item('Move _Up', () => moveSections(-1), { key: 'Alt+Shift+Up', enabled: () => one() && canFormat() }),
        item('Move Do_wn', () => moveSections(1), { key: 'Alt+Shift+Down', enabled: () => one() && canFormat() }),
        '-',
        item('_Select Section', () => {
            ed().selectSection(picked());
            ed().focus();
        }, { enabled: () => !ed().rawMode }),
        item('_Copy Section', () => copySections(false), { key: 'Ctrl+C', enabled: () => !ed().rawMode }),
        item('Cu_t Section', () => copySections(true), { key: 'Ctrl+X', enabled: canFormat }),
        item('De_lete Section', () => ed().deleteSection(picked()), { enabled: canFormat }),
        item('Copy _Heading Text', () => navigator.clipboard.writeText(heading.text)),
        '-',
        item('E_xpand All', () => setClosed(headings, false)),
        item('C_ollapse All', () => setClosed(headings, true)),
        item('_Fold Current Level', () => setClosed(headings.filter((each) => each.level >= heading.level), true)),
        item('U_nfold Current Level', () => setClosed(headings.filter((each) => each.level >= heading.level), false)),
    ];
};

// ---- The Outline's tree ("The Outline's commands, in parts", Part 3) ------------------------------------------------

// A heading of the tree is known by its level and its text, which a change elsewhere leaves as they are.
const outlineKey = (heading) => `${heading.level}|${heading.text}`;

// Headings of the tree closed (their headings out of sight) or opened, MaxMark's: the document is left as it is.
function setClosed(list, closed) {
    for (const heading of list) {
        if (!heading.children) continue;
        if (closed) outline.closed.add(outlineKey(heading));
        else outline.closed.delete(outlineKey(heading));
    }
    rebuildPanes();
}

// A heading dragged in the tree (MaxMark's): a line between the headings where its section will go -- before the heading
// below the line, or at the end of the document -- and letting go puts it there (the editor's `moveSectionTo`), its
// headings keeping their levels; Escape while dragging leaves it where it was.
function beginOutlineDrag(heading, event) {
    if (event.button !== 0 || outline.editing || !canFormat()) return;
    const from = { x: event.clientX, y: event.clientY };
    let line = null, before = null;
    const rows = () => headings.filter((each) => !each.hidden && each.row);
    const move = (moved) => {
        if (!line && Math.hypot(moved.clientX - from.x, moved.clientY - from.y) < 5) return;
        line ??= el('div', 'outline-drop');
        const shown = rows(), below = shown.find((each) => moved.clientY < each.row.getBoundingClientRect().top +
            each.row.getBoundingClientRect().height / 2);
        before = below ?? null;
        if (below) below.row.before(line);
        else outlineList.append(line);
    };
    const stop = (dropped) => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('keydown', escape, true);
        if (!line) return;
        line.remove();
        outline.dragged = true; // (the click that follows is no pick)
        setTimeout(() => (outline.dragged = false));
        if (!dropped) return;
        const editor = ed();
        editor.view.setCaret(pos(heading.paragraph, 0)); // (the caret with the heading, which goes with its text)
        if (editor.moveSectionTo(heading.paragraph, before ? before.paragraph : editor.view.paragraphCount)) {
            pickOnly(editor.view.caret.paragraph);
        }
        refresh();
        later(0);
    };
    const up = () => stop(true);
    const escape = (key) => {
        if (key.key !== 'Escape') return;
        key.preventDefault();
        key.stopPropagation();
        stop(false);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.addEventListener('keydown', escape, true);
}

// ---- The Outline as an outliner (MaxMark's outline panel; "The Outline's commands, in parts", Part 2) -----------------

// The headings picked in the Outline (their paragraphs), the one its keys move from, the one Shift picks from, and the
// heading whose text is being edited there.
const outline = { picked: new Set(), cursor: null, anchor: null, editTimer: 0, editing: null, closed: new Set(),
    dragged: false };
const outlineList = $('outline-list');
outlineList.tabIndex = 0;

const picked = () => [...outline.picked].sort((a, b) => a - b);

function showPicked() {
    for (const heading of headings) heading.row?.classList.toggle('picked', outline.picked.has(heading.paragraph));
}

function pickOnly(paragraph) {
    outline.picked = new Set([paragraph]);
    outline.cursor = outline.anchor = paragraph;
    showPicked();
}

// To a heading from the Outline: the caret at it, the text scrolled to it; the keyboard in the Outline, or with `focus`
// in the text (MaxMark's: a click, and the arrows, keep it in the outline; Enter takes it to the text).
function toHeading(heading, focus = false) {
    const editor = ed(), at = pos(heading.paragraph, 0);
    editor.view.setCaret(at);
    editor.view.scrollToLineAt(at, 12);
    if (focus) editor.focus();
    else outlineList.focus();
}

// A click on a heading of the Outline: it picked, and gone to; with Ctrl, picked or not besides the others; with Shift,
// the headings from the one picked last to it. A second click on the one picked, not a double click, edits it.
function pickHeading(heading, event) {
    const p = heading.paragraph;
    clearTimeout(outline.editTimer);
    if (outline.dragged) return;
    if (event.ctrlKey || event.metaKey) {
        if (outline.picked.has(p) && outline.picked.size > 1) outline.picked.delete(p);
        else outline.picked.add(p);
        outline.anchor = p;
    } else if (event.shiftKey && outline.anchor !== null) {
        const [a, b] = [outline.anchor, p].sort((x, y) => x - y);
        outline.picked = new Set(headings.filter((each) => each.paragraph >= a && each.paragraph <= b)
            .map((each) => each.paragraph));
    } else {
        const again = outline.picked.size === 1 && outline.picked.has(p) && event.detail === 1;
        outline.picked = new Set([p]);
        outline.anchor = p;
        if (again) outline.editTimer = setTimeout(() => editHeadline(heading), 450);
    }
    outline.cursor = p;
    showPicked();
    toHeading(heading);
}

// The Outline's keys (MaxMark's): Up and Down from heading to heading, the text with them (Shift: the headings between
// picked), Home and End, Enter to the text, F2 Edit Headline, Alt+Shift+Left and Right Promote and Demote, Alt+Shift+Up
// and Down Move, Ctrl+C and Ctrl+X Copy and Cut Section, Ctrl+Z and Ctrl+Y the document's Undo and Redo.
outlineList.addEventListener('keydown', (event) => {
    if (outline.editing || dialogOpen() || menus.isOpen) return;
    const shown = headings.filter((heading) => !heading.hidden); // (those of the tree in sight)
    const at = shown.findIndex((heading) => heading.paragraph === outline.cursor), key = event.key;
    const step = { ArrowDown: 1, ArrowUp: -1 }[key];
    const moving = event.altKey && event.shiftKey && !event.ctrlKey && !event.metaKey;
    const control = (event.ctrlKey || event.metaKey) && !event.altKey;
    if (moving && (key === 'ArrowLeft' || key === 'ArrowRight')) act(() => sectionLevels(key === 'ArrowLeft' ? -1 : 1));
    else if (moving && step) act(() => moveSections(step));
    else if (!event.altKey && !control && (step || key === 'Home' || key === 'End')) {
        if (!shown.length) return;
        const to = key === 'Home' ? 0 : key === 'End' ? shown.length - 1
            : Math.max(0, Math.min(shown.length - 1, at < 0 ? 0 : at + step));
        const target = shown[to];
        outline.cursor = target.paragraph;
        if (event.shiftKey && outline.anchor !== null) {
            const [a, b] = [outline.anchor, target.paragraph].sort((x, y) => x - y);
            outline.picked = new Set(headings.filter((each) => each.paragraph >= a && each.paragraph <= b)
                .map((each) => each.paragraph));
        } else {
            outline.picked = new Set([target.paragraph]);
            outline.anchor = target.paragraph;
        }
        showPicked();
        toHeading(target);
        target.row?.scrollIntoView({ block: 'nearest' });
    } else if (key === 'Enter' && at >= 0) toHeading(shown[at], true);
    else if (key === 'F2' && at >= 0) editHeadline(shown[at]);
    else if (control && /^[cx]$/i.test(key)) act(() => copySections(key.toLowerCase() === 'x'));
    else if (control && /^[zy]$/i.test(key)) act(() => (key.toLowerCase() === 'z' ? ed().undo() : ed().redo()));
    else return;
    event.preventDefault();
});

// Promote (`by` -1) and Demote (1) the headings picked, each with its section.
function sectionLevels(by) {
    const list = picked();
    if (list.length) return by < 0 ? ed().promoteSection(list) : ed().demoteSection(list);
    return false;
}

// Move Up (`by` -1) or Down (1) the heading picked, with its section; it stays picked, where it is now.
function moveSections(by) {
    const list = picked();
    if (list.length !== 1) return;
    const editor = ed();
    editor.view.setCaret(pos(list[0], 0)); // (the caret with the heading, which goes with its text)
    if (editor.moveSection(list[0], by)) pickOnly(editor.view.caret.paragraph);
}

// Copy Section and Cut Section on the headings picked: one, as a copy or a cut of it selected would (the selection left
// as it was after a copy, MaxMark's); several, their Markdown one after another (MaxMark's SectionsMarkdown), the cut
// deleting them once the clipboard has them.
async function copySections(cut) {
    const editor = ed(), list = picked();
    if (!list.length) return;
    if (list.length === 1) {
        const was = editor.selection;
        if (!editor.selectSection(list[0])) return;
        if (cut) editor.view.cut();
        else {
            editor.view.copy();
            editor.select(was.anchor, was.caret);
        }
        return;
    }
    const markdown = editor.sectionsMarkdown(list);
    if (!markdown) return;
    try {
        await navigator.clipboard.writeText(markdown);
    } catch {
        await tell('The clipboard could not be used', 'The browser did not let this page put the sections on the clipboard.');
        return;
    }
    if (cut && canFormat()) editor.deleteSection(list);
}

// Edit Headline (MaxMark's: F2, or a second click on the heading picked): its text in a box in its row; Enter, or a click
// elsewhere, puts the change in the document as if typed there -- only what changed is replaced, so that the rest keeps
// its formatting -- one step of Undo; Escape leaves it as it was.
function editHeadline(heading) {
    if (!canFormat() || outline.editing || !heading.row) return;
    const input = el('input', 'outline-edit');
    input.value = heading.text === '(no text)' ? '' : heading.text;
    input.setAttribute('aria-label', 'The heading\'s text');
    outline.editing = heading;
    heading.row.replaceChildren(input);
    input.focus();
    input.select();
    let done = false;
    const finish = (keep) => {
        if (done) return;
        done = true;
        outline.editing = null;
        if (keep) renameHeading(heading, input.value);
        rebuildPanes();
        outlineList.focus();
    };
    input.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter' || event.key === 'Escape') {
            event.preventDefault();
            finish(event.key === 'Enter');
        }
    });
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('mousedown', (event) => event.stopPropagation());
    input.addEventListener('click', (event) => event.stopPropagation());
}

// A heading's text made `typed`: the part that differs, between what the two begin and end with alike, typed over it.
function renameHeading(heading, typed) {
    const view = ed().view, paragraph = view.getParagraph(heading.paragraph);
    if (!paragraph) return;
    const shown = shownOf(paragraph), whole = shown.text;
    const lead = whole.length - whole.trimStart().length, text = whole.trim(), now = typed.trim();
    if (now === text || !now) return;
    let a = 0;
    while (a < text.length && a < now.length && text[a] === now[a]) a++;
    let b = 0;
    while (b < text.length - a && b < now.length - a && text[text.length - 1 - b] === now[now.length - 1 - b]) b++;
    const from = lead + a, to = lead + text.length - b, middle = now.slice(a, now.length - b);
    const stretches = stretchesOf(shown, from, to);
    const piece = shown.pieces.find((each) => from >= each.at && from <= each.at + each.length);
    const index = piece ? piece.start + from - piece.at : paragraph.runs.reduce((sum, run) => sum + run.text.length, 0);
    allAtOnce(() => {
        if (stretches.length) replaceMatch(view, { paragraph: heading.paragraph, stretches }, middle);
        else view.typeOver(pos(heading.paragraph, index), pos(heading.paragraph, index), middle);
    });
}

// The picture a right click was on: `{ element, paragraph, start, after }`, its element, its paragraph of the view (its
// box's), and where its run starts and ends there (the picture is drawn after it); null for none.
let menuPicture = null;
function pictureOf(editor, target) {
    const element = target instanceof Element ? target.closest('.vtv-image') : null;
    const paragraph = element?.closest('.vtv-box')?._index;
    if (paragraph === undefined) return null;
    let at = 0;
    for (const run of editor.view.getParagraph(paragraph)?.runs ?? []) {
        const after = at + run.text.length;
        if (run.image && after === element._after) return { element, paragraph, start: at, after };
        at = after;
    }
    return null;
}

// A picture's right-click menu: its commands only, after Cut and Copy, as MaxMark's (its user's of 2026-10-03: "Only the
// picture's"); Rename, Relink and Delete Picture are of a picture's file, which a page has not.
const pictureMenu = () => [
    item('Cu_t', () => ed().view.cut(), { enabled: () => canEdit() && hasSelection() }),
    item('_Copy', () => ed().view.copy(), { enabled: hasSelection }),
    item('Copy _Picture', copyPicture, { enabled: () => !!menuPicture?.element.naturalWidth }),
];

// Copy Picture (MaxMark's, its user's TO-DO of 2026-12-01, "Copy Picture on Right-Click"): the picture itself on the
// clipboard, as PNG, which other programs paste as a picture (Copy puts its Markdown there); an SVG drawn at twice its
// size, as MaxMark's. The status bar says "Picture copied". A picture of another site that does not let a page read it
// cannot be copied, and is said so.
async function copyPicture() {
    const image = menuPicture?.element;
    if (!image?.naturalWidth) return;
    const src = image.currentSrc || image.src;
    const scale = /\.svg(?:[?#]|$)/i.test(src) || /^data:image\/svg/i.test(src) ? 2 : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    // (made as the clipboard is asked, so that the browser takes the ask as the user's click)
    const png = new Promise((resolve, reject) => {
        try {
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture made.'))), 'image/png');
        } catch (error) {
            reject(error); // (a picture of another site: the canvas may not be read)
        }
    });
    try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    } catch {
        const tainted = await png.then(() => false, () => true);
        await tell('Copy Picture', tainted ? 'The picture is of another site, which does not let this page copy it.'
            : 'The browser did not let this page put the picture on the clipboard.');
        return;
    }
    sayState('Picture copied', src);
}

const contextMenu = () => [
    item('Cu_t', () => ed().view.cut(), { enabled: () => canEdit() && hasSelection() }),
    item('_Copy', () => ed().view.copy(), { enabled: hasSelection }),
    item('_Paste', () => ed().view.paste(), { enabled: canEdit }),
    item('Paste as Plai_n Text', () => ed().view.paste({ plain: true }), { enabled: canEdit }),
    '-',
    item('_Undo', () => ed().undo(), { enabled: () => canEdit() && ed().canUndo }),
    item('_Redo', () => ed().redo(), { enabled: () => canEdit() && ed().canRedo }),
    '-',
    item('Insert _Image...', () => ed().promptImage(), { enabled: canFormat }),
    item('_Hyperlink...', () => ed().promptLink(), { enabled: canFormat }),
    item('Copy Link _Address', () => navigator.clipboard.writeText(linkAddressAtCaret()),
        { enabled: () => !!linkAtCaret() }),
    item('_Generate Internal Link', () => copyInternalLink(), { enabled: () => !ed().rawMode }),
    '-',
    { label: '_Table', items: [item('Insert Table...', insertTable, { enabled: hasMarks('table') }), ...tableItems(false)] },
];

// What the shortcuts' list says of the keys it does not hold, which are not to be changed (MaxMark's KeysNotListed).
const KEYS_NOT_LISTED = 'Not listed, and not to be changed: the arrows, Home, End, Page Up and Page Down (with Ctrl to ' +
    'go by words and to the ends of the document, with Shift to select), Backspace and Delete (with Ctrl, a word), ' +
    'Enter, Shift+Enter (a line break), Tab and Shift+Tab, Escape (closes the find bar), F10 (the menus), and the ' +
    'browser\'s own keys, which a page is not given (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab).';

// Help > Keyboard Shortcuts: every command's keys as they are now, to read.
async function keyboardShortcuts() {
    const rows = [];
    for (const command of SHORTCUT_COMMANDS) {
        const keys = shortcuts.keysOf(command.id);
        if (keys.length) rows.push([keys.join(', '), command.text]);
    }
    rows.push(
        ['Enter', 'A new paragraph; in a list, a new item'], ['Shift+Enter', 'A line break inside the paragraph'],
        ['Tab, Shift+Tab', 'At an item\'s start: in or out a level'], ['Ctrl and the mouse wheel', 'Zoom'],
        ['F10', 'The menus'], ['Escape', 'Closes the find bar'],
    );
    await showDialog({
        title: 'Keyboard Shortcuts', wide: true, content: tableOf(['Keys', 'Command'], rows),
        buttons: [{ label: 'Close', value: 'ok' }],
    });
}

// Tools > Keyboard Shortcuts (MaxMark's, its KeyboardShortcutsDialog): every command with its keys. Select one, press
// keys in the box (it says which command has them now), and Assign them to it: they are taken from the command that had
// them. Remove takes a command's keys away, Reset gives it back its own, and Reset All to Defaults gives every command
// its own again. Save As saves every command's keys in a file, and Load takes them from one. OK keeps what was changed
// (the `keys` setting), and the menus show the keys as they are now. A command whose keys are not its own has them in
// bold, with its own beside them under Default; Changed only lists just those.
async function editShortcuts() {
    const keys = shortcuts.clone();
    const box = el('div', 'shortcuts');
    const only = el('input');
    only.type = 'checkbox';
    const onlyLabel = el('label', 'shortcut-only');
    onlyLabel.append(only, ' Changed only');
    const list = el('div', 'shortcut-list');
    list.tabIndex = 0;
    const pressBox = el('input');
    pressBox.readOnly = true;
    pressBox.placeholder = 'Press keys here';
    pressBox.setAttribute('aria-label', 'The keys to assign: press them');
    const said = el('span', 'shortcut-said');
    const button = (label, title, run) => {
        const each = el('button', null, label);
        each.type = 'button';
        each.title = title;
        each.addEventListener('click', () => act(run));
        return each;
    };
    let chosen = SHORTCUT_COMMANDS[0]?.id ?? null, pressed = null;
    const assign = button('Assign', 'Gives the keys pressed to the command selected, taking them from the one that had them',
        () => {
            keys.assign(chosen, pressed);
            draw();
        });
    const remove = button('Remove', 'Takes every key from the command selected', () => {
        keys.clear(chosen);
        draw();
    });
    const reset = button('Reset', 'Gives the command selected its own keys again', () => {
        keys.reset(chosen);
        draw();
    });
    const resetAll = button('Reset All to Defaults', 'Gives every command its own keys again', () => {
        keys.resetAll();
        draw();
    });
    const saveAs = button('Save As...', 'Saves every command\'s keys in a file', async () => {
        const bytes = new TextEncoder().encode(keys.toJson());
        const name = `${APP_NAME} keyboard shortcuts.json`;
        if (!files.savesInPlace) return files.download(name, bytes, 'application/json');
        const handle = await files.pickSave(name, null, 'shortcuts');
        if (handle) await files.write(handle, bytes);
        return undefined;
    });
    const load = button('Load...', 'Takes every command\'s keys from a file saved here', async () => {
        const [file] = await files.pickFiles('shortcuts');
        if (!file) return;
        let named;
        try {
            named = keys.load(decodeBytes(file.bytes).text);
        } catch {
            named = 0;
        }
        if (!named) await tell('Load', `${file.name} is not a file of ${APP_NAME}'s keyboard shortcuts.`);
        draw();
    });
    const row = el('div', 'shortcut-row');
    row.append(pressBox, said);
    const buttons = el('div', 'shortcut-row');
    buttons.append(assign, remove, reset, resetAll, saveAs, load);
    box.append(onlyLabel, list, row, buttons, el('p', 'dialog-note', KEYS_NOT_LISTED));

    function draw() {
        const table = el('table', 'dialog-table');
        const head = el('tr');
        for (const heading of ['Command', 'Keys', 'Default']) head.append(el('th', null, heading));
        table.append(head);
        const shown = SHORTCUT_COMMANDS.filter((command) => !only.checked || keys.isChanged(command.id));
        if (!shown.some((command) => command.id === chosen)) chosen = shown[0]?.id ?? null;
        for (const command of shown) {
            const changed = keys.isChanged(command.id);
            const line = el('tr', [changed ? 'changed' : '', command.id === chosen ? 'chosen' : ''].join(' ').trim());
            line.append(el('td', null, command.text), el('td', null, keys.keysOf(command.id).join(', ')),
                el('td', null, changed ? keys.defaultKeysOf(command.id).join(', ') : ''));
            line.addEventListener('click', () => {
                chosen = command.id;
                draw();
            });
            table.append(line);
        }
        const top = list.scrollTop;
        list.replaceChildren(table);
        list.scrollTop = top;
        table.querySelector('tr.chosen')?.scrollIntoView({ block: 'nearest' });
        const owner = pressed ? keys.ownerOf(pressed) : null;
        said.textContent = !pressed ? '' : owner ? `Now: ${owner.text}` : 'Now: no command';
        assign.disabled = !chosen || !pressed || owner?.id === chosen;
        remove.disabled = !chosen || !keys.keysOf(chosen).length;
        reset.disabled = !chosen || !keys.isChanged(chosen);
        resetAll.disabled = !keys.hasChanges;
    }
    only.addEventListener('change', draw);
    // (the list from the keyboard: Up and Down, Home and End)
    list.addEventListener('keydown', (event) => {
        const shown = SHORTCUT_COMMANDS.filter((command) => !only.checked || keys.isChanged(command.id));
        const at = shown.findIndex((command) => command.id === chosen);
        const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: shown.length - 1 }[event.key];
        if (to === undefined || !shown.length) return;
        event.preventDefault();
        chosen = shown[Math.max(0, Math.min(shown.length - 1, to))].id;
        draw();
    });
    // (the box takes the keys pressed, all but Tab and Escape, which leave it and the dialog as ever)
    pressBox.addEventListener('keydown', (event) => {
        if ((event.key === 'Tab' || event.key === 'Escape') && !event.ctrlKey && !event.altKey && !event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(event.key)) return;
        pressed = shortcutOf(event);
        pressBox.value = pressed ?? '';
        draw();
        if (!pressed) said.textContent = 'Not a shortcut: a key with Ctrl or Alt, or a function key';
    });
    draw();
    const answer = await showDialog({
        title: 'Keyboard Shortcuts', wide: true, content: box, focus: list,
        buttons: [{ label: 'OK', value: 'ok' }, { label: 'Cancel', value: '' }],
    });
    if (answer !== 'ok') return;
    shortcuts = keys;
    const changed = keys.overrides();
    keep({ keys: Object.keys(changed).length ? changed : null });
    showShortcutKeys();
}

function about() {
    return tell(`About ${APP_NAME}`,
        `${APP_NAME} is an example of what a page can make of MarkdownEditor.Web, a WYSIWYG Markdown editor for web ` +
        'pages. Its window is laid out as those of MaxMark and MarkPad are, the Markdown editors for Windows. It is ' +
        'neither of them, and it is not a product.\n\n' +
        'Each tab is an editor of its own. The menus, the toolbar, the tabs, the panes, the find bar and the status bar ' +
        'are this page\'s, in the order MaxMark and MarkPad have them, and every item of them does something here.\n\n' +
        'What MaxMark and MarkPad have and this page leaves out: books, exporting as RTF, Word or an e-book, importing, ' +
        'stylesheets, earlier versions, spelling, and bookmarks kept with a file.');
}

// ---- Starting ------------------------------------------------------------------------------------------------------

const menus = new Menus($('menubar'), MENUS, { blocked: dialogOpen });

// The page's keys, wherever the keyboard is: in the text, in the find bar, on a button. (The menus' own keys come first,
// while one is open; a dialog's are its own.)
document.addEventListener('keydown', (event) => {
    if (dialogOpen() || menus.isOpen || !active) return;
    if (event.key === 'Escape' && find.open) {
        hideFind();
        return;
    }
    // (a key of the editor's own, its command's still, is left to the editor, in the text; a key of no command now,
    // that was one's, does nothing)
    const key = shortcutOf(event);
    const owner = key && shortcuts.ownerOf(key);
    if (!key || (owner ? owner.item.editorKeys && shortcuts.defaultKeysOf(owner.id).includes(key)
        : !shortcuts.isDefaultOfAny(key))) return;
    if (owner?.item.fallsThrough && owner.item.enabled && !owner.item.enabled()) return; // (to the text: Delete Row's)
    event.preventDefault();
    event.stopPropagation();
    if (owner && (!owner.item.enabled || owner.item.enabled())) owner.item.run();
}, true);

document.addEventListener('fullscreenchange', refresh);

buildToolbar();
layoutWindow();
applyTheme();

// (the window opens with WebMark's tour, a document more involved than the editor's sample, which shows what WebMark
// does -- the user, 2026-12-06: "The text sample in it should be more involved than the one in The Editor" -- as a
// document not saved in a file; with nothing, if it cannot be read)
const tourUrl = new URL('tour.md', import.meta.url).href;
const tour = await fetch(tourUrl).then((response) => (response.ok ? response.text() : null)).catch(() => null);
if (tour === null) newDoc();
else createDoc({ name: 'tour.md', text: tour, source: tourUrl, imageBase: new URL('./', tourUrl).href });
offerRecovery().then(reopenLastDocuments);

// (for whoever drives the page: a test, the console)
window.webmark = { docs, get active() { return active; }, settings, find, menus };
