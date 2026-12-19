// MarkdownEditor: the WYSIWYG Markdown editor as a component a page plugs in. It puts a VirtualTextView (and, if wanted,
// a toolbar) into an element of the page, shows the Markdown it is given as formatted text, and edits the Markdown as
// the user edits what they see. The page reads the Markdown back with `value` (or `getMarkdown()`), and is told of each
// change ('change').
//
//   const editor = new MarkdownEditor(document.querySelector('#editor'), { markdown: '# Hello', theme: 'dark' });
//   editor.addEventListener('change', () => save(editor.value));

import { VirtualTextView, GutterContent, refuseDrops, picturesIn } from './view/VirtualTextView.js';
import { MarkdownController } from './markdown/controller.js';
import { MarkdownStyleProvider, RawStyleProvider } from './markdown/styleProvider.js';
import { RawMode, rawToSource, rawFromSource } from './markdown/rawView.js';
import { SuggestionList } from './suggest.js';
import { SHORTEST, loadEmoji, loadedEmoji, suggestEmoji, usedEmoji } from './emojiNames.js';
import { MarkdownState } from './markdown/state.js';
import { sectionRange, sectionsMarkdown, insertImages } from './markdown/blocks.js';
import { linkPreview, headingOfLink } from './markdown/linkPreview.js';
import { textStartOf, wikiParagraph, shownLine, headingSlug } from './markdown/wikiLinks.js';
import { SelectionBar } from './selectionBar.js';
import { CALLOUT_KINDS, calloutTitle } from './markdown/callouts.js';
import { symbolOf } from './markdown/symbols.js';
import { DEFAULT_CORRECTIONS, correctionsOf, correctionOf } from './markdown/autoCorrect.js';
import { suggestDates, dateText } from './naturalDates.js';
import { frontMatterOf, frontMatterEdit } from './markdown/parser.js';
import { lineChanges } from './markdown/diff.js';
import { SourceBookmarks } from './markdown/bookmarks.js';
import { CodeLanguages } from './markdown/highlighting.js';

// A document's name as a link's address: spaces, parentheses and percent signs escaped (`Project%20Plan.md`).
const linkAddress = (name) =>
    name.replace(/%/g, '%25').replace(/ /g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29');

const CSS = `
.mde { display: flex; flex-direction: column; box-sizing: border-box; height: 100%; min-height: 200px;
  border: 1px solid var(--mde-line); border-radius: 8px; overflow: hidden; background: var(--mde-bg); color: var(--mde-ink); }
.mde-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; padding: 4px 6px;
  border-bottom: 1px solid var(--mde-line); background: var(--mde-bar); }
.mde-toolbar button { all: unset; box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center;
  min-width: 30px; height: 30px; padding: 0 6px; border-radius: 6px; cursor: pointer; color: var(--mde-ink);
  font: 600 13px system-ui, -apple-system, "Segoe UI", sans-serif; }
.mde-toolbar button:hover { background: var(--mde-hover); }
.mde-toolbar button:focus-visible { outline: 2px solid var(--mde-accent); outline-offset: -2px; }
.mde-toolbar button[aria-pressed="true"] { background: var(--mde-pressed); color: var(--mde-accent); }
.mde-toolbar button:disabled { opacity: 0.4; cursor: default; }
.mde-toolbar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;
  stroke-linejoin: round; }
.mde-toolbar .mde-zoom { min-width: 48px; font-weight: 500; font-variant-numeric: tabular-nums; }
.mde-toolbar .mde-sep { width: 1px; height: 20px; margin: 0 4px; background: var(--mde-line); }
.mde-toolbar select { font: 13px system-ui, sans-serif; height: 28px; border: 1px solid var(--mde-line); border-radius: 6px;
  background: var(--mde-bg); color: var(--mde-ink); padding: 0 4px; }
.mde-body { position: relative; flex: 1; min-height: 0; }
.mde-body > .vtv { position: absolute; inset: 0; min-height: 0; }
`;

let injected = false;
function injectStyles() {
    if (injected || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    injected = true;
}

const ICONS = {
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    strong: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7z"/><path d="M7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
    em: '<path d="M19 4h-9"/><path d="M14 20H5"/><path d="M15 4 9 20"/>',
    underline: '<path d="M6 4v6a6 6 0 0 0 12 0V4"/><path d="M4 21h16"/>',
    strike: '<path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><path d="M4 12h16"/>',
    highlight: '<path d="M14 3l7 7-10 10H6v-5z"/><path d="M4 22h16"/>', // (a highlighter, MaxPad's)
    code: '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    quote: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.76-2-2-2H4c-1.25 0-2 .75-2 1.97V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2' +
        '-2 2s-1 .01-1 1.03V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.76-2-2-2h-4c-1.25 0-2 .75-2 1.97V11' +
        'c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>',
    bullet: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/>' +
        '<circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
    number: '<path d="M10 6h11"/><path d="M10 12h11"/><path d="M10 18h11"/>' +
        '<path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/>',
    task: '<rect x="3" y="5" width="6" height="6" rx="1"/><path d="m3 17 2 2 4-4"/>' +
        '<path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
    codeblock: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m10 9-3 3 3 3"/><path d="m14 15 3-3-3-3"/>',
    rule: '<path d="M3 12h18"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>' +
        '<path d="M9 3v18"/><path d="M15 3v18"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>' +
        '<path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/>' +
        '<path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    marks: '<path d="M13 4v16"/><path d="M17 4v16"/><path d="M19 4H9.5a4.5 4.5 0 0 0 0 9H13"/>',
    numbers: '<path d="M4 9h16"/><path d="M4 15h16"/><path d="M10 3 8 21"/><path d="M16 3l-2 18"/>',
    types: '<path d="M4 6h9"/><path d="M4 12h6"/><path d="M4 18h9"/><path d="M16 9l3 3-3 3"/>',
    outline: '<path d="m4 6 3 3 3-3"/><path d="M13 7h7"/><path d="m5 14 3 3-3 3"/><path d="M13 17h7"/>',
    zoomout: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/>',
    zoomin: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/><path d="M8 11h6"/><path d="M11 8v6"/>',
    raw: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/>' +
        '<path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>',
};

/** The toolbar's items, in order ('|' a separator): what `toolbar: true` shows. */
export const DEFAULT_TOOLBAR = ['undo', 'redo', '|', 'block', '|', 'strong', 'em', 'underline', 'strike', 'highlight',
    'code', '|', 'quote', 'bullet', 'number', 'task', 'codeblock', '|', 'link', 'image', 'table', 'rule', '|', 'marks',
    'numbers', 'types', 'raw', '|', 'zoomout', 'zoom', 'zoomin'];
// (the toolbar's 'outline' item, collapsible headings on or off, is not in it: a page offers it if it wants to)

// (what the raw Markdown view leaves on: the rest of the toolbar formats, which the source shown as it is has none of)
const RAW_ITEMS = new Set(['undo', 'redo', 'marks', 'numbers', 'types', 'outline', 'raw', 'zoomout', 'zoom', 'zoomin']);

// (the toolbar's switches of the view, which are on in a read-only document too)
const VIEW_ITEMS = new Set(['marks', 'numbers', 'types', 'outline', 'raw', 'zoomout', 'zoom', 'zoomin']);

// (the zoom buttons' step, in percent of the text's own size, and the view's limits: 25% to 500%)
const ZOOM_STEP = 10, MIN_ZOOM = 0.25, MAX_ZOOM = 5;

const LABELS = {
    undo: 'Undo (Ctrl+Z)', redo: 'Redo (Ctrl+Y)', strong: 'Bold (Ctrl+B)', em: 'Italic (Ctrl+I)', underline: 'Underline (Ctrl+U)',
    strike: 'Strikethrough (Ctrl+Shift+X)', highlight: 'Highlight (Ctrl+Shift+H)', code: 'Inline code (Ctrl+`)',
    quote: 'Quote (Ctrl+Shift+Q)',
    bullet: 'Bullet list (Ctrl+Shift+8, Ctrl+-)', number: 'Numbered list (Ctrl+Shift+7)', task: 'Task list (Ctrl+Shift+9)',
    codeblock: 'Code block (Ctrl+Shift+C)', link: 'Link (Ctrl+K)', image: 'Picture', table: 'Table',
    rule: 'Horizontal line (Ctrl+Shift+L)', marks: 'Paragraph marks', block: 'Paragraph or heading (Ctrl+0 to Ctrl+6)',
    raw: 'Markdown source (Ctrl+Shift+R, Shift+F12)', numbers: 'Paragraph numbers', types: 'Paragraph types',
    outline: 'Outline marks (fold what a heading heads)', zoomout: 'Zoom out', zoomin: 'Zoom in',
    zoom: 'Zoom (click for 100%; Ctrl+wheel zooms too)',
};

// (the formatting bar's buttons, MaxPad's SelectionBar's: Bold, Italic, Hyperlink, Heading 2 and Bullet List, the
// toolbar's icons and labels; Heading 2's, which the toolbar has not, MaxPad's)
const SELECTION_BAR = ['strong', 'em', 'link', 'h2', 'bullet'];
const SELECTION_BAR_H2 = {
    label: 'Heading 2 (Ctrl+2)',
    icon: '<path d="M4,4 V20 M14,4 V20 M4,12 H14 M17,20 H22 C22,17 17,17 17,14.5 C17,12 22,12 22,14.5"/>',
};

const BLOCK_OPTIONS = [['paragraph', 'Paragraph'], ['h1', 'Heading 1'], ['h2', 'Heading 2'], ['h3', 'Heading 3'],
    ['h4', 'Heading 4'], ['h5', 'Heading 5'], ['h6', 'Heading 6']];

// The commands by their names, each a function of the editor: the one list of the names there are. `execute` runs them
// from it, and the toolbar asks it whether an item's name is a command (`MarkdownEditor.isCommand`), so that the two
// cannot differ: a name that is not here is a button shown disabled, and `execute` throws for it.
// The commands that "/" lists (MaxPad's, its 18134b1; its user's answer: "It lists blocks only in Free, and every
// command in PRO" -- here, with no Pro, all): the blocks first, as MaxPad lists them, then the other commands, each with
// its key. `also`: other words it is found by ("/h2", "/image"); `later`: it asks the user first, a step of its own;
// `block`: one of the blocks, which stay when a page gives its own commands in place of the others (`pageCommands`).
const SLASH_COMMANDS = [
    ...[1, 2, 3, 4, 5, 6].map((level) => ({ label: `Heading ${level}`, also: `h${level}`, detail: `Ctrl+${level}`,
        block: true, run: (editor) => editor.setHeadingLevel(level) })),
    { label: 'Paragraph', detail: 'Ctrl+0', block: true, run: (editor) => editor.makeParagraph() },
    { label: 'Bullet List', detail: 'Ctrl+-', block: true, run: (editor) => editor.setBlockType('bullet') },
    { label: 'Numbered List', also: 'ordered', detail: 'Ctrl+Shift+7', block: true,
        run: (editor) => editor.setBlockType('number') },
    { label: 'Task List', also: 'checkbox todo', detail: 'Ctrl+Shift+9', marks: 'task', block: true,
        run: (editor) => editor.setBlockType('task') },
    { label: 'Quote', also: 'blockquote', detail: 'Ctrl+Shift+Q', block: true,
        run: (editor) => editor.setBlockType('quote') },
    { label: 'Code Block', also: 'fences', detail: 'Ctrl+Shift+C', block: true,
        run: (editor) => editor.setBlockType('code') },
    { label: 'Horizontal Line', also: 'rule divider', detail: 'Ctrl+Shift+L', block: true,
        run: (editor) => editor.insertRule() },
    { label: 'Table of Contents', also: 'toc contents', block: true, run: (editor) => editor.insertToc() },
    { label: 'Table', marks: 'table', block: true, run: (editor) => editor.insertTable() },
    { label: 'Picture', also: 'image', block: true, run: (editor) => editor.promptImage(), later: true },
    { label: 'Bold', also: 'strong', detail: 'Ctrl+B', run: (editor) => editor.toggleInline('strong') },
    { label: 'Italic', also: 'emphasis', detail: 'Ctrl+I', run: (editor) => editor.toggleInline('em') },
    { label: 'Underline', detail: 'Ctrl+U', marks: 'underline', run: (editor) => editor.toggleInline('underline') },
    { label: 'Strikethrough', detail: 'Ctrl+Shift+X', marks: 'strike', run: (editor) => editor.toggleInline('strike') },
    { label: 'Highlight', also: 'mark', detail: 'Ctrl+Shift+H', marks: 'highlight',
        run: (editor) => editor.toggleInline('highlight') },
    { label: 'Inline Code', detail: 'Ctrl+`', run: (editor) => editor.toggleInline('code') },
    { label: 'Subscript', marks: 'sub', run: (editor) => editor.toggleInline('sub') },
    { label: 'Superscript', marks: 'sup', run: (editor) => editor.toggleInline('sup') },
    { label: 'Link', also: 'hyperlink', detail: 'Ctrl+K', run: (editor) => editor.promptLink(), later: true },
    { label: 'Footnote', also: 'note', marks: 'footnote', run: (editor) => editor.insertFootnote() },
    { label: 'Raw Markdown', also: 'source', detail: 'Ctrl+Shift+R, Shift+F12', run: (editor) => editor.toggleRawMode() },
    { label: 'Paragraph Marks', run: (editor) => void (editor.showFormattingMarks = !editor.showFormattingMarks) },
    { label: 'Paragraph Numbers', run: (editor) => void (editor.showParagraphNumbers = !editor.showParagraphNumbers) },
    { label: 'Paragraph Types', run: (editor) => void (editor.showParagraphTypes = !editor.showParagraphTypes) },
    { label: 'Zoom In', run: (editor) => editor.zoomIn() },
    { label: 'Zoom Out', run: (editor) => editor.zoomOut() },
    { label: 'Actual Size', also: 'zoom', run: (editor) => editor.resetZoom() },
    // (a callout of each kind, as MaxPad's list has Paragraph > Callout's: "/tip", "/callout"; last, so that "/" alone
    // lists the others first)
    ...CALLOUT_KINDS.map(({ name }) => ({ label: `Callout: ${calloutTitle(name)}`, also: `${name} callout`,
        marks: 'callout', run: (editor) => editor.makeCallout(name) })),
];

// Whether what is typed after "/" finds a command: a word of its name or of its other words begins with it, or its name
// written as one word does ("/numberedl"). Letters and digits only, any case.
function slashMatches(command, query) {
    if (!query) return true;
    const q = query.toLowerCase();
    const words = `${command.label} ${command.also ?? ''}`.toLowerCase().split(/\s+/);
    return words.some((word) => word.startsWith(q)) || command.label.toLowerCase().replace(/\s+/g, '').startsWith(q);
}

// The marks each flavor has not, whose commands are off in a document of it (MaxPad's a8d914b).
const NOT_IN_FLAVOR = {
    gfm: new Set(['highlight', 'underline', 'sub', 'sup', 'footnote']),
    commonmark: new Set(['highlight', 'underline', 'sub', 'sup', 'strike', 'table', 'task', 'callout', 'footnote']),
};

const COMMANDS = new Map([
    ...['strong', 'em', 'highlight', 'underline', 'strike', 'code', 'sub', 'sup'].map(
        (format) => [format, (editor) => editor.toggleInline(format)]),
    ...[1, 2, 3, 4, 5, 6].map((level) => ['h' + level, (editor) => editor.setHeadingLevel(level)]),
    ['paragraph', (editor) => editor.makeParagraph()],
    ...['quote', 'bullet', 'number', 'task'].map((type) => [type, (editor) => editor.setBlockType(type)]),
    ['undo', (editor) => editor.undo()],
    ['redo', (editor) => editor.redo()],
    ['codeblock', (editor) => editor.setBlockType('code')],
    ['rule', (editor) => editor.insertRule()],
    ['table', (editor) => editor.insertTable()],
    ['link', (editor) => editor.promptLink()],
    ['image', (editor) => editor.promptImage()],
    ['marks', (editor) => void (editor.showFormattingMarks = !editor.showFormattingMarks)],
    ['numbers', (editor) => void (editor.showParagraphNumbers = !editor.showParagraphNumbers)],
    ['types', (editor) => void (editor.showParagraphTypes = !editor.showParagraphTypes)],
    ['outline', (editor) => void (editor.showOutline = !editor.showOutline)],
    ['zoomin', (editor) => editor.zoomIn()],
    ['zoomout', (editor) => editor.zoomOut()],
    ['zoom', (editor) => editor.resetZoom()],
    ['collapseAll', (editor) => editor.collapseAll()],
    ['expandAll', (editor) => editor.expandAll()],
    ['raw', (editor) => editor.toggleRawMode()],
]);

export class MarkdownEditor extends EventTarget {
    /**
     * @param {HTMLElement|string} target The element (or a selector of it) the editor goes into; it fills it.
     * @param {object} [options] { markdown, theme ('light' | 'dark' | a theme object), toolbar (true, false, or a list
     *   of DEFAULT_TOOLBAR's items and the page's own buttons: `toolbarItems`), readOnly, revealSyntax (the syntax
     *   at the caret shown; true by default), revealUnfocused (shown while the editor has no focus too; false by default), showFormattingMarks,
     *   imageBase (the URL relative pictures are loaded from), openLinks (Ctrl+click opens a link in a new tab; true
     *   by default), prompt (an async function (question, value) asking the user for a link's or a picture's
     *   address; window.prompt by default), rawMode (start in the raw Markdown view), showParagraphNumbers (each
     *   paragraph's number in a gutter left of the text), showParagraphTypes (each paragraph's type there),
     *   showOutline (headings that can be collapsed: the marks beside them there that fold what they head; false by
     *   default, the page's to offer), screenReader ('auto', the default, 'on' or 'off': `screenReader`),
     *   typewriterScrolling (the caret's line held at the middle as you type: `typewriterScrolling`; false by default),
     *   selectionBar (a bar of formats beside a selection made with the mouse: `selectionBar`; true by default),
     *   copyMarkdown (Copy puts the Markdown alone on the clipboard, without its HTML: `copyMarkdown`; false by
     *   default), copyTextAsItReads (Copy gives programs that take plain text the text as it reads, not the Markdown:
     *   `copyTextAsItReads`; false by default), emojiSuggestions (":" and two letters of a name list emoji: `emojiSuggestions`; true by
     *   default), dateSuggestions ("@" and a day said in English list dates: `dateSuggestions`; true by default),
     *   showFrontMatter (the YAML between "---" at the top of the document shown: `showFrontMatter`; false by
     *   default), focusMode (every paragraph but the one being written faded: `focusMode`; false by default),
     *   readNote (a function giving the Markdown of a note by its name, for Obsidian's `![[Note]]` and a link's
     *   preview: `readNote`),
     *   vimKeys (Vim's keys: `vimKeys`; false by default), pageCommands (the page's commands, which "/" lists
     *   after the blocks in place of the editor's others: `pageCommands`), codeLanguages (languages of the page's own
     *   for blocks of code, in MaxPad's JSON form: `codeLanguages`), savePicture (an async function given a picture
     *   pasted or dropped, which keeps it where the page keeps its files and answers with its address: `savePicture`),
     *   loadPicture (an async function given a picture's address, which answers with a URL to show it from:
     *   `loadPicture`) }
     */
    constructor(target, options = {}) {
        super();
        injectStyles();
        const host = typeof target === 'string' ? document.querySelector(target) : target;
        if (!host) throw new Error('MarkdownEditor: no element to put the editor in.');
        this.options = { toolbar: true, openLinks: true, ...options };
        this.host = host;
        this.root = document.createElement('div');
        this.root.className = 'mde';
        this.body = document.createElement('div');
        this.body.className = 'mde-body';
        this.root.append(this.body);
        // (a file dropped on the toolbar is not opened in place of the page either: the view refuses drops on itself)
        for (const [type, handler] of refuseDrops()) this.root.addEventListener(type, handler);
        // (but pictures, where the page keeps them: `savePicture`)
        this.root.addEventListener('dragover', (event) => this._onPictureDrag(event));
        this.root.addEventListener('drop', (event) => this._onPictureDrop(event));
        host.append(this.root);
        this._pictureUrls = new Map(); // (the pictures the page gave a URL to show them from: `savePicture`, `loadPicture`)
        this._askedPictures = new Set(); // (the addresses `loadPicture` was asked for)

        this.styles = new MarkdownStyleProvider(this.options.theme ?? 'light');
        this.styles.hideFrontMatter = this.options.showFrontMatter !== true;
        this.view = new VirtualTextView(this.body, {
            styleProvider: this.styles, readOnly: this.options.readOnly, acceptsTab: true,
            showFormattingMarks: this.options.showFormattingMarks, label: this.options.label ?? 'Markdown editor',
            leftGutterContent: (this.options.showParagraphNumbers ? GutterContent.ParagraphNumbers : GutterContent.None) |
                (this.options.showParagraphTypes ? GutterContent.StyleNames : GutterContent.None) |
                (this.options.showOutline === true ? GutterContent.Outline : GutterContent.None),
            padding: this.options.padding ?? [16, 24, 24, 24],
            typewriterScrolling: this.options.typewriterScrolling === true,
            focusMode: this.options.focusMode === true,
            vimKeys: this.options.vimKeys === true,
            foldHiddenParagraphs: true, // (front matter's lines, while they are hidden: `showFrontMatter`)
            columnResizing: true, // (a table's columns dragged wider or narrower: the controller writes the dashes)
        });
        this.view.imageResolver = (src) => this._pictureUrl(src);
        if (this.options.imageBase) this.imageBase = this.options.imageBase;
        // (a paste of pictures and no text, where the page keeps pictures: before the controller and the raw view see it)
        this.view.addEventListener('editcommand', (event) => {
            const { command, text, pictures } = event.detail;
            if (command !== 'paste' || text || !pictures?.length || typeof this.options.savePicture !== 'function') return;
            event.preventDefault();
            event.stopImmediatePropagation();
            this._putPictures(pictures, 'paste');
        });
        this.controller = new MarkdownController(this.view, {
            markdown: this.options.markdown ?? '', revealSyntax: this.options.revealSyntax !== false,
            revealUnfocused: this.options.revealUnfocused === true, copyMarkdown: this.options.copyMarkdown === true,
            copyTextAsItReads: this.options.copyTextAsItReads === true,
            // (where a copy's HTML reads relative pictures and links from: the pictures' own base, made whole)
            copyBase: () => (this._imageBase ? new URL(this._imageBase, location.href).href : null),
            // (an Obsidian note embedded, `![[Note]]`: its Markdown, as the page gives it)
            readNote: (name) => (typeof this.options.readNote === 'function' ? this.options.readNote(name) : null),
            // (the languages its blocks of code are highlighted in: the page's own and the built-in ones)
            languages: this.options.codeLanguages?.length ? new CodeLanguages(this.options.codeLanguages) : null,
        });
        // (the bookmarks: places in the source, moved with its text, marked beside their paragraphs)
        this._bookmarks = new SourceBookmarks();
        this.controller.addEventListener('sourceedit', (event) => this._bookmarks.edited(event.detail));
        this._bookmarks.addEventListener('change', () => this._markBookmarks());
        this.view.paragraphMarkLabel = (index) => this._bookmarkNames(index);
        this._applyAutoCorrect();
        this.raw = new RawMode(this.view, this.controller, new RawStyleProvider(this.styles));
        // (screen reader mode, 'auto': on while the main pointer is a fine one, a mouse's, and so as that changes)
        this._finePointer = typeof matchMedia === 'function' ? matchMedia('(pointer: fine)') : null;
        this._onPointerChange = () => this._applyScreenReader();
        this._finePointer?.addEventListener?.('change', this._onPointerChange);
        this.screenReader = this.options.screenReader ?? 'auto';
        this._rawChanges = 0; // (the edits made in the raw view, which `version` counts as well)
        this._applyThemeColors();
        this._buildToolbar();
        this._bindKeys();
        this._bindSuggestions();
        this._bindSelectionBar();
        const changed = () => {
            this._refreshToolbar();
            if (this._comparison) this._markComparison(); // (what is typed marked as it is typed)
            this._markBookmarks();
            this.dispatchEvent(new Event('change'));
            this.options.onChange?.(this);
        };
        const moved = () => {
            this._refreshToolbar();
            this.dispatchEvent(new Event('selectionchange'));
        };
        this.controller.addEventListener('change', changed);
        this.controller.addEventListener('selectionchange', moved);
        // (in the raw view the edits and the moves are the view's own)
        this.view.addEventListener('documentchange', () => {
            // (not the lines given the looks of their kinds again, which changes no text: `RawMode.restyle`)
            if (!this.raw.isOn || this.view.version === this.raw.session.loadedVersion ||
                this.view.version === this.raw.session.styledVersion) return;
            this._rawChanges++;
            changed();
        });
        this.view.addEventListener('selectionchange', () => {
            if (this.raw.isOn) moved();
        });
        // (the browser's own Undo and Redo, which the controller takes outside the raw view)
        this.view.addEventListener('undo', () => this.raw.isOn && this.undo());
        this.view.addEventListener('redo', () => this.raw.isOn && this.redo());
        this.view.addEventListener('hyperlinkclick', (event) => this._onLinkClick(event));
        this.view.addEventListener('vimstatuschange', () => this.dispatchEvent(new Event('vimstatuschange')));
        // (what Vim's keys ask of the page: a search, a command of the ":" line, ":s"; prevented by a page that does it)
        for (const type of ['vimsearch', 'vimcommand', 'vimsubstitute']) {
            this.view.addEventListener(type, (event) => {
                const relay = new CustomEvent(type, { detail: event.detail, cancelable: true });
                if (!this.dispatchEvent(relay)) event.preventDefault();
            });
        }
        this.view.addEventListener('overwritechange', () => this.dispatchEvent(new Event('overwritechange')));
        // (a link previewed, with Ctrl over it: a heading of this document, its part -- MaxPad's a0d863f; another
        // document the page gives, `readNote`, its beginning, its heading's part or its block)
        this.view.linkTip = (link) => (this.raw.isOn ? null : linkPreview(this.controller.state, link.target,
            link.wiki ? { ...link.wiki, headings: link.headings } : null, (name) => this._noteState(name)));
        // (Shift+Delete and Ctrl+Shift+V use the asynchronous clipboard, which a page may not be allowed: it is told)
        this.view.addEventListener('clipboardunavailable', () => this.dispatchEvent(new Event('clipboardunavailable')));
        if (this.options.rawMode) this.rawMode = true;
        this._refreshToolbar();
    }

    // ---- The document ------------------------------------------------------------------------------------------------

    /**
     * The Markdown being edited (in the line endings it was given in): in the raw view, the text it holds. Setting it
     * loads a new document (in the formatted view).
     */
    get value() {
        if (!this.raw.isOn) return this.controller.getMarkdown();
        const source = this.raw.source(), ending = this.controller.lineEnding;
        return ending === '\n' ? source : source.replace(/\n/g, ending);
    }

    set value(markdown) {
        const wasRaw = this.raw.isOn;
        this.raw.abandon();
        this._bookmarks.clear(); // (another document's: they were the one shown before's)
        this.controller.load(String(markdown ?? ''));
        if (wasRaw) this._modeChanged();
    }

    getMarkdown() {
        return this.value;
    }

    setMarkdown(markdown) {
        this.value = markdown;
    }

    /** Counts every change of the document (the raw view's edits too): a saved document's version is a clean one. */
    get version() {
        return this.controller.version + this._rawChanges;
    }

    // ---- The raw Markdown view -------------------------------------------------------------------------------------

    /**
     * Whether the raw Markdown view is on: the document's source shown and edited as it is, in place of the formatted
     * text (MaxPad's View > Raw Markdown). Looking changes nothing; text changed there becomes the document when the view
     * is left, as one step of the history. The caret and the selection stay, and so does the place being read: the
     * caret's line where it was on the screen, or, the caret out of sight, the line at the top of the window.
     */
    get rawMode() {
        return this.raw.isOn;
    }

    set rawMode(on) {
        if (!!on === this.raw.isOn) return;
        this.formatBar?.close(); // (the raw view's text has no formats to set)
        const caret = this.view.caret;
        const top = caret ? this.view.lineTopInView(caret) : null;
        // (with the caret out of sight, the place being read is the line at the top of the window, which stays at the top,
        // as MaxPad's since its user's answer (b) of 2026-12-03, "keep the place"; the caret's line went to the middle)
        const read = top === null ? this._topLine() : null;
        if (on) this.raw.enter();
        else this.raw.exit();
        const now = this.view.caret;
        if (read) this.view.scrollToLineAt(this.positionAt(read.offset), read.top);
        else if (now) {
            if (top !== null) this.view.scrollToLineAt(now, top);
            else this.view.scrollToMiddle(now);
        }
        this._modeChanged();
    }

    // The line at the top of what can be seen, as an offset in the source, and how far its top is from the top of what can
    // be seen (above it when the line is cut); null when nothing is laid out there.
    _topLine() {
        const box = this.view.scroller.getBoundingClientRect();
        const position = this.view.positionFromPoint(box.left + box.width / 2, box.top + 1);
        const rect = position && this.view.getCaretRect(position);
        if (!rect) return null;
        return { offset: this.offsetAt(position), top: rect.top - box.top };
    }

    toggleRawMode() {
        this.rawMode = !this.rawMode;
    }

    _modeChanged() {
        this._refreshToolbar();
        if (this._comparison) this._markComparison(); // (the other view: its paragraphs, or its lines, compared)
        this._markBookmarks(); // (none in the raw view)
        this.dispatchEvent(new Event('modechange'));
    }

    // Whether the commands that format the document can run: not in a read-only document, nor in the raw view.
    get _canFormat() {
        return !this.readOnly && !this.raw.isOn;
    }

    /**
     * The Markdown the document is written in, as its front matter says (`markdown: gfm`, `markdown: commonmark`):
     * 'gfm', 'commonmark', or 'maxmark', MaxPad's own, every extension.
     */
    get flavor() {
        return this.controller.state.doc.flavor ?? 'maxmark';
    }

    /**
     * Whether the document's flavor has the marks a command writes (MaxPad's a8d914b): a format's name ('highlight',
     * 'underline', 'sub', 'sup', 'strike'), 'table' or 'task'. In GitHub's, Highlight, Underline, Subscript and
     * Superscript are off; in CommonMark, Strikethrough, the table and the task list too.
     */
    hasMarks(name) {
        return !NOT_IN_FLAVOR[this.flavor]?.has(name);
    }

    get readOnly() {
        return this.view.readOnly;
    }

    set readOnly(value) {
        this.view.readOnly = !!value;
        if (value) this.formatBar?.close();
        this.controller.refreshReveal(); // (a read-only document shows no syntax at the caret)
        this._refreshToolbar();
    }

    /**
     * 'light', 'dark' or a theme object (see styleProvider.js) over the light theme (over the dark one with `base:
     * 'dark'`): the default stylesheet's class `mde-dark`, and its custom properties. The getter gives its values.
     */
    set theme(theme) {
        this.options.theme = theme;
        this.styles.setTheme(theme);
        this.view.invalidateStyles();
        this._applyThemeColors();
    }

    get theme() {
        return this.styles.theme;
    }

    /** Where relative picture addresses are loaded from (a URL). */
    set imageBase(base) {
        this._imageBase = base;
        this.view.imageResolver = (src) => this._pictureUrl(src); // (the pictures drawn again)
    }

    // Where a picture is loaded from: the URL a page gave it, as it kept it (`savePicture`) or as it was asked
    // (`loadPicture`, asked once for each address, the pictures drawn again when it answers), or its address, relative
    // ones read from `imageBase`.
    _pictureUrl(src) {
        const given = this._pictureUrls.get(src);
        if (given) return given;
        const load = this.options.loadPicture;
        if (typeof load === 'function' && !this._askedPictures.has(src)) {
            this._askedPictures.add(src);
            Promise.resolve().then(() => load(src)).then((url) => {
                if (typeof url !== 'string' || !url || !this._askedPictures.has(src)) return;
                this._pictureUrls.set(src, url);
                this._redrawPictures();
            }, () => {}); // (a page's function that fails: as one that answers nothing)
        }
        if (!this._imageBase) return src;
        try {
            return new URL(src, new URL(this._imageBase, location.href)).href;
        } catch {
            return src;
        }
    }

    /**
     * Pictures pasted or dropped (MaxPad's `PastePicture` and the pictures dropped on its window, which it copies into the
     * document's pictures' folder): a page that keeps them gives this async function, which is called with each picture,
     * `{ bytes, type, name, kind }` -- its bytes (a Uint8Array), its MIME type, its file's name (as the browser gives it:
     * "image.png" for a picture that had none, a screenshot's), and how it came, `'paste'`, `'drop'`, or `'insert'` (a
     * page's own, `insertPictures`) -- and does with
     * them what it will: uploads them, keeps them in its storage, writes them beside the document. It answers with the
     * picture's address, as the Markdown is to point at it, or `{ address, text, url }`: with the text a reader sees in
     * its place (else the name of its file, without its extension) and a URL to show it from while the document is open
     * (a `blob:` one, say, where the address cannot be loaded from here); null, or nothing, leaves it out. The pictures
     * are put in at the caret, in place of the selection, or where they were dropped, one after another, one step of
     * Undo (which takes them out of the text and leaves what the page made of them). A paste with text is the text's, as
     * ever. Without it (the default) pictures are refused, as are other files dropped, which the page may take.
     */
    get savePicture() {
        return this.options.savePicture ?? null;
    }

    /**
     * Where the pictures a page keeps are shown from (MaxPad shows a document's pictures from the disk, which a page
     * cannot read by their addresses): an async function given a picture's address, as the Markdown has it
     * (`notes.images/shot.png`), which answers with a URL to show it from (a `blob:` one of the file's bytes, say), or
     * null, for the address to be loaded as ever (relative ones from `imageBase`). It is asked once for each address,
     * the first time a picture of it is drawn, and the pictures are drawn again as it answers; `refreshPictures()` asks
     * again for those it gave nothing for. A function that fails is as one that answers nothing.
     */
    get loadPicture() {
        return this.options.loadPicture ?? null;
    }

    set loadPicture(load) {
        this.options.loadPicture = typeof load === 'function' ? load : null;
        this.refreshPictures();
    }

    /** `loadPicture` asked again for the pictures it gave no URL for (a folder the page may read now, say). */
    refreshPictures() {
        this._askedPictures.clear();
        this.view.imageResolver = (src) => this._pictureUrl(src); // (the pictures drawn again)
    }

    // The pictures drawn again, once, after the answers that come together.
    _redrawPictures() {
        if (this._picturesQueued) return;
        this._picturesQueued = true;
        setTimeout(() => {
            this._picturesQueued = false;
            this.view.imageResolver = (src) => this._pictureUrl(src);
        });
    }

    /**
     * Pictures a page has as files (`File`s: ones the user picked, as MaxPad's Insert > Image From File... picks one)
     * put in at the caret, in place of the selection, as pictures pasted are: each given to `savePicture`, its `kind`
     * `'insert'`, and those it answers for put in, one step of Undo. Nothing without `savePicture`, or in a read-only
     * document. The promise is settled once they are in.
     */
    insertPictures(files) {
        return this._putPictures([...files], 'insert');
    }

    set savePicture(save) {
        this.options.savePicture = typeof save === 'function' ? save : null;
    }

    // Whether a drag's or a drop's data is pictures alone, which the page keeps (`savePicture`), in a document that can
    // be changed.
    _takesPictures(data) {
        const items = [...(data?.items ?? [])];
        return typeof this.options.savePicture === 'function' && !this.readOnly && items.length > 0 &&
            items.every((item) => item.kind === 'file' && /^image\//.test(item.type));
    }

    _onPictureDrag(event) {
        if (!this._takesPictures(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation(); // (the page's own drop, a file opened, is not this)
        event.dataTransfer.dropEffect = 'copy';
    }

    _onPictureDrop(event) {
        if (!this._takesPictures(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        const pictures = picturesIn(event.dataTransfer);
        const at = this.view.positionFromPoint(event.clientX, event.clientY);
        if (at) this.select(this.offsetAt(at)); // (where it was dropped)
        this.focus();
        this._putPictures(pictures, 'drop');
    }

    // Pictures (Files) given to the page to keep (`savePicture`), and those it answers for put in at the selection as it
    // is then, one step. A page's function that throws is the page's error: nothing is put in.
    async _putPictures(files, kind) {
        const save = this.options.savePicture;
        if (typeof save !== 'function' || this.readOnly) return;
        const pictures = [];
        for (const file of files) {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const answer = await save({ bytes, type: file.type, name: file.name, kind });
            const address = typeof answer === 'string' ? answer : answer?.address;
            if (typeof address !== 'string' || !address) continue;
            const text = typeof answer?.text === 'string' ? answer.text
                : (file.name || address.split(/[\\/]/).pop()).replace(/\.[^.]*$/, '');
            if (typeof answer?.url === 'string' && answer.url) this._pictureUrls.set(address, answer.url);
            pictures.push({ address, text });
        }
        if (!pictures.length || this.readOnly) return;
        if (this.raw.isOn) {
            // (the raw view's own text: the pictures' Markdown typed in, as the view types)
            const view = this.view, { start, end } = view.selection ?? { start: view.caret, end: view.caret };
            const markdown = insertImages(new MarkdownState(''), { anchor: 0, caret: 0 }, pictures).source;
            view.typeOver(start, end, markdown);
        } else {
            this.controller.insertImages(pictures);
        }
    }

    get imageBase() {
        return this._imageBase;
    }

    /**
     * Typewriter scrolling (MaxPad's View > Typewriter Scrolling): while it is on, typing and the keys that move the caret
     * hold its line at the middle of the editor, and the document has room below its end for its last line to come there.
     * A click or the wheel scrolls as before. Off by default.
     */
    get typewriterScrolling() {
        return this.view.typewriterScrolling;
    }

    set typewriterScrolling(on) {
        this.view.typewriterScrolling = !!on;
    }

    /**
     * Vim's keys (MaxPad's Tools > Vim Keys): in Normal mode the keys are commands -- motions with a count, operators,
     * the Visual modes and the block -- and i, a, I, A, o and O go to Insert mode, where the keys type as ever, until
     * Escape. In both views. Off by default; a page offers it, and shows `vimStatus` ('vimstatuschange' tells of a
     * change). What the keys ask of the page comes as events, which a page that does it prevents: 'vimsearch' (/, ?, n,
     * N, * and #), 'vimcommand' (the ":" line's commands, :w, :q and the others, and ZZ, ZQ, gt and gT) and
     * 'vimsubstitute' (":s", its matches replaced by the page).
     */
    get vimKeys() {
        return this.view.vimKeys;
    }

    set vimKeys(on) {
        this.view.vimKeys = !!on;
    }

    /**
     * The mode Vim's keys are in ('normal', 'insert', 'replace', 'visual', 'visual-line', 'visual-block'), null while
     * they are off.
     */
    get vimMode() {
        return this.view.vimMode;
    }

    /**
     * What a status bar says of Vim's keys: their mode, a command typed so far, the ":" or "/" line being typed, or what
     * the last command said; '' while they are off.
     */
    get vimStatus() {
        return this.view.vimStatus;
    }

    /**
     * Focus mode (MaxPad's View > Focus Mode, Ctrl+Shift+D there): the paragraph being written -- the caret's, or those
     * the selection touches -- stands out, and every other is faded. In both views. Off by default; a page offers it.
     */
    get focusMode() {
        return this.view.focusMode;
    }

    set focusMode(on) {
        this.view.focusMode = !!on;
    }

    /**
     * Front matter shown (MaxPad's View > YAML Front Matter, its user's of 2026-09-23; the user's answer (a) of
     * 2026-12-15): the lines of YAML between `---` at the top of the document, which say things about it (its title, its
     * author) rather than being its text. Off by default: they are folded away, take no room, and the caret steps over
     * them; a caret put there goes on to the text after them. On, they show as lines of code. The raw Markdown view shows
     * them whatever this says. Changes nothing in the document.
     */
    get showFrontMatter() {
        return !this.styles.hideFrontMatter;
    }

    set showFrontMatter(on) {
        if (!!on === this.showFrontMatter) return;
        this.styles.hideFrontMatter = !on;
        this.view.invalidateStyles();
    }

    /** Whether the document has front matter (YAML between two lines of `---`, from its first line). */
    get hasFrontMatter() {
        return this.frontMatter !== null;
    }

    /**
     * The document's front matter: its lines of YAML between the fences, joined by "\n" (null where it has none). Set,
     * it is what the document's front matter says from then on, one step of Undo (MaxPad's File > Properties, its
     * FrontMatterSource.Edit): its lines between the fences changed; null, empty or only white space, it is taken out, with
     * the blank lines after it; a document with none gets it at its top, a blank line between it and the text. The
     * selection stays on the text it was on. Not in a read-only document, nor in the raw Markdown view.
     */
    get frontMatter() {
        return frontMatterOf(this.controller.state.source);
    }

    set frontMatter(yaml) {
        if (!this._canFormat) return;
        const edit = frontMatterEdit(this.controller.state.source, yaml ?? '');
        if (!edit) return;
        const { anchor, caret } = this.controller.selection, delta = edit.text.length - (edit.end - edit.start);
        const moved = (at) => (at < edit.start ? at : at >= edit.end ? at + delta : Math.min(at, edit.start + edit.text.length));
        this.controller.replace(edit.start, edit.end, edit.text, moved(caret));
        this.controller.select(moved(anchor), moved(caret));
    }

    /**
     * Paragraph > Front Matter (MaxPad's, its user's of 2026-09-22): the front matter shown (`showFrontMatter`), and the
     * caret put at the end of its first line; a document with none is given some first, a title line to fill in at its
     * top (`title: `), the caret at its end, one step of Undo. Not in a read-only document, nor in the raw Markdown view.
     */
    editFrontMatter() {
        if (!this._canFormat) return;
        this.showFrontMatter = true;
        const source = this.controller.state.source;
        const yaml = frontMatterOf(source);
        if (yaml !== null) {
            const first = source.indexOf('\n') + 1;
            const end = source.indexOf('\n', first);
            this.controller.select(end < 0 ? source.length : end);
        } else {
            const edit = frontMatterEdit(source, 'title: ');
            this.controller.replace(edit.start, edit.end, edit.text, '---\ntitle: '.length);
        }
        this.focus();
    }

    /**
     * Obsidian's embedded notes (MaxPad's, its user's "Obsidian's Links and Pictures, Part 3"): a function `(name) =>
     * markdown` giving the Markdown of a note by its name, or null where there is none. A line `![[Notes]]` alone at the
     * top level (in MaxPad's flavor) then shows the note's text in a box under its name, `![[Notes#Plan]]` the part under
     * its heading Plan, and `![[Notes#^summary]]` the paragraph that ends with `^summary`; with none, a link to it. A
     * link to a note, `[[Notes#Plan]]` or `[x](Notes.md#plan)`, previewed with Ctrl over it shows what it leads to there.
     * A browser page has no folder of notes to look in: the page knows them (WebMark: its open tabs).
     */
    get readNote() {
        return this.options.readNote ?? null;
    }

    // A note the page gives (`readNote`), read: for a link's preview.
    _noteState(name) {
        const markdown = this.options.readNote?.(name);
        return typeof markdown === 'string' ? new MarkdownState(markdown) : null;
    }

    set readNote(reader) {
        this.options.readNote = reader;
        this.refreshEmbeds();
    }

    /** The embedded notes drawn again as `readNote` gives them now: after a note changed. Not in the raw view. */
    refreshEmbeds() {
        if (!this.raw.isOn) this.controller.refreshEmbeds();
    }

    /** Each paragraph's number in a gutter left of the text (MaxPad's View > Paragraph Numbers). Off by default. */
    get showParagraphNumbers() {
        return (this.view.leftGutterContent & GutterContent.ParagraphNumbers) !== 0;
    }

    set showParagraphNumbers(on) {
        this._showInGutter(GutterContent.ParagraphNumbers, on);
    }

    /**
     * Each paragraph's type in the gutter, left of its number when both are shown (MaxPad's View > Paragraph Types): the
     * name of its kind of block (Heading 2, Bullet, Code, Quote...); in the raw Markdown view, the type of the block
     * each line begins in the formatted view. Off by default.
     */
    get showParagraphTypes() {
        return (this.view.leftGutterContent & GutterContent.StyleNames) !== 0;
    }

    set showParagraphTypes(on) {
        this._showInGutter(GutterContent.StyleNames, on);
    }

    /**
     * Whether headings can be collapsed: the outline marks in the gutter (MaxPad's View > Outline Marks), beside each
     * heading with something under it, a triangle that collapses what it heads, down to the next heading of its level or
     * a higher one, and expands it again. Off by default: the page decides whether it offers this (2026-11-04, the user;
     * the toolbar's 'outline' item, which the default toolbar leaves out, or a button of its own). Turning it off
     * expands every collapsed heading, so that nothing stays folded with no mark to open it.
     */
    get showOutline() {
        return (this.view.leftGutterContent & GutterContent.Outline) !== 0;
    }

    set showOutline(on) {
        if (!on) this.view.expandAll();
        this._showInGutter(GutterContent.Outline, on);
    }

    /** Collapses every heading that has something under it (MaxPad's Collapse All); nothing while `showOutline` is off. */
    collapseAll() {
        if (this.showOutline) this.view.collapseAll();
    }

    /** Expands every collapsed heading: the whole document shows (MaxPad's Expand All). */
    expandAll() {
        this.view.expandAll();
    }

    _showInGutter(content, on) {
        const shown = this.view.leftGutterContent;
        this.view.leftGutterContent = on ? shown | content : shown & ~content;
        this._refreshToolbar();
    }

    /**
     * The number of the paragraph the caret is in, as the gutter numbers it (a table's row being one), in either view:
     * what a status bar says, to agree with the gutter. Null with no caret.
     */
    get paragraphNumber() {
        return this.view.caret ? this.view.getParagraphNumber(this.view.caret.paragraph) : null;
    }

    get showFormattingMarks() {
        return this.view.showFormattingMarks;
    }

    set showFormattingMarks(value) {
        this.view.showFormattingMarks = value;
        this._refreshToolbar();
    }

    /**
     * Overwrite mode (Insert, as MaxPad's and MarkPad's): what is typed takes the place of the characters after the
     * caret instead of being put in before them, the caret a block over the character it would replace (the view's
     * `overwrite`). 'overwritechange' after it changes, by Insert or by a page.
     */
    get overwrite() {
        return this.view.overwrite;
    }

    set overwrite(value) {
        this.view.overwrite = value;
    }

    /** The scale the document is shown at (1 is 100%; 0.25 to 5). 'zoomchange' after it changes. */
    get zoom() {
        return this.view.zoom;
    }

    set zoom(value) {
        const before = this.view.zoom;
        this.view.zoom = value;
        if (this.view.zoom === before) return;
        this._refreshToolbar();
        this.dispatchEvent(new Event('zoomchange'));
    }

    /** One step larger (10 percent more of the text's own size, as MaxPad's Zoom In, from the whole percent). */
    zoomIn() {
        this.zoom = (Math.round(this.zoom * 100) + ZOOM_STEP) / 100;
    }

    /** One step smaller (MaxPad's Zoom Out). */
    zoomOut() {
        this.zoom = (Math.round(this.zoom * 100) - ZOOM_STEP) / 100;
    }

    /** The text at its own size, 100% (MaxPad's Actual Size). */
    resetZoom() {
        this.zoom = 1;
    }

    /** The selection in the Markdown: { anchor, caret }, offsets in the source with "\n" line endings. */
    get selection() {
        if (!this.raw.isOn) return { ...this.controller.selection };
        const texts = this.raw.texts(), view = this.view;
        const at = (position) => rawToSource(position ?? { paragraph: 0, index: 0 }, texts);
        return { anchor: at(view.anchor ?? view.caret), caret: at(view.caret) };
    }

    /** Selects from `anchor` to `caret` (offsets in the source with "\n" line endings), and scrolls it into view. */
    select(anchor, caret = anchor) {
        if (!this.raw.isOn) return this.controller.select(anchor, caret);
        const texts = this.raw.texts();
        return this.view.select(rawFromSource(anchor, texts), rawFromSource(caret, texts));
    }

    /**
     * The offset in the Markdown (line endings "\n") of a position of the view, `{ paragraph, index }`: where `select`
     * puts the caret that is there. For a page that reads the view (`editor.view`: what a paragraph shows, the link
     * at a place, the place under the pointer) and changes the Markdown there (the controller's `replace`). In the raw
     * Markdown view, of the text it shows.
     */
    offsetAt(position) {
        if (this.raw.isOn) return rawToSource(position, this.raw.texts());
        return this.controller.state.projection.toSource(position);
    }

    /** The position of the view, `{ paragraph, index }`, of an offset in the Markdown: the reverse of `offsetAt`. */
    positionAt(offset) {
        if (this.raw.isOn) return rawFromSource(offset, this.raw.texts());
        return this.controller.state.projection.toView(offset);
    }

    focus() {
        this.view.focus();
    }

    /**
     * Screen reader mode: 'on', 'off', or 'auto' (the default), on where the main pointer is a mouse's and off on a touch
     * screen. On, the text area that has the focus holds the text round the caret, as it is shown, its own caret and
     * selection where the editor's are, so that a screen reader reads what the caret goes over and the lines round it
     * (the view's `screenReader`, which says whether it is on). Off on a touch screen because a phone's keyboard reads
     * that text too, and may correct a word of it, which the editor does not follow. Shift+Alt+F1 switches it.
     */
    get screenReader() {
        return this._screenReader;
    }

    set screenReader(value) {
        this._screenReader = value === 'on' || value === true ? 'on' : value === 'off' || value === false ? 'off' : 'auto';
        this._applyScreenReader();
    }

    _applyScreenReader() {
        const setting = this._screenReader;
        this.view.screenReader = setting === 'on' || (setting === 'auto' && (this._finePointer?.matches ?? true));
    }

    /**
     * Lets go, for the time the editor's element is out of the page, of what holds the editor from outside that element:
     * its listener of the kind of pointer (screen reader mode, 'auto'), which the page keeps with all it can reach, and
     * the view's observer of its size. An editor dropped there with its element can then be collected (measured in
     * Chrome, 2026-12-02: of 25 editors dropped with the listener on, 25 stayed in memory; with it off, none), and one
     * that comes back has lost nothing: its document, its history, its caret and all that was set on it stay.
     * `connect()` takes it up again. (`<markdown-editor>` calls the two as it leaves a page and comes back; a page that
     * takes the element of an editor it made itself out of the page, and may put it back, calls them too, or `destroy()`
     * when it is for good.)
     */
    disconnect() {
        if (this._disconnected) return;
        this._disconnected = true;
        this._finePointer?.removeEventListener?.('change', this._onPointerChange);
        this.view.disconnect();
    }

    /** The editor's element in a page again, after `disconnect()` or moved within the page: see `disconnect()`. */
    connect() {
        if (this._disconnected) {
            this._disconnected = false;
            this._finePointer?.addEventListener?.('change', this._onPointerChange);
            this._applyScreenReader(); // (the pointer may be another kind by now)
        }
        this.view.connect();
        this._refreshToolbar();
    }

    /** Takes the editor out of the page. */
    destroy() {
        this.suggestions.close();
        this.formatBar.close();
        this._finePointer?.removeEventListener?.('change', this._onPointerChange);
        this.view.destroy();
        this.root.remove();
    }

    // ---- A copy that reads right ----------------------------------------------------------------------------------------

    /**
     * Whether Copy and Cut put the Markdown alone on the clipboard, as its text. Off by default: in the formatted view
     * they put there its plain text, which programs that take plain text paste (the Markdown, or the text as it reads:
     * `copyTextAsItReads`), the same as HTML, which mail and Word take with its formatting, and the Markdown, which a
     * paste in an editor takes, so that nothing is lost between documents (MaxPad's copy, its 7426d9d). On, the
     * Markdown is all there is, as for a page that hands what is copied to something that reads Markdown. The raw view
     * copies the Markdown alone either way.
     */
    get copyMarkdown() {
        return this.controller.copyMarkdown;
    }

    set copyMarkdown(on) {
        this.controller.copyMarkdown = !!on;
    }

    /**
     * Whether a copy's plain text, which programs that take plain text paste (Notepad, a code editor, a chat), is the
     * text as it reads ("**bold**" is "bold", a heading has no "#", a list item its bullet or number, a row's cells tabs
     * between them). Off by default: it is the Markdown, as MaxMark's and MarkPad's Copy give it (their user's "BUG: Copy
     * and Paste Loses Formatting", 2026-12-18: "Default is copy as markdown"). Mail and Word take its HTML, and a paste
     * in the editor its Markdown, either way. Not with `copyMarkdown`, nor in the raw view, which copy the Markdown.
     */
    get copyTextAsItReads() {
        return this.controller.copyTextAsItReads;
    }

    set copyTextAsItReads(on) {
        this.controller.copyTextAsItReads = !!on;
    }

    // ---- The formatting bar beside a selection ------------------------------------------------------------------------

    /**
     * A small bar of the common formats beside a selection made with the mouse, a pen or a finger (MaxPad's, its
     * 8a5ed4c; MarkPad's the same): Bold, Italic, Link, Heading 2 and Bullet list, as the toolbar runs them. It shows
     * just above where a selection was let go (a finger's: over the selection, once a long press has made it or a handle
     * is let go), fades as the pointer goes away from it and is gone when it is far; a key, a click in the text, the
     * selection gone, the wheel or the editor losing the focus put it away. Not in the raw view, nor in a read-only
     * document. On by default; false turns it off.
     */
    get selectionBar() {
        return this.options.selectionBar !== false;
    }

    set selectionBar(on) {
        this.options.selectionBar = !!on;
        if (!on) this.formatBar.close();
    }

    _bindSelectionBar() {
        const items = SELECTION_BAR.map((name) => (name === 'h2' ? { name, ...SELECTION_BAR_H2 }
            : { name, label: LABELS[name], icon: ICONS[name] }));
        this.formatBar = new SelectionBar(this.body, items, (name) => {
            this.execute(name);
            if (name !== 'link') this.focus();
        });
        // (a press of the left button in the text, not on its scroll bar, and the button let go: after the view has made
        // its selection of the press and the drag, and its own mouseup is done, the bar where the pointer is)
        this.view.scroller.addEventListener('mousedown', (event) => {
            this.formatBar.close();
            if (event.button !== 0 || this.view._onScrollBar(event)) return;
            window.addEventListener('mouseup', (up) => {
                setTimeout(() => this._showSelectionBar(up.clientX, up.clientY), 0);
            }, { once: true });
        });
        // (a finger's selection, a long press's or its handles': the bar over it; put away while a handle is dragged)
        this.view.addEventListener('touchselect', (event) => this._showSelectionBar(event.detail.clientX,
            event.detail.clientY, event.detail.under));
        this.view.addEventListener('touchhandle', () => this.formatBar.close());
        this.view.addEventListener('key', () => this.formatBar.close());
        this.view.addEventListener('blur', () => this.formatBar.close());
        this.body.addEventListener('wheel', () => this.formatBar.close(), { passive: true }); // (the text scrolls away)
        this.controller.addEventListener('selectionchange', () => {
            if (!this.view.selection) this.formatBar.close(); // (nor a column's cells: no text selected)
        });
    }

    // The formatting bar shown just above (`clientX`, `clientY`), where a selection was let go (or below `under`, where
    // there is no room above: a finger's): if there is one, and the bar is on, in the formatted view of a document that
    // can be changed, with no picture chosen.
    _showSelectionBar(clientX, clientY, under = null) {
        // (not over a table's column selected: there is no text selected to format)
        if (!this.selectionBar || this.raw.isOn || this.readOnly || !this.view.selection || this.view.chosenPicture) {
            this.formatBar.close();
            return;
        }
        this.formatBar.showAt(clientX, clientY, under);
    }

    // ---- Lists of what can be typed: "/" commands ------------------------------------------------------------------

    /**
     * Commands by typing "/" (MaxPad's, its 18134b1): a "/" typed at the start of a line or after white space, in the
     * formatted view, outside code, opens a list of the blocks to put in and the other commands; letters and digits
     * typed after it narrow it ("/bul", "/h2"); Enter, Tab or a click takes the "/" and what followed it out and runs
     * the command there, one step of Undo; Escape, typing past what matches, or the caret moved away leaves the text
     * as typed. After a letter or a digit ("and/or", "1/2") nothing opens. On by default; false turns it off.
     */
    get slashCommands() {
        return this.options.slashCommands !== false;
    }

    set slashCommands(on) {
        this.options.slashCommands = !!on;
        if (!on) this._closeSuggestions();
    }

    _bindSuggestions() {
        this.suggestions = new SuggestionList(this.body, (item) => item.take());
        this._slash = null; // ({ start }: where the "/" is, in the source, while its list is open)
        this._emoji = null; // ({ start, raw }: where the ":" is, in the source, and in which view, while it is open)
        this._dates = null; // ({ start, raw }: where the "@" is, in the source, and in which view, while it is open)
        this._links = null; // ({ start, raw }: where the "[[" is, in the source, and in which view, while it is open)
        // (after the controller, which has made the edit: a "/" typed; in the raw view, whose edits are the view's own,
        // once the view has made it)
        this.view.addEventListener('editcommand', (event) => {
            if (event.detail.command !== 'insertText') return;
            if (event.detail.text === '/') this._openSlash();
            else if (event.detail.text === ' ') this._replaceSymbol();
            else if (event.detail.text === ':') {
                if (this.raw.isOn) queueMicrotask(() => this._openEmoji());
                else this._openEmoji();
            } else if (event.detail.text === '[') {
                if (this.raw.isOn) queueMicrotask(() => this._openLinks());
                else this._openLinks();
            } else if (event.detail.text === '@') {
                if (this.raw.isOn) queueMicrotask(() => this._openDates());
                else this._openDates();
            }
        });
        const follow = () => {
            if (this._slash) this._showSlash();
            if (this._emoji) this._showEmoji();
            if (this._dates) this._showDates();
            if (this._links) this._showLinks();
        };
        this.controller.addEventListener('change', follow);
        this.controller.addEventListener('selectionchange', follow);
        const followRaw = () => this.raw.isOn && follow();
        this.view.addEventListener('documentchange', followRaw);
        this.view.addEventListener('selectionchange', followRaw);
        this.addEventListener('modechange', () => this._closeSuggestions());
        this.view.addEventListener('blur', () => this._closeSuggestions());
        // (the list's keys, while it is open: before the view's own, which then do nothing)
        this.view.addEventListener('key', (event) => {
            const key = event.detail.event;
            if (!this.suggestions.isOpen || key.ctrlKey || key.altKey || key.metaKey) return;
            switch (key.key) {
                case 'ArrowDown': this.suggestions.step(1); break;
                case 'ArrowUp': this.suggestions.step(-1); break;
                case 'Enter': case 'Tab': this.suggestions.pick(); break;
                case 'Escape': this._closeSuggestions(); break;
                default: return;
            }
            event.preventDefault();
        });
    }

    /**
     * Symbols as you type (MaxPad's, its 1b42d42): a space typed after `->` makes it →, and so on (`symbols.js`):
     * what was typed before the space, back to the white space before it, or for a sequence of no letters its end
     * after a word ("Wait..." is "Wait…"). Never at the start of a line or of a paragraph's text (Markdown's rules,
     * lists, front matter), in code, in the raw view or a read-only document. An edit of its own: Ctrl+Z right after
     * takes it back. On by default; false turns it off.
     */
    get symbolReplacements() {
        return this.options.symbolReplacements !== false;
    }

    set symbolReplacements(on) {
        this.options.symbolReplacements = !!on;
    }

    /**
     * Auto-correct (MaxPad's and MarkPad's): common typing errors put right as they are typed, "teh" made "the" as soon
     * as a space, punctuation, Enter or Tab follows it, in the writer's capitals ("Teh" is "The"); not in code, a code
     * span or the raw view. With the character, one step: Ctrl+Z right after takes the correction back with it. On by
     * default; false turns it off.
     */
    get autoCorrect() {
        return this.options.autoCorrect !== false;
    }

    set autoCorrect(on) {
        this.options.autoCorrect = !!on;
        this._applyAutoCorrect();
    }

    /**
     * Auto-correct's list: `[typo, correction]` pairs, a typo one word matched whatever its capitals (MaxPad's 28 to begin
     * with, `DEFAULT_CORRECTIONS`). A page may set its own.
     */
    get autoCorrections() {
        return (this.options.autoCorrections ?? DEFAULT_CORRECTIONS).map(([typo, correction]) => [typo, correction]);
    }

    set autoCorrections(pairs) {
        this.options.autoCorrections = [...(pairs ?? [])].map(([typo, correction]) => [typo, correction]);
        this._applyAutoCorrect();
    }

    // The controller given what corrects a word: the list's, while Auto-correct is on.
    _applyAutoCorrect() {
        const corrections = correctionsOf(this.options.autoCorrections ?? DEFAULT_CORRECTIONS);
        this.controller.autoCorrect = this.autoCorrect ? (word) => correctionOf(corrections, word) : null;
    }

    // A space just typed: the sequence before it made its symbol, where one may be.
    _replaceSymbol() {
        if (!this.symbolReplacements || this.raw.isOn || this.readOnly) return;
        const { anchor, caret } = this.controller.selection;
        const state = this.controller.state, source = state.source, end = caret - 1;
        if (anchor !== caret || source[end] !== ' ') return;
        let start = end;
        while (start > 0 && !/\s/.test(source[start - 1])) start--;
        if (start === end || start === 0 || source[start - 1] === '\n') return; // (nothing, or at a line's start)
        const p = state.paragraphAt(start);
        if (!p || !['paragraph', 'heading', 'cell'].includes(p.kind) || start <= p.contentStart) return;
        const lineStart = source.lastIndexOf('\n', start - 1) + 1;
        if ((source.slice(lineStart, start).match(/`/g) ?? []).length % 2 === 1) return; // (in a code span)
        const replaced = symbolOf(source.slice(start, end));
        if (replaced === null) return;
        this.controller.replace(start, end, replaced, start + replaced.length + 1);
    }

    _closeSuggestions() {
        this._slash = null;
        this._emoji = null;
        this._dates = null;
        this._links = null;
        this.suggestions?.close();
    }

    // A "/" just typed: its list opened where commands may be put.
    _openSlash() {
        if (!this.slashCommands || this.raw.isOn || this.readOnly) return;
        const { anchor, caret } = this.controller.selection;
        const state = this.controller.state, source = state.source, start = caret - 1;
        if (anchor !== caret || source[start] !== '/') return;
        if (start > 0 && !/\s/.test(source[start - 1])) return; // (at the start of a line, or after white space)
        const p = state.paragraphAt(start);
        if (!p || !['paragraph', 'heading'].includes(p.kind)) return; // (not in code, HTML, a table...)
        const lineStart = source.lastIndexOf('\n', start - 1) + 1;
        if ((source.slice(lineStart, start).match(/`/g) ?? []).length % 2 === 1) return; // (in a code span)
        this._slash = { start };
        this._showSlash();
    }

    // The list as what is typed after the "/" narrows it; closed when the caret leaves, or nothing matches.
    _showSlash() {
        const { start } = this._slash;
        const { anchor, caret } = this.controller.selection;
        const source = this.controller.state.source;
        const query = source.slice(start + 1, caret);
        const rect = this.view.caret && this.view.getCaretRect(this.view.caret);
        if (anchor !== caret || caret <= start || source[start] !== '/' || !/^[\p{L}\p{N}]*$/u.test(query) || !rect) {
            this._closeSuggestions();
            return;
        }
        const items = this._slashCommands()
            .filter((command) => (!command.marks || this.hasMarks(command.marks)) && slashMatches(command, query))
            .slice(0, 30)
            .map((command) => ({ ...command, take: () => this._takeSlash(command) }));
        if (!items.length) this._closeSuggestions();
        else this.suggestions.show(items, rect);
    }

    /**
     * The page's own commands, which "/" lists after the blocks, in place of the editor's others (MaxPad's, which lists
     * every command of its window's menus, by name): `[{ label, detail, also, run(editor), enabled() }]`, or a function
     * giving them as "/" is typed; `detail` is shown beside the name (where the command is, its key), `also` holds other
     * words it is found by, and one whose `enabled()` says false is not listed, nor one of the name of a block. Taken,
     * the "/" and what followed it are taken out, the keyboard put back in the text, and `run` called (its edits a step
     * of their own, and the keyboard where it puts it: in a find bar, say). None by default: the editor's own list.
     */
    get pageCommands() {
        return this.options.pageCommands ?? null;
    }

    set pageCommands(commands) {
        this.options.pageCommands = commands ?? null;
    }

    // What "/" lists: the editor's commands; or, where the page gives its own, the blocks and then the page's, but those
    // of a block's name, in their order.
    _slashCommands() {
        const given = this.options.pageCommands;
        const page = typeof given === 'function' ? given() : given;
        if (!Array.isArray(page)) return SLASH_COMMANDS;
        const blocks = SLASH_COMMANDS.filter((command) => command.block);
        const named = (label) => String(label).replace(/(\.\.\.|…)$/, '').trim().toLowerCase();
        const taken = new Set(blocks.map((command) => named(command.label)));
        const own = page.filter((command) => typeof command?.label === 'string' && typeof command.run === 'function' &&
            !taken.has(named(command.label)) && command.enabled?.() !== false);
        return [...blocks, ...own.map((command) => ({
            label: command.label, detail: command.detail, also: command.also, page: true, run: command.run,
        }))];
    }

    // A command taken: the "/" and what followed it taken out, and the command run there, one step of Undo (a command
    // that asks first, a step of its own after it; a page's, after the keyboard is back in the text).
    _takeSlash(command) {
        const start = this._slash?.start;
        this._slash = null;
        if (start === undefined) return;
        const caret = this.controller.selection.caret;
        if (command.page) {
            this.controller.replace(start, caret, '', start);
            this.focus();
            command.run(this);
            return;
        }
        if (command.later) {
            this.controller.replace(start, caret, '', start);
            command.run(this);
        } else {
            this.inOneStep(() => {
                this.controller.replace(start, caret, '', start);
                command.run(this);
            });
        }
        this.focus();
    }

    // ---- Lists of what can be typed: emoji by name ------------------------------------------------------------------

    /**
     * Emoji by name (MaxPad's, its 33cbce1): a ":" typed at the start of a line or after white space, and two letters or
     * more of an emoji's name (":spar"), open a list of the emoji with a word of their names starting so, the ones taken
     * most on the page first; Enter, Tab or a click puts the emoji itself in place of what was typed, one step of Undo;
     * Escape, typing past what matches, or the caret moved away leaves the text as typed. After a letter or a digit
     * ("10:30", "http://") nothing opens. In the formatted view and the raw one, not in code. The names, Unicode's, are
     * loaded the first time a name is typed. On by default; false turns it off.
     */
    get emojiSuggestions() {
        return this.options.emojiSuggestions !== false;
    }

    set emojiSuggestions(on) {
        this.options.emojiSuggestions = !!on;
        if (!on) this._closeSuggestions();
    }

    /**
     * Dates by typing "@" (MaxPad's and MarkPad's, its user's "Insert Dates with @"): an "@" typed where an e-mail
     * address's is not (not after a letter, a digit or another "@") opens, once a day is said after it in English,
     * a list of the dates the words could mean (`naturalDates.js`: "tomorrow", "next friday", "in 3 days", "nov 9",
     * "friday at 5pm"), each with the date it puts in; Enter, Tab or a click puts in the date (`2026-12-25`, a time
     * after it as `17:00`) in place of the "@" and what followed it, one step of Undo; Escape, typing what no date
     * is said with, or the caret moved away leaves the text as typed. In the formatted view and the raw one, not in
     * code. On by default; false turns it off.
     */
    get dateSuggestions() {
        return this.options.dateSuggestions !== false;
    }

    set dateSuggestions(on) {
        this.options.dateSuggestions = !!on;
        if (!on) this._closeSuggestions();
    }

    // An "@" just typed: its list opened where a date may be put (MaxPad's DateSuggestions' StartsAfter).
    _openDates() {
        if (!this.dateSuggestions || this.readOnly) return;
        const at = this._sourceAtCaret();
        if (!at || at.anchor !== at.caret) return;
        const { source } = at, start = at.caret - 1;
        if (source[start] !== '@' || (start > 0 && /[\p{L}\p{N}@]/u.test(source[start - 1]))) return;
        const state = this.raw.isOn ? new MarkdownState(source) : this.controller.state;
        const p = state.paragraphAt(start);
        if (!p || !['paragraph', 'heading', 'cell'].includes(p.kind)) return; // (not in code, front matter, HTML...)
        const lineStart = source.lastIndexOf('\n', start - 1) + 1;
        if ((source.slice(lineStart, start).match(/`/g) ?? []).length % 2 === 1) return; // (in a code span)
        this._dates = { start, raw: this.raw.isOn };
        this._showDates();
    }

    // The list as what is typed after the "@" narrows it, once something is (so that Enter right after an "@" is
    // Enter); closed when the caret leaves, or what is typed is no part of a date said in words.
    _showDates() {
        const { start, raw } = this._dates;
        const at = this._sourceAtCaret();
        const query = at ? at.source.slice(start + 1, at.caret) : '';
        const rect = this.view.caret && this.view.getCaretRect(this.view.caret);
        if (!at || raw !== this.raw.isOn || at.anchor !== at.caret || at.caret <= start || at.source[start] !== '@' ||
            !/^[\p{L}\p{N} :,-]*$/u.test(query) || !rect) {
            this._closeSuggestions();
            return;
        }
        if (!query.trim()) {
            this.suggestions.close();
            return;
        }
        const items = suggestDates(query).map(({ phrase, date }) => {
            const text = dateText(date);
            return { label: `${phrase}  ${text}`, take: () => this._takeDate(text) };
        });
        if (!items.length) this.suggestions.close();
        else this.suggestions.show(items, rect);
    }

    // A date taken: in place of the "@" and what followed it, one step of Undo.
    _takeDate(text) {
        const start = this._dates?.start;
        this._dates = null;
        const at = this._sourceAtCaret();
        if (start === undefined || !at) return;
        if (this.raw.isOn) this.view.typeOver(this.positionAt(start), this.positionAt(at.caret), text);
        else this.controller.replace(start, at.caret, text);
        this.focus();
    }

    /**
     * Links by typing "[[" (MaxPad's and MarkPad's, their LinkSuggestions): two opening brackets open a list of the
     * documents the page names (`linkDocuments`: `[{ name, headings }]`, or a function giving them; WebMark's open
     * tabs), narrowed by what is typed; after a name, "#" lists its headings, and "[[#" this document's own; after
     * "|", the link's own text. Enter, Tab or a click writes a standard link, `[Notes](Notes.md)`,
     * `[Plan](Notes.md#plan)`, `[Plan](#plan)`, one step of Undo; typing the closing "]]" takes what is named in full,
     * and leaves anything else as typed (an Obsidian link, where the flavor reads one). Not in code. On by default.
     */
    get linkSuggestions() {
        return this.options.linkSuggestions !== false;
    }

    set linkSuggestions(on) {
        this.options.linkSuggestions = !!on;
        if (!on) this._closeSuggestions();
    }

    /** The texts of the document's headings, in order (what "[[#" lists; a page's list of documents may use it). */
    get headings() {
        const state = this.raw.isOn ? new MarkdownState(this.value) : this.controller.state;
        return state.paragraphs.filter((p) => p.kind === 'heading').map((p) => shownLine(p).trim()).filter(Boolean);
    }

    // The documents the page offers to "[[" (`linkDocuments`).
    _linkDocuments() {
        const given = this.options.linkDocuments;
        const list = typeof given === 'function' ? given() : given;
        return Array.isArray(list) ? list.filter((doc) => doc && typeof doc.name === 'string') : [];
    }

    // A "[" just typed after another: the list opened where a link may be put (not a picture's "![[").
    _openLinks() {
        if (!this.linkSuggestions || this.readOnly) return;
        const at = this._sourceAtCaret();
        if (!at || at.anchor !== at.caret) return;
        const { source } = at, start = at.caret - 2;
        if (start < 0 || source.slice(start, start + 2) !== '[[' || /[!\[\\]/.test(source[start - 1] ?? '')) return;
        const state = this.raw.isOn ? new MarkdownState(source) : this.controller.state;
        const p = state.paragraphAt(start);
        if (!p || !['paragraph', 'heading', 'cell'].includes(p.kind)) return; // (not in code, front matter, HTML...)
        const lineStart = source.lastIndexOf('\n', start - 1) + 1;
        if ((source.slice(lineStart, start).match(/`/g) ?? []).length % 2 === 1) return; // (in a code span)
        this._links = { start, raw: this.raw.isOn };
        this._showLinks();
    }

    // The list as what is typed after "[[" narrows it; the closing "]]" takes what is named in full; closed when the
    // caret leaves.
    _showLinks() {
        const { start, raw } = this._links;
        const at = this._sourceAtCaret();
        const query = at ? at.source.slice(start + 2, at.caret) : '';
        const rect = this.view.caret && this.view.getCaretRect(this.view.caret);
        if (!at || raw !== this.raw.isOn || at.anchor !== at.caret || at.caret < start + 2 ||
            at.source.slice(start, start + 2) !== '[[' || /[\n[]/.test(query) || !rect) {
            this._closeSuggestions();
            return;
        }
        const closing = query.endsWith(']]');
        const typed = closing ? query.slice(0, -2) : query;
        if (typed.includes(']')) {
            if (!query.endsWith(']')) this._closeSuggestions();
            return;
        }
        const items = this._linkItems(typed, closing);
        if (closing) {
            const exact = items.find((item) => item.exact);
            if (exact) exact.take();
            else this._closeSuggestions();
        } else if (!items.length) {
            this.suggestions.close();
        } else {
            this.suggestions.show(items, rect);
        }
    }

    // What "[[" offers for `typed` ("name#heading|text"): the documents whose names have it (those starting so
    // first), or, after "#", the headings of the document named (none named: this one's). The link's text is the
    // text after "|", or, typed in full and closed, the title typed, or else the document's name or the heading.
    _linkItems(typed, closing) {
        const bar = typed.indexOf('|');
        const target = bar >= 0 ? typed.slice(0, bar) : typed, own = bar >= 0 ? typed.slice(bar + 1).trim() : '';
        const fold = (name) => name.trim().toLowerCase().replace(/\.md$/, '');
        const matching = (names, part) => {
            const q = part.trim().toLowerCase();
            const found = names.filter((name) => name.toLowerCase().includes(q));
            return [...found.filter((name) => name.toLowerCase().startsWith(q)),
                ...found.filter((name) => !name.toLowerCase().startsWith(q))];
        };
        const hash = target.indexOf('#');
        if (hash >= 0) {
            const named = target.slice(0, hash), part = target.slice(hash + 1);
            const doc = named.trim() ? this._linkDocuments().find((each) => fold(each.name) === fold(named)) : null;
            if (named.trim() && !doc) return [];
            const headings = doc ? (doc.headings ?? []).map(String) : this.headings;
            return matching([...new Set(headings)], part).slice(0, 8).map((heading) => ({
                label: doc ? `${doc.name} \u203a ${heading}` : heading,
                exact: heading.toLowerCase() === part.trim().toLowerCase(),
                take: () => this._takeLink(own || heading, (doc ? linkAddress(doc.name) : '') + '#' + headingSlug(heading)),
            }));
        }
        const docs = this._linkDocuments();
        return matching(docs.map((doc) => doc.name), target).slice(0, 8).map((name) => ({
            label: name,
            exact: fold(name) === fold(target),
            take: () => this._takeLink(own || (closing ? target.trim() : name.replace(/\.md$/i, '')), linkAddress(name)),
        }));
    }

    // A link taken: in place of the "[[" and what followed it, one step of Undo.
    _takeLink(text, address) {
        const start = this._links?.start;
        this._links = null;
        const at = this._sourceAtCaret();
        if (start === undefined || !at) return;
        const link = `[${text.replace(/[[\]\\]/g, '\\$&')}](${address})`;
        if (this.raw.isOn) this.view.typeOver(this.positionAt(start), this.positionAt(at.caret), link);
        else this.controller.replace(start, at.caret, link);
        this.suggestions.close();
        this.focus();
    }

    // The source, and the caret and the anchor in it, in either view (in the raw one, the text it holds now).
    _sourceAtCaret() {
        if (!this.raw.isOn) return { source: this.controller.state.source, ...this.controller.selection };
        const { caret, anchor } = this.view;
        if (!caret) return null;
        return { source: this.raw.source(), caret: this.offsetAt(caret), anchor: this.offsetAt(anchor ?? caret) };
    }

    // A ":" just typed: emoji offered where text is written, at the start of a line or after white space.
    _openEmoji() {
        if (!this.emojiSuggestions || this.readOnly) return;
        const at = this._sourceAtCaret();
        if (!at || at.anchor !== at.caret) return;
        const { source } = at, start = at.caret - 1;
        if (source[start] !== ':' || (start > 0 && !/\s/.test(source[start - 1]))) return;
        const state = this.raw.isOn ? new MarkdownState(source) : this.controller.state;
        const p = state.paragraphAt(start);
        if (!p || !['paragraph', 'heading', 'cell'].includes(p.kind)) return; // (not in code, front matter, HTML...)
        const lineStart = source.lastIndexOf('\n', start - 1) + 1;
        if ((source.slice(lineStart, start).match(/`/g) ?? []).length % 2 === 1) return; // (in a code span)
        this._emoji = { start, raw: this.raw.isOn };
        this._showEmoji();
    }

    // The list as what is typed after the ":" narrows it, from its second letter; closed when the caret leaves, or nothing
    // matches. The names loaded first, the first time.
    _showEmoji() {
        const { start, raw } = this._emoji;
        const at = this._sourceAtCaret();
        const query = at ? at.source.slice(start + 1, at.caret) : '';
        const rect = this.view.caret && this.view.getCaretRect(this.view.caret);
        if (!at || raw !== this.raw.isOn || at.anchor !== at.caret || at.caret <= start || at.source[start] !== ':' ||
            !/^[\p{L}\p{N}_-]*$/u.test(query) || !rect) {
            this._closeSuggestions();
            return;
        }
        if (query.length < SHORTEST) {
            this.suggestions.close();
            return;
        }
        const list = loadedEmoji();
        if (!list) {
            loadEmoji().then(() => this._emoji && this._showEmoji(), () => this._closeSuggestions());
            return;
        }
        const items = suggestEmoji(list, query)
            .map(({ emoji, name }) => ({ label: `${emoji}  ${name}`, take: () => this._takeEmoji(emoji) }));
        if (!items.length) this._closeSuggestions();
        else this.suggestions.show(items, rect);
    }

    // An emoji taken: in place of the ":" and what followed it, one step of Undo.
    _takeEmoji(emoji) {
        const start = this._emoji?.start;
        this._emoji = null;
        const at = this._sourceAtCaret();
        if (start === undefined || !at) return;
        usedEmoji(emoji);
        if (this.raw.isOn) this.view.typeOver(this.positionAt(start), this.positionAt(at.caret), emoji);
        else this.controller.replace(start, at.caret, emoji);
        this.focus();
    }

    // ---- Commands ----------------------------------------------------------------------------------------------------

    /**
     * Undoes a step: of the document's history, or in the raw view of its own (an edit at a time). Nothing in a read-only
     * document, which undo would change (the keys and the browser's Edit menu as well as the toolbar).
     */
    undo() {
        if (this.readOnly) return;
        if (this.raw.isOn) this.raw.undo();
        else this.controller.undo();
        this._refreshToolbar();
    }

    redo() {
        if (this.readOnly) return;
        if (this.raw.isOn) this.raw.redo();
        else this.controller.redo();
        this._refreshToolbar();
    }

    get canUndo() {
        return this.raw.isOn ? this.raw.canUndo : this.controller.canUndo;
    }

    get canRedo() {
        return this.raw.isOn ? this.raw.canRedo : this.controller.canRedo;
    }

    /**
     * Several edits as one step of undo: `edits` makes them -- the view's `typeOver`, the controller's `replace`, the
     * commands -- and one undo takes them all back (a page's Replace All, or a command of its own that changes several
     * places). In the raw Markdown view, whose history is its own, they stay an edit each.
     */
    inOneStep(edits) {
        if (this.raw.isOn) edits();
        else this.controller.inOneStep(edits);
        this._refreshToolbar();
    }

    /** Toggles an inline format: 'strong', 'em', 'highlight', 'underline', 'strike', 'code', 'sub', 'sup'. */
    toggleInline(format) {
        if (this._canFormat && this.hasMarks(format)) this.controller.toggleInline(format);
    }

    isInline(format) {
        return !this.raw.isOn && this.controller.isInline(format);
    }

    /**
     * Clear Formatting (Ctrl+Space, MaxPad's and MarkPad's): every format of how text looks taken off the selected text
     * -- bold, italic, underline, highlight, strikethrough, subscript, superscript -- one step of Undo. Code and links
     * stay. False with no selection, or nothing to take off.
     */
    clearInline() {
        return !!this._canFormat && this.controller.clearInline();
    }

    /**
     * 'paragraph', 'h1' to 'h6', 'quote', 'bullet', 'number', 'task' or 'code' (a toggle, as the toolbar's buttons);
     * 'callout' a note, where the caret is in no callout (`makeCallout`).
     */
    setBlockType(type) {
        if (type === 'callout') this.makeCallout('note');
        else if (this._canFormat && (type !== 'task' || this.hasMarks('task'))) this.controller.setBlockType(type);
    }

    /**
     * Paragraph > Callout (MaxPad's, its 1c37607): the paragraphs the selection touches made a callout of `kind` ('note',
     * 'abstract', 'info', 'todo', 'tip', 'success', 'question', 'warning', 'failure', 'danger', 'bug', 'example' or
     * 'quote'; any other a note), its marker on a line of its own above them with no title; a list item comes out of its
     * list first, a quote becomes one as it is, an empty paragraph the marker's line. In a callout, its kind changed.
     * Ctrl+0 and Quote take a callout off. Not in a CommonMark document, which reads none.
     */
    makeCallout(kind = 'note') {
        if (this._canFormat && this.hasMarks('callout')) this.controller.makeCallout(kind, this.githubCallouts);
    }

    /** The kind of the callout the caret is directly in ('note', 'tip'...), or null. */
    get calloutKind() {
        return this.raw.isOn ? null : this.controller.calloutKind;
    }

    /**
     * Whether a callout made here is written as GitHub and Markdig write one, its kind in capitals ("> [!TIP]"), rather
     * than as Obsidian does ("> [!tip]"): MaxPad's Tools > Options > Editing, "CalloutForm". False by default, as MaxPad's.
     * GitHub shows only its own kinds as callouts (note, tip, important, warning, caution), and none with a title.
     */
    /**
     * Languages of the page's own for highlighted code (MaxPad's languages folder, its manual's "Your own languages"):
     * a list, each a language in MaxPad's JSON form -- the text of one of its files (comments and trailing commas
     * allowed, as MaxPad reads them), or the object it is: `{ name, aliases, ignoreCase, rules, spans }`. A block is
     * highlighted in the first whose name or alias its fence names, the page's before the built-in ones; one with the
     * name of a built-in language takes its place. Setting it shows the document's code again in them; one that is no
     * language throws (a TypeError, in MaxPad's words: "A language needs a name."; a SyntaxError for a pattern that is
     * no regular expression), and the languages stay as they were. `parseCodeLanguage` tells whether a file is one, and
     * `builtInLanguageFiles()` gives the built-in ones as files, to start one of one's own from.
     */
    get codeLanguages() {
        return [...(this.options.codeLanguages ?? [])];
    }

    set codeLanguages(list) {
        const own = [...(list ?? [])];
        const languages = own.length ? new CodeLanguages(own) : null;
        this.options.codeLanguages = own;
        this.controller.setLanguages(languages);
    }

    get githubCallouts() {
        return this.options.githubCallouts === true;
    }

    set githubCallouts(on) {
        this.options.githubCallouts = !!on;
    }

    /** Headings of `level` (1 to 6), or paragraphs (0), of the paragraphs the selection touches: not a toggle. */
    setHeadingLevel(level) {
        if (this._canFormat) this.controller.setHeadingLevel(level);
    }

    /**
     * What the caret is in made an ordinary paragraph, whatever its type: a heading, an item, a quote (a level), a block of
     * code (Ctrl+0, and Paragraph in the toolbar's list).
     */
    makeParagraph() {
        if (this._canFormat) this.controller.makeParagraph();
    }

    /** One heading level deeper (`by` 1: a paragraph becomes Heading 1) or shallower (-1). */
    stepHeadingLevel(by) {
        if (this._canFormat) this.controller.stepHeadingLevel(by);
    }

    /**
     * The outline's commands on a section (MaxPad's outline panel): the heading at the view's paragraph `paragraph` (as
     * an outline lists it) and what is under it, down to the next heading of its level or a higher one. Promote and
     * Demote it with every heading of its section (not a top-level heading, nor a section with a Heading 6 in it); Move
     * Up and Move Down (`by` -1 or 1) before the section of its level above it, or after the one below it, under the
     * same heading (not a heading in a quote or a list); Delete it. Promote, Demote and Delete take several headings too
     * (`paragraph` a list), their sections apart or not. One step of Undo each; false where it cannot be done (the raw
     * view, a read-only document, no heading there).
     */
    promoteSection(paragraph) {
        return this._canFormat && this.controller.sectionCommand('promote', paragraph);
    }

    demoteSection(paragraph) {
        return this._canFormat && this.controller.sectionCommand('demote', paragraph);
    }

    moveSection(paragraph, by) {
        return this._canFormat && this.controller.sectionCommand(by < 0 ? 'up' : 'down', paragraph);
    }

    deleteSection(paragraph) {
        return this._canFormat && this.controller.sectionCommand('delete', paragraph);
    }

    /**
     * The Text menu's commands (MaxPad's; "The Text menu, in parts", Part 1), each one step of Undo, false where nothing
     * changed or in the raw view or a read-only document: Join Paragraphs (those the selection touches, or the caret's and
     * the next, a space for each break), Wrap at Column (`column`: those broken where a line would run past it, at a
     * space, as Enter breaks), Convert Soft Line Breaks to Paragraph Breaks, Delete and Insert Empty Paragraphs (in the
     * selection, or the whole document with none).
     */
    joinParagraphs() {
        return this._canFormat && this.controller.textCommand('joinParagraphs');
    }

    wrapAtColumn(column) {
        return this._canFormat && this.controller.textCommand('wrapAtColumn', Math.floor(Number(column)));
    }

    convertSoftLineBreaks() {
        return this._canFormat && this.controller.textCommand('convertSoftLineBreaks');
    }

    deleteEmptyParagraphs() {
        return this._canFormat && this.controller.textCommand('deleteEmptyParagraphs');
    }

    insertEmptyParagraphs() {
        return this._canFormat && this.controller.textCommand('insertEmptyParagraphs');
    }

    /**
     * Remove Redundant White Space and the Blank Operations (MaxPad's Text menu; "The Text menu, in parts", Part 2), on
     * each line of the paragraphs the selection touches or of the whole document, the Markdown's own syntax and code
     * spans left as they are, one step of Undo: `blankOperation(operation)`, 'trimTrailing', 'trimLeading', 'trimBoth',
     * 'tabsToSpaces', 'spacesToTabs', 'leadingSpacesToTabs' or 'redundant'; `eolToSpace(trim)`, each line ending a
     * space and the paragraphs joined, the lines trimmed first with `trim`. False where nothing changed.
     */
    blankOperation(operation) {
        return this._canFormat && this.controller.textCommand('blankOperation', operation);
    }

    eolToSpace(trim = false) {
        return this._canFormat && this.controller.textCommand('eolToSpace', !!trim);
    }

    /**
     * Remove Duplicate Paragraphs, Reverse Paragraph Order and Sort (MaxPad's Text menu; "The Text menu, in parts",
     * Part 3), over the paragraphs the selection touches or the whole document: the paragraphs and headings with text
     * move, or go, each with its own Markdown, and what is between them stays where it is. `sortParagraphs(descending,
     * locales)` orders them as the language `locales` (the browser's, if not given) orders words. One step of Undo each;
     * false where nothing changed.
     */
    removeDuplicateParagraphs() {
        return this._canFormat && this.controller.textCommand('removeDuplicateParagraphs');
    }

    reverseParagraphOrder() {
        return this._canFormat && this.controller.textCommand('reverseParagraphOrder');
    }

    sortParagraphs(descending = false, locales = undefined) {
        return this._canFormat && this.controller.textCommand('sortParagraphs', !!descending, locales);
    }

    /**
     * Add Prefix, Add Suffix, Remove Prefix and Remove Suffix (MaxPad's Text menu): `text`, Markdown, put at the start of
     * the text of each paragraph the selection touches (the caret's, with none), after its quote's markers, its item's
     * marker or its hashes, or at its end with `atEnd`; with `add` false, taken from each that starts (or ends) with it.
     * One step of Undo; false where nothing changed.
     */
    affix(text, atEnd = false, add = true) {
        return this._canFormat && this.controller.textCommand('affix', String(text ?? ''), !!atEnd, !!add);
    }

    /**
     * A heading dragged in an outline: its section (the heading at the view's paragraph `paragraph`) moved before the
     * heading at paragraph `before` (the paragraph count: to the end), its headings keeping their levels; one step of
     * Undo. False where it cannot: into itself, or a heading in a quote or a list.
     */
    moveSectionTo(paragraph, before) {
        return this._canFormat && this.controller.sectionCommand('before', paragraph, before);
    }

    /**
     * Select Section: the section of the heading at the view's paragraph `paragraph` selected, its lines; of several
     * (a list), when they follow one another. False for none.
     */
    selectSection(paragraph) {
        if (this.raw.isOn) return false;
        const ranges = [].concat(paragraph).sort((a, b) => a - b).map((p) => sectionRange(this.controller.state, p));
        if (!ranges.length || ranges.some((range) => !range)) return false;
        // (none inside another's)
        const runs = ranges.filter((range, i) => !ranges.slice(0, i).some((other) => range[0] < other[1]));
        if (runs.some((range, i) => i > 0 && range[0] !== runs[i - 1][1])) return false; // (apart: not one stretch)
        this.select(runs[0][0], runs[runs.length - 1][1]);
        return true;
    }

    /**
     * Copy Sections: the Markdown of the sections of the headings at the view's paragraphs `paragraph` (one, or a list:
     * apart or not, one after another, a blank line between two); null in the raw view or for a heading that is none of
     * the document itself. The page puts it on the clipboard.
     */
    sectionsMarkdown(paragraph) {
        return this.raw.isOn ? null : sectionsMarkdown(this.controller.state, paragraph);
    }

    /** The type of the paragraph at the caret ('markdown' in the raw view). */
    get blockType() {
        return this.raw.isOn ? 'markdown' : this.controller.blockType;
    }

    insertTable(columns = 3, rows = 2) {
        if (this._canFormat && this.hasMarks('table')) this.controller.insertTable(columns, rows);
    }

    /**
     * The caret's table, as the Table menu asks of it (MaxPad's TableService): `{ row, column, rows, columns, alignment,
     * canDeleteRows, canDeleteColumn }` (`row` 0 the header, `alignment` 'left', 'center', 'right' or '' for the caret's
     * column), or null outside a table and in the raw view.
     */
    get tableInfo() {
        return this.raw.isOn ? null : this.controller.tableInfo();
    }

    /**
     * The Table menu's commands on the caret's table (MaxPad's; "Table commands, in parts", Part 1), each one step of
     * Undo and false where it did nothing: `insertTableRow(above)`, an empty row below the caret's (or above it; never
     * above the header), the caret in it; `insertTableColumn(right)`, an empty column left of the caret's (or right of
     * it); `deleteTableRows()`, the rows the selection touches, never the header; `deleteTableColumn()`, the caret's,
     * never the last; `alignTableColumn(alignment)`, 'left', 'center', 'right' or '' (by the stylesheet), its delimiter
     * cell as long as it was; `deleteTable()`, the whole table.
     */
    insertTableRow(above = false) {
        return this._canFormat && this.controller.tableCommand('insertRow', !!above);
    }

    insertTableColumn(right = false) {
        return this._canFormat && this.controller.tableCommand('insertColumn', !!right);
    }

    deleteTableRows() {
        return this._canFormat && this.controller.tableCommand('deleteRows');
    }

    deleteTableColumn() {
        return this._canFormat && this.controller.tableCommand('deleteColumn');
    }

    alignTableColumn(alignment = '') {
        const known = ['left', 'center', 'right'].includes(alignment) ? alignment : '';
        return this._canFormat && this.controller.tableCommand('alignColumn', known);
    }

    deleteTable() {
        return this._canFormat && this.controller.tableCommand('deleteTable');
    }

    /**
     * Convert Text to Table and Convert Table to Text (MaxPad's Table menu; "Table commands, in parts", Part 2), one step
     * of Undo each and false where nothing was converted: `convertTextToTable(columns)`, the paragraphs and headings the
     * selection touches (the caret's, with none; not in a list, a quote or a table) the cells of a table `columns` wide,
     * row by row, the first row its header; `convertTableToText()`, each cell of the caret's table (not one in a list or
     * a quote) a paragraph again, an empty cell none. `tableConversions`: `{ textToTable, tableToText }`, whether each
     * can be done where the selection is (both false in a read-only document and in the raw view).
     */
    convertTextToTable(columns = 3) {
        const count = Math.trunc(Number(columns));
        return this._canFormat && this.hasMarks('table') && count >= 1 &&
            this.controller.tableCommand('convertTextToTable', count);
    }

    convertTableToText() {
        return this._canFormat && this.controller.tableCommand('convertTableToText');
    }

    get tableConversions() {
        return this._canFormat ? this.controller.tableConversions() : { textToTable: false, tableToText: false };
    }

    /**
     * The document's bookmarks (MaxPad's; `SourceBookmarks`): names at places in the Markdown, offsets in the source
     * with "\n" line endings, which move with its text as it is edited -- by Undo and Redo, and the raw view's edits,
     * too. Each paragraph with one has a ribbon beside its first line, which says their names on the pointer (none in
     * the raw view). Markdown has no bookmarks: they are not in the document's text nor in its history, and a document
     * loaded (`value`) has none.
     */
    get bookmarks() {
        return this._bookmarks;
    }

    // The ribbons beside the paragraphs with bookmarks, set again as the document, the bookmarks or the view change.
    _markBookmarks() {
        const items = this._bookmarks.items;
        if (this.raw.isOn || !items.length) return this.view.setParagraphMarks(null);
        const { source, projection } = this.controller.state;
        return this.view.setParagraphMarks(items.map((item) => projection.toView(Math.min(item.offset, source.length))
            .paragraph));
    }

    // What a ribbon says: the names of the bookmarks of its paragraph, a line each.
    _bookmarkNames(index) {
        if (this.raw.isOn) return null;
        const { source, projection } = this.controller.state;
        const names = this._bookmarks.items.filter((item) => projection.toView(Math.min(item.offset, source.length))
            .paragraph === index).map((item) => item.name);
        return names.join('\n') || null;
    }

    /**
     * Compare (MaxPad's; "Comparing, in parts", Part 1): the document compared with `markdown` (its saved version, for a
     * page's Compare with Saved Version), shown in the text and marked again as it changes, until `compareWith(null)`.
     * In the formatted view the paragraphs are compared by the Markdown they are written as, in the raw view the lines:
     * a paragraph added on light green, one changed on light green with its new words on a stronger green, and what
     * was there before (the old paragraph, its words gone on a stronger red, or one removed) on red before the paragraph
     * after it, where the caret never goes. `label` names what it is compared with, for the page to say.
     */
    compareWith(markdown, label = '') {
        this._comparison = markdown === null || markdown === undefined ? null
            : { old: String(markdown).replace(/\r\n?/g, '\n'), label, counts: null, places: [] };
        this._markComparison();
    }

    /**
     * The comparison going on: `{ label, changed, added, removed, endings }` (`endings` true where nothing differs but
     * the line endings or blank lines), or null.
     */
    get comparison() {
        const at = this._comparison;
        return at ? { label: at.label, ...at.counts } : null;
    }

    /** Compare > Next Difference (1) and Previous Difference (-1): the caret to the next place that differs, round. */
    nextDifference(by = 1) {
        const places = this._comparison?.places ?? [];
        if (!places.length) return false;
        const here = this.view.caret?.paragraph ?? 0;
        const next = by > 0 ? places.find((i) => i > here) ?? places[0] : [...places].reverse().find((i) => i < here) ??
            places[places.length - 1];
        this.view.select({ paragraph: next, index: 0 }, { paragraph: next, index: 0 });
        this.view.scrollToMiddle({ paragraph: next, index: 0 });
        return true;
    }

    // The comparison worked out again and shown: the view's paragraphs (in the raw view its lines) against the old text's.
    _markComparison() {
        const at = this._comparison;
        if (!at) return this.view.setDiffMarks(null);
        const raw = this.raw.isOn;
        let texts, indexes, oldTexts;
        if (raw) {
            texts = this.raw.texts();
            indexes = texts.map((_, k) => k);
            oldTexts = at.old.split('\n');
        } else {
            const state = this.controller.state, ps = state.paragraphs;
            indexes = ps.map((_, k) => k).filter((k) => ps[k].kind !== 'blank');
            texts = indexes.map((k) => state.source.slice(ps[k].start, ps[k].end));
            at.oldState ??= new MarkdownState(at.old);
            const old = at.oldState.paragraphs.filter((p) => p.kind !== 'blank');
            oldTexts = old.map((p) => at.old.slice(p.start, p.end));
        }
        const paragraphs = new Map(), before = new Map(), words = [], places = new Set();
        let pending = [], changed = 0, added = 0, removed = 0;
        const flush = (key) => {
            if (!pending.length) return;
            before.set(key, pending);
            places.add(key === 'end' ? indexes[indexes.length - 1] ?? 0 : key);
            pending = [];
        };
        for (const change of lineChanges(oldTexts, texts)) {
            if (change.kind === 'removed') {
                pending.push({ text: oldTexts[change.oldIndex], removed: [] });
                removed++;
                continue;
            }
            const i = indexes[change.newIndex];
            if (change.kind === 'changed') pending.push({ text: oldTexts[change.oldIndex], removed: change.inline.removed });
            flush(i);
            if (change.kind === 'same') continue;
            paragraphs.set(i, change.kind);
            places.add(i);
            if (change.kind === 'added') added++;
            else changed++;
            for (const { start, length } of change.inline?.added ?? []) {
                words.push({ start: { paragraph: i, index: start }, end: { paragraph: i, index: start + length } });
            }
        }
        flush('end');
        const same = !changed && !added && !removed;
        at.counts = { changed, added, removed, endings: same && this.value.replace(/\r\n?/g, '\n') !== at.old };
        at.places = [...places].sort((a, b) => a - b);
        this.view.setDiffMarks({ paragraphs, before, words });
        return undefined;
    }

    /**
     * Select Table, Select Table Row and Select Table Column (MaxPad's Table menu; "Table commands, in parts", Part 3),
     * of the caret's table; false outside one, and in the raw view. A whole table selected is replaced whole by what is
     * typed or pasted, and taken away by Backspace, Delete and Cut; Copy copies its Markdown. A row is the ordinary
     * selection from its first cell to its last. A column is a selection of the view's own (`view.selectedTableColumn`):
     * Copy copies its cells, one to a line; Delete, Backspace and Cut empty them; typing, a click or a move lets it go.
     */
    selectTable() {
        return !this.raw.isOn && this.view.selectTable();
    }

    selectTableRow() {
        return !this.raw.isOn && this.view.selectTableRow();
    }

    selectTableColumn() {
        return !this.raw.isOn && this.view.selectTableColumn();
    }

    /**
     * Insert > Footnote (MaxPad's, its d001a3e): a reference at the caret, labelled with the next number no note has, and
     * its note, empty, at the end of the document, where the caret goes; one step of Undo. In text, not in code; in
     * MaxPad's flavor only, the only one with footnotes. (MaxPad's key, Ctrl+Alt+F, is not taken: no key of the editor's
     * is on Ctrl and Alt, which is AltGr.)
     */
    insertFootnote() {
        if (this._canFormat && this.hasMarks('footnote')) this.controller.insertFootnote();
    }

    /** Insert > Table of Contents (MaxPad's): `[TOC]` after the block at the caret, shown as the list of the headings. */
    insertToc() {
        if (this._canFormat) this.controller.insertToc();
    }

    insertRule() {
        if (this._canFormat) this.controller.insertRule();
    }

    insertCodeBlock(language = '') {
        if (this._canFormat) this.controller.insertCodeBlock(language);
    }

    /**
     * The selection made a link to `address` (with `title`, if given); in a link, that link's address changed instead,
     * its text and title kept, and an empty address takes the link away, leaving its text (MaxPad's Ctrl+K).
     */
    insertLink(address, title = '') {
        if (this._canFormat) this.controller.insertLink(address, title);
    }

    insertImage(address, description = '') {
        if (this._canFormat) this.controller.insertImage(address, description);
    }

    /**
     * Asks for a link's address (the page's `prompt`, or the browser's) and makes the selection a link to it; in a link,
     * asks with its address and changes it (an empty answer takes the link away). Cancelled, or answered with just
     * "https://", it does nothing.
     */
    async promptLink() {
        if (!this._canFormat) return;
        const current = this.controller.linkAtCaret();
        const answer = await this._ask('Link address:', current?.destination ?? 'https://');
        this.focus();
        if (answer === null || answer === undefined) return;
        const address = String(answer).trim();
        if (address !== 'https://') this.insertLink(address);
    }

    async promptImage() {
        if (!this._canFormat) return;
        const address = await this._ask('Picture address:', '');
        this.focus();
        if (address) this.insertImage(address.trim(), '');
    }

    async _ask(question, value) {
        if (this.options.prompt) return this.options.prompt(question, value);
        return window.prompt(question, value);
    }

    /**
     * A command by name, as the toolbar runs it ('strong', 'h2', 'bullet', 'undo', 'table', 'link'...): one of COMMANDS'.
     * A name that is none throws.
     */
    execute(name) {
        const command = COMMANDS.get(name);
        if (!command) throw new Error(`MarkdownEditor: no command "${name}".`);
        return command(this);
    }

    /** Whether `name` is a command's: one `execute` takes, and a toolbar item of that name a button that runs it. */
    static isCommand(name) {
        return COMMANDS.has(name);
    }

    // ---- Keys, toolbar, links ---------------------------------------------------------------------------------------

    // The keys: MaxPad's (a browser gives a page Ctrl+1 to Ctrl+6 before it switches tabs with them, and switches none
    // when the page takes them), and other keys for the lists, where a browser keeps MaxPad's (Ctrl+Shift+T, [ and ]).
    // The quote, the block of code and the horizontal line are on MaxPad's and MarkPad's Ctrl+Shift+Q, C and L (the
    // user, 2026-12-02: "Follow the conventions of MaxMark and MarkPad, in that order, BUT avoid conflicts with
    // non-English characters"). No key of the editor's is on Ctrl and Alt, which is AltGr: the three were on Ctrl+Alt+Q,
    // C and L -- the Polish ć and ł, the German @ -- and the headings had Ctrl+Alt+0 to 6 as well as Ctrl+0 to 6, which
    // type a character on a Spanish and on a French keyboard (the user, of those: "Remove them").
    _bindKeys() {
        const keys = this.view.keymap;
        const run = (fn) => () => {
            fn();
            return true;
        };
        keys.set('Ctrl+Shift+R', run(() => this.toggleRawMode()));
        // (MaxPad's F12, with Shift: F12 is the browser's, its developer tools -- the user, 2026-12-06: "Make Shift+F12
        // toggle RAW mode")
        keys.set('Shift+F12', run(() => this.toggleRawMode()));
        keys.set('Ctrl+Z', run(() => this.undo()));
        keys.set('Ctrl+Y', run(() => this.redo()));
        keys.set('Ctrl+Shift+Z', run(() => this.redo()));
        keys.set('Ctrl+B', run(() => this.toggleInline('strong')));
        keys.set('Ctrl+I', run(() => this.toggleInline('em')));
        keys.set('Ctrl+U', run(() => this.toggleInline('underline')));
        keys.set('Ctrl+Shift+X', run(() => this.toggleInline('strike')));
        keys.set('Ctrl+Shift+H', run(() => this.toggleInline('highlight'))); // (MaxPad's, Typora's)
        keys.set('Ctrl+`', run(() => this.toggleInline('code')));
        keys.set('Ctrl+Space', run(() => this.clearInline())); // (MaxPad's and MarkPad's Clear Formatting)
        keys.set('Ctrl+K', run(() => this.promptLink()));
        for (let level = 1; level <= 6; level++) keys.set(`Ctrl+${level}`, run(() => this.setHeadingLevel(level)));
        keys.set('Ctrl+0', run(() => this.makeParagraph()));
        keys.set('Ctrl+Shift+7', run(() => this.setBlockType('number')));
        keys.set('Ctrl+Shift+8', run(() => this.setBlockType('bullet')));
        keys.set('Ctrl+Shift+9', run(() => this.setBlockType('task')));
        keys.set('Ctrl+Shift+Q', run(() => this.setBlockType('quote')));
        keys.set('Ctrl+Shift+C', run(() => this.setBlockType('code')));
        keys.set('Ctrl+Shift+L', run(() => this.insertRule()));
        keys.set('Alt+F10', run(() => this.focusToolbar())); // (the toolbar's key in editors of the web)
        keys.set('Alt+Shift+F1', run(() => {
            this.screenReader = this.view.screenReader ? 'off' : 'on';
            this.view.announce(this.view.screenReader ? 'Screen reader mode on' : 'Screen reader mode off');
        }));
        // (the zoom has no keys, as MaxPad's: Ctrl and the mouse wheel zoom, about 2% a notch)
        this.view.scroller.addEventListener('wheel', (event) => {
            if (!event.ctrlKey) return;
            event.preventDefault();
            const notches = event.deltaY / (event.deltaMode === 1 ? 3 : event.deltaMode === 2 ? 0.3 : 100);
            this.zoom = this.zoom * Math.pow(0.98, notches);
        }, { passive: false });
        // (keys by where they are, whatever a layout types with them: the backquote, ` on most layouts and Dead on some;
        // and the = and - keys: Ctrl+- a bullet, as Ctrl+Shift+8, Markdown's bullet, and Ctrl+Shift+= and Ctrl+Shift+-
        // the heading level one deeper or shallower, as MaxPad's since its user's "Toggle Bullet" of 2026-12-02, which
        // moved the pair from Ctrl+= and Ctrl+-. Ctrl+= is no key of the editor's, and the browser's zoom has it; so has
        // Ctrl and the number pad's + and -, which were the pair's too until then.)
        const byCode = {
            Backquote: () => this.toggleInline('code'),
            Minus: () => this.setBlockType('bullet'),
            'Shift+Equal': () => this.stepHeadingLevel(1),
            'Shift+Minus': () => this.stepHeadingLevel(-1),
        };
        // (a key with no code -- a virtual keyboard's, a remote desktop's -- by what it types)
        const codeOf = { '`': 'Backquote', '=': 'Equal', '+': 'Equal', '-': 'Minus', '_': 'Minus' };
        this.view.addEventListener('key', (event) => {
            const { event: key } = event.detail;
            const code = key.code || codeOf[key.key];
            const command = byCode[(key.shiftKey && code !== 'Backquote' ? 'Shift+' : '') + code];
            if (command && (key.ctrlKey || key.metaKey) && !key.altKey) {
                event.preventDefault();
                command();
            }
        });
    }

    /**
     * The toolbar's items, in order: DEFAULT_TOOLBAR's names (a page picks which it wants, in its order), '|' for a
     * separator, and the page's own buttons, each an object { name, title, icon (an SVG: a whole <svg> element, or what
     * goes inside a 24 x 24 one drawn as the editor's icons are, in strokes), label (text, for a button with no icon),
     * onClick(editor, event), pressed(editor) (true or false: a switch, shown pressed or not), enabled(editor) }. A click
     * on one of the page's buttons calls its `onClick` and raises 'toolbarclick' (`detail.name`, `detail.item`); the
     * caret stays in the editor. Setting it builds the toolbar again; an empty list (or false) shows none.
     */
    get toolbarItems() {
        return [...(this._toolbarItems ?? [])];
    }

    set toolbarItems(items) {
        this.options.toolbar = items;
        this.toolbar?.remove();
        this.toolbar = null;
        this.blockSelect = null;
        this._buildToolbar();
        this.refreshToolbar();
    }

    /** Shows again what the toolbar's buttons say (pressed, enabled): for a page whose own buttons' state changed. */
    refreshToolbar() {
        this._refreshToolbar();
    }

    _buildToolbar() {
        const toolbar = this.options.toolbar;
        const items = toolbar === true ? DEFAULT_TOOLBAR : Array.isArray(toolbar) && toolbar.length ? toolbar : null;
        this.buttons = new Map();
        this._customButtons = new Map();
        this._toolbarItems = items ? [...items] : [];
        if (!items) return;
        const bar = document.createElement('div');
        bar.className = 'mde-toolbar';
        bar.setAttribute('role', 'toolbar');
        bar.setAttribute('aria-label', 'Formatting');
        for (const item of items) {
            if (item && typeof item === 'object') {
                bar.append(this._customButton(item));
                continue;
            }
            if (item === '|') {
                const separator = document.createElement('span');
                separator.className = 'mde-sep';
                bar.append(separator);
                continue;
            }
            if (item === 'block') {
                const select = document.createElement('select');
                select.title = LABELS.block;
                select.setAttribute('aria-label', 'Paragraph type');
                for (const [value, label] of BLOCK_OPTIONS) select.append(new Option(label, value));
                select.addEventListener('change', () => {
                    if (select.value === 'paragraph') this.makeParagraph();
                    else this.setHeadingLevel(+select.value[1]);
                    this.focus();
                });
                this.blockSelect = select;
                bar.append(select);
                continue;
            }
            const button = document.createElement('button');
            button.type = 'button';
            // (the editor's own icon and label for the name, if it has them: a name is a page's text -- the words of
            // the element's `toolbar` attribute -- and is written as text, never as markup; one with no icon, a
            // command such as 'h2' or a name that is no command, is a button of its text)
            const own = (table) => (Object.prototype.hasOwnProperty.call(table, item) ? table[item] : null);
            if (!COMMANDS.has(item)) {
                // (a name that is no command -- misspelt, say: shown, so that the page's author sees which name it is,
                // and off for good, whatever the document's state turns on and off -- it is none of `this.buttons`,
                // which `_refreshToolbar` goes through -- and the keyboard's way through the toolbar steps over it)
                button.textContent = String(item);
                button.title = `"${item}" is not a command of the editor's`;
                button.setAttribute('aria-label', button.title);
                button.disabled = true;
                bar.append(button);
                continue;
            }
            const label = own(LABELS) ?? String(item);
            button.title = label;
            button.setAttribute('aria-label', label);
            const icon = own(ICONS);
            if (icon) button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
            else button.textContent = String(item);
            if (item === 'zoom') button.className = 'mde-zoom'; // (its text is the zoom: _refreshToolbar)
            // (a click keeps the caret in the editor: the button does not take the focus)
            button.addEventListener('mousedown', (event) => event.preventDefault());
            button.addEventListener('click', () => {
                this.execute(item);
                if (item !== 'link' && item !== 'image') this.focus();
            });
            this.buttons.set(item, button);
            bar.append(button);
        }
        this.root.insertBefore(bar, this.body);
        this.toolbar = bar;
        // (one Tab stop: the arrow keys, Home and End go from control to control, Escape back to the text)
        bar.addEventListener('keydown', (event) => this._onToolbarKey(event));
        bar.addEventListener('focusin', (event) => this._rove(event.target));
        this._rove(null);
    }

    /** Gives the focus to the toolbar (Alt+F10 in the text): its control that was last in use, or its first. */
    focusToolbar() {
        if (!this.toolbar) return;
        this._rove(null);
        this._toolbarControls().find((control) => control.tabIndex === 0)?.focus();
    }

    // The toolbar's controls that can take the focus, in order.
    _toolbarControls() {
        return this.toolbar ? [...this.toolbar.querySelectorAll('button, select')].filter((c) => !c.disabled) : [];
    }

    // The toolbar is one Tab stop (WAI-ARIA's toolbar): `control` is the one with tabIndex 0, the others -1; null keeps
    // the one there is, or takes the first that can be used when it cannot.
    _rove(control) {
        if (!this.toolbar) return;
        const all = [...this.toolbar.querySelectorAll('button, select')];
        const usable = all.filter((c) => !c.disabled);
        let current = control && usable.includes(control) ? control : all.find((c) => c.tabIndex === 0);
        if (!current || current.disabled) current = usable[0] ?? null;
        for (const c of all) c.tabIndex = c === current ? 0 : -1;
    }

    _onToolbarKey(event) {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const controls = this._toolbarControls();
        const at = controls.indexOf(document.activeElement);
        let next = null;
        switch (event.key) {
            case 'ArrowRight': next = controls[(at + 1) % controls.length]; break;
            case 'ArrowLeft': next = controls[(at - 1 + controls.length) % controls.length]; break;
            case 'Home': next = controls[0]; break;
            case 'End': next = controls[controls.length - 1]; break;
            case 'Escape':
                event.preventDefault();
                this.focus();
                return;
            default: return;
        }
        if (!next) return;
        event.preventDefault();
        this._rove(next);
        next.focus();
    }

    // A button of the page's own (`toolbarItems`): drawn as the editor's are, its click the page's.
    _customButton(item) {
        const button = document.createElement('button');
        button.type = 'button';
        const title = item.title ?? item.label ?? item.name ?? '';
        if (title) {
            button.title = title;
            button.setAttribute('aria-label', title);
        }
        const icon = typeof item.icon === 'string' ? item.icon.trim() : '';
        if (icon.startsWith('<svg')) button.innerHTML = icon;
        else if (icon) button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`;
        else button.textContent = item.label ?? item.name ?? '?';
        if (item.name) button.dataset.name = item.name;
        button.addEventListener('mousedown', (event) => event.preventDefault());
        button.addEventListener('click', (event) => {
            item.onClick?.(this, event);
            this.dispatchEvent(new CustomEvent('toolbarclick', { detail: { name: item.name ?? null, item } }));
            this._refreshToolbar();
            if (item.keepFocus !== false) this.focus();
        });
        this._customButtons.set(button, item);
        return button;
    }

    _refreshToolbar() {
        for (const [button, item] of this._customButtons ?? []) {
            const pressed = item.pressed?.(this);
            if (pressed === true || pressed === false) button.setAttribute('aria-pressed', String(pressed));
            if (item.enabled) button.disabled = !item.enabled(this);
        }
        if (!this.buttons?.size && !this.blockSelect) {
            this._rove(null);
            return;
        }
        const readOnly = this.readOnly, raw = this.raw.isOn;
        const type = this.blockType;
        for (const [item, button] of this.buttons) {
            let pressed = null;
            if (['strong', 'em', 'underline', 'strike', 'highlight', 'code'].includes(item)) pressed = this.isInline(item);
            else if (['quote', 'bullet', 'number', 'task'].includes(item)) {
                pressed = type === item || (item === 'quote' && type === 'callout'); // (a callout is a quote)
            }
            else if (item === 'codeblock') pressed = type === 'code';
            else if (item === 'marks') pressed = this.showFormattingMarks;
            else if (item === 'raw') pressed = raw;
            else if (item === 'numbers') pressed = this.showParagraphNumbers;
            else if (item === 'types') pressed = this.showParagraphTypes;
            else if (item === 'outline') pressed = this.showOutline;
            else if (item === 'zoom') {
                const text = Math.round(this.zoom * 100) + '%';
                if (button.textContent !== text) button.textContent = text;
            } else if (item === 'zoomin') button.disabled = this.zoom >= MAX_ZOOM - 1e-9;
            else if (item === 'zoomout') button.disabled = this.zoom <= MIN_ZOOM + 1e-9;
            if (pressed !== null) button.setAttribute('aria-pressed', String(pressed));
            if (item === 'undo') button.disabled = readOnly || !this.canUndo;
            else if (item === 'redo') button.disabled = readOnly || !this.canRedo;
            else if (!VIEW_ITEMS.has(item)) {
                button.disabled = readOnly || (raw && !RAW_ITEMS.has(item)) || !this.hasMarks(item);
            }
        }
        if (this.blockSelect) {
            const known = BLOCK_OPTIONS.some(([value]) => value === type);
            this.blockSelect.value = known ? type : 'paragraph';
            this.blockSelect.disabled = readOnly || raw;
        }
        this._rove(null); // (the toolbar's Tab stop stays on a control that can be used)
    }

    _applyThemeColors() {
        const t = this.styles.theme;
        const dark = isDark(t.background, this.root);
        const set = (name, value) => this.root.style.setProperty(name, value);
        set('--mde-bg', t.background);
        set('--mde-ink', t.color);
        set('--mde-line', dark ? '#3a3d42' : '#d0d7de');
        set('--mde-bar', dark ? '#25272b' : '#f6f8fa');
        set('--mde-hover', dark ? '#33363c' : '#e7eaee');
        set('--mde-pressed', dark ? '#2e3a50' : '#dbe7ff');
        set('--mde-accent', t.linkColor);
    }

    // A link followed: to a place of this document, which 'linkfollowed' tells of with where the user was (MaxPad's
    // LinkService.Followed, which its window's Go Back comes back by), or the page's to follow (`linkclick`).
    _onLinkClick(event) {
        const { link } = event.detail;
        const from = this.place;
        const followed = (went) => went && this.dispatchEvent(new CustomEvent('linkfollowed', { detail: { from } }));
        // (a footnote's reference: to its note's text -- MaxPad's GoToNote, its d18836f)
        const note = /^#fn:(.+)$/.exec(link.target);
        if (note && !this.raw.isOn) {
            const at = this.controller.noteOffset(note[1]);
            followed(at !== null && this._jumpTo(at));
            return;
        }
        // (Obsidian's link of this document, [[#Heading]] or [[#^block]]: to its heading or its block -- MaxPad's
        // FollowWikiLink, its 13c3af3; one to another note is the page's, told of it with its names, `detail.wiki`:
        // the user's answer (a) of 2026-12-06)
        if (link.wiki && !link.wiki.note) {
            if (!this.raw.isOn) followed(this._goToWiki({ ...link.wiki, headings: link.headings }));
            return;
        }
        const detail = { href: link.target, title: link.title ?? null };
        if (link.wiki) detail.wiki = { ...link.wiki };
        const relay = new CustomEvent('linkclick', { cancelable: true, detail });
        this.dispatchEvent(relay);
        if (relay.defaultPrevented) return;
        // (a heading of this document, "#slug": to it, at the top of the view -- MaxPad's GoToHeading)
        const heading = this.raw.isOn ? null : headingOfLink(this.controller.state, link.target);
        if (heading !== null) followed(this._jumpTo(textStartOf(this.controller.state.paragraphs[heading])));
        else if (this.options.openLinks && /^(https?:|mailto:)/i.test(link.target)) {
            window.open(link.target, '_blank', 'noopener');
        }
    }

    // The caret to the start of the text of the heading or the block an Obsidian link of this document names
    // (`{ headings, block }`). False where there is none.
    _goToWiki(wiki) {
        const state = this.controller.state;
        const at = wikiParagraph(state, wiki);
        return at !== null && this._jumpTo(textStartOf(state.paragraphs[at]));
    }

    /**
     * The caret to the heading a link names by its slug (`plan` for `#plan`, `plan-1` the second of that name, as GitHub
     * names them), at the top of the view, as following such a link goes (MaxPad's GoToHeading): for a page that follows
     * a link of another document's to a heading of this one (`[x](notes.md#plan)`). False where there is none, or in the
     * raw view.
     */
    goToHeading(slug) {
        if (this.raw.isOn) return false;
        const at = headingOfLink(this.controller.state, '#' + String(slug ?? '').replace(/^#/, ''));
        return at !== null && this._jumpTo(textStartOf(this.controller.state.paragraphs[at]));
    }

    // The caret to an offset of the Markdown, its line at the top of the view, as MaxPad's GoToPlace puts it: true.
    _jumpTo(offset) {
        this.select(offset);
        if (this.view.caret) this.view.scrollToLineAt(this.view.caret, 0);
        this.focus();
        return true;
    }

    /**
     * Where the user is in the document (MaxPad's LinkService.Here): `{ anchor, caret, scrollTop }`, the selection by
     * its offsets in the Markdown (line endings "\n"), and how far the text is scrolled. `goToPlace` comes back to it;
     * 'linkfollowed' gives the one a link was followed from, for a page's Go Back.
     */
    get place() {
        const { anchor, caret } = this.selection;
        return { anchor, caret, scrollTop: this.view.scroller.scrollTop };
    }

    /**
     * Generate Internal Link (MaxPad's LinkService.CopyLinkToCaret and CopyLinkToHeading): a Markdown link to the heading
     * of the part the caret is in -- the heading it is on, or the last one before it -- its text the selected text (in
     * one paragraph), or else the heading's: `[The plan](#the-plan)`, its address the heading's slug as GitHub names it
     * (the second of a name "-1"). Given `paragraph`, the index of a heading's paragraph in the view (as an outline
     * lists it), a link to that heading with its text. Null in the raw view, with no heading before the caret, or for a
     * heading with no letters or digits to name it by. The page puts it on the clipboard.
     */
    internalLink(paragraph = null) {
        if (this.raw.isOn) return null;
        const state = this.controller.state, paragraphs = state.paragraphs;
        let heading = paragraph, text = '';
        if (paragraph === null) {
            const { anchor, caret } = this.controller.selection;
            const [start, end] = [Math.min(anchor, caret), Math.max(anchor, caret)];
            const from = state.projection.toView(start), to = state.projection.toView(end);
            heading = from.paragraph;
            while (heading >= 0 && paragraphs[heading]?.kind !== 'heading') heading--;
            // (what the selection shows, its syntax left out, in one line)
            if (start !== end && from.paragraph === to.paragraph) {
                let at = 0;
                for (const run of paragraphs[from.paragraph].runs) {
                    if (run.owner === null) text += run.text.slice(Math.max(0, from.index - at), Math.max(0, to.index - at));
                    at += run.text.length;
                }
                text = text.replace(/\s+/g, ' ').trim(); // (a line ending, U+2028, a space)
            }
        }
        if (paragraphs[heading]?.kind !== 'heading') return null;
        // (the slugs of the headings in order, a second of the same name "-1": as following a link counts them)
        const seen = new Map();
        let slug = '';
        for (let i = 0; i <= heading; i++) {
            if (paragraphs[i].kind !== 'heading') continue;
            const own = headingSlug(shownLine(paragraphs[i]));
            if (!own) {
                if (i === heading) slug = '';
                continue;
            }
            const count = seen.get(own) ?? 0;
            seen.set(own, count + 1);
            if (i === heading) slug = count ? `${own}-${count}` : own;
        }
        if (!slug) return null;
        const shown = text || shownLine(paragraphs[heading]);
        return `[${shown.replace(/[[\]\\]/g, '\\$&')}](#${slug})`;
    }

    /** Back at a place (`place`'s): the selection where it was, the text scrolled as it was, the keyboard in it. */
    goToPlace(place) {
        const length = this.value.replace(/\r\n?/g, '\n').length; // (in either view)
        const at = (offset) => Math.max(0, Math.min(Number(offset) || 0, length));
        this.select(at(place.anchor ?? place.caret), at(place.caret));
        this.view.scroller.scrollTop = Number(place.scrollTop) || 0;
        this.focus();
    }
}

// Whether a CSS color is dark (what the frame and the toolbar are drawn in: the theme's background), however it is
// written -- "#111", "rgb(...)", "hsl(...)", "oklch(...)", a name, a custom property of the page's -- as the browser
// computes it on `element` (on the page's root while the element is not in the page) and draws it (one pixel of a
// canvas). A color it cannot tell, or a transparent one, is light.
let pixel = null;
function isDark(color, element) {
    if (!color || typeof document === 'undefined') return false;
    const probe = document.createElement('span');
    probe.style.color = color;
    if (!probe.style.color) return false; // (not a color)
    probe.style.display = 'none';
    (element?.isConnected ? element : document.documentElement).append(probe);
    const computed = getComputedStyle(probe).color;
    probe.remove();
    pixel ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 })
        .getContext('2d', { willReadFrequently: true });
    if (!pixel) return false;
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = computed;
    pixel.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data;
    return a > 0 && 0.299 * r + 0.587 * g + 0.114 * b < 128;
}
