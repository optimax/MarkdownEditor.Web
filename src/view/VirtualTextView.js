// VirtualTextView for the web: a rich text view of many independent paragraphs, each a list of runs, that lays out and
// draws only the paragraphs near the viewport however long the document is, and draws its own caret and selection. The
// counterpart of OptimaxTools.RichText.VirtualTextView (see Documents/virtual-text-view-control-tutorial.md in
// MarkdownTools): the same model and the same division of work.
//
// - The document is a list of paragraphs (see model.js); a position is { paragraph, index }.
// - The styles are the host's: a style provider says what a paragraph's and a run's style IDs look like (styles.js).
// - The undo history is the host's: the view tells its `editRecorder` of each edit the user makes, as a TextEdit, and
//   replays one given back to `applyEdit`.
// - The commands are the host's: the view handles typing, the caret and the selection, the mouse, Enter, Shift+Enter,
//   Backspace, Delete, Tab (with `acceptsTab`), select all, cut, copy and paste. Before it changes the document it raises
//   a cancelable 'editcommand' event: a host that keeps the document elsewhere (a Markdown source) does the edit itself,
//   gives the view the paragraphs that changed (`replaceParagraphs`) and calls preventDefault().
// - It scrolls itself: it fills its host element (which must have a height) and scrolls inside it.

import {
    COMPUTED_PROPERTIES, DEFAULT_DOCUMENT_STYLE, DEFAULT_LINK_STYLE, ResolvedParagraphStyle, characterCss, sides,
} from './styles.js';
import {
    SOFT_BREAK, TextEdit, cloneParagraph, comparePositions, formatAt, normalizeRuns, paragraphLength, paragraphText,
    plainParagraph, pos, samePosition, splitRuns, textBetween,
} from './model.js';
import {
    backspaceStart, deleteEnd, nextCharacterBoundary, nextWordBoundary, previousCharacterBoundary, previousWordBoundary,
    wordAt,
} from './text.js';
import { VimKeys } from './vim.js';

const BUFFER = 600; // (pixels laid out above and below the viewport)
// (a chosen picture's handles, by the side or corner each is at, and where: its left and top, in percent of the picture)
const HANDLES = [['nw', 0, 0], ['n', 50, 0], ['ne', 100, 0], ['e', 100, 50], ['se', 100, 100], ['s', 50, 100],
    ['sw', 0, 100], ['w', 0, 50]];
const MIRROR_AROUND = 5, MIRROR_LIMIT = 200; // (screen reader mode: the paragraphs round the caret; a selection's most)
// (a finger's long press: how long it is held, and how far it may move and still be one, not a scroll of the page)
const LONG_PRESS = 500, TOUCH_SLOP = 10;
const ZWSP = '\u200B';
const BREAKS = /(\u2028)/; // (a run cut at its line breaks, each break kept as a piece of its own)

// (the pointer over a table's row selector and its column selector: an arrow pointing right, and down)
const arrowCursor = (path, x, y, fallback) => 'url("data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><path d='${path}' fill='black' stroke='white'/></svg>`) +
    `") ${x} ${y}, ${fallback}`;
const ROW_CURSOR = arrowCursor('M2 6h7V2l6 6-6 6v-4H2z', 15, 8, 'e-resize');
const COLUMN_CURSOR = arrowCursor('M6 1h4v7h4l-6 7-6-7h4z', 8, 15, 's-resize');

const CSS = `
.vtv { position: relative; overflow: hidden; min-height: 120px; outline: none; cursor: text; }
.vtv-scroller { position: absolute; inset: 0; overflow: auto; overflow-anchor: none; -webkit-touch-callout: none; }
.vtv-page { position: relative; box-sizing: border-box; }
.vtv-content { position: absolute; left: 0; right: 0; }
.vtv-para { display: flow-root; box-sizing: border-box; }
.vtv-box { position: relative; white-space: pre-wrap; overflow-wrap: break-word; tab-size: 4; box-sizing: border-box;
  min-height: 0; }
.vtv-nowrap .vtv-box { white-space: pre; overflow-wrap: normal; }
.vtv-hidden { font-size: 0 !important; letter-spacing: 0 !important; }
.vtv-align-left { text-align: left; }
.vtv-align-center { text-align: center; }
.vtv-align-right { text-align: right; }
.vtv-bold { font-weight: 700; }
.vtv-italic { font-style: italic; }
.vtv-collapsed { line-height: 0 !important; }
.vtv-collapsed > * { font-size: 0 !important; }
.vtv-collapsed .vtv-marker { display: none; }
.vtv-marker { position: absolute; white-space: nowrap; user-select: none; pointer-events: none; }
.vtv-link { cursor: pointer; }
.vtv-image { max-width: 100%; vertical-align: baseline; }
.vtv-image-missing { display: inline-block; vertical-align: baseline; border: 1px dashed #b0b4ba; color: #6a737d;
  font: 12px system-ui, sans-serif; padding: 18px 12px; background: #f6f8fa; }
.vtv-marks .vtv-eol::before { content: '\\00B6'; color: #9aa4b2; font-weight: normal; font-style: normal; }
.vtv-marks .vtv-br::before { content: '\\21B5'; color: #9aa4b2; }
.vtv-table-wrap { display: flow-root; }
.vtv-table { border-collapse: collapse; }
.vtv-table td { vertical-align: top; padding: 0; }
.vtv-table-shares { width: 100%; table-layout: fixed; }
.vtv-faded { opacity: 0.3; }
.vtv-table-shares .vtv-box { overflow-wrap: anywhere; }
.vtv-on-column-line, .vtv-on-column-line * { cursor: col-resize !important; }
/* (a comparison's marks, MaxPad's: what is new on green, the new words stronger; what was there before on red) */
.vtv-box.vtv-diff-added { background-color: rgba(46, 160, 67, 0.15) !important; }
.vtv-diff-removed { margin: 0 0 2px; padding: 0.1em 0.3em; background: rgba(248, 81, 73, 0.15); white-space: pre-wrap;
  overflow-wrap: break-word; user-select: none; pointer-events: none; opacity: 0.85; }
.vtv-diff-removed-words { background: rgba(248, 81, 73, 0.35); }
.vtv-diff-word { position: absolute; pointer-events: none; }
/* (just left of a table's row, and just above its column: what a press there selects -- MaxPad's) */
.vtv-on-row-selector, .vtv-on-row-selector * { cursor: ${ROW_CURSOR} !important; }
.vtv-on-column-selector, .vtv-on-column-selector * { cursor: ${COLUMN_CURSOR} !important; }
.vtv-column-guide { position: absolute; width: 2px; margin-left: -1px; background: rgba(51, 120, 214, 0.75);
  pointer-events: none; z-index: 4; }
.vtv-column-guide.vtv-snapped { background: #e000e0; }
.vtv-overlay, .vtv-underlay { position: absolute; inset: 0; pointer-events: none; }
.vtv-frame { position: absolute; display: none; border: 1px solid #2f7de1; box-sizing: border-box; pointer-events: none; }
.vtv-handle { position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px; box-sizing: border-box;
  background: #ffffff; border: 1px solid #2f7de1; pointer-events: auto; }
.vtv-gutter { position: absolute; top: 0; bottom: 0; box-sizing: border-box; overflow: hidden; pointer-events: none;
  user-select: none; display: none; }
.vtv-gutter-label { position: absolute; white-space: nowrap; line-height: normal; }
.vtv-gutter-name { position: absolute; white-space: nowrap; line-height: normal; overflow: hidden; text-overflow: ellipsis;
  text-align: right; }
.vtv-base { display: inline-block; width: 0; height: 0; }
.vtv-outline-mark { position: absolute; pointer-events: auto; cursor: pointer; opacity: 0.75; }
.vtv-paragraph-mark { position: absolute; pointer-events: auto; z-index: 3; }
.vtv-paragraph-mark svg { display: block; overflow: visible; }
.vtv-paragraph-mark polygon { fill: var(--vtv-paragraph-mark, #2b6cb0); stroke: var(--vtv-paragraph-mark-edge, #1a4169);
  stroke-width: 0.5; }
.vtv-marker.vtv-fold-icon { pointer-events: auto; cursor: pointer; }
.vtv-fold-mark { display: inline-block; width: 0.42em; height: 0.42em; margin: 0 0.3em 0.12em 0.5em; cursor: pointer;
  border: solid currentColor; border-width: 0 0.12em 0.12em 0; transform: rotate(45deg); opacity: 0.75;
  user-select: none; }
.vtv-fold-mark:hover { opacity: 1; }
.vtv-before { white-space: pre; user-select: none; }
.vtv-note { font-size: 0.75em; vertical-align: super; line-height: 0; padding: 0 0.1em; user-select: none; }
.vtv-link-tip { position: absolute; z-index: 30; max-width: 350px; box-sizing: border-box; padding: 6px 9px;
  border: 1px solid var(--mde-line, #d0d7de); border-radius: 6px; background: var(--mde-bg, #fff);
  color: var(--mde-ink, #1f2328); box-shadow: 0 4px 14px rgba(0, 0, 0, 0.16); font: 12px/1.4 system-ui, -apple-system,
  "Segoe UI", sans-serif; white-space: pre-wrap; overflow-wrap: break-word; pointer-events: none;
  transition: opacity 150ms; }
.vtv-fold-mark.vtv-closed { transform: rotate(-45deg); margin-bottom: 0; }
.vtv-fold-mark.vtv-fold-hover:not(.vtv-closed) { visibility: hidden; }
.vtv-box:hover > .vtv-fold-mark.vtv-fold-hover { visibility: visible; }
.vtv-outline-mark:hover { opacity: 1; }
.vtv-outline-mark::after { content: ''; position: absolute; left: 50%; bottom: 3px; width: var(--vtv-mark);
  height: var(--vtv-mark); margin-left: calc(var(--vtv-mark) / -2); background: currentColor;
  clip-path: polygon(0 13%, 100% 13%, 50% 100%); }
.vtv-outline-mark.vtv-closed::after { clip-path: polygon(6.5% 0, 93.5% 50%, 6.5% 100%); }
.vtv-current-line { position: absolute; left: 0; right: 0; display: none; }
.vtv-selection, .vtv-highlight { position: absolute; }
.vtv-caret { position: absolute; width: 2px; margin-left: -1px; }
.vtv-touch-handle { position: absolute; display: none; width: 32px; height: 34px; margin-left: -16px;
  pointer-events: auto; touch-action: none; z-index: 4; }
.vtv-touch-handle::before { content: ''; position: absolute; left: 15px; top: 0; width: 2px; height: 12px;
  background: var(--vtv-touch-handle); }
.vtv-touch-handle::after { content: ''; position: absolute; left: 8px; top: 10px; width: 16px; height: 16px;
  border-radius: 50%; background: var(--vtv-touch-handle); }
.vtv-caret.vtv-blink { animation: vtv-blink 1.06s steps(1) infinite; }
.vtv-caret.vtv-overwrite { margin-left: 0; opacity: .45; }
.vtv-toc { display: block; user-select: none; }
.vtv-toc-line { display: block; text-decoration: none; color: var(--mde-accent, inherit); }
.vtv-toc-empty { opacity: .6; }
.vtv-embed { display: block; user-select: none; margin: 0.25em 0; padding: 0.4em 0.9em 0.5em; border-left: 3px solid
  var(--mde-quote-bar-color, #c8cdd4); background: color-mix(in srgb, currentColor 5%, transparent); border-radius: 3px; }
.vtv-embed-title { display: block; margin-bottom: 0.3em; font-weight: 600; text-decoration: none;
  color: var(--mde-accent, inherit); }
.vtv-embed-title.vtv-embed-missing { font-weight: 400; }
.vtv-embed-box { position: relative; white-space: pre-wrap; overflow-wrap: break-word; tab-size: 4; box-sizing: border-box; }
.vtv-embed-more { display: block; margin-top: 0.3em; opacity: .6; font-size: 0.9em; }
@keyframes vtv-blink { 50% { visibility: hidden; } }
.vtv-composition { position: absolute; white-space: pre; text-decoration: underline; background: inherit; }
.vtv-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.vtv-input { position: absolute; width: 1px; height: 1em; padding: 0; border: 0; margin: 0; opacity: 0; resize: none;
  overflow: hidden; white-space: pre; pointer-events: none; font-size: 16px; caret-color: transparent; }
`;

let styleInjected = false;
function injectStyles() {
    if (styleInjected || typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
    styleInjected = true;
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '');

/**
 * Whether a key types a character with AltGr, which Windows gives a page as Ctrl and Alt together: such a key is typing
 * and no key of a keymap (Polish ł is AltGr+L, German @ AltGr+Q), as in the WPF control, where AltGr and a letter are
 * left alone. A page is not told what a layout types with AltGr, so it is read from the key's character: a dead key, or
 * a character that is not a letter a to z, a digit or a space. Where the browser says that AltGr is down, that is all;
 * where it says only Ctrl and Alt, it is so on the keys of the letters and the digits alone (a host's Ctrl+Alt+[ stays
 * a key), and a letter of another script is the key's own, on a Cyrillic or a Greek layout, and no typing.
 */
export function typesWithAltGr(event) {
    if (event.metaKey) return false;
    const altGraph = typeof event.getModifierState === 'function' && event.getModifierState('AltGraph');
    if (!altGraph && !(event.ctrlKey && event.altKey)) return false;
    const key = event.key ?? '';
    if (key === 'Dead') return true;
    if ([...key].length !== 1 || /^[a-z0-9\s]$/i.test(key)) return false;
    if (altGraph) return true;
    if (!/^(Key[A-Z]|Digit\d)$/.test(event.code ?? '')) return false;
    return !/^\p{L}$/u.test(key) || /^\p{Script=Latin}$/u.test(key);
}

// The format of the Markdown a host's copy puts beside its text (a copy that reads right: the editor's text as it reads,
// its HTML, and its Markdown), as a copy event's data has it, and as the Async Clipboard API has it (Chrome's web custom
// formats, where `ClipboardItem.supports` says so).
const MARKDOWN_TYPE = 'text/markdown', WEB_MARKDOWN_TYPE = 'web text/markdown';

// The clipboard's text, HTML and Markdown, as the Async Clipboard API's read() gives them: the first item's of each; and
// its pictures, each a File, as a paste event's are ("image.png", as Chrome names a picture that has no name).
async function readClipboard(clipboard) {
    let text = null, html = null, markdown = null;
    const pictures = [];
    const read = async (item, type) => (item.types.includes(type) ? (await item.getType(type)).text() : null);
    for (const item of await clipboard.read()) {
        text ??= await read(item, 'text/plain');
        html ??= await read(item, 'text/html');
        markdown ??= await read(item, WEB_MARKDOWN_TYPE);
        const type = item.types.find(isPictureType);
        if (type) pictures.push(new File([await item.getType(type)], 'image.' + type.slice(6).replace(/\+.*/, ''), { type }));
    }
    return { text: text ?? '', html, markdown, pictures };
}

const isPictureType = (type) => /^image\//.test(type ?? '');

/** The pictures of a paste's or a drop's data (`DataTransfer`): its files that are pictures. */
export function picturesIn(data) {
    return [...(data?.files ?? [])].filter((file) => isPictureType(file.type));
}

// What a copy puts on the Async Clipboard API's clipboard: its text, its HTML and its Markdown, those it has.
function clipboardItemOf({ text, html, markdown }) {
    const items = { 'text/plain': new Blob([text], { type: 'text/plain' }) };
    if (html) items['text/html'] = new Blob([html], { type: 'text/html' });
    if (markdown !== null && ClipboardItem.supports?.(WEB_MARKDOWN_TYPE)) {
        items[WEB_MARKDOWN_TYPE] = new Blob([markdown], { type: WEB_MARKDOWN_TYPE });
    }
    return new ClipboardItem(items);
}

/**
 * The name of a key with its modifiers, as a keymap names it: "Ctrl+B", "Ctrl+Shift+Z", "Shift+Enter". A letter is the
 * one the key types, whatever its place (QWERTZ's Z, AZERTY's A: by its place Ctrl+Z was Ctrl+Y there). A letter's key
 * that types no ASCII character -- a Cyrillic or a Greek layout's, a Mac's Option and a letter -- is the letter of its
 * place on a US keyboard, and a digit's key is the digit of its place (AZERTY types its digits with Shift). A character
 * typed with AltGr is the character alone ("ł"), which is no key of a keymap.
 */
export function keyChord(event) {
    if (typesWithAltGr(event)) return event.key;
    const code = event.code ?? '';
    let key = event.key;
    if (/^[a-z]$/i.test(key ?? '')) key = key.toUpperCase();
    else if (/^Key[A-Z]$/.test(code)) key = /^[!-~]$/.test(key ?? '') ? key : code.slice(3);
    else if (/^Digit\d$/.test(code)) key = code.slice(5);
    else if (key && key.length === 1) key = key.toUpperCase();
    if (key === ' ') key = 'Space';
    const parts = [];
    if (event.ctrlKey || (isMac && event.metaKey)) parts.push('Ctrl');
    if (event.altKey) parts.push('Alt');
    if (event.shiftKey) parts.push('Shift');
    parts.push(key);
    return parts.join('+');
}

/** What a gutter shows (the WPF control's GutterContent, flags: the numbers and the names together, the names outer). */
export const GutterContent = Object.freeze({ None: 0, ParagraphNumbers: 1, StyleNames: 2, Outline: 8 });

const GUTTER_PADDING = 6; // (inside the gutter, either side of its numbers)
const GUTTER_SPACING = 8; // (between the gutter and the text: the control's DefaultGutterSpacing)
const GUTTER_COLUMN_GAP = 10; // (between the names and the numbers: the control's ColumnGap)
const GUTTER_NAMES_WIDTH = 96; // (the names' column: the control's DefaultNamesColumnWidth; a longer name ends in ...)
const OUTLINE_WIDTH = 16; // (the outline marks' column, nearest the text: the control's OutlineColumnWidth)
const OUTLINE_GAP = 4; // (between it and the numbers or the names: OutlineGap)
const OUTLINE_MARK_SHARE = 0.8; // (a mark's side: four fifths of the height of the heading's small letters)
const MIN_OUTLINE_MARK = 5;
// (a host's mark beside a paragraph, a bookmark's ribbon: its least size, the share of its first line it takes and the
// most it takes, how wide it is for its height, and the room between it and the text -- the WPF control's
// ParagraphMarkWidth, ParagraphMarkHeight, ParagraphMarkLineShare, MaxParagraphMarkHeight, ParagraphMarkAspect and
// ParagraphMarkGap)
const PARAGRAPH_MARK_WIDTH = 6, PARAGRAPH_MARK_HEIGHT = 10, PARAGRAPH_MARK_LINE_SHARE = 0.8;
const MAX_PARAGRAPH_MARK_HEIGHT = 36, PARAGRAPH_MARK_ASPECT = 0.6, PARAGRAPH_MARK_GAP = 1;
// (the line between two columns: how near it the pointer takes it, either side; the narrowest a column is dragged to; and
// where the two columns beside it are 1:1, 2:1, 3:1 or 4:1, either way about, how near the line snaps there: the WPF
// control's ColumnLineReach, NarrowestColumn, ColumnSnapReach and ColumnSnapRatios)
const COLUMN_LINE_REACH = 3, NARROWEST_COLUMN = 16, COLUMN_SNAP_REACH = 6;
// (how far outside a table its row and column selectors reach, and how far into it: MaxPad's ColumnSelectorReach)
const SELECTOR_REACH = 12, SELECTOR_INSIDE = 3;
const COLUMN_SNAP_RATIOS = [[1, 1], [2, 1], [3, 1], [4, 1], [1, 2], [1, 3], [1, 4]];

/** The text a run shows: a line break inside the paragraph is a line break, unless the run is hidden. */
const shownText = (text, hidden) => (text.includes(SOFT_BREAK) ? text.replaceAll(SOFT_BREAK, hidden ? ' ' : '\n') : text);

export class VirtualTextView extends EventTarget {
    /**
     * @param {HTMLElement} host The element the view fills (give it a height).
     * @param {object} [options] { styleProvider, editRecorder, readOnly, acceptsTab, padding, wordWrap,
     *   showFormattingMarks, paragraphs, clipboard, screenReader }
     */
    constructor(host, options = {}) {
        super();
        injectStyles();
        this.host = host;
        host.classList.add('vtv');
        this.scroller = el('div', 'vtv-scroller');
        this.page = el('div', 'vtv-page');
        this.content = el('div', 'vtv-content');
        this.overlay = el('div', 'vtv-overlay');
        this.underlay = el('div', 'vtv-underlay'); // (under the text: the band behind the caret's line)
        this.currentLine = el('div', 'vtv-current-line');
        this.underlay.append(this.currentLine);
        this.caretElement = el('div', 'vtv-caret');
        this.composition = el('div', 'vtv-composition');
        this.input = document.createElement('textarea');
        this.input.className = 'vtv-input';
        this.input.setAttribute('autocapitalize', 'off');
        this.input.setAttribute('autocomplete', 'off');
        this.input.setAttribute('spellcheck', 'false');
        this.input.setAttribute('aria-label', options.label ?? 'Text editor');
        this.input.tabIndex = host.tabIndex >= 0 ? host.tabIndex : 0;
        this.gutter = el('div', 'vtv-gutter'); // (left of the text: the paragraph numbers)
        this.page.append(this.underlay, this.gutter, this.content, this.overlay);
        this.overlay.append(this.caretElement, this.composition);
        // (a picture chosen by a click: a frame round it, and eight handles that a drag gives it a width with)
        this.frame = el('div', 'vtv-frame');
        for (const [name, left, top] of HANDLES) {
            const handle = el('div', 'vtv-handle');
            handle.dataset.handle = name;
            handle.style.cssText = `left:${left}%;top:${top}%;cursor:${name}-resize;`;
            handle.addEventListener('mousedown', (e) => this._startResize(e, name));
            this.frame.append(handle);
        }
        this.overlay.append(this.frame);
        // (a selection a finger made: a handle at either end of it, which a finger drags: `_longPress`)
        this._touchHandles = ['start', 'end'].map((end) => {
            const handle = el('div', 'vtv-touch-handle');
            handle.dataset.end = end;
            handle.addEventListener('pointerdown', (e) => this._dragTouchHandle(e, end));
            this.overlay.append(handle);
            return handle;
        });
        this._touchSelection = false; // (whether the selection is a finger's, which its handles are drawn for)
        this._touchPress = null; // (a finger held on the text: `{ cancel, press }`, until it is a long press, or not)
        this._chosen = null; // ({ paragraph, after }: the chosen picture, drawn after character `after` of the paragraph)
        this._selectedColumn = null; // ({ first, column }: a table's column selected, `selectedTableColumn`)
        this.page.append(this.input);
        this.status = el('div', 'vtv-status'); // (what is said to a screen reader: `announce`)
        this.status.setAttribute('role', 'status');
        this.host.append(this.status);
        this.scroller.append(this.page);
        host.append(this.scroller);

        this.paragraphs = [];
        this.heights = [];
        this.measured = [];
        this.tops = [0];
        this._topsValid = 0;
        this._elements = new Map();
        this._paragraphStyles = new Map();
        this._characterCss = new Map();
        this._styleVersion = 0;
        this._rendered = null;
        this._deferrals = 0;
        this._layoutPending = false;
        this._selectionPool = [];
        this._highlightPool = [];
        this._version = 0;
        this._focused = false;
        this._composing = false;
        this._held = { text: '', start: 0, end: 0 }; // (what the text area was given last: `_syncInput`)
        this._typingFormat = null;
        this._highlights = [];
        this._diff = null; // (a comparison's marks: `setDiffMarks`)
        this._diffPool = [];
        this.caret = null;
        this.anchor = null;
        this.affinity = 'forward';
        this._pastEnd = null; // (where Shift+End put the caret, past a paragraph's end: `_caretDrawnAt`)
        this._wholeParagraphs = null; // (a triple click's selection of a paragraph and its end: `_command`)
        this.preferredX = null;
        this.keymap = new Map();
        this.clipboard = options.clipboard ?? null;
        this.mac = isMac; // (a Mac's keys: Cmd with the arrows, Backspace and Delete)

        this._styleProvider = options.styleProvider ?? null;
        this.editRecorder = options.editRecorder ?? null;
        this._readOnly = !!options.readOnly;
        this._columnResizing = !!options.columnResizing;
        this._overwrite = false; // (overwrite mode: Insert turns it on and off, `overwrite`)
        this._typewriter = !!options.typewriterScrolling;
        this._focusMode = !!options.focusMode;
        this._vim = options.vimKeys ? new VimKeys(this) : null; // (Vim's keys, while they are on: `vimKeys`)
        this.acceptsTab = !!options.acceptsTab;
        this._padding = sides(options.padding ?? [12, 16, 12, 16]);
        this._wordWrap = options.wordWrap !== false;
        this._showFormattingMarks = !!options.showFormattingMarks;
        this._leftGutterContent = options.leftGutterContent ?? GutterContent.None;
        this._screenReader = !!options.screenReader;
        this._gutterLabels = [];
        this._gutterNames = [];
        this._gutterMarks = [];
        this._paragraphMarks = []; // (the host's marks beside paragraphs, by index: `setParagraphMarks`)
        this._markedParagraphs = new Set();
        this._drawnParagraphMarks = [];
        this.paragraphMarkLabel = null;
        this._paragraphLabels = options.paragraphLabels ?? null;
        this._collapsed = new Set(); // (the collapsed headings: their paragraph objects, which edits move)
        this._collapseStamp = 0;
        this._folded = null; // (which paragraphs are folded away, by index, when any heading is collapsed)
        this._foldHidden = !!options.foldHiddenParagraphs;
        this._hiddenStyles = new Map(); // (whether each paragraph style ID hides its paragraph: the provider's `hidden`)
        this._foldedSet = new Set(); // (the paragraphs folded when the heights last followed the folds)
        this._zoom = 1;
        this._applyDocumentStyle();
        this._wireInput();
        this._resizeObserver = new ResizeObserver(() => this._onResize());
        this._resizeObserver.observe(this.host);
        this.setParagraphs(options.paragraphs ?? [plainParagraph('')]);
    }

    /**
     * Lets go, for the time its host is out of the page, of what the view has outside its host: the observer of its size,
     * which has nothing to tell it there, and its timers. (In Chrome a view dropped with its host was collected with the
     * observer still on, 2026-12-02; it is let go of all the same, for a browser that keeps one that observes.) Its
     * paragraphs, its caret and its selection stay; the focus is gone, as the page took it. `connect()` takes the view
     * up again.
     */
    disconnect() {
        if (this._disconnected) return;
        this._disconnected = true;
        this._resizeObserver.disconnect();
        clearTimeout(this._menuTimer);
        clearTimeout(this._announceTimer);
        if (this._focused) {
            // (a browser tells of no blur when what has the focus is taken out of the page)
            this._focused = false;
            this.dispatchEvent(new Event('blur'));
        }
    }

    /**
     * The view in a page again -- after `disconnect()`, or moved within the page: laid out whole for the size it has now
     * (what was measured out of the page is nothing), and scrolled to where it was (a browser forgets how far an element
     * taken out of the page was scrolled).
     */
    connect() {
        this._disconnected = false;
        const { top = 0, left = 0 } = this._scrolledTo ?? {};
        this._resizeObserver.observe(this.host);
        this._lastWidth = this._lastHeight = null;
        this._onResize();
        if (this.scroller.scrollTop !== top || this.scroller.scrollLeft !== left) {
            this.scroller.scrollTop = top;
            this.scroller.scrollLeft = left;
            this._layout();
            this._drawOverlay();
        }
    }

    /** Takes the view out of its host and lets go of what it listens to. */
    destroy() {
        clearTimeout(this._menuTimer);
        clearTimeout(this._announceTimer);
        this._resizeObserver.disconnect();
        this._unwire?.();
        this.scroller.remove();
        this.host.classList.remove('vtv');
    }

    // ---- Properties ---------------------------------------------------------------------------------------------

    get styleProvider() {
        return this._styleProvider;
    }

    set styleProvider(provider) {
        this._styleProvider = provider;
        this.invalidateStyles();
    }

    /**
     * Whether the line between two columns of a table can be dragged (the WPF control's TableColumnsResized; MaxPad's,
     * its user's of 2026-09-29): over it the pointer is a double arrow, and pressed there, a line follows it across the
     * table, snapping where the two columns beside it would be 1:1 to 4:1 (magenta there); let go, the view raises
     * 'tablecolumnsresize' (`detail.position`, the first cell's; `detail.column`, the column on the line's left;
     * `detail.widths`, every column's width as it is to be, in pixels) for the host to write in its document. The view
     * changes no table itself. Off by default; nothing to drag in a read-only document.
     */
    get columnResizing() {
        return this._columnResizing;
    }

    set columnResizing(value) {
        this._columnResizing = !!value;
    }

    /** A document the user may look at and not change: typing and the edit commands do nothing (Copy still works). */
    get readOnly() {
        return this._readOnly;
    }

    set readOnly(value) {
        this._readOnly = !!value;
        this.input.readOnly = this._readOnly;
        this._drawOverlay();
    }

    /**
     * Overwrite mode (the WPF control's `Overwrite`, MaxPad's and MarkPad's; its user's of 2026-10-02): what is typed takes
     * the place of the characters after the caret, in its paragraph and short of a line break, instead of being put in
     * before them; at a paragraph's end, or before a line break, it is put in as ever, and a selection is replaced as
     * ever. Pasting, Enter and Tab are as they are. The caret is a block over the character it would replace, seen
     * through. Insert turns it on and off; off to begin with. Raises 'overwritechange'.
     */
    get overwrite() {
        return this._overwrite;
    }

    set overwrite(value) {
        if (!!value === this._overwrite) return;
        this._overwrite = !!value;
        this._drawOverlay();
        this.dispatchEvent(new Event('overwritechange'));
    }

    // In overwrite mode, the characters typing `text` takes the place of selected, from the caret: as many as are typed
    // (a character of two halves taken whole), within the caret's paragraph and short of a line break in it (the WPF
    // control's `OverwrittenEnd`). Nothing where nothing is taken: not in overwrite mode, a selection, the paragraph's end.
    _selectOverwritten(text) {
        if (!this._overwrite || this.selection || !this.caret) return;
        const { paragraph, index } = this.caret;
        const shown = paragraphText(this.paragraphs[paragraph]);
        let end = index;
        for (let typed = [...text].length; typed > 0; typed--) {
            if (end >= shown.length || shown[end] === SOFT_BREAK) break;
            end += /[\uD800-\uDBFF]/.test(shown[end]) && end + 1 < shown.length ? 2 : 1;
        }
        if (end > index) this.select(pos(paragraph, index), pos(paragraph, end), { scroll: false });
    }

    // How wide the overwrite caret is: over the character typing would replace; at a paragraph's end, or before a line
    // break, half as wide as the line is tall.
    _overwriteWidth(rect) {
        const { paragraph, index } = this.caret;
        const shown = paragraphText(this.paragraphs[paragraph]);
        if (index < shown.length && shown[index] !== SOFT_BREAK) {
            const next = this._caretRect(pos(paragraph, index + (/[\uD800-\uDBFF]/.test(shown[index]) ? 2 : 1)));
            if (next && Math.abs(next.top - rect.top) < 1 && next.left > rect.left) return next.left - rect.left;
        }
        return Math.max(2, rect.height / 2);
    }

    /**
     * Typewriter scrolling (MaxPad's View > Typewriter Scrolling, its user's answers of 2026-12-03, and the WPF control's
     * `TypewriterScrolling`): while it is on, typing, the keys that move the caret and a jump to a place (`setCaret`,
     * `select`, `scrollIntoView`) hold the caret's line at the middle of what can be seen, and the document has half that
     * height of room below its end, so that its last line comes there too. A click or the wheel scrolls as before, and
     * the next key brings the line back. Off by default.
     */
    get typewriterScrolling() {
        return this._typewriter;
    }

    /**
     * Focus mode (the WPF control's `FocusMode`; MaxPad's View > Focus Mode, its user's of 2026-10-02: "the paragraph
     * being written stands out, the rest is dimmed"): every paragraph but the caret's -- or but those from the selection's
     * start to its end -- is drawn faded (`vtv-faded`, 0.3 opaque: its text, its marker, its background and its pictures),
     * and a table's row fades as its cells all do. Only the drawing changes: a caret moved to another paragraph lays
     * nothing out again. Off by default.
     */
    get focusMode() {
        return this._focusMode;
    }

    set focusMode(value) {
        if (!!value === this._focusMode) return;
        this._focusMode = !!value;
        if (!this._focusMode) {
            // (nothing faded any more: the elements kept off the screen too)
            for (const element of [...this.content.children, ...this._elements.values()]) {
                element.classList?.remove('vtv-faded');
                for (const row of element.querySelectorAll?.('.vtv-faded') ?? []) row.classList.remove('vtv-faded');
            }
        }
        this._drawOverlay();
    }

    /**
     * Vim's keys (MaxPad's Tools > Vim Keys, the WPF control's `VimKeys`): on, the view starts in Normal mode, where the
     * keys are commands -- the motions, with a count before them (h j k l, w b e, 0 ^ $, gg G, { }, f t F T ; ,, %,
     * H M L, zz zt zb), the operators, v, V and Ctrl+V -- and i, a, I, A, o and O go to Insert mode, where the keys type
     * as ever, until Escape (`vim.js`). Off by default. `vimMode` and `vimStatus` say where they are; 'vimstatuschange'
     * tells of a change. 'vimsearch', 'vimcommand' and 'vimsubstitute' ask the page for a search, a command of the ":"
     * line and ":s"'s replacing; a page that does it prevents the event.
     */
    get vimKeys() {
        return !!this._vim;
    }

    set vimKeys(value) {
        if (!!value === !!this._vim) return;
        this._vim = value ? new VimKeys(this) : null;
        this._drawOverlay();
        this.dispatchEvent(new Event('vimstatuschange'));
    }

    /**
     * The mode Vim's keys are in: 'normal', 'insert', 'replace', 'visual', 'visual-line' or 'visual-block'; null while
     * `vimKeys` is off.
     */
    get vimMode() {
        return this._vim?.mode ?? null;
    }

    /**
     * What a status bar says of Vim's keys ("-- NORMAL --", "-- INSERT --", a command typed so far, the ":" or "/" line
     * being typed, what the last command said); '' while off.
     */
    get vimStatus() {
        return this._vim?.status ?? '';
    }

    /** The paragraphs in focus, `[first, last]`: from the selection's start to its end, or the caret's alone; null while
     * focus mode is off or there is no caret (nothing is faded then). */
    get focusedParagraphs() {
        if (!this._focusMode || !this.caret) return null;
        const anchor = (this.anchor ?? this.caret).paragraph;
        return [Math.min(anchor, this.caret.paragraph), Math.max(anchor, this.caret.paragraph)];
    }

    // The paragraphs on screen faded or not, as focus mode says: what every drawing of the overlay does, as a caret moved
    // to another paragraph changes nothing else.
    _applyFocus() {
        const focus = this.focusedParagraphs;
        const out = (index) => !!focus && (index < focus[0] || index > focus[1]);
        for (const element of this.content.children) {
            if (element._boxes) {
                for (const row of element.querySelectorAll('tr')) {
                    const boxes = [...row.querySelectorAll('.vtv-box')];
                    row.classList.toggle('vtv-faded', boxes.length > 0 && boxes.every((box) => out(box._index)));
                }
            } else if (element._index !== undefined) {
                element.classList.toggle('vtv-faded', out(element._index));
            }
        }
    }

    set typewriterScrolling(value) {
        if (!!value === this._typewriter) return;
        this._typewriter = !!value;
        this._layout();
        this._drawOverlay();
    }

    /**
     * What the gutter left of the text shows (`GutterContent`, flags): `ParagraphNumbers`, each paragraph's number beside
     * its first line, `StyleNames`, the name of its style (`getStyleName`), left of the numbers when both are shown, or
     * `None` (the default), when the gutter is not there and takes no room. A view setting, not the document's; how it
     * looks is the document style's `gutter`.
     */
    get leftGutterContent() {
        return this._leftGutterContent;
    }

    set leftGutterContent(content) {
        const value = content || GutterContent.None;
        if (value === this._leftGutterContent) return;
        this._leftGutterContent = value;
        this._applyDocumentStyle();
        this._invalidateHeights();
    }

    /**
     * What the gutter's names (`GutterContent.StyleNames`) say of a paragraph, by its index, where the host names
     * paragraphs itself rather than by their styles (the raw Markdown view names each line by the kind of block it is):
     * a function of the index, whose null answer shows the style's name as ever and an empty one nothing. Null (the
     * default) asks nothing. The control's ParagraphLabels; the gutter asks again each time it is drawn.
     */
    get paragraphLabels() {
        return this._paragraphLabels;
    }

    set paragraphLabels(labels) {
        this._paragraphLabels = labels ?? null;
        if (this._leftGutterContent & GutterContent.StyleNames) this._afterHostChange(false);
    }

    get padding() {
        return [...this._padding];
    }

    set padding(value) {
        this._padding = sides(value);
        this._applyDocumentStyle();
        this._invalidateHeights();
    }

    get wordWrap() {
        return this._wordWrap;
    }

    set wordWrap(value) {
        this._wordWrap = !!value;
        this.host.classList.toggle('vtv-nowrap', !this._wordWrap);
        this._invalidateHeights();
    }

    /** Marks the ends of paragraphs (¶) and the line breaks inside them (↵). */
    get showFormattingMarks() {
        return this._showFormattingMarks;
    }

    set showFormattingMarks(value) {
        this._showFormattingMarks = !!value;
        this.host.classList.toggle('vtv-marks', this._showFormattingMarks);
        this._invalidateHeights();
    }

    /** The scale everything is drawn at (1 is 100%): presentation only, the document is not changed. */
    get zoom() {
        return this._zoom;
    }

    set zoom(value) {
        const zoom = Math.min(5, Math.max(0.25, Number(value) || 1));
        if (zoom === this._zoom) return;
        this._zoom = zoom;
        this.invalidateStyles();
    }

    /** Counts every change of the document, so that a host can tell whether it changed since it last looked. */
    get version() {
        return this._version;
    }

    get paragraphCount() {
        return this.paragraphs.length;
    }

    get hasFocus() {
        return this._focused;
    }

    /** The selection, start before end; null when nothing is selected. */
    get selection() {
        if (!this.caret || !this.anchor || samePosition(this.caret, this.anchor)) return null;
        return comparePositions(this.anchor, this.caret) < 0
            ? { start: this.anchor, end: this.caret }
            : { start: this.caret, end: this.anchor };
    }

    get hasSelection() {
        return this.selection !== null || this.selectedTableColumn !== null;
    }

    get selectedText() {
        const selection = this.selection;
        return selection ? textBetween(this.paragraphs, selection.start, selection.end) : '';
    }

    /** The format text typed next is given, on top of what it takes from the text before it (a function of a run). */
    get typingFormat() {
        return this._typingFormat;
    }

    setTypingFormat(format) {
        this._typingFormat = format ?? null;
    }

    // ---- The document -------------------------------------------------------------------------------------------

    /** Loads a whole new document (paragraphs, or strings of text) and leaves it with no caret. */
    setParagraphs(paragraphs) {
        const list = [...paragraphs].map((p) => (typeof p === 'string' ? plainParagraph(p) : p));
        if (list.length === 0) list.push(plainParagraph(''));
        this.paragraphs = list;
        this._elements.clear();
        this._collapsed.clear();
        // (a host's fold that says so starts collapsed: MaxPad's StartsCollapsed, a callout written "-")
        for (const paragraph of list) if (paragraph.foldsNext > 0 && paragraph.startsCollapsed) this._collapsed.add(paragraph);
        this._collapseStamp++;
        this._foldedSet = new Set();
        this.heights = list.map((_, i) => this._estimateHeight(i));
        this.measured = list.map(() => false);
        this._topsValid = 0;
        this.caret = this.anchor = null;
        this._typingFormat = null;
        this.scroller.scrollTop = 0;
        this.scroller.scrollLeft = 0;
        this._scrolledTo = null;
        this._changed();
        this._layout();
        this._selectionChanged();
    }

    /** The whole text, paragraphs joined by "\n" (a line break inside a paragraph is U+2028). */
    getText() {
        return this.paragraphs.map(paragraphText).join('\n');
    }

    getParagraphText(index) {
        return paragraphText(this.paragraphs[index]);
    }

    /** A copy of a paragraph to read or keep. */
    getParagraph(index) {
        return cloneParagraph(this.paragraphs[index]);
    }

    getTextRange(start, end) {
        const [a, b] = comparePositions(start, end) <= 0 ? [start, end] : [end, start];
        return textBetween(this.paragraphs, this._clamp(a), this._clamp(b));
    }

    /**
     * Replaces `removeCount` paragraphs from `first` with `replacement` (the very objects go into the document), leaving
     * the caret and the selection where they were: before the paragraphs unchanged, after them moved by the difference,
     * inside them where `mapPosition` says. Not recorded for undo unless `record` is set. Only the paragraphs replaced
     * are measured again.
     */
    replaceParagraphs(first, removeCount, replacement, { mapPosition = null, scrollCaretIntoView = true, record = false } = {}) {
        if (first < 0 || removeCount < 0 || first + removeCount > this.paragraphs.length) {
            throw new RangeError('The paragraphs to replace are not all in the document.');
        }
        const inserted = [...replacement];
        const caretBefore = this.caret, anchorBefore = this.anchor;
        const removed = record ? this.paragraphs.slice(first, first + removeCount).map(cloneParagraph) : null;
        for (const paragraph of this.paragraphs.slice(first, first + removeCount)) this._elements.delete(paragraph);
        const collapsed = this._collapsedAmong(first, removeCount);
        this.paragraphs.splice(first, removeCount, ...inserted);
        if (collapsed.length || this._collapsed.size) this._handOnCollapsed(collapsed, first, removeCount, inserted);
        this.heights.splice(first, removeCount, ...inserted.map(() => 0));
        this.measured.splice(first, removeCount, ...inserted.map(() => false));
        for (let i = first; i < first + inserted.length; i++) this.heights[i] = this._estimateHeight(i);
        this._repairTableNeighbours(first, inserted.length);
        this._topsValid = Math.min(this._topsValid, first);
        if (this.paragraphs.length === 0) {
            this.paragraphs.push(plainParagraph(''));
            this.heights.push(this._estimateHeight(0));
            this.measured.push(false);
        }
        const moved = (position) => {
            if (!position) return null;
            if (position.paragraph < first) return position;
            if (position.paragraph >= first + removeCount) {
                return pos(position.paragraph + inserted.length - removeCount, position.index);
            }
            if (mapPosition) return this._clamp(mapPosition(position));
            const p = inserted.length === 0 ? first : first + Math.min(position.paragraph - first, inserted.length - 1);
            return this._clamp(pos(p, position.index));
        };
        const caretAfter = moved(caretBefore);
        this.caret = caretAfter;
        this.anchor = anchorBefore && caretBefore && samePosition(anchorBefore, caretBefore) ? caretAfter : moved(anchorBefore);
        if (record) {
            this.editRecorder?.recordEdit(new TextEdit({
                first, before: removed, after: inserted.map(cloneParagraph), caretBefore: caretBefore ?? pos(first, 0),
                caretAfter: caretAfter ?? pos(first, 0), anchorBefore, anchorAfter: this.anchor, kind: 'structure',
            }));
        }
        this._changed();
        this._afterHostChange(scrollCaretIntoView);
    }

    /**
     * Gives a paragraph other runs that say the same text (syntax shown or hidden, say), and its list marker and how many
     * characters of its text hang where the marker is drawn. Nothing is recorded, the caret does not move, and the
     * version does not change. False, and nothing done, if they are what the paragraph has.
     */
    restyleParagraph(index, runs, listMarker = this.paragraphs[index]?.listMarker ?? null, markerTextLength = 0) {
        const paragraph = this.paragraphs[index];
        if (!paragraph) throw new RangeError('No such paragraph.');
        const restyled = runs.map((run) => ({ ...run }));
        if (restyled.map((run) => run.text).join('') !== paragraphText(paragraph)) {
            throw new Error("The runs must say the paragraph's own text.");
        }
        if ((paragraph.listMarker ?? null) === (listMarker ?? null) && (paragraph.markerTextLength ?? 0) === markerTextLength &&
            sameRuns(paragraph.runs, restyled)) return false;
        paragraph.runs = restyled;
        paragraph.listMarker = listMarker ?? null;
        paragraph.markerTextLength = markerTextLength;
        paragraph._stamp = (paragraph._stamp ?? 0) + 1;
        this.measured[index] = false;
        this._afterHostChange(false);
        return true;
    }

    /** Holds back the laying out until `fn` is done: several changes are then one pass. */
    batch(fn) {
        this._deferrals++;
        try {
            return fn();
        } finally {
            if (--this._deferrals === 0 && this._layoutPending) {
                const scroll = this._scrollPending;
                this._layoutPending = this._scrollPending = false;
                this._afterHostChange(scroll);
            }
        }
    }

    /** The host's stylesheet changed: every style is asked for again, and the document laid out again. */
    invalidateStyles() {
        this._paragraphStyles.clear();
        this._hiddenStyles.clear();
        this._characterCss.clear();
        this._linkLook = null;
        this._styleVersion++;
        this._elements.clear();
        this._applyDocumentStyle();
        this._invalidateHeights();
        this._leaveFolded();
    }

    // ---- Caret and selection ------------------------------------------------------------------------------------

    /** Puts the caret at `position` (clamped), with no selection, and scrolls it into view. */
    setCaret(position, { scroll = true } = {}) {
        const clamped = this._skipHidden(this._clamp(position));
        this._revealPosition(clamped);
        this.caret = this.anchor = clamped;
        this.affinity = 'forward';
        this._caretMoved(scroll);
    }

    /** Selects from `anchor` to `active`, the caret at `active`, and scrolls it into view. */
    select(anchor, active, { scroll = true } = {}) {
        this._selectedColumn = null;
        this.anchor = this._skipHidden(this._clamp(anchor));
        this.caret = this._skipHidden(this._clamp(active));
        this._revealPosition(this.anchor);
        this._revealPosition(this.caret);
        this._caretMoved(scroll);
    }

    selectAll() {
        const last = this.paragraphs.length - 1;
        this.select(pos(0, 0), pos(last, paragraphLength(this.paragraphs[last])));
    }

    focus() {
        this.input.focus({ preventScroll: true });
    }

    /** Scrolls the least distance that brings `position` into view. */
    scrollIntoView(position) {
        this._scrollToPosition(this._clamp(position), 'nearest');
    }

    /** Scrolls so that the line of `position` is in the middle of the view. */
    scrollToMiddle(position) {
        this._scrollToPosition(this._clamp(position), 'middle');
    }

    /** How far the top of the line of `position` is from the top of what can be seen; null when it is out of sight. */
    lineTopInView(position) {
        const rect = this.getCaretRect(position);
        if (!rect) return null;
        const top = rect.top - this.scroller.getBoundingClientRect().top;
        return top >= 0 && top + rect.height <= this.scroller.clientHeight ? top : null;
    }

    /**
     * Scrolls so that the top of the line of `position` is `top` from the top of what can be seen, as far as the document
     * reaches either way: after a switch of views, the caret's line where the eye left it (MaxPad's ScrollToLineAt). A
     * paragraph not laid out yet has an estimated height, which laying it out puts right, so it takes a few rounds.
     */
    scrollToLineAt(position, top) {
        const p = this._clamp(position);
        this._scrollToPosition(p, 'nearest');
        for (let round = 0; round < 6; round++) {
            const rect = this._caretRect(p);
            if (!rect) break;
            const most = Math.max(0, this.scroller.scrollHeight - this.scroller.clientHeight);
            const wanted = Math.max(0, Math.min(most, rect.top - top)); // (as far as the document's ends let it)
            if (Math.abs(this.scroller.scrollTop - wanted) < 0.5) break;
            this.scroller.scrollTop = wanted;
            this._layout();
        }
        this._drawOverlay();
    }

    /** The rectangle (client coordinates) a caret at `position` takes; null when it is not laid out. */
    getCaretRect(position) {
        const rect = this._caretRect(this._clamp(position));
        if (!rect) return null;
        const page = this.page.getBoundingClientRect();
        return { left: page.left + rect.left, top: page.top + rect.top, width: 1, height: rect.height };
    }

    /** The position under a point (client coordinates), as a click there would put the caret. */
    positionFromPoint(clientX, clientY) {
        const page = this.page.getBoundingClientRect();
        return this._hit(clientX - page.left, clientY - page.top)?.position ?? null;
    }

    // ---- Highlights ---------------------------------------------------------------------------------------------

    /** Shades ranges behind the text ({ start, end, color }: search matches, say). Null or empty clears them. */
    setHighlights(highlights) {
        const ordered = (h) => (comparePositions(h.start, h.end) <= 0 ? h : { ...h, start: h.end, end: h.start });
        this._highlights = (highlights ?? []).map(ordered).sort((a, b) => comparePositions(a.start, b.start));
        this._drawOverlay();
    }

    get highlights() {
        return this._highlights;
    }

    /**
     * A comparison's marks (MaxPad's Compare), drawn apart from the text, which they do not change: `{ paragraphs, words,
     * before }` -- `paragraphs` a Map of paragraph indexes to 'added' or 'changed' (on light green), `words` ranges of
     * positions (the new words, on a stronger green), `before` a Map of paragraph indexes (or 'end', after the last) to
     * what was there before, `[{ text, removed }]` (`removed` its words gone, `{ start, length }`), drawn on red before
     * that paragraph, where the caret never goes and a click passes through. Null clears them.
     */
    setDiffMarks(marks) {
        this._diff = marks ?? null;
        this._afterHostChange(false);
        this._drawOverlay(); // (once laid out: the new words' places)
    }

    get diffMarks() {
        return this._diff;
    }

    // What was there before, on red: each paragraph a line, its words gone on a stronger red.
    _removedElement(items) {
        const block = el('div', 'vtv-diff-removed');
        for (const { text, removed } of items) {
            const line = el('div');
            let at = 0;
            for (const { start, length } of removed ?? []) {
                const words = el('span', 'vtv-diff-removed-words');
                words.textContent = text.slice(start, start + length);
                line.append(document.createTextNode(text.slice(at, start)), words);
                at = start + length;
            }
            line.append(document.createTextNode(text.slice(at)));
            block.append(line);
        }
        return block;
    }

    // ---- Formatting ---------------------------------------------------------------------------------------------

    /** The character style of the character before `position` (null for none). */
    getCharacterStyleIdAt(position) {
        const p = this._clamp(position);
        return formatAt(this.paragraphs[p.paragraph], p.index).styleId ?? null;
    }

    /** The link at `position`, { link, start, end }, or null. */
    getHyperlinkAt(position) {
        const p = this._clamp(position);
        const paragraph = this.paragraphs[p.paragraph];
        let at = 0;
        const runs = paragraph.runs;
        for (let r = 0; r < runs.length; r++) {
            const end = at + runs[r].text.length;
            if (runs[r].link && p.index >= at && p.index < end) {
                let start = at, stop = end;
                for (let b = r - 1; b >= 0 && sameLinkOf(runs[b], runs[r]); b--) start -= runs[b].text.length;
                for (let a = r + 1; a < runs.length && sameLinkOf(runs[a], runs[r]); a++) stop += runs[a].text.length;
                return { link: runs[r].link, start: pos(p.paragraph, start), end: pos(p.paragraph, stop) };
            }
            at = end;
        }
        return null;
    }

    /** Gives the text from `start` to `end` the character style `map` makes of each run's (one undo step). */
    mapCharacterStyles(start, end, map) {
        this._mapRuns(start, end, (run) => {
            const mapped = map(run.styleId ?? null);
            return mapped === (run.styleId ?? null) ? run : { ...run, styleId: mapped ?? undefined };
        });
    }

    setCharacterStyle(start, end, styleId) {
        this.mapCharacterStyles(start, end, () => styleId);
    }

    setHyperlink(start, end, link) {
        this._mapRuns(start, end, (run) => ({ ...run, link: link ?? undefined }));
    }

    /** Gives the paragraphs from `first` to `last` a style (one undo step). */
    setParagraphStyles(first, last, styleId) {
        const [a, b] = [Math.max(0, Math.min(first, last)), Math.min(this.paragraphs.length - 1, Math.max(first, last))];
        this._recordedChange(a, b, (paragraphs) => paragraphs.map((p) => ({ ...p, runs: p.runs, styleId })), 'style');
    }

    // ---- Editing (the host's calls) -----------------------------------------------------------------------------

    /** Types `text` at the caret, replacing the selection, as a paste would (line breaks start paragraphs). */
    insertText(text) {
        if (!this.caret || !text) return;
        this._insert(text.replace(/\r\n?/g, '\n'), 'paste');
    }

    /** Replaces from `start` to `end` as the user would by selecting it and typing `text` (the host is asked first). */
    typeOver(start, end, text) {
        if (this._readOnly) return;
        this.select(start, end, { scroll: false });
        if (text) this._command('insertText', text);
        else if (this.selection) this._command('delete');
    }

    /** Deletes the selection (one undo step). */
    deleteSelection() {
        const selection = this.selection;
        if (!selection) return;
        this._edit(selection.start, selection.end, '', null, 'delete');
    }

    /** Replays an edit (a recorded one, or its inverse to undo it). It is not recorded again. */
    applyEdit(edit) {
        const after = edit.after.map(cloneParagraph);
        for (const paragraph of this.paragraphs.slice(edit.first, edit.first + edit.before.length)) {
            this._elements.delete(paragraph);
        }
        this.paragraphs.splice(edit.first, edit.before.length, ...after);
        this.heights.splice(edit.first, edit.before.length, ...after.map(() => 0));
        this.measured.splice(edit.first, edit.before.length, ...after.map(() => false));
        for (let i = edit.first; i < edit.first + after.length; i++) this.heights[i] = this._estimateHeight(i);
        this._topsValid = Math.min(this._topsValid, edit.first);
        this.caret = this._clamp(edit.caretAfter);
        this.anchor = edit.anchorAfter ? this._clamp(edit.anchorAfter) : this.caret;
        this._changed();
        this._afterHostChange(true);
        this._selectionChanged();
    }

    /**
     * Copies the selection onto the clipboard: true once it is there ('clipboardunavailable' if it cannot be). What goes
     * there is the host's to say (the 'copy' command's `result`): its text, or `{ text, html, markdown }`.
     */
    async copy() {
        const copied = this._copied();
        return copied !== null && this._writeClipboard(copied);
    }

    /**
     * Cuts the selection: it is taken out once it is on the clipboard -- not when the clipboard cannot be written
     * ('clipboardunavailable'), nor when the selection changed meanwhile. True when it was cut.
     */
    async cut() {
        if (this.selectedTableColumn && !this._readOnly) { // (a column's cells copied, and emptied)
            const copied = this._copied();
            if (!(await this._writeClipboard(copied))) return false;
            this._emptySelectedCells();
            return true;
        }
        const selection = this.selection;
        if (!selection || this._readOnly) return false;
        const copied = this._copied();
        if (copied === null || !(await this._writeClipboard(copied))) return false;
        const now = this.selection;
        if (!now || !samePosition(now.start, selection.start) || !samePosition(now.end, selection.end)) return false;
        this._command('cut', copied.text, { written: true });
        return true;
    }

    /**
     * Pastes the clipboard's text at the caret ('clipboardunavailable', and nothing pasted, if it cannot be read): its HTML
     * and its Markdown too (a host's own copy's), where the clipboard can be read so, for the host to make of them what
     * it can (the 'paste' command's `html` and `markdown`), unless `plain` is true (Paste as Plain Text).
     */
    async paste({ plain = false } = {}) {
        if (!this.caret || this._readOnly) return;
        let text, html = null, markdown = null, pictures = [];
        try {
            const clipboard = this.clipboard ?? navigator.clipboard;
            if (!clipboard?.readText) throw new Error('No clipboard to read.');
            if (!plain && clipboard.read) {
                try {
                    ({ text, html, markdown, pictures } = await readClipboard(clipboard));
                } catch {
                    text = await clipboard.readText(); // (read() refused where readText() is not: the text alone)
                }
            } else text = await clipboard.readText();
        } catch {
            this.dispatchEvent(new Event('clipboardunavailable'));
            return;
        }
        // (no text on the clipboard: null, as a paste event's)
        this._command('paste', text || null,
            { html: plain ? null : html || null, markdown: plain ? null : markdown, plain, pictures: plain ? [] : pictures });
    }

    // ---- The rules of a delete, for a host that does its own --------------------------------------------------

    static backspaceStart(text, index) {
        return backspaceStart(text, index);
    }

    static deleteEnd(text, index) {
        return deleteEnd(text, index);
    }

    static wordStart(text, index) {
        return previousWordBoundary(text, index);
    }

    static wordEnd(text, index) {
        return nextWordBoundary(text, index);
    }

    // ===============================================================================================================
    // Internals
    // ===============================================================================================================

    _clamp(position) {
        if (!position) return pos(0, 0);
        const p = Math.max(0, Math.min(position.paragraph ?? 0, this.paragraphs.length - 1));
        return pos(p, Math.max(0, Math.min(position.index ?? 0, paragraphLength(this.paragraphs[p]))));
    }

    _changed() {
        this._version++;
        if (this._documentChangeQueued) return;
        this._documentChangeQueued = true;
        queueMicrotask(() => {
            this._documentChangeQueued = false;
            this.dispatchEvent(new Event('documentchange'));
        });
    }

    _selectionChanged() {
        this._syncInput();
        if (this._selectionChangeQueued) return;
        this._selectionChangeQueued = true;
        queueMicrotask(() => {
            this._selectionChangeQueued = false;
            this.dispatchEvent(new Event('selectionchange'));
        });
    }

    _caretMoved(scroll) {
        this._typingFormat = null;
        if (scroll && this.caret) this._scrollToPosition(this.caret, 'nearest');
        // (in a host's batch, again when it ends: what it changes round the caret -- the syntax shown there -- is laid
        // out then, and may move the caret's line, which typewriter scrolling holds at the middle)
        if (scroll && this._deferrals > 0) this._scrollPending = true;
        this._drawOverlay();
        this.preferredX = this._caretRect(this.caret)?.left ?? this.preferredX;
        this._selectionChanged();
    }

    _afterHostChange(scroll) {
        if (this._deferrals > 0) {
            this._layoutPending = true;
            this._scrollPending ||= scroll;
            return;
        }
        this._layout();
        if (scroll && this.caret) this._scrollToPosition(this.caret, 'nearest');
        this._drawOverlay();
    }

    // ---- Styles ---------------------------------------------------------------------------------------------------

    _paragraphStyle(styleId) {
        const key = styleId ?? '';
        let resolved = this._paragraphStyles.get(key);
        if (!resolved) {
            const style = this._styleProvider?.getParagraphStyle?.(styleId ?? null);
            const className = typeof style?.className === 'string' ? style.className.trim() : '';
            // (a style of the host's stylesheet: what it makes of a box of the class, read off a probe; not kept while
            // the view is out of the page, where nothing is styled)
            const computed = className ? this._computedStyleOf(className) : null;
            resolved = new ResolvedParagraphStyle(style, this._zoom, computed);
            if (!className || this.host.isConnected) this._paragraphStyles.set(key, resolved);
        }
        return resolved;
    }

    // What the host's stylesheet makes of a paragraph's box of the class, where the paragraphs are (so that what the
    // content inherits counts).
    _computedStyleOf(className) {
        const outer = el('div', 'vtv-para');
        const box = el('div', 'vtv-box ' + className);
        outer.style.cssText = 'position:absolute;visibility:hidden;left:0;right:0;';
        outer.append(box);
        this.content.append(outer);
        const style = getComputedStyle(box);
        const values = {};
        for (const property of COMPUTED_PROPERTIES) values[property] = style[property];
        outer.remove();
        return values;
    }

    // The CSS and the classes of a run: the hyperlink style's, its character style's, its own bold and italic.
    _runLook(run) {
        let css = '', className = '';
        const look = (style) => ({ css: characterCss(style, this._zoom), className: style?.className?.trim() ?? '' });
        if (run.link) {
            const link = this._linkLook ??= look(this._styleProvider?.getHyperlinkStyle?.() ?? DEFAULT_LINK_STYLE);
            css += link.css;
            className += ' ' + link.className;
        }
        if (run.styleId) {
            let own = this._characterCss.get(run.styleId);
            if (own === undefined) {
                own = look(this._styleProvider?.getCharacterStyle?.(run.styleId));
                this._characterCss.set(run.styleId, own);
            }
            css += own.css;
            className += ' ' + own.className;
        }
        if (this._classStyles) {
            if (run.bold) className += ' vtv-bold';
            if (run.italic) className += ' vtv-italic';
        } else {
            if (run.bold) css += 'font-weight:700;';
            if (run.italic) css += 'font-style:italic;';
        }
        return { css, className: className.trim() };
    }

    _applyDocumentStyle() {
        const style = { ...DEFAULT_DOCUMENT_STYLE, ...(this._styleProvider?.getDocumentStyle?.() ?? {}) };
        this.documentStyle = style;
        // (a stylesheet's document: its classes on the host element, what its rules for the content are under, and its
        // custom properties there, with the zoom as one more, --vtv-zoom, for sizes the stylesheet scales by it)
        const classes = typeof style.className === 'string' ? style.className.split(/\s+/).filter(Boolean) : [];
        for (const name of this._documentClasses ?? []) if (!classes.includes(name)) this.host.classList.remove(name);
        this.host.classList.add(...classes);
        this._documentClasses = classes;
        this._classStyles = classes.length > 0; // (bold and italic runs then by class: the stylesheet's to restyle)
        const variables = style.variables ?? {};
        for (const name of this._documentVariables ?? []) if (!(name in variables)) this.host.style.removeProperty(name);
        for (const [name, value] of Object.entries(variables)) this.host.style.setProperty(name, value);
        this._documentVariables = Object.keys(variables);
        this.host.style.setProperty('--vtv-zoom', String(this._zoom));
        const [top, right, bottom, left] = this._padding.map((side) => side * this._zoom);
        // (the gutter: another term of the left inset, inside the padding, as the control's -- and the text's maximum
        // width is the text's, so the gutter widens the page rather than narrowing the text)
        const gutter = this._styleGutter(style.gutter, left);
        const room = gutter ? gutter + GUTTER_SPACING * this._zoom : 0;
        this._gutterLeft = left;
        this._gutterWidth = gutter;
        this._contentLeft = left + room; // (where the text starts, in the page: the host's marks are just left of it)
        this.page.style.paddingLeft = left + room + 'px';
        this.page.style.paddingRight = right + 'px';
        this.content.style.left = left + room + 'px';
        this.content.style.right = right + 'px';
        this._padTop = top;
        this._padBottom = bottom;
        // (the page: as wide as the text may be and where it goes -- the document style's maxWidth and placement, or,
        // with a page class, the stylesheet's max-width and margin, which are given the room around the text, padding and
        // gutter, as --vtv-page-inset: 2026-11-03, TO-DO "Editor Document Alignment")
        const pageClasses = typeof style.pageClassName === 'string' ? style.pageClassName.split(/\s+/).filter(Boolean) : [];
        for (const name of this._pageClasses ?? []) if (!pageClasses.includes(name)) this.page.classList.remove(name);
        this.page.classList.add(...pageClasses);
        this._pageClasses = pageClasses;
        if (pageClasses.length) {
            this.page.style.maxWidth = '';
            this.page.style.margin = '';
            this.page.style.setProperty('--vtv-page-inset', left + right + room + 'px');
        } else {
            const maxWidth = Number.isFinite(style.maxWidth) ? style.maxWidth * this._zoom + left + right + room : null;
            this.page.style.maxWidth = maxWidth ? maxWidth + 'px' : '';
            this.page.style.margin = style.placement === 'center' ? '0 auto' : '0';
            this.page.style.removeProperty('--vtv-page-inset');
        }
        this.host.style.background = style.background;
        this.host.style.color = style.color;
        this.caretElement.style.background = style.caretColor;
        this.host.classList.toggle('vtv-nowrap', !this._wordWrap);
        this.host.classList.toggle('vtv-marks', this._showFormattingMarks);
    }

    // ---- The gutter -----------------------------------------------------------------------------------------------

    // Styles the gutter and gives its width (0 when it shows nothing), as the control's: its numbers' column is as wide
    // as the number of paragraphs has digits (two at least), its names' column GUTTER_NAMES_WIDTH, outside the numbers,
    // with a gap between the two and room either side; the outline marks' column, OUTLINE_WIDTH, is nearest the text.
    _styleGutter(look, left) {
        const gutter = this.gutter;
        this._gutterDigits = this._digitsOfCount();
        this._gutterBaseline = null; // (measured again when it is drawn: the font may have changed)
        const numbers = (this._leftGutterContent & GutterContent.ParagraphNumbers) !== 0;
        const names = (this._leftGutterContent & GutterContent.StyleNames) !== 0;
        const outline = (this._leftGutterContent & GutterContent.Outline) !== 0;
        if (!numbers && !names && !outline) {
            gutter.style.display = 'none';
            return 0;
        }
        const g = { ...DEFAULT_DOCUMENT_STYLE.gutter, ...(look ?? {}) };
        const size = g.fontSize * this._zoom;
        const font = `${g.bold ? 700 : 400} ${size}px ${g.fontFamily}`;
        const canvas = (VirtualTextView._measure ??= document.createElement('canvas')).getContext('2d');
        canvas.font = font;
        const border = g.borderColor ? 1 : 0;
        const numbersWidth = numbers ? this._gutterDigits * canvas.measureText('0').width : 0;
        const namesWidth = names ? GUTTER_NAMES_WIDTH * this._zoom : 0;
        const gap = numbers && names ? GUTTER_COLUMN_GAP * this._zoom : 0;
        const outlineWidth = outline ? OUTLINE_WIDTH * this._zoom : 0;
        const outlineTaken = outline ? outlineWidth + (numbers || names ? OUTLINE_GAP * this._zoom : 0) : 0;
        const width = Math.ceil(numbersWidth + gap + namesWidth + outlineTaken + 2 * GUTTER_PADDING * this._zoom + border);
        gutter.style.cssText = `display:block;left:${left}px;width:${width}px;font:${font};color:${g.color};` +
            (g.background ? `background:${g.background};` : '') +
            (border ? `border-right:1px solid ${g.borderColor};` : '');
        this._outlineInset = GUTTER_PADDING * this._zoom + border; // (from the gutter's right edge to the outline column)
        this._outlineWidth = outlineWidth;
        this._gutterInset = this._outlineInset + outlineTaken; // (to its numbers)
        this._namesInset = this._gutterInset + numbersWidth + gap; // (and to its names)
        this._namesWidth = namesWidth;
        this._namesColor = g.namesColor ?? g.color;
        return width;
    }

    /**
     * What the gutter's names say of paragraph `index`: the host's `paragraphLabels`, when it answers; else the style
     * provider's `getStyleLabel(styleId)`, when it has one; else the style's `name`, or its ID when it has none.
     */
    getStyleName(index) {
        const own = this._paragraphLabels?.(index);
        if (own !== null && own !== undefined) return String(own);
        const styleId = this.paragraphs[index]?.styleId ?? null;
        const label = this._styleProvider?.getStyleLabel?.(styleId);
        if (label) return label;
        return this._paragraphStyle(styleId).style.name || (styleId ?? '');
    }

    _digitsOfCount() {
        return Math.max(2, String(Math.max(1, this.paragraphs?.length ?? 1)).length);
    }

    /**
     * The number the gutter gives paragraph `index`: its place among the document's blocks, from 1, where a table's row
     * is one block (its cells all have its first cell's number), as the control's. What a status bar says of the caret's
     * paragraph, to agree with the gutter.
     */
    getParagraphNumber(index) {
        const i = Math.max(0, Math.min(index, this.paragraphs.length - 1));
        return i + 1 - this._laterCellsBefore(i);
    }

    // How many paragraphs up to `index` are a table row's cell other than its first (counted once per change of the
    // document: none in a document with no table).
    _laterCellsBefore(index) {
        if (this._cellCount?.version !== this._version) {
            let counts = null, count = 0;
            for (let p = 0; p < this.paragraphs.length; p++) {
                if (this.paragraphs[p].cell?.column > 0) {
                    counts ??= new Int32Array(this.paragraphs.length);
                    count++;
                }
                if (counts) counts[p] = count;
            }
            this._cellCount = { version: this._version, counts };
        }
        return this._cellCount.counts ? this._cellCount.counts[index] : 0;
    }

    // The numbers beside the paragraphs laid out, each on its paragraph's first line, baseline to baseline (so that one
    // beside a large heading lines up with the heading's text). A paragraph with nothing to see (a code fence out of
    // sight) has none, so that it writes over no neighbour's -- unless its box is drawn (a border, a background) and its
    // room, margins and all, is half as tall again as a number (a rule): its number then sits in the middle of the room.
    // (all the places are read first and the numbers written after, so that the page is laid out once, not once a number)
    // The names go on the same lines, beside the numbers (each trimmed to its column, an empty one not drawn); a heading
    // that can be collapsed has its outline mark, nearest the text, its foot on the heading's baseline.
    _drawGutter() {
        const labels = this._gutterLabels;
        const numbers = [];
        const showNumbers = (this._leftGutterContent & GutterContent.ParagraphNumbers) !== 0;
        const showNames = (this._leftGutterContent & GutterContent.StyleNames) !== 0;
        const showOutline = (this._leftGutterContent & GutterContent.Outline) !== 0;
        if (showNumbers || showNames || showOutline) {
            const page = this._pageRect().top;
            if (this._gutterBaseline === null) {
                const probe = el('div', 'vtv-gutter-label');
                probe.append('0', el('span', 'vtv-base'));
                this.gutter.append(probe);
                const box = probe.getBoundingClientRect();
                this._gutterBaseline = probe.lastChild.getBoundingClientRect().top - box.top;
                this._gutterLabelHeight = box.height;
                probe.remove();
            }
            for (const element of this.content.children) {
                for (const box of element._boxes ?? [element._box]) {
                    const paragraph = box._paragraph;
                    if (paragraph.cell?.column > 0) continue; // (a table row is one number, beside its first cell)
                    let top;
                    if (box.classList.contains('vtv-collapsed')) {
                        const style = this._paragraphStyle(paragraph.styleId);
                        const outer = (element._boxes ? box : element).getBoundingClientRect();
                        if (!style.drawn || outer.height < 1.5 * this._gutterLabelHeight) continue;
                        top = outer.top - page + (outer.height - this._gutterLabelHeight) / 2;
                    } else {
                        top = box._base.getBoundingClientRect().top - page - this._gutterBaseline;
                    }
                    numbers.push({ index: box._index, top });
                }
            }
        }
        const write = (pool, className, k, text, css) => {
            let label = pool[k];
            if (!label) {
                label = el('div', className);
                this.gutter.append(label);
                pool.push(label);
            }
            if (label.textContent !== text) label.textContent = text;
            label.style.cssText = css;
        };
        const names = this._gutterNames;
        let shownNumbers = 0, shownNames = 0;
        for (const { index, top } of numbers) {
            if (showNumbers) {
                write(labels, 'vtv-gutter-label', shownNumbers++, String(this.getParagraphNumber(index)),
                    `top:${top}px;right:${this._gutterInset}px;`);
            }
            const name = showNames ? this.getStyleName(index) : '';
            if (name) {
                write(names, 'vtv-gutter-name', shownNames++, name,
                    `top:${top}px;right:${this._namesInset}px;width:${this._namesWidth}px;color:${this._namesColor};`);
            }
        }
        for (let k = shownNumbers; k < labels.length; k++) labels[k].style.cssText = 'display:none';
        for (let k = shownNames; k < names.length; k++) names[k].style.cssText = 'display:none';
        const marks = this._gutterMarks;
        let shownMarks = 0;
        for (const { index, top } of showOutline ? numbers : []) {
            if (!this.isCollapsible(index)) continue;
            let mark = marks[shownMarks];
            if (!mark) {
                mark = el('div', 'vtv-outline-mark');
                // (a click turns it, and starts no selection; the caret stays where it is)
                mark.addEventListener('mousedown', (event) => {
                    event.preventDefault();
                    event.stopPropagation();
                });
                mark.addEventListener('click', (event) => {
                    event.stopPropagation();
                    this.setCollapsed(mark._index, !this.isCollapsed(mark._index));
                });
                this.gutter.append(mark);
                marks.push(mark);
            }
            shownMarks++;
            const collapsed = this.isCollapsed(index);
            const style = this._paragraphStyle(this.paragraphs[index].styleId);
            const side = Math.min(Math.max(OUTLINE_MARK_SHARE * 0.5 * style.fontSize, MIN_OUTLINE_MARK * this._zoom),
                this._outlineWidth);
            const baseline = top + this._gutterBaseline;
            mark._index = index;
            mark.classList.toggle('vtv-closed', collapsed);
            mark.title = collapsed ? 'Expand' : 'Collapse';
            mark.style.cssText = `top:${baseline - side - 3}px;height:${side + 6}px;right:${this._outlineInset}px;` +
                `width:${this._outlineWidth}px;--vtv-mark:${side}px;`;
        }
        for (let k = shownMarks; k < marks.length; k++) marks[k].style.cssText = 'display:none';
        this._drawParagraphMarks();
    }

    // ---- The host's marks beside paragraphs (the WPF control's ParagraphMarks: MaxPad's bookmarks) ----------------
    //
    // A small ribbon on the side the paragraph starts on -- the left, as there is no right-to-left text yet -- in the
    // gap between the gutter and the text, or, with no gutter, just left of the text; level with the paragraph's first
    // line. A paragraph folded away or hidden, and a table's later cells, have none. Its size is the line's: most of
    // its first line's height, and as wide as that allows -- as the room left of the text allows, which beside a gutter
    // is the gap between them and the gutter's inner padding -- never smaller than 6 by 10, edged in a darker shade of
    // its color (`--vtv-paragraph-mark`, `--vtv-paragraph-mark-edge`). On the pointer it says what it marks: the host's
    // words for the paragraph (`paragraphMarkLabel`). The view does not move the marks when paragraphs come and go:
    // the host sets them again.

    /** The paragraphs the host has marked (`setParagraphMarks`), by their indexes, in order. */
    get paragraphMarks() {
        return [...this._paragraphMarks];
    }

    /**
     * Marks `paragraphs`, by their indexes, in place of those there were (null or none: no mark). Nothing of the
     * document is changed, and nothing is laid out again: the marks take no room. `paragraphMarkLabel(index)` says what
     * a paragraph's mark says on the pointer (the names of its bookmarks, a line each); null, nothing.
     */
    setParagraphMarks(paragraphs) {
        const marks = [...new Set([...(paragraphs ?? [])].filter((index) => index >= 0))].sort((a, b) => a - b);
        if (marks.length === this._paragraphMarks.length && marks.every((m, k) => m === this._paragraphMarks[k])) return;
        this._paragraphMarks = marks;
        this._markedParagraphs = new Set(marks);
        if (this._deferrals > 0) this._layoutPending = true;
        else if (this.host.isConnected) this._drawParagraphMarks();
    }

    _drawParagraphMarks() {
        const pool = this._drawnParagraphMarks;
        let shown = 0;
        if (this._markedParagraphs.size) {
            const right = this._contentLeft - PARAGRAPH_MARK_GAP;
            // (the room left of the text: the gap after the gutter and the gutter's inner padding, which its labels
            // stay out of -- or with no gutter the page's margin)
            const labelsEnd = this._gutterWidth > 0
                ? this._gutterLeft + this._gutterWidth - GUTTER_PADDING * this._zoom + 1 : 0;
            const room = Math.max(PARAGRAPH_MARK_WIDTH, right - labelsEnd);
            for (const element of this.content.children) {
                for (const box of element._boxes ?? [element._box]) {
                    const index = box?._index;
                    if (index === undefined || !this._markedParagraphs.has(index)) continue;
                    const paragraph = box._paragraph;
                    if (paragraph.cell?.column > 0 || this._paragraphStyle(paragraph.styleId).hidden) continue;
                    const line = this._caretRect({ paragraph: index, index: 0 });
                    if (!line || line.height <= 0) continue;
                    const height = Math.min(Math.max(line.height * PARAGRAPH_MARK_LINE_SHARE, PARAGRAPH_MARK_HEIGHT),
                        MAX_PARAGRAPH_MARK_HEIGHT);
                    const width = Math.min(Math.max(height * PARAGRAPH_MARK_ASPECT, PARAGRAPH_MARK_WIDTH), room);
                    const left = Math.max(0, right - width), notch = height * 0.3;
                    const top = line.top + Math.max(0, (line.height - height) / 2);
                    let mark = pool[shown];
                    if (!mark) {
                        mark = el('div', 'vtv-paragraph-mark');
                        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                        mark._shape = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
                        svg.append(mark._shape);
                        mark.append(svg);
                        // (what it says, asked of the host as the pointer comes to it)
                        mark.addEventListener('pointerenter', () => {
                            mark.title = this.paragraphMarkLabel?.(mark._index) ?? '';
                        });
                        this.page.append(mark);
                        pool.push(mark);
                    }
                    shown++;
                    mark._index = index;
                    mark.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;`;
                    const svg = mark.firstChild;
                    svg.setAttribute('width', String(width));
                    svg.setAttribute('height', String(height));
                    const e = 0.25; // (half the edge, inside the box)
                    mark._shape.setAttribute('points', `${e},${e} ${width - e},${e} ${width - e},${height - e} ` +
                        `${width / 2},${height - notch} ${e},${height - e}`);
                }
            }
        }
        for (let k = shown; k < pool.length; k++) pool[k].style.cssText = 'display:none';
    }

    // ---- The outline -----------------------------------------------------------------------------------------------
    //
    // The WPF control's outline (VirtualTextView.Outline.cs; MaxPad's outline marks). A heading -- a paragraph whose style
    // has an `outlineLevel` -- heads the paragraphs after it, down to the next heading of its level or a higher one (a
    // smaller number): lower headings and what they head, tables and pictures, are its part. A collapsed heading's part
    // is folded away: it takes no room, is not drawn, and the caret steps over it; a caret put into it by anything but
    // the caret keys (the host, a click on a link) opens the headings that fold it. A collapsed heading is known by its
    // paragraph object, and one an edit replaces with a heading of the same level and text hands its state on.

    /** The outline level of paragraph `index`: its style's `outlineLevel` (1 and up for a heading), 0 for any other. */
    getOutlineLevel(index) {
        const paragraph = this.paragraphs[index];
        if (!paragraph || paragraph.cell) return 0;
        return Math.max(0, Math.floor(this._paragraphStyle(paragraph.styleId).style.outlineLevel ?? 0) || 0);
    }

    /**
     * Whether paragraph `index` heads a part that can be collapsed: a heading with something under it, or a paragraph that
     * heads the `foldsNext` paragraphs after it, as its host says (MaxPad's host folds, its 68e57a0: a callout's title).
     */
    isCollapsible(index) {
        if (index < 0 || index + 1 >= this.paragraphs.length) return false;
        if (this.paragraphs[index].foldsNext > 0) return true;
        const level = this.getOutlineLevel(index);
        if (level <= 0) return false;
        const next = this.getOutlineLevel(index + 1);
        return next <= 0 || next > level;
    }

    /** Whether the heading at `index` is collapsed. */
    isCollapsed(index) {
        return this._collapsed.has(this.paragraphs[index]);
    }

    /**
     * Whether a paragraph whose style hides it (its `hidden`) is folded away as a collapsed heading's part is (the WPF
     * control's FoldHiddenParagraphs, for MaxPad's front matter): it takes no room and the caret steps over it; a caret
     * put into one goes on to the next paragraph that shows. Off, the default, such a paragraph keeps a line too thin to
     * be seen, which the caret goes through. A table's cell is never folded this way.
     */
    get foldHiddenParagraphs() {
        return this._foldHidden;
    }

    set foldHiddenParagraphs(value) {
        if (!!value === this._foldHidden) return;
        this._foldHidden = !!value;
        this._collapseStamp++;
        this._leaveFolded();
        this._outlineChanged();
    }

    /**
     * Whether paragraph `index` is folded away: in the part of a collapsed heading (not the heading, which shows), or
     * hidden by its style (`foldHiddenParagraphs`).
     */
    isFolded(index) {
        this._ensureFolds();
        return !!this._folded?.[index];
    }

    /**
     * Collapses the heading at `index` (folding its part away) or expands it; nothing for a paragraph that is no
     * collapsible heading. A caret or selection end in what is folded comes back to the end of the heading's text.
     */
    setCollapsed(index, collapsed) {
        const heading = this.paragraphs[index];
        if (!heading || (collapsed && !this.isCollapsible(index))) return;
        if (!!collapsed === this._collapsed.has(heading)) return;
        if (collapsed) this._collapsed.add(heading);
        else this._collapsed.delete(heading);
        this._collapseStamp++;
        if (collapsed) {
            const end = pos(index, paragraphLength(heading));
            const caretFolded = this.caret && this.isFolded(this.caret.paragraph);
            const anchorFolded = this.anchor && this.isFolded(this.anchor.paragraph);
            if (caretFolded) this.caret = end;
            if (anchorFolded || (caretFolded && !this.anchor)) this.anchor = end;
            if (caretFolded || anchorFolded) this._selectionChanged();
        }
        this._outlineChanged();
    }

    /** Collapses every heading that has something under it. */
    collapseAll() {
        let any = false;
        for (let i = 0; i < this.paragraphs.length; i++) {
            if (this.isCollapsible(i) && !this._collapsed.has(this.paragraphs[i])) {
                this._collapsed.add(this.paragraphs[i]);
                any = true;
            }
        }
        if (!any) return;
        this._collapseStamp++;
        if (this.caret && this.isFolded(this.caret.paragraph)) {
            const shown = this._shownFrom(this.caret.paragraph, -1);
            this.caret = this.anchor = pos(shown, paragraphLength(this.paragraphs[shown]));
            this._selectionChanged();
        }
        this._outlineChanged();
    }

    /** Expands every collapsed heading: the whole document shows. */
    expandAll() {
        if (this._collapsed.size === 0) return;
        this._collapsed.clear();
        this._collapseStamp++;
        this._outlineChanged();
    }

    _outlineChanged() {
        this._afterHostChange(false);
        this.dispatchEvent(new Event('outlinechange'));
    }

    // Works out which paragraphs are folded, if the document, the collapsed headings or the styles changed since it last
    // did; a collapsed heading no longer in the document is forgotten. Null where none is.
    _ensureFolds() {
        if (this._collapsed.size === 0 && !this._foldHidden) {
            this._folded = null;
            return;
        }
        const n = this.paragraphs.length;
        const key = `${this._version}:${this._collapseStamp}:${this._styleVersion}`;
        if (this._foldsKey === key && (this._folded === null || this._folded.length === n)) return;
        this._foldsKey = key;
        if (this._collapsed.size === 0) {
            this._folded = this._hiddenFolds(null);
            return;
        }
        const folded = new Uint8Array(n);
        const present = new Set();
        let foldLevel = 0; // (the level of the collapsed heading whose part this is; 0 outside any)
        let foldTo = -1; // (the last paragraph a collapsed host's fold folds)
        for (let i = 0; i < n; i++) {
            const paragraph = this.paragraphs[i];
            const level = this.getOutlineLevel(i);
            if (foldLevel > 0) {
                if (level > 0 && level <= foldLevel) {
                    foldLevel = 0; // (a heading of the same level or a higher one ends the part)
                } else {
                    folded[i] = 1;
                    if (this._collapsed.has(paragraph)) present.add(paragraph); // (collapsed inside: it stays so)
                    continue;
                }
            }
            if (i <= foldTo) {
                folded[i] = 1;
                if (this._collapsed.has(paragraph)) present.add(paragraph);
                continue;
            }
            if (level > 0 && this._collapsed.has(paragraph)) {
                present.add(paragraph);
                foldLevel = level;
            } else if (paragraph.foldsNext > 0 && this._collapsed.has(paragraph)) {
                present.add(paragraph);
                foldTo = i + paragraph.foldsNext;
            }
        }
        if (present.size !== this._collapsed.size) this._collapsed = present;
        this._folded = this._hiddenFolds(folded);
    }

    // The paragraphs a style hides added to `folded` (made where it is null and one is), with `foldHiddenParagraphs`;
    // never a table's cell.
    _hiddenFolds(folded) {
        if (!this._foldHidden) return folded;
        for (let i = 0; i < this.paragraphs.length; i++) {
            const paragraph = this.paragraphs[i];
            if (paragraph.cell || !this._styleHides(paragraph.styleId)) continue;
            (folded ??= new Uint8Array(this.paragraphs.length))[i] = 1;
        }
        return folded;
    }

    // Whether a paragraph style hides its paragraph: its provider's `hidden` (asked once for each style ID, without the
    // look, which a stylesheet's class would have the view measure).
    _styleHides(styleId) {
        const key = styleId ?? '';
        let hides = this._hiddenStyles.get(key);
        if (hides === undefined) {
            hides = !!this._styleProvider?.getParagraphStyle?.(styleId ?? null)?.hidden;
            this._hiddenStyles.set(key, hides);
        }
        return hides;
    }

    // Whether paragraph `index` is folded because its style hides it (not only because a heading is collapsed).
    _foldedHidden(index) {
        const paragraph = this.paragraphs[index];
        return this._foldHidden && !!paragraph && !paragraph.cell && this._styleHides(paragraph.styleId);
    }

    // A position in a paragraph a style hides (`foldHiddenParagraphs`) moved on to the start of the next paragraph that
    // shows, or back to the end of the one before where none after does (the WPF control's SkipFolded); any other as it is.
    _skipHidden(position) {
        if (!position || !this._foldedHidden(position.paragraph)) return position;
        for (const direction of [1, -1]) {
            for (let i = position.paragraph + direction; i >= 0 && i < this.paragraphs.length; i += direction) {
                if (!this.isFolded(i)) return pos(i, direction > 0 ? 0 : paragraphLength(this.paragraphs[i]));
            }
        }
        return position;
    }

    // A caret or a selection's end in a paragraph now folded because its style hides it goes on to one that shows.
    _leaveFolded() {
        if (!this._foldHidden || !this.caret) return;
        const caret = this._skipHidden(this.caret), anchor = this._skipHidden(this.anchor ?? this.caret);
        if (caret === this.caret && anchor === this.anchor) return;
        this.caret = caret;
        this.anchor = anchor;
        this._selectionChanged();
    }

    // The heights follow the folds: a folded paragraph's is 0 (it is measured as that), one that is folded no more is
    // estimated again and measured when it is laid out. Every other paragraph keeps its height.
    _refold() {
        this._ensureFolds();
        const folded = this._folded;
        if (!folded && this._foldedSet.size === 0) return;
        const now = new Set();
        for (let i = 0; i < this.paragraphs.length; i++) {
            const paragraph = this.paragraphs[i];
            if (folded?.[i]) {
                now.add(paragraph);
                if (this.heights[i] !== 0 || !this.measured[i]) {
                    this.heights[i] = 0;
                    this.measured[i] = true;
                    this._topsValid = Math.min(this._topsValid, i);
                }
            } else if (this._foldedSet.has(paragraph)) {
                this.measured[i] = false;
                this.heights[i] = this._estimateHeight(i);
                this._topsValid = Math.min(this._topsValid, i);
            }
        }
        this._foldedSet = now;
    }

    // The first paragraph from `index` on (back, for a negative direction) that is not folded away (-1 or the count if
    // none is).
    _shownFrom(index, direction) {
        this._ensureFolds();
        let i = index;
        while (i >= 0 && i < this.paragraphs.length && this._folded?.[i]) i += direction < 0 ? -1 : 1;
        return i;
    }

    // A position the host puts the caret at is never folded away: the headings that fold it are expanded.
    _revealPosition(position) {
        if (!position || this._collapsed.size === 0) return;
        let guard = this.paragraphs.length;
        while (this.isFolded(position.paragraph) && guard-- > 0) {
            let opened = false;
            for (let j = position.paragraph - 1; j >= 0; j--) {
                if (this._collapsed.has(this.paragraphs[j]) && !this._folded[j]) {
                    this._collapsed.delete(this.paragraphs[j]);
                    this._collapseStamp++;
                    opened = true;
                    break;
                }
            }
            if (!opened) break; // (folded by its style alone: `_skipHidden` took the caret off it)
        }
    }

    // The collapsed headings among the paragraphs an edit is about to replace: where they are among them, their level
    // and their text.
    _collapsedAmong(first, count) {
        const found = [];
        if (this._collapsed.size === 0) return found;
        for (let k = 0; k < count; k++) {
            const paragraph = this.paragraphs[first + k];
            if (this._collapsed.has(paragraph)) {
                found.push({ offset: k, level: this.getOutlineLevel(first + k), text: paragraphText(paragraph) });
            }
        }
        return found;
    }

    // A collapsed heading replaced stays collapsed: the paragraph of the replacement with its level and text nearest
    // where it was, or the one in its place if the replacement is as long and that is a heading (it was edited).
    _handOnCollapsed(collapsed, first, removeCount, inserted) {
        for (const heading of collapsed) {
            let to = null;
            for (let j = 0; j < inserted.length; j++) {
                if (this.getOutlineLevel(first + j) === heading.level && paragraphText(inserted[j]) === heading.text &&
                    (heading.level > 0 || inserted[j].foldsNext > 0) &&
                    (to === null || Math.abs(j - heading.offset) < Math.abs(to - heading.offset))) to = j;
            }
            const inPlace = first + heading.offset;
            if (to === null && inserted.length === removeCount &&
                (this.getOutlineLevel(inPlace) > 0 || this.paragraphs[inPlace]?.foldsNext > 0)) {
                to = heading.offset;
            }
            if (to !== null) this._collapsed.add(inserted[to]);
        }
        this._collapseStamp++;
    }

    // ---- Layout ---------------------------------------------------------------------------------------------------

    _invalidateHeights() {
        this._widthCache = 0;
        this.measured = this.paragraphs.map(() => false);
        this.heights = this.paragraphs.map((_, i) => this._estimateHeight(i));
        this._topsValid = 0;
        this._afterHostChange(false);
    }

    _onResize() {
        const width = this.scroller.clientWidth;
        if (width === this._lastWidth && this.scroller.clientHeight === this._lastHeight) return;
        const widthChanged = width !== this._lastWidth;
        this._lastWidth = width;
        this._lastHeight = this.scroller.clientHeight;
        if (widthChanged) {
            this._widthCache = 0;
            this.measured = this.paragraphs.map(() => false);
        }
        this._layout();
        this._drawOverlay();
    }

    // The width the text is laid out to (kept until the size or the styles change: estimates ask for it often).
    get _contentWidth() {
        this._widthCache ||= this.content.clientWidth || Math.max(100, (this.scroller.clientWidth || 600) - 32);
        return this._widthCache;
    }

    _estimateHeight(i) {
        const paragraph = this.paragraphs[i];
        if (paragraph.cell) {
            if (i > 0 && this.paragraphs[i - 1].cell?.table === paragraph.cell.table) return 0;
            let rows = 1;
            for (let j = i + 1; j < this.paragraphs.length && this.paragraphs[j].cell?.table === paragraph.cell.table; j++) {
                if (this.paragraphs[j].cell.row !== this.paragraphs[j - 1].cell.row) rows++;
            }
            const style = this._paragraphStyle(paragraph.styleId);
            return rows * (style.lineHeight + style.vertical) + 24;
        }
        const style = this._paragraphStyle(paragraph.styleId);
        let visible = 0, breaks = 0, images = 0;
        for (const run of paragraph.runs) {
            if (run.image) images++;
            if (run.hidden) continue;
            visible += run.text.length;
            for (const ch of run.text) if (ch === SOFT_BREAK) breaks++;
        }
        if (visible === 0 && paragraphLength(paragraph) > 0 && !images) return style.vertical;
        const width = Math.max(40, this._contentWidth - style.horizontal);
        const perLine = Math.max(1, width / (style.fontSize * 0.52));
        const lines = this._wordWrap ? Math.max(1, Math.ceil(visible / perLine)) + breaks : 1 + breaks;
        return lines * style.lineHeight + style.vertical + images * 120;
    }

    // Where each paragraph starts (`tops[i]`, and the document's height at `tops[n]`), worked out again from the first
    // that may have moved: those up to `_topsValid`, that one too, are still right.
    _ensureTops() {
        const n = this.paragraphs.length;
        if (this.tops.length !== n + 1) {
            // (kept with the rest, the top of the first that may have moved: what the ones after it are counted from;
            // left 0 when an edit changed how many paragraphs there are, it put all from there at the top of the
            // document, and the caret's line, deep in a long one, was scrolled to there -- the user's "Enter at End of
            // List", 2026-12-17)
            const tops = new Array(n + 1).fill(0);
            const kept = Math.min(this._topsValid, n, this.tops.length - 1);
            for (let i = 0; i <= kept; i++) tops[i] = this.tops[i];
            this.tops = tops;
        }
        let i = Math.min(this._topsValid, n);
        if (i === 0) this.tops[0] = 0;
        for (; i < n; i++) this.tops[i + 1] = this.tops[i] + this.heights[i];
        this._topsValid = n;
    }

    get _totalHeight() {
        this._ensureTops();
        return this.tops[this.paragraphs.length];
    }

    // The paragraph at content height `y` (clamped to the document).
    _indexAtY(y) {
        this._ensureTops();
        const n = this.paragraphs.length;
        if (y <= 0) return 0;
        let low = 0, high = n - 1;
        while (low < high) {
            const middle = (low + high + 1) >> 1;
            if (this.tops[middle] <= y) low = middle;
            else high = middle - 1;
        }
        return low;
    }

    _tableStart(i) {
        const table = this.paragraphs[i]?.cell?.table;
        if (!table) return i;
        while (i > 0 && this.paragraphs[i - 1].cell?.table === table) i--;
        return i;
    }

    _tableEnd(i) {
        const table = this.paragraphs[i]?.cell?.table;
        if (!table) return i;
        while (i + 1 < this.paragraphs.length && this.paragraphs[i + 1].cell?.table === table) i++;
        return i;
    }

    // After paragraphs were replaced, a table's estimated height belongs to its first cell.
    _repairTableNeighbours(first, count) {
        const from = Math.max(0, first - 1), to = Math.min(this.paragraphs.length - 1, first + count);
        for (let i = from; i <= to; i++) {
            if (!this.paragraphs[i]?.cell) continue;
            const start = this._tableStart(i);
            for (let j = start; j <= this._tableEnd(i); j++) {
                this.measured[j] = false;
                this.heights[j] = j === start ? this._estimateHeight(j) : 0;
            }
            this._topsValid = Math.min(this._topsValid, start);
            i = this._tableEnd(i);
        }
    }

    _layout() {
        if (this._deferrals > 0) {
            this._layoutPending = true;
            return;
        }
        if (!this.host.isConnected) return;
        this._refold(); // (the outline: what is folded away takes no room)
        if (this._leftGutterContent & GutterContent.ParagraphNumbers && this._digitsOfCount() !== this._gutterDigits) {
            // (one more digit to the numbers: the gutter is wider, the text narrower, every height to measure again)
            this._applyDocumentStyle();
            this._widthCache = 0;
            this.measured = this.paragraphs.map(() => false);
        }
        const scroller = this.scroller;
        for (let pass = 0; pass < 4; pass++) {
            this._ensureTops();
            const viewTop = scroller.scrollTop - this._padTop;
            const viewHeight = scroller.clientHeight || 400;
            const first = this._tableStart(this._indexAtY(viewTop - BUFFER));
            const last = this._tableEnd(this._indexAtY(viewTop + viewHeight + BUFFER));
            const anchor = this._indexAtY(Math.max(0, viewTop));
            const anchorOffset = viewTop - this.tops[anchor];
            this._render(first, last);
            const changed = this._measure(first, last);
            this._ensureTops();
            // (with typewriter scrolling, half of what can be seen as room below the end, for the last line to come to the
            // middle)
            const room = this._typewriter ? Math.floor(viewHeight / 2) : 0;
            this.page.style.height = this._padTop + this._totalHeight + this._padBottom + room + 'px';
            this.content.style.top = this._padTop + this.tops[first] + 'px';
            if (!changed) break;
            if (viewTop > 0) {
                const wanted = this.tops[anchor] + anchorOffset + this._padTop;
                if (Math.abs(wanted - scroller.scrollTop) > 0.5) scroller.scrollTop = wanted;
            }
        }
        this._drawGutter();
        // (how far it is scrolled, kept for `connect()`: a browser forgets it when the view is taken out of the page)
        this._scrolledTo = { top: scroller.scrollTop, left: scroller.scrollLeft };
    }

    _render(first, last) {
        const children = [];
        const keep = new Set();
        for (let i = first; i <= last; i++) {
            const paragraph = this.paragraphs[i];
            if (this._folded?.[i]) {
                if (paragraph.cell) i = this._tableEnd(i); // (a table is folded whole)
                continue;
            }
            if (paragraph.cell) {
                const end = this._tableEnd(i);
                children.push(this._tableElement(i, end, keep));
                i = end;
                continue;
            }
            children.push(this._paragraphElement(i, keep));
        }
        for (const key of this._elements.keys()) if (!keep.has(key)) this._elements.delete(key);
        const current = this.content.children;
        let same = current.length === children.length;
        for (let k = 0; same && k < children.length; k++) same = current[k] === children[k];
        if (!same) this.content.replaceChildren(...children);
        this._rendered = { first, last };
    }

    _paragraphElement(i, keep) {
        const paragraph = this.paragraphs[i];
        keep.add(paragraph);
        let element = this._elements.get(paragraph);
        if (!element || element._stamp !== paragraph._stamp || element._styleVersion !== this._styleVersion) {
            element = this._buildParagraph(paragraph);
            this._elements.set(paragraph, element);
            this.measured[i] = false;
        }
        element._index = i;
        // (a comparison's marks: the paragraph added or changed, and what was there before it, on red)
        const mark = this._diff?.paragraphs?.get(i) ?? null;
        const before = this._diff?.before?.get(i) ?? null;
        const after = i === this.paragraphs.length - 1 ? this._diff?.before?.get('end') ?? null : null;
        if (element._diffMark !== mark || element._diffBefore !== before || element._diffAfter !== after) {
            element._box.classList.toggle('vtv-diff-added', !!mark);
            element._diffBlock?.remove();
            element._diffEnd?.remove();
            element._diffBlock = before ? this._removedElement(before) : null;
            element._diffEnd = after ? this._removedElement(after) : null;
            if (element._diffBlock) element.prepend(element._diffBlock);
            if (element._diffEnd) element.append(element._diffEnd);
            [element._diffMark, element._diffBefore, element._diffAfter] = [mark, before, after];
            this.measured[i] = false;
        }
        // (a host's fold: its mark turned, and its box `vtv-folding` while it is collapsed, for a look of its own -- a
        // callout's box ends there -- and measured again when that changes)
        const fold = element._box._fold;
        if (fold) {
            const collapsed = this._collapsed.has(paragraph);
            if (element._box.classList.contains('vtv-folding') !== collapsed) this.measured[i] = false;
            element._box.classList.toggle('vtv-folding', collapsed);
            fold.classList.toggle('vtv-closed', collapsed);
            fold.title = collapsed ? 'Expand' : 'Collapse';
        }
        element._box._index = i;
        return element;
    }

    _buildParagraph(paragraph) {
        const style = this._paragraphStyle(paragraph.styleId);
        const outer = el('div', 'vtv-para');
        if (style.outerCss) outer.style.cssText = style.outerCss;
        const box = el('div', style.className ? 'vtv-box ' + style.className : 'vtv-box');
        if (style.boxCss) box.style.cssText = style.boxCss;
        this._fillBox(box, paragraph, style);
        outer.append(box);
        outer._box = box;
        outer._stamp = paragraph._stamp;
        outer._styleVersion = this._styleVersion;
        return outer;
    }

    _fillBox(box, paragraph, style) {
        const length = paragraphLength(paragraph);
        const hasImage = paragraph.runs.some((run) => run.image);
        // (a host's table of contents, drawn before hidden text, is no collapsed paragraph: `_tocElement`)
        const collapsed = length > 0 && !hasImage && !paragraph.runs.some((run) => run.before?.toc || run.before?.embed) &&
            paragraph.runs.every((run) => run.hidden || run.text.length === 0);
        if (collapsed) box.classList.add('vtv-collapsed');
        if (style.hidden) box.classList.add('vtv-collapsed');
        box._runs = [];
        box._paragraph = paragraph;
        // (a host's fold: a mark after its text turns it, and its marker too, but for one whose mark shows only while it
        // is folded or pointed at -- `foldMark` 'hover', a list item's, whose marker is its bullet)
        const folds = paragraph.foldsNext > 0;
        if (paragraph.listMarker && !collapsed) {
            const icon = folds && paragraph.foldMark !== 'hover';
            const marker = el('span', icon ? 'vtv-marker vtv-fold-icon' : 'vtv-marker');
            marker.textContent = paragraph.listMarker;
            marker.style.right = `calc(100% - ${style.padding[3] + style.border[3]}px + 0.45em)`;
            marker.style.top = style.padding[0] + 'px';
            box.append(marker);
        }
        // (no room, no text: it sits on the first line's baseline, which is where the gutter's number goes)
        box._base = el('span', 'vtv-base');
        box.append(box._base);
        box._hangs = null;
        let at = 0, lineStart = true;
        for (const run of paragraph.runs) {
            if (run.before?.text || run.before?.toc || run.before?.embed) box.append(this._beforeElement(run.before));
            const { css, className } = this._runLook(run);
            const pieces = run.hidden || !run.text.includes(SOFT_BREAK) ? [run.text] : run.text.split(BREAKS);
            // (a run that hangs, at the start of a line: the paragraph's, or one after a break in it -- not in a cell)
            const hangs = run.hang && !run.hidden && lineStart && !paragraph.cell;
            let offset = at;
            for (const piece of pieces) {
                if (piece.length === 0) continue;
                const span = el('span', className ? 'vtv-run ' + className : 'vtv-run');
                if (run.hidden) {
                    span.classList.add('vtv-hidden');
                    span.setAttribute('aria-hidden', 'true'); // (a screen reader reads the text as it is shown)
                }
                if (piece === SOFT_BREAK) span.classList.add('vtv-br');
                if (run.link) {
                    span.classList.add('vtv-link');
                    span.title = run.link.title ? `${run.link.title}\n${run.link.target}` : run.link.target;
                }
                if (css) span.style.cssText = css;
                span.textContent = shownText(piece, run.hidden);
                span._start = offset;
                span._length = piece.length;
                span._run = run;
                box.append(span);
                box._runs.push(span);
                if (hangs && offset === at) (box._hangs ??= []).push(span);
                offset += piece.length;
            }
            if (run.image) box.append(this._imageElement(run, at + run.text.length));
            if (run.note) box.append(this._noteElement(run.note));
            at += run.text.length;
            if (run.text.length || run.image) lineStart = !run.image && !run.hidden && run.text.endsWith(SOFT_BREAK);
        }
        const eol = el('span', 'vtv-eol');
        eol.textContent = ZWSP;
        eol._start = length;
        box.append(eol);
        box._eol = eol;
        box._fold = null;
        if (folds) {
            box._fold = el('span', paragraph.foldMark === 'hover' ? 'vtv-fold-mark vtv-fold-hover' : 'vtv-fold-mark');
            box._fold.setAttribute('aria-hidden', 'true');
            box.append(box._fold);
        }
        box._hung = !(paragraph.markerTextLength > 0) && !box._hangs;
    }

    // ---- A link's tooltip (MaxPad's control's LinkTips, its a0d863f) ------------------------------------------------
    //
    // With Ctrl (Cmd on a Mac) held over a link, the host's `linkTip(link)` says what the tooltip shows -- what the link
    // leads to -- and the tooltip, the view's own, at most 350 pixels wide, follows the pointer; it fades away in 150 ms
    // when the pointer leaves the link or Ctrl is let go. The link's own title, the browser's tooltip, is put away while it
    // shows. Nothing where the host says nothing.

    _onLinkHover(e) {
        this._hover = { target: e.target, clientX: e.clientX, clientY: e.clientY };
        const span = e.target instanceof Element ? e.target.closest('.vtv-link') : null;
        const link = span?._run?.link;
        if (!link || !(e.ctrlKey || e.metaKey) || !this.linkTip) return this._hideLinkTip();
        if (this._tipSpan === span) return this._placeLinkTip(e);
        const text = this.linkTip(link);
        if (!text) return this._hideLinkTip();
        this._hideLinkTip(true);
        this._tip = el('div', 'vtv-link-tip');
        this._tip.textContent = text;
        this.host.append(this._tip);
        this._tipSpan = span;
        span._title = span.title;
        span.title = '';
        this._placeLinkTip(e);
    }

    _placeLinkTip(e) {
        const tip = this._tip;
        if (!tip) return;
        const box = this.host.getBoundingClientRect();
        const left = Math.max(0, Math.min(e.clientX - box.left + 12, box.width - tip.offsetWidth - 4));
        let top = e.clientY - box.top + 18;
        if (top + tip.offsetHeight > box.height) top = Math.max(0, e.clientY - box.top - tip.offsetHeight - 8);
        tip.style.left = left + 'px';
        tip.style.top = top + 'px';
    }

    // The tooltip put away: faded, or at once.
    _hideLinkTip(now = false) {
        const tip = this._tip, span = this._tipSpan;
        this._tip = this._tipSpan = null;
        if (span && span._title !== undefined) span.title = span._title;
        if (!tip) return;
        if (now) return tip.remove();
        tip.style.opacity = '0';
        setTimeout(() => tip.remove(), 150);
    }

    // Text of the host's drawn before a run, with no place in the paragraph's text (an Obsidian link's " > ", between its
    // note's name and its heading: MaxPad's, its 13c3af3), in its own look: `{ text, bold, italic, styleId, link }`. The
    // caret never goes into it; a click on it is a click beside it.
    _beforeElement(before) {
        if (before.toc) return this._tocElement(before.toc);
        if (before.embed) return this._embedElement(before.embed);
        const { css, className } = this._runLook(before);
        const span = el('span', 'vtv-before' + (className ? ' ' + className : ''));
        if (before.link) {
            span.classList.add('vtv-link');
            span.title = before.link.title ? `${before.link.title}\n${before.link.target}` : before.link.target;
        }
        if (css) span.style.cssText = css;
        span.textContent = before.text;
        span._run = before; // (its link, for the pointer resting on it)
        return span;
    }

    // A table of contents' list, drawn before its paragraph's text (a host's: `before.toc`, `[{ text, depth, target }]`):
    // a line for each, set in by its depth, a link to its target that Ctrl+click follows, as a link's (MaxPad's).
    _tocElement(lines) {
        const list = el('span', 'vtv-toc');
        for (const { text, depth, target } of lines) {
            const line = el('span', 'vtv-before vtv-link vtv-toc-line');
            line.style.paddingLeft = `${depth * 1.5}em`;
            line.textContent = text;
            line.title = target;
            // (as an Obsidian link of the document to its heading, which the editor follows: `[[#Heading]]`'s)
            line._run = { link: { target, title: null, wiki: { note: '', headings: [text], block: null }, headings: [text] } };
            list.append(line);
        }
        if (!lines.length) {
            const empty = el('span', 'vtv-toc-line vtv-toc-empty');
            empty.textContent = 'Table of contents: no headings';
            list.append(empty);
        }
        return list;
    }

    // An embedded note, drawn before its paragraph's text (a host's: `before.embed`, `{ title, link, paragraphs, more }`;
    // MaxPad's Obsidian embeds): a box with the note's name at its top, a link that Ctrl+click follows, and its paragraphs
    // drawn as the view draws any (a table's cells as a table), to read: nothing in it is edited or reached by the caret.
    // With no paragraphs (the note not found), the link alone.
    _embedElement({ title, link, paragraphs, more = 0 }) {
        const box = el('div', 'vtv-embed');
        const name = el('span', paragraphs ? 'vtv-before vtv-link vtv-embed-title' : 'vtv-before vtv-link vtv-embed-title vtv-embed-missing');
        name.textContent = title;
        name.title = link?.target ?? '';
        name._run = { link };
        box.append(name);
        let table = null, tableObject = null, row = null, rowIndex = -1;
        for (const paragraph of paragraphs ?? []) {
            const style = this._paragraphStyle(paragraph.styleId);
            const inner = el('div', style.className ? 'vtv-embed-box ' + style.className : 'vtv-embed-box');
            if (style.boxCss) inner.style.cssText = style.boxCss;
            this._fillBox(inner, paragraph, style);
            if (!paragraph.cell) {
                table = null;
                box.append(inner);
                continue;
            }
            if (paragraph.cell.table !== tableObject) {
                tableObject = paragraph.cell.table;
                const tableStyle = this._styleProvider?.getTableStyle?.(tableObject) ?? {};
                table = el('table', tableStyle.className ? 'vtv-table ' + tableStyle.className : 'vtv-table');
                table._cellClass = tableStyle.cellClassName ?? '';
                box.append(table);
                rowIndex = -1;
            }
            if (paragraph.cell.row !== rowIndex) {
                row = el('tr', '');
                table.append(row);
                rowIndex = paragraph.cell.row;
            }
            const td = el('td', table._cellClass);
            td.append(inner);
            row.append(td);
        }
        if (more > 0) {
            const rest = el('span', 'vtv-embed-more');
            rest.textContent = `${more} more paragraph${more === 1 ? '' : 's'}`;
            box.append(rest);
        }
        return box;
    }

    // A host's note drawn after a run, its number raised (a footnote's reference: MaxPad's, its d18836f), saying its
    // text when the pointer rests on it; Ctrl+click follows it, as a link to "#fn:" and its label (`_onMouseDown`).
    _noteElement(note) {
        const element = el('sup', 'vtv-note');
        element.textContent = String(note.number ?? '');
        if (note.text) element.title = note.text;
        element._note = note;
        return element;
    }

    _imageElement(run, after) {
        const { src, alt, title, width, height } = run.image;
        const image = document.createElement('img');
        image.className = 'vtv-image';
        image.alt = alt ?? '';
        if (title) image.title = title;
        // (a size of its own, in pixels, as a picture's own size is drawn: both as given, kept in proportion where the
        // text's width makes it narrower; one, the other in proportion; neither, the picture's own -- never wider than
        // the text)
        if (width) image.style.width = width + 'px';
        else if (height) image.style.height = height + 'px';
        if (width && height) image.style.aspectRatio = `${width} / ${height}`;
        image._after = after;
        image.draggable = false;
        image.addEventListener('load', () => this._remeasureSoon());
        image.addEventListener('error', () => {
            const missing = el('span', 'vtv-image-missing');
            missing.textContent = alt || src || 'picture';
            missing.title = src;
            missing._after = after;
            image.replaceWith(missing);
            this._remeasureSoon();
        });
        image.src = this._resolveImage ? this._resolveImage(src) : src;
        return image;
    }

    // ---- A picture chosen, and resized by its handles ----------------------------------------------------------------

    /**
     * The picture chosen by a click, which has its handles: `{ paragraph, after }`, drawn after character `after` of the
     * paragraph; null for none. Set it to choose one (or none); a key or a click elsewhere lets it go.
     */
    get chosenPicture() {
        return this._chosen ? { ...this._chosen } : null;
    }

    set chosenPicture(picture) {
        this._chosen = picture ? { paragraph: picture.paragraph, after: picture.after } : null;
        this._drawOverlay();
    }

    // The element of the chosen picture, where it is laid out; null for none.
    _chosenElement() {
        if (!this._chosen) return null;
        const box = this._boxOf(this._chosen.paragraph);
        return box ? [...box.querySelectorAll('.vtv-image')].find((image) => image._after === this._chosen.after) ?? null
            : null;
    }

    // A drag of a chosen picture's handle (MaxPad's, the WPF control's resizing of an object): the picture drawn at the
    // width it is dragged to as it goes, no narrower than 8 pixels nor wider than the text; a side's handle gives it the
    // width, a corner's too, the top's and the bottom's the width of the height they give, in proportion. Let go, the
    // view raises 'pictureresize' (`detail.position`, the character the picture is drawn after; `detail.width`, whole
    // pixels) for the host to write; the picture is drawn as the document says again.
    _startResize(e, name) {
        if (e.button !== 0 || this._readOnly) return;
        e.preventDefault();
        e.stopPropagation();
        const image = this._chosenElement();
        if (!image) return;
        this.focus();
        const rect = image.getBoundingClientRect();
        const start = { x: e.clientX, y: e.clientY, width: rect.width, height: rect.height };
        const ratio = rect.width / Math.max(1, rect.height);
        const most = Math.max(8, this.content.clientWidth || rect.width);
        let width = rect.width;
        const move = (event) => {
            const dx = event.clientX - start.x, dy = event.clientY - start.y;
            if (name.includes('e')) width = start.width + dx;
            else if (name.includes('w')) width = start.width - dx;
            else width = (start.height + (name === 's' ? dy : -dy)) * ratio;
            width = Math.max(8, Math.min(most, width));
            Object.assign(image.style, { width: width + 'px', height: '', aspectRatio: '' });
            this._drawOverlay();
        };
        const up = () => {
            window.removeEventListener('mousemove', move, true);
            window.removeEventListener('mouseup', up, true);
            const chosen = this._chosen;
            if (chosen && Math.round(width) !== Math.round(start.width)) {
                this.dispatchEvent(new CustomEvent('pictureresize', { cancelable: true,
                    detail: { position: pos(chosen.paragraph, chosen.after - 1), width: Math.round(width) } }));
            }
            this._elements.clear(); // (drawn again as the document says)
            this._afterHostChange(false);
        };
        window.addEventListener('mousemove', move, true);
        window.addEventListener('mouseup', up, true);
    }

    // ---- A table's rows and columns selected (MaxPad's SelectTable and VirtualTextView.ColumnSelection) -------------

    /** Select Table: the whole table the caret is in, from its first cell to its last. False outside one. */
    selectTable() {
        const i = this.caret?.paragraph;
        if (i === undefined || !this.paragraphs[i]?.cell) return false;
        const last = this._tableEnd(i);
        this.select(pos(this._tableStart(i), 0), pos(last, paragraphLength(this.paragraphs[last])));
        return true;
    }

    /** Select Table Row: the caret's row, from its first cell to its last. False outside a table. */
    selectTableRow() {
        return !!this.caret && this._selectRow(this.caret.paragraph);
    }

    _selectRow(i) {
        const cell = this.paragraphs[i]?.cell;
        if (!cell) return false;
        const first = i - cell.column, last = first + cell.table.columns - 1;
        this.select(pos(first, 0), pos(last, paragraphLength(this.paragraphs[last])));
        return true;
    }

    /**
     * The column of a table that is selected (Select Table Column, or a press just above the column): `{ first, column,
     * cells }`, the table's first paragraph, the column, and its cells' paragraphs from the top; null when none is. A
     * column's cells do not follow one another, so it is a selection of its own: while one is, `selection` is null, the
     * caret is at the start of the column's first cell (where typing goes, letting it go), and `hasSelection` is true.
     * Copy copies its cells' text, one to a line; Delete, Backspace and Cut empty them (the 'emptyCells' command, its
     * `cells`), the column staying selected.
     */
    get selectedTableColumn() {
        const at = this._selectedColumn;
        const head = at ? this.paragraphs[at.first + at.column] : null;
        if (!head?.cell || head.cell.row !== 0 || head.cell.column !== at.column || this._tableStart(at.first) !== at.first) {
            return null;
        }
        const cells = [];
        const end = this._tableEnd(at.first);
        for (let i = at.first + at.column; i <= end; i += head.cell.table.columns) cells.push(i);
        return { first: at.first, column: at.column, cells };
    }

    /** Select Table Column: the caret's column, its cells whole (`selectedTableColumn`). False outside a table. */
    selectTableColumn() {
        const i = this.caret?.paragraph, cell = i === undefined ? null : this.paragraphs[i]?.cell;
        return !!cell && this._selectColumn(this._tableStart(i), cell.column);
    }

    _selectColumn(first, column) {
        const at = pos(first + column, 0);
        this.select(at, at, { scroll: false });
        this._selectedColumn = { first, column };
        this._drawOverlay();
        this._selectionChanged();
        return true;
    }

    // The column selected, if one is, no more: the caret stays where it is.
    _dropColumnSelection() {
        if (!this._selectedColumn) return;
        this._selectedColumn = null;
        this._drawOverlay();
        this._selectionChanged();
    }

    // Delete, Backspace or Cut with a column selected: its cells emptied, as one edit (a host that keeps the document
    // does it, the 'emptyCells' command), and the column selected again. Nothing in a read-only view.
    _emptySelectedCells() {
        const at = this.selectedTableColumn;
        if (!at || this._readOnly) return;
        this._command('emptyCells', null, { cells: at.cells });
        if (this.paragraphs[at.first + at.column]?.cell?.row === 0) this._selectColumn(at.first, at.column);
    }

    // The selector of a table on screen under the pointer of `e`: just left of a row, `{ first, row }`, or just above
    // the table over a column, `{ first, column }` (`first` the table's first paragraph); null where there is none.
    _tableSelectorAt(e) {
        if (!this._rendered || this._columnDrag) return null;
        for (const wrap of this.content.querySelectorAll('.vtv-table-wrap')) {
            const table = wrap.querySelector('table'), first = wrap._index;
            if (!table || first === undefined || !this.paragraphs[first]?.cell) continue;
            const box = table.getBoundingClientRect();
            if (e.clientY < box.top - SELECTOR_REACH || e.clientY > box.bottom) continue;
            const rows = [...table.rows];
            const within = (rect, x, y) => (x === null || (x >= rect.left && x < rect.right)) &&
                (y === null || (y >= rect.top && y < rect.bottom));
            if (e.clientY <= box.top + SELECTOR_INSIDE && e.clientX >= box.left && e.clientX <= box.right && rows[0]) {
                const cells = [...rows[0].children].filter((cell) => cell.tagName === 'TD');
                const column = cells.findIndex((cell) => within(cell.getBoundingClientRect(), e.clientX, null));
                if (column >= 0) return { first, column };
            }
            if (e.clientX >= box.left - SELECTOR_REACH && e.clientX <= box.left + SELECTOR_INSIDE && e.clientY >= box.top) {
                const row = rows.findIndex((tr) => within(tr.getBoundingClientRect(), null, e.clientY));
                if (row >= 0) return { first, row };
            }
        }
        return null;
    }

    // Over a selector, the pointer is an arrow: right for a row, down for a column.
    _onSelectorHover(e) {
        const at = e.buttons ? null : this._tableSelectorAt(e);
        this.host.classList.toggle('vtv-on-row-selector', at?.row !== undefined);
        this.host.classList.toggle('vtv-on-column-selector', at?.column !== undefined);
    }

    // A press on a selector selects its row, or its column. True if there was one there.
    _pressTableSelector(e) {
        const at = this._tableSelectorAt(e);
        if (!at) return false;
        e.preventDefault();
        this.focus();
        if (at.row !== undefined) this._selectRow(at.first + at.row * this.paragraphs[at.first].cell.table.columns);
        else this._selectColumn(at.first, at.column);
        return true;
    }

    // The line between two columns of a table that the pointer of `e` is on (`columnResizing`): the table, the column on
    // its right, and the cells of the row there. Null where nothing may be dragged.
    _columnLineAt(e) {
        if (!this._columnResizing || this._readOnly || !(e.target instanceof Element)) return null;
        const row = e.target.closest('.vtv-table tr');
        if (!row || !this.content.contains(row)) return null;
        const cells = [...row.children].filter((cell) => cell.tagName === 'TD');
        for (let c = 1; c < cells.length; c++) {
            if (Math.abs(e.clientX - cells[c].getBoundingClientRect().left) <= COLUMN_LINE_REACH) {
                return { table: row.closest('table'), column: c, cells };
            }
        }
        return null;
    }

    // Over a line between two columns, the pointer is a double arrow.
    _onColumnHover(e) {
        if (this._columnDrag || e.buttons) return;
        const on = !!this._columnLineAt(e);
        if (on !== !!this._onColumnLine) {
            this._onColumnLine = on;
            this.host.classList.toggle('vtv-on-column-line', on);
        }
    }

    // A press on a line between two columns takes it (`columnResizing`): a line follows the pointer across the table, as
    // far as the two columns beside it can give, snapping near a ratio of them; let go a pixel or more from where it was,
    // 'tablecolumnsresize' is raised. Escape drops it. True if there was a line there.
    _beginColumnDrag(e) {
        const line = this._columnLineAt(e);
        if (!line) return false;
        e.preventDefault();
        e.stopPropagation();
        this.focus();
        const { table, column, cells } = line;
        const widths = cells.map((cell) => cell.getBoundingClientRect().width);
        const first = table.closest('.vtv-table-wrap')?._index;
        const narrowest = NARROWEST_COLUMN * this._zoom;
        const least = narrowest - widths[column - 1], most = widths[column] - narrowest;
        const guide = el('div', 'vtv-column-guide');
        this.host.append(guide);
        const drag = { moved: 0, snapped: false };
        this._columnDrag = drag;
        const place = () => {
            const host = this.host.getBoundingClientRect(), box = table.getBoundingClientRect();
            const view = this.scroller.getBoundingClientRect();
            const top = Math.max(box.top, view.top), bottom = Math.min(box.bottom, view.bottom);
            Object.assign(guide.style, {
                left: cells[column].getBoundingClientRect().left + drag.moved - host.left + 'px',
                top: top - host.top + 'px', height: Math.max(0, bottom - top) + 'px',
            });
            guide.classList.toggle('vtv-snapped', drag.snapped);
        };
        const move = (event) => {
            const moved = least > most ? 0 : Math.min(most, Math.max(least, event.clientX - e.clientX));
            const left = widths[column - 1], pair = left + widths[column];
            let snap = null;
            for (const [leftShare, rightShare] of COLUMN_SNAP_RATIOS) {
                const at = pair * leftShare / (leftShare + rightShare) - left;
                if (at >= least && at <= most && Math.abs(moved - at) <= COLUMN_SNAP_REACH &&
                    (snap === null || Math.abs(moved - at) < Math.abs(moved - snap))) snap = at;
            }
            drag.moved = snap ?? moved;
            drag.snapped = snap !== null;
            place();
        };
        const end = () => {
            window.removeEventListener('mousemove', move, true);
            window.removeEventListener('mouseup', up, true);
            window.removeEventListener('keydown', key, true);
            guide.remove();
            this._columnDrag = null;
        };
        const up = (event) => {
            move(event);
            end();
            if (Math.abs(drag.moved) < 1 || first === undefined) return;
            const resized = [...widths];
            resized[column - 1] += drag.moved;
            resized[column] -= drag.moved;
            this.dispatchEvent(new CustomEvent('tablecolumnsresize', {
                detail: { position: pos(first, 0), column: column - 1, widths: resized },
            }));
        };
        const key = (event) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            end();
        };
        place();
        window.addEventListener('mousemove', move, true);
        window.addEventListener('mouseup', up, true);
        window.addEventListener('keydown', key, true);
        return true;
    }

    /** A function from a picture's address to the URL it is loaded from (relative addresses, say). */
    set imageResolver(fn) {
        this._resolveImage = fn;
        this._elements.clear();
        this._afterHostChange(false);
    }

    _remeasureSoon() {
        if (this._remeasureQueued) return;
        this._remeasureQueued = true;
        requestAnimationFrame(() => {
            this._remeasureQueued = false;
            if (this._rendered) for (let i = this._rendered.first; i <= this._rendered.last; i++) this.measured[i] = false;
            this._layout();
            this._drawOverlay();
        });
    }

    _tableElement(first, last, keep) {
        const table = this.paragraphs[first].cell.table;
        let wrap = this._elements.get(table);
        const cells = this.paragraphs.slice(first, last + 1);
        const stale = !wrap || wrap._styleVersion !== this._styleVersion || wrap._cells.length !== cells.length ||
            wrap._cells.some((cell, k) => cell !== cells[k] || cell._stamp !== wrap._stamps[k]);
        keep.add(table);
        if (stale) {
            wrap = el('div', 'vtv-para vtv-table-wrap');
            const tableStyle = this._styleProvider?.getTableStyle?.(table) ?? {};
            // (a table of the host's stylesheet has its class, its margins in it; the wrapper holds them in)
            const element = el('table', tableStyle.className ? 'vtv-table ' + tableStyle.className : 'vtv-table');
            if (!tableStyle.className) {
                const margin = sides(tableStyle.margin ?? [8, 0, 8, 0]).map((side) => side * this._zoom + 'px');
                wrap.style.cssText = `padding:${margin.join(' ')};`;
            }
            if (tableStyle.css) Object.assign(element.style, tableStyle.css);
            // (the columns sharing the width as the host says, `proportions`: the table across the text, each column
            // its share of it -- MaxPad's star sizing; else as the browser lays the table out)
            const shares = table.proportions;
            if (Array.isArray(shares) && shares.length === table.columns && shares.every((share) => share > 0)) {
                const total = shares.reduce((a, b) => a + b, 0), columns = el('colgroup', '');
                for (const share of shares) {
                    const col = el('col', '');
                    col.style.width = 100 * share / total + '%';
                    columns.append(col);
                }
                element.append(columns);
                element.classList.add('vtv-table-shares');
            }
            let row = null, rowIndex = -1;
            wrap._boxes = [];
            for (const paragraph of cells) {
                if (paragraph.cell.row !== rowIndex) {
                    row = el('tr', '');
                    element.append(row);
                    rowIndex = paragraph.cell.row;
                }
                const td = el('td', tableStyle.cellClassName ?? '');
                if (tableStyle.cellCss) td.style.cssText = tableStyle.cellCss;
                const style = this._paragraphStyle(paragraph.styleId);
                const box = el('div', style.className ? 'vtv-box ' + style.className : 'vtv-box');
                if (style.boxCss) box.style.cssText = style.boxCss;
                const align = paragraph.cell.align;
                if (align === 'left' || align === 'center' || align === 'right') box.classList.add('vtv-align-' + align);
                this._fillBox(box, paragraph, style);
                td.append(box);
                row.append(td);
                wrap._boxes.push(box);
            }
            wrap.append(element);
            wrap._cells = cells;
            wrap._stamps = cells.map((cell) => cell._stamp);
            wrap._styleVersion = this._styleVersion;
            this._elements.set(table, wrap);
            for (let i = first; i <= last; i++) this.measured[i] = false;
        }
        wrap._index = first;
        wrap._last = last;
        wrap._boxes.forEach((box, k) => (box._index = first + k));
        return wrap;
    }

    _measure(first, last) {
        let changed = false;
        for (const element of this.content.children) {
            const i = element._index;
            if (element._boxes) {
                for (const box of element._boxes) this._hang(box);
            } else {
                this._hang(element._box);
            }
            if (this.measured[i]) continue;
            const height = element.getBoundingClientRect().height;
            const count = element._boxes ? element._last - i + 1 : 1;
            for (let k = 0; k < count; k++) {
                const value = k === 0 ? height : 0;
                if (Math.abs(this.heights[i + k] - value) > 0.5) {
                    this.heights[i + k] = value;
                    this._topsValid = Math.min(this._topsValid, i + k);
                    changed = true;
                }
                this.measured[i + k] = true;
            }
        }
        return changed;
    }

    // The characters of a list item's marker shown as text hang left of the text, where the drawn marker goes; and so does
    // a run that hangs (`hang`), at the start of a line (a list item's indentation shown on a line that goes on), as far
    // as the room there allows.
    _hang(box) {
        if (!box || box._hung) return;
        box._hung = true;
        const paragraph = box._paragraph;
        const count = paragraph.markerTextLength ?? 0;
        if (count <= 0 && !box._hangs) return;
        const style = this._paragraphStyle(paragraph.styleId);
        const room = style.margin[3] + style.padding[3] + style.border[3];
        if (count > 0) {
            const rects = this._rangeRectsInBox(box, 0, count);
            const width = rects.reduce((sum, rect) => sum + (rect.right - rect.left), 0);
            const indent = style.firstLineIndent - Math.min(width, room);
            box.style.textIndent = indent + 'px';
        }
        for (const span of box._hangs ?? []) {
            const width = span.getBoundingClientRect().width;
            if (width > 0 && room > 0) span.style.marginLeft = -Math.min(width, room) + 'px';
        }
    }

    _boxOf(i) {
        for (const element of this.content.children) {
            if (element._boxes) {
                if (i >= element._index && i <= element._last) return element._boxes[i - element._index];
            } else if (element._index === i) {
                return element._box;
            }
        }
        return null;
    }

    _isRendered(i) {
        return !!this._rendered && i >= this._rendered.first && i <= this._rendered.last;
    }

    // Makes paragraph `i` laid out (scrolling it into view if it is far), so that its geometry can be read.
    _ensureRendered(i) {
        if (this._boxOf(i)) return;
        this._ensureTops();
        const top = this.tops[i] + this._padTop;
        const scroller = this.scroller;
        if (top < scroller.scrollTop - BUFFER || top > scroller.scrollTop + scroller.clientHeight + BUFFER) {
            scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2);
        }
        this._layout();
    }

    _scrollToPosition(position, mode) {
        if (mode === 'nearest' && this._typewriter) mode = 'middle'; // (the caret's line held at the middle)
        this._ensureRendered(position.paragraph);
        let rect = this._caretRect(position);
        const scroller = this.scroller;
        if (!rect) {
            this._ensureTops();
            const top = this.tops[position.paragraph] + this._padTop;
            scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2);
            this._layout();
            rect = this._caretRect(position);
            if (!rect) return;
        }
        const view = scroller.clientHeight;
        let target = scroller.scrollTop;
        if (mode === 'middle') target = rect.top - view / 2 + rect.height / 2;
        else if (rect.top < scroller.scrollTop) target = rect.top - 4;
        else if (rect.top + rect.height > scroller.scrollTop + view) target = rect.top + rect.height - view + 4;
        if (Math.abs(target - scroller.scrollTop) > 0.5) {
            scroller.scrollTop = Math.max(0, target);
            this._layout();
            // (the middle, again where laying out the paragraphs round it moved the line: their heights were estimates)
            for (let round = 0; mode === 'middle' && round < 4; round++) {
                rect = this._caretRect(position);
                if (!rect) break;
                const again = Math.max(0, rect.top - view / 2 + rect.height / 2);
                if (Math.abs(again - scroller.scrollTop) < 0.5) break;
                scroller.scrollTop = again;
                this._layout();
            }
        }
        const left = rect.left + this.page.offsetLeft;
        if (left < scroller.scrollLeft) scroller.scrollLeft = Math.max(0, left - 20);
        else if (left > scroller.scrollLeft + scroller.clientWidth - 4) scroller.scrollLeft = left - scroller.clientWidth + 20;
    }

    // ---- Geometry (in the page's coordinates) ----------------------------------------------------------------------

    // The span of a box that holds character `index` (start <= index < start + length), or null.
    _spanAt(box, index) {
        const runs = box._runs;
        let low = 0, high = runs.length - 1;
        while (low <= high) {
            const middle = (low + high) >> 1;
            const span = runs[middle];
            if (index < span._start) high = middle - 1;
            else if (index >= span._start + span._length) low = middle + 1;
            else return span;
        }
        return null;
    }

    _pageRect() {
        return this.page.getBoundingClientRect();
    }

    _charRects(span, from, to) {
        const node = span.firstChild;
        if (!node) return [];
        const range = document.createRange();
        range.setStart(node, from - span._start);
        range.setEnd(node, to - span._start);
        return [...range.getClientRects()];
    }

    // The rectangle of visible character `index` of a box, in client coordinates; null if it is hidden or missing.
    _charRect(box, index, last = false) {
        const span = this._spanAt(box, index);
        if (!span || span._run.hidden) return null;
        const rects = this._charRects(span, index, index + 1).filter((rect) => rect.height > 0);
        if (!rects.length) return null;
        return last ? rects[rects.length - 1] : rects[0];
    }

    _isHiddenAt(box, index) {
        const span = this._spanAt(box, index);
        return !span || span._run.hidden;
    }

    // Where the caret is drawn: where it is (`_caretRect`), or, while Shift+End's selection takes a paragraph's end
    // (`_pastEnd`, the place it put the caret, which it is no more once the caret moves), after the cell of that end on
    // the paragraph's last line (MaxPad's `CaretDrawnAt`, its 29ad989: drawn at the start of the next paragraph, the caret
    // looked as if the selection went on there; MarkPad's the same).
    _caretDrawnAt() {
        const ended = this._pastEnd ? this._shownFrom(this.caret.paragraph - 1, -1) : -1;
        const box = ended >= 0 ? this._boxOf(ended) : null;
        const eol = box ? this._eolRect(box) : null;
        const end = eol ? this._caretRect(pos(ended, paragraphLength(this.paragraphs[ended]))) : null;
        if (!end) return this._caretRect(this.caret);
        // (as far right as the selection's cell for the end: `_rectsOfRanges`)
        const right = Math.max(eol.right, eol.left + this._paragraphStyle(this.paragraphs[ended].styleId).fontSize * 0.4);
        return { left: right - this._pageRect().left, top: end.top, height: end.height };
    }

    // Where the caret at `position` is drawn: { left, top, height } in the page's coordinates; null if not laid out.
    _caretRect(position) {
        if (!position) return null;
        const box = this._boxOf(position.paragraph);
        if (!box) return null;
        const page = this._pageRect();
        const text = paragraphText(this.paragraphs[position.paragraph]);
        const index = Math.min(position.index, text.length);
        const at = (rect, x) => ({ left: x - page.left, top: rect.top - page.top, height: rect.height });
        // the visible characters either side of the caret, past any hidden text
        let before = index - 1;
        while (before >= 0 && this._isHiddenAt(box, before)) before--;
        let after = index;
        while (after < text.length && this._isHiddenAt(box, after)) after++;
        const beforeIsBreak = before >= 0 && text[before] === SOFT_BREAK;
        const afterIsBreak = after < text.length && text[after] === SOFT_BREAK;
        const fromBefore = () => {
            if (before < 0 || beforeIsBreak) return null;
            const rect = this._charRect(box, before, true);
            return rect ? at(rect, rect.right) : null;
        };
        const fromAfter = () => {
            if (after >= text.length || afterIsBreak) return null;
            const rect = this._charRect(box, after);
            return rect ? at(rect, rect.left) : null;
        };
        const result = this.affinity === 'backward' ? fromBefore() ?? fromAfter() : fromAfter() ?? fromBefore();
        if (result) return result;
        if (afterIsBreak && !beforeIsBreak && before < 0) {
            const rect = this._charRect(box, after);
            if (rect) return at(rect, rect.left);
        }
        if (afterIsBreak && beforeIsBreak) {
            const rect = this._charRect(box, after);
            if (rect) return at(rect, rect.left);
        }
        // nothing visible on the caret's side of a break, or an empty or wholly hidden paragraph: the end of the box,
        // before its paragraph mark
        const eol = this._eolRect(box);
        const style = this._paragraphStyle(this.paragraphs[position.paragraph].styleId);
        if (eol && eol.height > 0) return at(eol, eol.left);
        const boxRect = box.getBoundingClientRect();
        return { left: boxRect.left - page.left + style.padding[3] + style.border[3], top: boxRect.top - page.top,
            height: Math.max(2, Math.min(style.lineHeight, boxRect.height || style.lineHeight)) };
    }

    // Where the end of a box is drawn, on its last line: from the paragraph mark (¶), which is a fragment of its own when
    // the marks are shown, to the end; null if not laid out.
    _eolRect(box) {
        const rects = box._eol.getClientRects();
        if (!rects.length) return null;
        const last = rects[rects.length - 1];
        let left = last.left;
        for (let k = rects.length - 2; k >= 0 && Math.abs(rects[k].top - last.top) < 1; k--) {
            left = Math.min(left, rects[k].left);
        }
        return { left, right: last.right, top: last.top, bottom: last.bottom, height: last.height };
    }

    // The client rectangles of characters [from, to) of a box that can be seen.
    _rangeRectsInBox(box, from, to) {
        const out = [];
        for (const span of box._runs) {
            const start = span._start, end = start + span._length;
            if (end <= from || start >= to || span._run.hidden) continue;
            for (const rect of this._charRects(span, Math.max(from, start), Math.min(to, end))) {
                if (rect.width > 0 || rect.height > 0) out.push(rect);
            }
        }
        return out;
    }

    // The box under a point (page coordinates): the one containing it, or the nearest.
    _boxAtPoint(x, y) {
        const page = this._pageRect();
        const cx = x + page.left, cy = y + page.top;
        let best = null, bestDistance = Infinity;
        for (const element of this.content.children) {
            const boxes = element._boxes ?? [element._box];
            const outer = element.getBoundingClientRect();
            const vertical = cy < outer.top ? outer.top - cy : cy > outer.bottom ? cy - outer.bottom : 0;
            if (vertical > bestDistance) continue;
            for (const box of boxes) {
                const rect = box.getBoundingClientRect();
                const dy = cy < rect.top ? rect.top - cy : cy > rect.bottom ? cy - rect.bottom : 0;
                const dx = cx < rect.left ? rect.left - cx : cx > rect.right ? cx - rect.right : 0;
                const distance = (element._boxes ? dy : Math.min(dy, vertical)) * 1000 + dx;
                if (distance < bestDistance) {
                    bestDistance = distance;
                    best = box;
                }
            }
        }
        return best;
    }

    // The position under a point (page coordinates): { position, affinity, link }.
    _hit(x, y, box = this._boxAtPoint(x, y)) {
        if (!box) return null;
        const i = box._index;
        const paragraph = this.paragraphs[i];
        const page = this._pageRect();
        const cx = x + page.left, cy = y + page.top;
        // the characters that can be seen, by line
        const chars = [];
        for (const span of box._runs) {
            if (span._run.hidden) continue;
            const node = span.firstChild;
            if (!node) continue;
            const range = document.createRange();
            for (let k = 0; k < span._length; k++) {
                range.setStart(node, k);
                range.setEnd(node, k + 1);
                const rects = range.getClientRects();
                if (!rects.length) continue;
                const rect = rects[rects.length - 1];
                if (rect.height <= 0) continue;
                chars.push({ index: span._start + k, rect, run: span._run, isBreak: span.classList.contains('vtv-br') });
            }
        }
        const images = [...box.querySelectorAll('.vtv-image, .vtv-image-missing')];
        if (chars.length === 0 && images.length === 0) {
            let index = 0;
            const text = paragraphText(paragraph);
            if (text.length && paragraph.runs.every((run) => run.hidden)) index = 0;
            else index = text.length;
            return { position: pos(i, index), affinity: 'forward', link: null };
        }
        for (const image of images) {
            const rect = image.getBoundingClientRect();
            chars.push({ index: image._after, rect: { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
                height: rect.height }, run: null, image: true });
        }
        // the line nearest the point
        let line = null, lineDistance = Infinity;
        for (const c of chars) {
            const dy = cy < c.rect.top ? c.rect.top - cy : cy > c.rect.bottom ? cy - c.rect.bottom : 0;
            if (dy < lineDistance) {
                lineDistance = dy;
                line = c;
            }
        }
        const onLine = chars.filter((c) => onSameLine(c.rect, line.rect));
        onLine.sort((a, b) => a.rect.left - b.rect.left);
        let best = onLine[0], side = 'before';
        for (const c of onLine) {
            if (cx >= c.rect.left) {
                best = c;
                side = cx > (c.rect.left + c.rect.right) / 2 ? 'after' : 'before';
            }
        }
        if (best.image) {
            const index = side === 'after' ? best.index : best.index - 1;
            return { position: pos(i, Math.max(0, index)), affinity: 'forward', link: null };
        }
        let index = side === 'after' ? best.index + 1 : best.index;
        let affinity = 'forward';
        if (side === 'after') {
            if (best.isBreak) index = best.index; // (the end of a line ended by a break is before the break)
            else if (best === onLine[onLine.length - 1]) affinity = 'backward'; // (the end of a wrapped line)
        }
        const link = best.run?.link && cx >= best.rect.left && cx <= best.rect.right ? best.run.link : null;
        return { position: pos(i, index), affinity, link };
    }

    // ---- Drawing the caret, the selection and the highlights ------------------------------------------------------

    _drawOverlay() {
        if (!this._rendered) return;
        if (this._focusMode) this._applyFocus();
        const page = this._pageRect();
        const chosen = this._chosenElement();
        const shown = chosen?.getBoundingClientRect();
        this.frame.style.display = shown ? 'block' : '';
        if (shown) {
            Object.assign(this.frame.style, { left: shown.left - page.left + 'px', top: shown.top - page.top + 'px',
                width: shown.width + 'px', height: shown.height + 'px' });
        }
        const toPage = (rects, color, pool, className) => {
            let used = 0;
            for (const rect of rects) {
                let div = pool[used];
                if (!div) {
                    div = el('div', className);
                    this.overlay.insertBefore(div, this.caretElement);
                    pool.push(div);
                }
                div.style.cssText = `left:${rect.left - page.left}px;top:${rect.top - page.top}px;` +
                    `width:${Math.max(0, rect.right - rect.left)}px;height:${rect.bottom - rect.top}px;background:${color};`;
                used++;
            }
            for (let k = used; k < pool.length; k++) pool[k].style.cssText = 'display:none';
        };
        toPage(this._rectsOfRanges(this._highlights.map((h) => ({ start: h.start, end: h.end }))),
            this.documentStyle.highlightColor, this._highlightPool, 'vtv-highlight');
        toPage(this._rectsOfRanges(this._diff?.words ?? []), 'rgba(46, 160, 67, 0.35)', this._diffPool, 'vtv-diff-word');
        const selection = this.selection;
        // (or Vim's block, its part of each line: drawn as a selection is, though nothing is the selection)
        const block = !selection ? this._vim?.blockRanges() ?? [] : [];
        // (or a table's column selected: its cells, whole)
        const column = this.selectedTableColumn;
        const cells = column ? column.cells.map((i) => this._boxOf(i)?.closest('td')?.getBoundingClientRect()).filter(Boolean)
            : null;
        toPage(selection ? this._rectsOfRanges([selection], true) : cells ?? this._rectsOfRanges(block),
            this.documentStyle.selectionColor, this._selectionPool, 'vtv-selection');
        // (the band behind the caret's line, where the document's style has one: the raw Markdown view's)
        const band = this.documentStyle.currentLineColor;
        const showCaret = this.caret && this._focused && !column && (!this._readOnly || selection);
        // (Shift+End's caret past a paragraph's end, there until it moves: `_caretDrawnAt`; a triple click's selection
        // of a paragraph and its end, there until it changes: `_command`)
        if (this._pastEnd && !(this.caret && selection && samePosition(this.caret, this._pastEnd))) this._pastEnd = null;
        const whole = this._wholeParagraphs;
        if (whole && !(selection && samePosition(this.anchor, whole.anchor) && samePosition(this.caret, whole.caret))) {
            this._wholeParagraphs = null;
        }
        const drawn = (band || showCaret) && this.caret ? this._caretDrawnAt() : null;
        const line = band ? drawn : null;
        this.currentLine.style.cssText = line
            ? `display:block;top:${line.top}px;height:${line.height}px;background:${band};`
            : '';
        const rect = showCaret ? drawn : null;
        if (rect && !this._composing) {
            this.caretElement.style.display = '';
            this.caretElement.style.left = rect.left + 'px';
            this.caretElement.style.top = rect.top + 'px';
            this.caretElement.style.height = rect.height + 'px';
            // (a block over the character typing replaces, or a Vim command works on, in its Normal mode)
            const block = (this._overwrite || !!this._vim?.blockCaret) && !selection;
            this.caretElement.style.width = block ? this._overwriteWidth(rect) + 'px' : '';
            this.caretElement.classList.toggle('vtv-overwrite', block);
            this.caretElement.classList.remove('vtv-blink');
            void this.caretElement.offsetWidth; // (the blink starts again at a move)
            this.caretElement.classList.add('vtv-blink');
            this.input.style.left = rect.left + 'px';
            this.input.style.top = rect.top + 'px';
        } else {
            this.caretElement.style.display = 'none';
        }
        this._drawTouchHandles();
    }

    // The client rectangles of ranges of the document, one per line of each paragraph laid out; with `ends`, a little
    // more at the end of each paragraph the range goes past.
    _rectsOfRanges(ranges, ends = false) {
        const out = [];
        if (!this._rendered) return out;
        const { first, last } = this._rendered;
        for (const range of ranges) {
            const from = Math.max(first, range.start.paragraph), to = Math.min(last, range.end.paragraph);
            for (let i = from; i <= to; i++) {
                const box = this._boxOf(i);
                if (!box) continue;
                const length = paragraphLength(this.paragraphs[i]);
                const start = i === range.start.paragraph ? range.start.index : 0;
                const end = i === range.end.paragraph ? range.end.index : length;
                const rects = mergeLines(this._rangeRectsInBox(box, start, end));
                if (ends && i < range.end.paragraph) {
                    const rect = this._eolRect(box);
                    const style = this._paragraphStyle(this.paragraphs[i].styleId);
                    if (rect) {
                        const lastRect = rects[rects.length - 1];
                        const sameLine = lastRect && onSameLine(lastRect, rect);
                        const top = sameLine ? lastRect.top : rect.top;
                        const bottom = sameLine ? lastRect.bottom : rect.bottom;
                        const right = Math.max(rect.right, rect.left + style.fontSize * 0.4);
                        rects.push({ left: rect.left, right, top, bottom });
                    }
                }
                out.push(...rects);
            }
        }
        return out;
    }

    // ---- Input --------------------------------------------------------------------------------------------------

    _wireInput() {
        const input = this.input;
        const on = (target, type, handler, options) => {
            target.addEventListener(type, handler, options);
            return () => target.removeEventListener(type, handler, options);
        };
        const offs = [
            on(input, 'keydown', (e) => this._onKeyDown(e)),
            on(input, 'beforeinput', (e) => this._onBeforeInput(e)),
            on(input, 'input', (e) => this._onInput(e)),
            on(input, 'compositionstart', () => this._onCompositionStart()),
            on(input, 'compositionupdate', (e) => this._onCompositionUpdate(e)),
            on(input, 'compositionend', (e) => this._onCompositionEnd(e)),
            on(input, 'copy', (e) => this._onCopy(e, false)),
            on(input, 'cut', (e) => this._onCopy(e, true)),
            on(input, 'paste', (e) => this._onPaste(e)),
            on(input, 'focus', () => {
                this._focused = true;
                this._drawOverlay();
                this.dispatchEvent(new Event('focus'));
            }),
            on(input, 'blur', () => {
                this._focused = false;
                this._drawOverlay();
                this.dispatchEvent(new Event('blur'));
            }),
            on(this.scroller, 'pointerdown', (e) => this._onPointerDown(e)),
            // (the browser's own selection of the text, a finger's long press's: the view makes its own)
            on(this.scroller, 'selectstart', (e) => this._pointer === 'touch' && e.preventDefault()),
            on(this.scroller, 'mousedown', (e) => this._onMouseDown(e)),
            on(this.scroller, 'mousemove', (e) => this._onLinkHover(e)),
            on(this.scroller, 'mousemove', (e) => {
                this._onColumnHover(e);
                this._onSelectorHover(e);
            }),
            on(this.scroller, 'mouseleave', () => this._hideLinkTip()),
            // (Ctrl pressed or let go over a link: asked again)
            on(window, 'keydown', (e) => this._hover && this._onLinkHover({ ...this._hover, ctrlKey: e.ctrlKey,
                metaKey: e.metaKey })),
            on(window, 'keyup', (e) => this._hover && this._onLinkHover({ ...this._hover, ctrlKey: e.ctrlKey,
                metaKey: e.metaKey })),
            on(this.scroller, 'contextmenu', (e) => this._onContextMenu(e)),
            on(this.scroller, 'scroll', () => this._onScroll(), { passive: true }),
            on(this.host, 'mousedown', (e) => {
                if (e.target === this.host) {
                    e.preventDefault();
                    this.focus();
                }
            }),
            ...refuseDrops().map(([type, handler]) => on(this.host, type, handler)),
        ];
        this._unwire = () => offs.forEach((off) => off());
    }

    _onScroll() {
        if (this.scroller.isConnected) this._scrolledTo = { top: this.scroller.scrollTop, left: this.scroller.scrollLeft };
        if (this._scrollQueued) return;
        this._scrollQueued = true;
        requestAnimationFrame(() => {
            this._scrollQueued = false;
            this._layout();
            this._drawOverlay();
        });
    }

    // What the hidden input holds: with a selection, something selected, so that the browser offers Copy and Cut; in
    // screen reader mode, the text round the caret (`_mirror`). It is remembered, its selection with it, so that what a
    // script writes there can be told from it (`_typedByScript`).
    _syncInput() {
        if (this._composing) return;
        const input = this.input;
        if (this._screenReader && this.caret) {
            this._mirror();
        } else {
            const value = this.selection ? '\u00A0' : '';
            if (input.value !== value) input.value = value;
            if (value) input.select();
        }
        this._held = { text: input.value, start: input.selectionStart, end: input.selectionEnd };
    }

    /**
     * Screen reader mode: the text area that has the focus holds the text round the caret as it is shown -- the
     * paragraphs from MIRROR_AROUND before the caret's (or the selection's first) to as many after its last, each a line
     * of it, the syntax that is hidden left out, a line break inside a paragraph a line break -- with its own caret and
     * selection where the view's are, kept so at every move and edit (`_syncInput`): a screen reader reads the text area,
     * so it reads what the caret goes over, and the lines round it. Off by default; a host turns it on where a screen
     * reader may be (MarkdownEditor's `screenReader`). A phone's keyboard reads that text too, and may correct a word of
     * it, which the view does not follow (it types at its own caret): hence not on everywhere.
     */
    get screenReader() {
        return this._screenReader;
    }

    set screenReader(on) {
        this._screenReader = !!on;
        if (!this._composing) this.input.value = '';
        this._syncInput();
    }

    /** Says `text` to a screen reader (a polite live region of the view's), what a change of a mode is, say. */
    announce(text) {
        this.status.textContent = ''; // (emptied, then filled a moment later: the same words said again are said)
        clearTimeout(this._announceTimer);
        this._announceTimer = setTimeout(() => (this.status.textContent = text), 50);
    }

    _mirror() {
        const input = this.input;
        const caret = this.caret, anchor = this.anchor ?? caret;
        let first = Math.min(caret.paragraph, anchor.paragraph), last = Math.max(caret.paragraph, anchor.paragraph);
        const whole = last - first <= MIRROR_LIMIT; // (a selection too long to hold: the caret's paragraph, all selected)
        if (!whole) first = last = caret.paragraph;
        first = Math.max(0, first - MIRROR_AROUND);
        last = Math.min(this.paragraphs.length - 1, last + MIRROR_AROUND);
        let text = '';
        const starts = [];
        for (let p = first; p <= last; p++) {
            if (p > first) text += '\n';
            starts.push(text.length);
            for (const run of this.paragraphs[p].runs) if (!run.hidden) text += run.text.replaceAll(SOFT_BREAK, '\n');
        }
        // (a position of the view as an offset in that text: in hidden syntax, where it would be)
        const offsetOf = (position) => {
            const p = Math.max(first, Math.min(last, position.paragraph));
            let at = 0, offset = starts[p - first];
            for (const run of this.paragraphs[p].runs) {
                const length = run.text.length;
                if (position.index <= at + length) return offset + (run.hidden ? 0 : position.index - at);
                at += length;
                if (!run.hidden) offset += length;
            }
            return offset;
        };
        if (input.value !== text) input.value = text;
        let a = offsetOf(anchor), c = offsetOf(caret);
        if (!whole) [a, c] = [starts[caret.paragraph - first], offsetOf(pos(caret.paragraph, Infinity))];
        input.setSelectionRange(Math.min(a, c), Math.max(a, c), c < a ? 'backward' : 'forward');
    }

    _onKeyDown(e) {
        if (this._composing || e.isComposing || e.keyCode === 229) return;
        if (this._chosen && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
            this._chosen = null; // (a key lets a chosen picture go)
            this._drawOverlay();
        }
        // (Escape with nothing selected, then Tab or Shift+Tab: the focus leaves the view, as the browser moves it, where
        // Tab is else the view's)
        const escaped = this._escaped;
        this._escaped = false;
        // (a table's column selected: Delete, Backspace and Shift+Delete empty its cells, the clipboard's keys are the
        // clipboard events', and any other key lets it go, the caret at the start of its first cell -- MaxPad's)
        if (this.selectedTableColumn && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) {
            if (e.key === 'Backspace' || (e.key === 'Delete' && !e.shiftKey)) {
                e.preventDefault();
                this._emptySelectedCells();
                return;
            }
            if (e.key === 'Delete' && e.shiftKey) {
                e.preventDefault();
                this.cut();
                return;
            }
            const clipboardKey = (e.ctrlKey || e.metaKey) && ['c', 'x', 'insert'].includes(e.key.toLowerCase());
            if (!clipboardKey && !(e.shiftKey && e.key === 'Insert')) this._dropColumnSelection();
        }
        const chord = keyChord(e);
        const keyEvent = new CustomEvent('key', { cancelable: true, detail: { chord, event: e } });
        this.dispatchEvent(keyEvent);
        const bound = this.keymap.get(chord);
        if (keyEvent.defaultPrevented || (bound && bound(e) !== false)) {
            e.preventDefault();
            return;
        }
        // (Vim's keys, after the host's and the keymap's, as MaxPad's: its Ctrl+F is the window's Find while that is)
        if (this._vim?.key(e)) {
            e.preventDefault();
            return;
        }
        const shift = e.shiftKey;
        const word = e.ctrlKey || e.altKey;
        // (a Mac's Cmd with the arrows: the ends of the line and of the document; with Backspace and Delete, what is
        // before the caret on its line, or after it)
        const mac = this.mac && e.metaKey && !e.ctrlKey;
        const handled = () => e.preventDefault();
        switch (e.key) {
            case 'Insert':
                // (Insert alone: overwrite mode on or off; Ctrl+Insert and Shift+Insert are the browser's copy and paste)
                if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey) return undefined;
                handled();
                this.overwrite = !this.overwrite;
                return undefined;
            case 'ArrowLeft':
                handled();
                if (mac) return this._move((p) => this._lineEdge(p, -1), shift, 0);
                return this._move((p) => (word ? this._wordMove(p, -1) : this._charMove(p, -1)), shift, -1);
            case 'ArrowRight':
                handled();
                if (mac) return this._move((p) => this._lineEdge(p, 1), shift, 0, 'backward');
                return this._move((p) => (word ? this._wordMove(p, 1) : this._charMove(p, 1)), shift, 1);
            case 'ArrowUp':
                handled();
                if (mac) return this._move(() => pos(0, 0), shift, 0);
                return this._vertical(-1, shift);
            case 'ArrowDown':
                handled();
                if (mac) return this._move(() => this._documentEnd(), shift, 0);
                return this._vertical(1, shift);
            case 'Home':
                handled();
                return this._move((p) => (e.ctrlKey || e.metaKey ? pos(0, 0) : this._lineEdge(p, -1)), shift, 0);
            case 'End':
                handled();
                if (e.ctrlKey || e.metaKey) return this._move(() => this._documentEnd(), shift, 0, 'forward');
                if (shift) return this._selectPastLineEnd();
                return this._move((p) => this._lineEdge(p, 1), false, 0, 'backward');
            case 'PageUp':
                handled();
                return this._page(-1, shift);
            case 'PageDown':
                handled();
                return this._page(1, shift);
            case 'Enter':
                handled();
                return this._command(shift ? 'softBreak' : 'enter');
            case 'Backspace':
                handled();
                if (mac) return this._deleteToLineEdge(-1);
                return this._command(e.ctrlKey || e.altKey ? 'deleteWordBack' : 'backspace');
            case 'Delete':
                handled();
                if (mac) return this._deleteToLineEdge(1);
                if (shift && !e.ctrlKey && this.selection) return this.cut();
                return this._command(e.ctrlKey || e.altKey ? 'deleteWordForward' : 'delete');
            case 'Tab':
                if (e.ctrlKey || e.altKey || e.metaKey || escaped) return;
                if (this._tabInTable(shift)) return handled();
                if (!this.acceptsTab) return;
                handled();
                return this._command(shift ? 'shiftTab' : 'tab');
            case 'Escape':
                if (this.selection) {
                    handled();
                    this.setCaret(this.caret);
                } else {
                    this._escaped = true;
                }
                return;
            default:
                break;
        }
        if (chord === 'Ctrl+A') {
            handled();
            this.selectAll();
        } else if (chord === 'Ctrl+Shift+V') {
            handled();
            this.paste({ plain: true }); // (Paste as Plain Text: the clipboard's text, whatever else it holds)
        }
    }

    _onBeforeInput(e) {
        if (e.isComposing || e.inputType === 'insertCompositionText') return;
        const type = e.inputType;
        const commands = {
            insertLineBreak: 'softBreak', insertParagraph: 'enter', deleteContentBackward: 'backspace',
            deleteContentForward: 'delete', deleteWordBackward: 'deleteWordBack', deleteWordForward: 'deleteWordForward',
            deleteContent: 'delete', // (the Delete of the menu a right-click opens)
        };
        if (type === 'insertText' || type === 'insertReplacementText') {
            e.preventDefault();
            const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
            if (text && type === 'insertText') this._type(text);
            else if (text) this._command('insertText', text.replace(/\r\n?/g, '\n'));
        } else if (commands[type]) {
            e.preventDefault();
            this._command(commands[type]);
        } else if (type === 'historyUndo' || type === 'historyRedo') {
            e.preventDefault();
            this.dispatchEvent(new Event(type === 'historyUndo' ? 'undo' : 'redo'));
        } else if (type === 'insertFromPaste' || type === 'deleteByCut') {
            // (handled by the clipboard events)
        } else if (type === 'insertFromDrop') {
            e.preventDefault(); // (nothing is dropped into the text yet: `refuseDrops`)
        } else {
            e.preventDefault();
        }
    }

    // Text typed, by the browser or by a script; `replaced`, the characters of the view it takes the place of (a
    // script's: `_shownBefore`).
    _type(text, replaced = null) {
        if (this._vim?.text(text, replaced?.text)) return; // (in Vim's Normal mode, commands)
        if (replaced && !this._readOnly) this.select(replaced.start, replaced.end, { scroll: false });
        this._selectOverwritten(text);
        this._command('insertText', text.replace(/\r\n?/g, '\n'));
    }

    _onInput(e) {
        if (this._composing) return;
        if (!e.isTrusted) this._typedByScript();
        this._syncInput();
    }

    // A script that types for the user, as the Chrome extension Google Input Tools does: it takes the key, writes its
    // letter into the text area that has the focus, and says so with an `input` event of its own, with no `beforeinput`
    // before it. What it wrote is what the text area holds now against what the view gave it (`_held`): characters in
    // place of the selection, or at the caret, and perhaps of some before it (an accent put on the letter just typed, a
    // transliteration). That is typed as the browser's own typing is. A write that changed what is after the caret, or
    // the paragraphs before the caret's, is no typing, and is put back.
    _typedByScript() {
        const { text, start, end } = this._held, input = this.input, value = input.value;
        const after = text.slice(end);
        if (!this.caret || !value.endsWith(after)) return;
        // (nothing written; but a selection typed over with the same text leaves the caret after it)
        if (value === text && (start === end || input.selectionStart !== end || input.selectionEnd !== end)) return;
        const to = value.length - after.length;
        let from = 0;
        while (from < start && from < to && value[from] === text[from]) from++;
        if (from > 0 && /[\uD800-\uDBFF]/.test(text[from - 1])) from--; // (never half a character)
        const typed = value.slice(from, to), old = text.slice(from, start);
        const replaced = old ? this._shownBefore(old) : null;
        if (old && !replaced) return;
        if (typed) {
            this._type(typed, replaced);
        } else if (!this._readOnly && !this._vim?.takesText) {
            if (replaced) this.select(replaced.start, replaced.end, { scroll: false });
            if (this.selection) this._command('backspace');
        }
    }

    // `text` where it is shown right before the caret, or the selection, in its paragraph, as `{ text, start, end }`, the
    // selection's end where there is one; hidden syntax between it and the caret is left out of it. Null where the view
    // shows something else there.
    _shownBefore(text) {
        const selection = this.selection, { paragraph, index } = selection?.start ?? this.caret;
        let shown = '', at = 0;
        const places = [];
        for (const run of this.paragraphs[paragraph].runs) {
            for (let i = 0; !run.hidden && i < run.text.length && at + i < index; i++) {
                shown += run.text[i] === SOFT_BREAK ? '\n' : run.text[i];
                places.push(at + i);
            }
            at += run.text.length;
        }
        if (!shown.endsWith(text)) return null;
        return { text, start: pos(paragraph, places[places.length - text.length]),
            end: selection?.end ?? pos(paragraph, places[places.length - 1] + 1) };
    }

    _onCompositionStart() {
        if (this._readOnly) return;
        this._composing = true;
        const rect = this._caretRect(this.caret);
        if (rect) {
            const style = this.caret ? this._paragraphStyle(this.paragraphs[this.caret.paragraph].styleId) : null;
            this.composition.style.cssText = `display:block;left:${rect.left}px;top:${rect.top}px;` +
                (style ? style.fontCss : '');
            this.composition.textContent = '';
        }
        this.caretElement.style.display = 'none';
    }

    _onCompositionUpdate(e) {
        this.composition.textContent = e.data ?? '';
    }

    _onCompositionEnd(e) {
        this._composing = false;
        this.composition.style.display = 'none';
        this.composition.textContent = '';
        this.input.value = '';
        if (e.data) {
            this._selectOverwritten(e.data);
            this._command('insertText', e.data);
        } else {
            this._drawOverlay();
        }
        this._syncInput(); // (what the text area holds again: in screen reader mode, the text round the caret)
    }

    // What a copy of the selection puts on the clipboard, `{ text, html, markdown }` (null for none): the host's to say,
    // the 'copy' command's `result` (its text, or those three), else the selection's text. Null with no selection.
    _copied() {
        const column = this.selectedTableColumn;
        if (column) { // (a column selected: its cells' text, one to a line)
            const texts = column.cells.map((i) =>
                textBetween(this.paragraphs, pos(i, 0), pos(i, paragraphLength(this.paragraphs[i]))));
            return { text: texts.join('\n').replaceAll(SOFT_BREAK, ' '), html: null, markdown: null };
        }
        const selection = this.selection;
        if (!selection) return null;
        const event = new CustomEvent('editcommand', {
            cancelable: true,
            detail: { command: 'copy', text: null, start: selection.start, end: selection.end, hasSelection: true, result: null },
        });
        this.dispatchEvent(event);
        const result = event.defaultPrevented ? event.detail.result : null;
        if (typeof result === 'string') return { text: result, html: null, markdown: null };
        if (typeof result?.text === 'string') {
            return { text: result.text, html: result.html ?? null, markdown: result.markdown ?? null };
        }
        return { text: this.selectedText.replaceAll(SOFT_BREAK, '\n'), html: null, markdown: null };
    }

    // A copy onto the clipboard (the view's `clipboard`, or the browser's asynchronous one): its text, and its HTML and
    // its Markdown where it has them and the clipboard takes them (else its text alone); true once it is there. A
    // clipboard there is none of, or that refuses (a page not allowed to write it), raises 'clipboardunavailable'.
    async _writeClipboard(copied) {
        try {
            const clipboard = this.clipboard ?? navigator.clipboard;
            if (!clipboard?.writeText) throw new Error('No clipboard to write.');
            if ((copied.html || copied.markdown !== null) && clipboard.write && typeof ClipboardItem === 'function') {
                try {
                    await clipboard.write([clipboardItemOf(copied)]);
                    return true;
                } catch {
                    // (formats this clipboard will not take: the text alone, below)
                }
            }
            await clipboard.writeText(copied.text);
            return true;
        } catch {
            this.dispatchEvent(new Event('clipboardunavailable'));
            return false;
        }
    }

    _onCopy(e, cut) {
        e.preventDefault();
        if (cut && this._readOnly) return;
        const copied = this._copied();
        if (copied === null) return;
        e.clipboardData?.setData('text/plain', copied.text);
        if (copied.html) e.clipboardData?.setData('text/html', copied.html);
        if (copied.markdown !== null) e.clipboardData?.setData(MARKDOWN_TYPE, copied.markdown);
        if (this.clipboard) this._writeClipboard(copied);
        if (cut && this.selectedTableColumn) this._emptySelectedCells();
        else if (cut) this._command('cut', copied.text, { written: true });
    }

    _onPaste(e) {
        e.preventDefault();
        if (this._readOnly || !this.caret) return;
        // (a clipboard that holds no text -- a picture, a file -- gives '' for it: null says that there is none; and its
        // HTML, its Markdown and its pictures, for the host to make of them what it can)
        const html = e.clipboardData?.getData('text/html') || null;
        const markdown = e.clipboardData?.types.includes(MARKDOWN_TYPE) ? e.clipboardData.getData(MARKDOWN_TYPE) : null;
        this._command('paste', e.clipboardData?.getData('text/plain') || null,
            { html, markdown, plain: false, pictures: picturesIn(e.clipboardData) });
    }

    // ---- A finger: a long press selects a word, and its handles move its ends --------------------------------------

    // (the user's answer (a) of 2026-12-16 to "Selecting With a Finger": as the text boxes of phones and tablets do; a
    // finger drawn over the text moves the page, as ever, and a tap puts the caret, by the mouse events a browser sends)
    _onPointerDown(e) {
        this._pointer = e.pointerType;
        this._afterLongPress = false;
        if (e.pointerType !== 'touch' || !e.isPrimary || e.target.closest?.('.vtv-touch-handle')) return;
        this._touchPress?.cancel();
        const id = e.pointerId, x = e.clientX, y = e.clientY;
        const cancel = () => {
            clearTimeout(timer);
            window.removeEventListener('pointermove', move, true);
            window.removeEventListener('pointerup', cancel, true);
            window.removeEventListener('pointercancel', cancel, true);
            this._touchPress = null;
        };
        const press = () => {
            cancel();
            this._longPress(x, y);
        };
        const move = (event) => {
            if (event.pointerId === id && Math.hypot(event.clientX - x, event.clientY - y) > TOUCH_SLOP) cancel();
        };
        const timer = setTimeout(press, LONG_PRESS);
        window.addEventListener('pointermove', move, true);
        window.addEventListener('pointerup', cancel, true);
        window.addEventListener('pointercancel', cancel, true);
        this._touchPress = { cancel, press };
    }

    // A long press at (`clientX`, `clientY`): the word there selected, with its handles, and 'touchselect' raised (where
    // a host puts its bar of formats); where there is no word, the caret.
    _longPress(clientX, clientY) {
        const page = this._pageRect();
        const hit = this._hit(clientX - page.left, clientY - page.top);
        if (!hit || this._onScrollBar({ clientX, clientY })) return;
        this._afterLongPress = true;
        this.focus();
        const p = hit.position.paragraph;
        const [start, end] = wordAt(paragraphText(this.paragraphs[p]), hit.position.index);
        if (start === end) {
            this.caret = this.anchor = this._clamp(hit.position);
            this.affinity = hit.affinity;
            this._caretMoved(false);
            return;
        }
        this.affinity = 'forward';
        this.select(pos(p, start), pos(p, end), { scroll: false });
        this._touchSelection = true;
        this._drawOverlay();
        this._touchSelected();
    }

    // 'touchselect', with where a bar over the selection goes: above its first line (`clientY`), over its middle where
    // it is one; or, where there is no room above, under the handle of its end (`under`).
    _touchSelected() {
        const selection = this.selection;
        if (!selection) return;
        const first = this.getCaretRect(selection.start), last = this.getCaretRect(selection.end);
        if (!first || !last) return;
        const clientX = first.top === last.top ? (first.left + last.left) / 2 : first.left;
        const under = this._touchHandles[1].getBoundingClientRect().bottom || last.top + last.height;
        this.dispatchEvent(new CustomEvent('touchselect', { detail: { clientX, clientY: first.top, under } }));
    }

    // The handles of a finger's selection, at its ends, under their lines (none where there is none, or it is not a
    // finger's).
    _drawTouchHandles() {
        const selection = this._touchSelection ? this.selection : null;
        if (!selection) this._touchSelection = false;
        const color = this.caretElement.style.background || 'currentColor';
        for (const handle of this._touchHandles) {
            const at = selection ? this._caretRect(handle.dataset.end === 'start' ? selection.start : selection.end) : null;
            handle.style.display = at ? 'block' : '';
            if (!at) continue;
            handle.style.left = at.left + 'px';
            handle.style.top = at.top + at.height + 'px';
            handle.style.setProperty('--vtv-touch-handle', color);
        }
    }

    // A handle dragged by a finger: its end of the selection follows the line it points at (the finger is below it),
    // the other end staying; let go, 'touchselect' again. 'touchhandle' as it begins, for a host to put its bar away.
    _dragTouchHandle(e, end) {
        const selection = this.selection;
        if (!selection) return;
        e.preventDefault();
        e.stopPropagation();
        const fixed = end === 'start' ? selection.end : selection.start;
        const at = this.getCaretRect(end === 'start' ? selection.start : selection.end);
        const dx = e.clientX - at.left, dy = e.clientY - (at.top + at.height / 2), id = e.pointerId;
        try {
            e.currentTarget.setPointerCapture(id);
        } catch {
            // (a pointer the browser does not know: the moves are listened for on the window all the same)
        }
        this.dispatchEvent(new Event('touchhandle'));
        const move = (event) => {
            if (event.pointerId !== id) return;
            const page = this._pageRect();
            const hit = this._hit(event.clientX - dx - page.left, event.clientY - dy - page.top);
            if (!hit || samePosition(hit.position, fixed)) return; // (a word's ends never one place: something selected)
            this.affinity = hit.affinity;
            this.select(fixed, hit.position, { scroll: false });
            this._touchSelection = true;
            this._drawOverlay();
        };
        const up = (event) => {
            if (event.pointerId !== id) return;
            window.removeEventListener('pointermove', move, true);
            window.removeEventListener('pointerup', up, true);
            window.removeEventListener('pointercancel', up, true);
            this._touchSelected();
        };
        window.addEventListener('pointermove', move, true);
        window.addEventListener('pointerup', up, true);
        window.addEventListener('pointercancel', up, true);
    }

    // ---- Mouse ----------------------------------------------------------------------------------------------------

    // Whether a point (client coordinates) is on the scroller's scroll bars.
    _onScrollBar(e) {
        const rect = this.scroller.getBoundingClientRect();
        return e.clientX - rect.left >= this.scroller.clientWidth || e.clientY - rect.top >= this.scroller.clientHeight;
    }

    _onMouseDown(e) {
        // (a long press's mouse events, where a browser sends any: the finger's selection stays)
        if (this._afterLongPress && e.sourceCapabilities?.firesTouchEvents) {
            e.preventDefault();
            return;
        }
        this._touchSelection = false;
        this._escaped = false;
        // (a host's fold turned by its mark or its icon: no selection started, the caret where it is)
        const fold = e.button === 0 ? e.target.closest?.('.vtv-fold-mark, .vtv-fold-icon') : null;
        const folding = fold?.closest('.vtv-box')?._index;
        if (folding !== undefined && folding !== null) {
            e.preventDefault();
            this.setCollapsed(folding, !this.isCollapsed(folding));
            return;
        }
        if (e.button === 0 && this._beginColumnDrag(e)) return;
        if (e.button === 0) this._dropColumnSelection();
        if (e.button === 0 && this._pressTableSelector(e)) return;
        if (e.button === 2 && !this._onScrollBar(e)) {
            e.preventDefault(); // (the focus stays in the text area: the menu that follows is its, `_onContextMenu`)
            this.focus();
            return;
        }
        if (e.button !== 0) return;
        if (this._onScrollBar(e)) return;
        e.preventDefault();
        this.focus();
        const page = this._pageRect();
        const hit = this._hit(e.clientX - page.left, e.clientY - page.top);
        if (!hit) return;
        const note = (e.ctrlKey || e.metaKey) && e.target instanceof Element ? e.target.closest('.vtv-note')?._note : null;
        if (note) {
            const link = { target: '#fn:' + note.label, title: note.text ?? null };
            this.dispatchEvent(new CustomEvent('hyperlinkclick', { detail: { link, position: hit.position, event: e } }));
            return;
        }
        // (a click on a picture chooses it, and gives it its handles; a click elsewhere lets it go)
        const picture = !this._readOnly && e.detail === 1 && !e.shiftKey && e.target instanceof Element
            ? e.target.closest('.vtv-image') : null;
        this._chosen = picture ? { paragraph: hit.position.paragraph, after: picture._after } : null;
        // (text of the host's drawn before a run, an Obsidian link's " > ", is its link's too, though no character is)
        // (and a link of an embedded note's text, which is no character of the document either)
        const link = hit.link ?? (e.target instanceof Element
            ? e.target.closest('.vtv-before, .vtv-embed .vtv-link')?._run?.link : null) ?? null;
        if (link && (e.ctrlKey || e.metaKey)) {
            const detail = { link, position: hit.position, event: e };
            this.dispatchEvent(new CustomEvent('hyperlinkclick', { detail }));
            return;
        }
        const clicks = e.detail;
        const runClick = new CustomEvent('runclick', { cancelable: true, detail: { position: hit.position, event: e } });
        this.dispatchEvent(runClick);
        if (runClick.defaultPrevented) return;
        let anchorRange = null; // (a word or a paragraph selected by a double or triple click: the drag extends it)
        if (clicks === 2 || clicks >= 3) {
            const p = hit.position.paragraph;
            const text = paragraphText(this.paragraphs[p]);
            const [start, end] = clicks === 2 ? wordAt(text, hit.position.index) : [0, text.length];
            // (a triple click takes the paragraph's end too, where Shift+End would, as a word processor's takes its ¶:
            // Delete and Cut take the whole paragraph, and what is typed over it keeps it, `_wholeParagraphs`; the
            // caret is drawn after the end, `_caretDrawnAt` -- the user's answer (a), 2026-12-19, to "Delete After a
            // Triple Click". MaxPad's and MarkPad's take the text alone.)
            const past = clicks >= 3 ? this._pastParagraphEnd(p) : null;
            anchorRange = { start: pos(p, start), end: past ?? pos(p, end) };
            this.affinity = 'forward';
            this._pastEnd = past;
            this.select(anchorRange.start, anchorRange.end, { scroll: false });
            this._wholeParagraphs = past ? { anchor: this.anchor, caret: this.caret } : null;
        } else if (e.shiftKey && this.caret) {
            this.affinity = hit.affinity;
            this.select(this.anchor ?? this.caret, hit.position, { scroll: false });
        } else {
            this.caret = this.anchor = this._clamp(hit.position);
            this.affinity = hit.affinity;
            this._caretMoved(false);
        }
        let lastY = e.clientY, lastX = e.clientX;
        const extendTo = (clientX, clientY) => {
            const pageNow = this._pageRect();
            const point = this._hit(clientX - pageNow.left, clientY - pageNow.top);
            if (!point) return;
            this.affinity = point.affinity;
            if (anchorRange) {
                // (a word or a paragraph selected by the clicks stays selected whole, whichever way the drag goes)
                const before = comparePositions(point.position, anchorRange.start) < 0;
                const beyond = comparePositions(point.position, anchorRange.end) > 0;
                if (before) this.select(anchorRange.end, point.position, { scroll: false });
                else this.select(anchorRange.start, beyond ? point.position : anchorRange.end, { scroll: false });
            } else {
                this.select(this.anchor, point.position, { scroll: false });
            }
        };
        const move = (event) => {
            lastX = event.clientX;
            lastY = event.clientY;
            extendTo(lastX, lastY);
        };
        const timer = setInterval(() => {
            const rect = this.scroller.getBoundingClientRect();
            const step = lastY < rect.top ? lastY - rect.top : lastY > rect.bottom ? lastY - rect.bottom : 0;
            if (step) {
                this.scroller.scrollTop += step;
                this._layout();
                extendTo(lastX, Math.min(Math.max(lastY, rect.top + 2), rect.bottom - 2));
            }
        }, 50);
        const up = () => {
            clearInterval(timer);
            window.removeEventListener('mousemove', move);
            window.removeEventListener('mouseup', up);
            this.preferredX = this._caretRect(this.caret)?.left ?? null;
        };
        window.addEventListener('mousemove', move);
        window.addEventListener('mouseup', up);
    }

    // A right-click: the browser's menu is made the text area's -- its Cut, Copy and Paste the view's, through the
    // clipboard events -- by putting the text area under the pointer for a moment, holding the selection as `_syncInput`
    // keeps it (a selected character while something is selected, so that Cut and Copy are offered). A click outside the
    // selection first puts the caret there, as a click does; one inside it keeps it. The menu works on the text area
    // that has the focus wherever it is, so it goes back to the caret soon after (`_restoreInput`).
    _onContextMenu(e) {
        // (a finger's long press, which a browser makes a right click of: the view's selection of a word, not a menu)
        if (this._pointer === 'touch') {
            e.preventDefault();
            this._touchPress?.press();
            return;
        }
        if (this._onScrollBar(e)) return;
        const page = this._pageRect();
        const hit = this._hit(e.clientX - page.left, e.clientY - page.top);
        const selection = this.selection;
        const inside = selection && hit && comparePositions(selection.start, hit.position) <= 0 &&
            comparePositions(hit.position, selection.end) <= 0;
        if (hit && !inside) {
            this.caret = this.anchor = this._clamp(hit.position);
            this.affinity = hit.affinity;
            this._caretMoved(false);
        }
        this.focus();
        this._syncInput();
        const input = this.input.style;
        input.left = `${e.clientX - page.left - 8}px`;
        input.top = `${e.clientY - page.top - 8}px`;
        input.width = input.height = '16px';
        input.pointerEvents = 'auto';
        input.zIndex = '10';
        clearTimeout(this._menuTimer);
        this._menuTimer = setTimeout(() => this._restoreInput(), 100);
    }

    _restoreInput() {
        const input = this.input.style;
        input.width = input.height = input.pointerEvents = input.zIndex = '';
        this._drawOverlay();
    }

    // A Mac's Cmd+Backspace (`direction` -1) and Cmd+Delete (1): what is between the caret and the start or the end of its
    // line (a wrapped line's own) is selected and deleted, one command as a selection's Backspace or Delete is; at the
    // line's edge already, or with a selection, a Backspace or a Delete.
    _deleteToLineEdge(direction) {
        if (!this.caret) return;
        const command = direction < 0 ? 'backspace' : 'delete';
        if (this.selection) return this._command(command);
        const edge = this._clamp(this._lineEdge(this.caret, direction));
        if (!samePosition(edge, this.caret)) this.select(this.caret, edge, { scroll: false });
        this._command(command);
    }

    // ---- Caret moves --------------------------------------------------------------------------------------------

    _move(target, extend, direction, affinity = 'forward') {
        if (!this.caret) return;
        const selection = this.selection;
        let next;
        if (!extend && selection && direction !== 0) next = direction < 0 ? selection.start : selection.end;
        else next = this._skipHidden(this._clamp(target(this.caret)));
        this.affinity = affinity;
        this.caret = next;
        if (!extend) this.anchor = next;
        this._caretMoved(true);
    }

    _charMove(p, direction) {
        const text = paragraphText(this.paragraphs[p.paragraph]);
        if (direction < 0) {
            if (p.index > 0) return pos(p.paragraph, previousCharacterBoundary(text, p.index));
            return this._acrossParagraphs(p, -1);
        }
        if (p.index < text.length) return pos(p.paragraph, nextCharacterBoundary(text, p.index));
        return this._acrossParagraphs(p, 1);
    }

    _wordMove(p, direction) {
        const text = paragraphText(this.paragraphs[p.paragraph]);
        if (direction > 0) {
            if (p.index >= text.length) return this._acrossParagraphs(p, 1);
            return pos(p.paragraph, nextWordBoundary(text, p.index));
        }
        if (p.index <= 0) return this._acrossParagraphs(p, -1);
        return pos(p.paragraph, previousWordBoundary(text, p.index));
    }

    // From a paragraph's edge to the next one's start, or to the previous one's end: over what is folded away.
    _acrossParagraphs(p, direction) {
        const next = this._shownFrom(p.paragraph + direction, direction);
        if (next < 0 || next >= this.paragraphs.length) return p;
        return direction < 0 ? pos(next, paragraphLength(this.paragraphs[next])) : pos(next, 0);
    }

    _documentEnd() {
        const last = Math.max(0, this._shownFrom(this.paragraphs.length - 1, -1));
        return pos(last, paragraphLength(this.paragraphs[last]));
    }

    // Shift+End: to the end of the caret's line and, on a paragraph's last line, past the paragraph's end too, to the start
    // of the next paragraph -- the paragraph's end is a character of the selection, as a word processor's ¶ is, so that
    // Delete and Cut take the whole paragraph (MaxPad's `ExtendPastLineEnd`, its user's rule of 2026-09-23; MarkPad's the
    // same; this editor's user's "BUG: Deleting a Paragraph", 2026-12-19, where Delete after it left the paragraph's
    // lines, empty). Not past the end of the last paragraph that shows, a table cell's or into a cell; a line that ends on
    // a soft break ends before it, as End has it, and what is folded away after the paragraph is stepped over. The caret
    // is drawn after the end it took (`_caretDrawnAt`).
    _selectPastLineEnd() {
        if (!this.caret) return;
        const end = this._clamp(this._lineEdge(this.caret, 1));
        const length = paragraphLength(this.paragraphs[end.paragraph]);
        // (only hidden text after it, the syntax of a format not shown, is the end of the text too)
        const box = this._boxOf(end.paragraph);
        let after = end.index;
        while (after < length && box && this._isHiddenAt(box, after)) after++;
        const past = after < length ? null : this._pastParagraphEnd(end.paragraph);
        this._pastEnd = past;
        this._move(() => past ?? end, true, 0, 'backward');
    }

    // Where a selection that takes the end of paragraph `index` ends (Shift+End, a triple click): at the start of the
    // next paragraph that shows. Null where none does: in the last paragraph that shows, a table cell, one before a cell.
    _pastParagraphEnd(index) {
        const paragraph = this.paragraphs[index];
        if (!paragraph || paragraph.cell) return null;
        const next = this._shownFrom(index + 1, 1);
        return next < this.paragraphs.length && !this.paragraphs[next].cell ? pos(next, 0) : null;
    }

    // Home and End: the start or the end of the line the caret is on (a wrapped line's own, not the paragraph's).
    _lineEdge(p, direction) {
        this._ensureRendered(p.paragraph);
        const rect = this._caretRect(p);
        const box = this._boxOf(p.paragraph);
        if (!rect || !box) return pos(p.paragraph, direction < 0 ? 0 : paragraphLength(this.paragraphs[p.paragraph]));
        const y = rect.top + rect.height / 2;
        const hit = this._hit(direction < 0 ? -1e6 : 1e6, y, box);
        return hit ? hit.position : p;
    }

    _vertical(direction, extend) {
        if (!this.caret) return;
        const selection = this.selection;
        const from = !extend && selection ? (direction < 0 ? selection.start : selection.end) : this.caret;
        this._ensureRendered(from.paragraph);
        const rect = this._caretRect(from);
        const box = this._boxOf(from.paragraph);
        if (!rect || !box) return;
        const x = this.preferredX ?? rect.left;
        const page = this._pageRect();
        const boxRect = box.getBoundingClientRect();
        const lineTop = rect.top, lineBottom = rect.top + rect.height;
        let target = null;
        // another line of the same paragraph?
        const y = direction < 0 ? lineTop - 3 : lineBottom + 3;
        if (y > boxRect.top - page.top + 1 && y < boxRect.bottom - page.top - 1) {
            const hit = this._hit(x, y, box);
            if (hit && hit.position.paragraph === from.paragraph && !samePosition(hit.position, from)) {
                const hitRect = this._caretRect(hit.position);
                if (!hitRect || Math.abs(hitRect.top - rect.top) > 2) target = hit;
            }
        }
        if (!target) {
            let next = this._shownFrom(from.paragraph + direction, direction); // (over what is folded away)
            const cell = this.paragraphs[from.paragraph].cell;
            if (cell) {
                // (in a table: the cell above or below, in the same column; out of the table at its edge, over what is
                // folded away)
                const columns = cell.table.columns;
                const sameColumn = from.paragraph + direction * columns;
                const edge = direction < 0 ? this._tableStart(from.paragraph) - 1 : this._tableEnd(from.paragraph) + 1;
                next = this.paragraphs[sameColumn]?.cell?.table === cell.table ? sameColumn : this._shownFrom(edge, direction);
            } else if (this.paragraphs[next]?.cell) {
                // (into a table from below: its last row's first cell; from above: its first cell)
                const end = this._tableEnd(next);
                next = direction < 0 ? end - this.paragraphs[end].cell.column : this._tableStart(next);
            }
            if (next < 0) {
                // (the start of the first paragraph that shows, not of a folded one before it, where the caret would not
                // be seen: WebMark's front matter, which its style hides; the WPF control's SkipFolded, and the user's
                // "BUG: Caret off The Top Edge", 2026-12-18)
                const first = this._shownFrom(0, 1);
                target = { position: pos(first < this.paragraphs.length ? first : 0, 0), affinity: 'forward' };
            } else if (next >= this.paragraphs.length) {
                target = { position: this._documentEnd(), affinity: 'forward' };
            } else {
                this._ensureRendered(next);
                const nextCell = this.paragraphs[next].cell;
                if (nextCell && !cell) {
                    // (into a table: the cell of its row that is under the caret)
                    const rowStart = next - nextCell.column;
                    for (let k = 0; k < nextCell.table.columns; k++) {
                        const candidate = this._boxOf(rowStart + k)?.getBoundingClientRect();
                        if (candidate && x + page.left >= candidate.left && x + page.left <= candidate.right) next = rowStart + k;
                    }
                }
                const nextBox = this._boxOf(next);
                if (nextBox) {
                    const nextRect = nextBox.getBoundingClientRect();
                    const ny = direction < 0 ? nextRect.bottom - page.top - 2 : nextRect.top - page.top + 2;
                    target = this._hit(x, ny, nextBox);
                }
            }
        }
        if (!target) return;
        const keepX = this.preferredX ?? rect.left;
        this.affinity = target.affinity;
        this.caret = target.position;
        if (!extend) this.anchor = target.position;
        this._typingFormat = null;
        this._scrollToPosition(this.caret, 'nearest');
        this._drawOverlay();
        this.preferredX = keepX;
        this._selectionChanged();
    }

    _page(direction, extend) {
        if (!this.caret) return;
        const rect = this._caretRect(this.caret);
        const scroller = this.scroller;
        const before = scroller.scrollTop;
        scroller.scrollTop += direction * scroller.clientHeight * 0.9;
        this._layout();
        if (Math.abs(scroller.scrollTop - before) < 1) {
            this._move(() => (direction < 0 ? pos(0, 0) : this._documentEnd()), extend, 0);
            return;
        }
        const y = (rect ? rect.top + rect.height / 2 : before) + (scroller.scrollTop - before);
        const hit = this._hit(this.preferredX ?? rect?.left ?? 0, y);
        if (!hit) return;
        const keepX = this.preferredX;
        this.caret = hit.position;
        if (!extend) this.anchor = hit.position;
        this._drawOverlay();
        this.preferredX = keepX;
        this._selectionChanged();
    }

    // Tab in a table moves between cells; in its last cell it is an edit the host may take (a row added).
    _tabInTable(back) {
        if (!this.caret) return false;
        const cell = this.paragraphs[this.caret.paragraph].cell;
        if (!cell) return false;
        const next = this.caret.paragraph + (back ? -1 : 1);
        if (this.paragraphs[next]?.cell?.table === cell.table) {
            this.select(pos(next, 0), pos(next, paragraphLength(this.paragraphs[next])));
            return true;
        }
        if (!back) this._command('tab');
        return true;
    }

    // ---- Edit commands --------------------------------------------------------------------------------------------

    // Raises 'editcommand' (cancelable): a host that does the command itself calls preventDefault(); else the view does it.
    _command(command, text = null, extra = {}) {
        if (!this.caret) return;
        if (this._readOnly) return;
        if (command !== 'emptyCells') this._dropColumnSelection(); // (typing, a paste: from the column's first cell)
        // (what is typed or pasted over a paragraph a triple click selected, end and all, takes the place of its text,
        // and its end stays, as in Word: the selection loses the end first, and a host is told, `wholeParagraph`, to
        // keep what is in front of the text too -- the Markdown controller, an item's marker)
        if ((command === 'insertText' || command === 'paste') && this._wholeParagraphs && this.selection) {
            const { start, end } = this.selection, last = this._shownFrom(end.paragraph - 1, -1);
            if (last >= start.paragraph) {
                this.select(start, pos(last, paragraphLength(this.paragraphs[last])), { scroll: false });
                extra = { ...extra, wholeParagraph: true };
            }
        }
        const selection = this.selection ?? { start: this.caret, end: this.caret };
        const event = new CustomEvent('editcommand', {
            cancelable: true,
            detail: { command, text, start: selection.start, end: selection.end, hasSelection: !!this.selection, ...extra },
        });
        this.dispatchEvent(event);
        if (event.defaultPrevented) return;
        switch (command) {
            case 'insertText':
                return this._insert(text, 'typing');
            case 'emptyCells': // (a column's cells emptied, where no host does it)
                for (const i of [...extra.cells].reverse()) {
                    this._edit(pos(i, 0), pos(i, paragraphLength(this.paragraphs[i])), '', null, 'delete');
                }
                return undefined;
            case 'paste':
                if (text) this._insert(text.replace(/\r\n?/g, '\n'), 'paste');
                return;
            case 'enter':
                return this._enter();
            case 'softBreak':
                return this._insert(SOFT_BREAK, 'typing');
            case 'backspace':
            case 'deleteWordBack':
                return this._backspace(command === 'deleteWordBack');
            case 'delete':
            case 'deleteWordForward':
                return this._delete(command === 'deleteWordForward');
            case 'tab':
                if (!this.paragraphs[this.caret.paragraph].cell) this._insert('\t', 'typing');
                return;
            case 'shiftTab': {
                const { paragraph, index } = this.caret;
                if (!this.selection && index > 0 && paragraphText(this.paragraphs[paragraph])[index - 1] === '\t') {
                    this._edit(pos(paragraph, index - 1), this.caret, '', null, 'delete');
                }
                return;
            }
            case 'cut':
                return this.deleteSelection();
            default:
        }
    }

    _insert(text, kind) {
        const selection = this.selection ?? { start: this.caret, end: this.caret };
        const paragraph = this.paragraphs[selection.start.paragraph];
        let format = formatAt(paragraph, selection.start.index);
        if (this._typingFormat) format = this._typingFormat({ ...format, text: '' });
        const keep = this._typingFormat;
        this._edit(selection.start, selection.end, text, format, kind);
        this._typingFormat = keep;
    }

    _enter() {
        const selection = this.selection ?? { start: this.caret, end: this.caret };
        const paragraph = this.paragraphs[selection.start.paragraph];
        const atEnd = selection.end.index === paragraphLength(this.paragraphs[selection.end.paragraph]);
        const style = this._styleProvider?.getParagraphStyle?.(paragraph.styleId ?? null);
        const next = atEnd && style && style.nextStyleId !== undefined ? style.nextStyleId : undefined;
        this._edit(selection.start, selection.end, '\n', formatAt(paragraph, selection.start.index), 'enter', next);
    }

    _backspace(word) {
        const selection = this.selection;
        if (selection) return this._edit(selection.start, selection.end, '', null, 'delete');
        const { paragraph, index } = this.caret;
        const text = paragraphText(this.paragraphs[paragraph]);
        if (index === 0) {
            if (paragraph === 0) return;
            if (this.paragraphs[paragraph].cell || this.paragraphs[paragraph - 1].cell) return;
            const end = pos(paragraph - 1, paragraphLength(this.paragraphs[paragraph - 1]));
            return this._edit(end, this.caret, '', null, 'delete');
        }
        const start = word ? previousWordBoundary(text, index) : backspaceStart(text, index);
        this._edit(pos(paragraph, start), this.caret, '', null, 'delete');
    }

    _delete(word) {
        const selection = this.selection;
        if (selection) return this._edit(selection.start, selection.end, '', null, 'delete');
        const { paragraph, index } = this.caret;
        const text = paragraphText(this.paragraphs[paragraph]);
        if (index >= text.length) {
            if (paragraph + 1 >= this.paragraphs.length) return;
            if (this.paragraphs[paragraph].cell || this.paragraphs[paragraph + 1].cell) return;
            return this._edit(this.caret, pos(paragraph + 1, 0), '', null, 'delete');
        }
        const end = word ? nextWordBoundary(text, index) : deleteEnd(text, index);
        this._edit(this.caret, pos(paragraph, end), '', null, 'delete');
    }

    // The view's own edit: [start, end) replaced with `text` ("\n" between paragraphs), in `format`; one TextEdit.
    _edit(start, end, text, format, kind, nextStyleId) {
        const first = start.paragraph, last = end.paragraph;
        // (no edit reaches across a table's cells, nor makes a cell two)
        if (this.paragraphs[first].cell && (first !== last || text.includes('\n'))) return;
        const caretBefore = this.caret, anchorBefore = this.anchor;
        const before = this.paragraphs.slice(first, last + 1).map(cloneParagraph);
        const removedText = textBetween(this.paragraphs, start, end);
        const head = splitRuns(this.paragraphs[first].runs, start.index)[0];
        const tail = splitRuns(this.paragraphs[last].runs, end.index)[1];
        const lines = text.split('\n');
        const base = this.paragraphs[first];
        const run = (line) => ({ ...(format ?? formatAt(base, start.index)), text: line });
        const after = [];
        if (lines.length === 1) {
            after.push({ ...base, runs: normalizeRuns([...head, run(lines[0]), ...tail]), _stamp: undefined });
        } else {
            after.push({ ...base, runs: normalizeRuns([...head, run(lines[0])]), _stamp: undefined });
            for (let k = 1; k < lines.length - 1; k++) {
                after.push({ ...base, listMarker: null, runs: normalizeRuns([run(lines[k])]), _stamp: undefined });
            }
            const lastStyle = nextStyleId !== undefined ? nextStyleId : this.paragraphs[last].styleId;
            after.push({ ...this.paragraphs[last], styleId: lastStyle, listMarker: null,
                runs: normalizeRuns([run(lines[lines.length - 1]), ...tail]), _stamp: undefined });
        }
        for (const paragraph of after) delete paragraph._stamp;
        for (const paragraph of this.paragraphs.slice(first, last + 1)) this._elements.delete(paragraph);
        this.paragraphs.splice(first, last - first + 1, ...after);
        this.heights.splice(first, last - first + 1, ...after.map(() => 0));
        this.measured.splice(first, last - first + 1, ...after.map(() => false));
        for (let i = first; i < first + after.length; i++) this.heights[i] = this._estimateHeight(i);
        this._topsValid = Math.min(this._topsValid, first);
        const caretAfter = lines.length === 1
            ? pos(first, start.index + lines[0].length)
            : pos(first + lines.length - 1, lines[lines.length - 1].length);
        this.caret = this.anchor = caretAfter;
        this.affinity = 'forward';
        this.editRecorder?.recordEdit(new TextEdit({
            first, before, after: after.map(cloneParagraph), caretBefore, caretAfter,
            anchorBefore: anchorBefore && !samePosition(anchorBefore, caretBefore) ? anchorBefore : null, anchorAfter: null,
            kind, removedText, insertedText: text,
        }));
        this._changed();
        this._afterHostChange(true);
        this.preferredX = this._caretRect(this.caret)?.left ?? null;
        this._selectionChanged();
    }

    // Formatting the view does itself: each run from `start` to `end` made what `map` makes of it; one TextEdit.
    _mapRuns(start, end, map) {
        const [a, b] = [this._clamp(start), this._clamp(end)].sort(comparePositions);
        if (samePosition(a, b)) return;
        this._recordedChange(a.paragraph, b.paragraph, (paragraphs) => paragraphs.map((paragraph, k) => {
            const p = a.paragraph + k;
            const from = p === a.paragraph ? a.index : 0;
            const to = p === b.paragraph ? b.index : paragraphLength(paragraph);
            const [left, rest] = splitRuns(paragraph.runs, from);
            const [middle, right] = splitRuns(rest, to - from);
            return { ...paragraph, runs: normalizeRuns([...left, ...middle.map(map), ...right]) };
        }), 'format');
    }

    _recordedChange(first, last, change, kind) {
        const before = this.paragraphs.slice(first, last + 1).map(cloneParagraph);
        const after = change(this.paragraphs.slice(first, last + 1)).map((paragraph) => {
            const copy = { ...paragraph };
            delete copy._stamp;
            return copy;
        });
        for (const paragraph of this.paragraphs.slice(first, last + 1)) this._elements.delete(paragraph);
        this.paragraphs.splice(first, last - first + 1, ...after);
        for (let i = first; i <= last; i++) {
            this.measured[i] = false;
            this.heights[i] = this._estimateHeight(i);
        }
        this._topsValid = Math.min(this._topsValid, first);
        this.editRecorder?.recordEdit(new TextEdit({
            first, before, after: after.map(cloneParagraph), caretBefore: this.caret ?? pos(first, 0),
            caretAfter: this.caret ?? pos(first, 0), anchorBefore: this.anchor, anchorAfter: this.anchor, kind,
        }));
        this._changed();
        this._afterHostChange(false);
    }
}

/**
 * The listeners ([type, handler]) that keep a drop on `element` from doing what the browser would do with it -- open a
 * dropped file in place of the page, and the work in it lost -- as long as the view takes no drops itself: a drag over
 * it is shown as one that cannot be dropped. A page that takes drops on it sets `dataTransfer.dropEffect` in its own
 * `dragover` listener (on the element, added after the view, or on an element round it), and is then given the drop.
 */
export function refuseDrops() {
    return [
        ['dragover', (event) => {
            event.preventDefault();
            if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
        }],
        ['drop', (event) => event.preventDefault()],
    ];
}

function el(tag, className) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    return element;
}

function sameRuns(a, b) {
    if (a.length !== b.length) return false;
    for (let k = 0; k < a.length; k++) {
        const x = a[k], y = b[k];
        if (x.text !== y.text || !!x.bold !== !!y.bold || !!x.italic !== !!y.italic || !!x.hidden !== !!y.hidden ||
            !!x.hang !== !!y.hang ||
            (x.styleId ?? null) !== (y.styleId ?? null) || (x.link?.target ?? null) !== (y.link?.target ?? null) ||
            (x.image?.src ?? null) !== (y.image?.src ?? null) || (x.image?.width ?? null) !== (y.image?.width ?? null) ||
            (x.image?.height ?? null) !== (y.image?.height ?? null)) return false;
    }
    return true;
}

function sameLinkOf(a, b) {
    return !!a.link && !!b.link && a.link.target === b.link.target && (a.link.title ?? null) === (b.link.title ?? null);
}

// Whether two rectangles of text are on the same line: they overlap by half the shorter one at least. (Not by any
// overlap: where a line's height is less than its font's own -- a heading's 1.25 in a font whose letters stand 1.33
// high -- the letters of one line overlap those of the next by a few pixels; the user's "Heading Up/Down", 2026-12-17.
// Half or more, not more than half: a picture not loaded yet is 0 pixels high, and is on the line it lies in, and on its
// own one, else the hit test found no character on the line nearest the point, and failed.)
function onSameLine(a, b) {
    return Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) >= 0.5 * Math.min(a.bottom - a.top, b.bottom - b.top);
}

// Rectangles on one line made one (a selection drawn over several runs is one band, not overlapping ones).
function mergeLines(rects) {
    const lines = [];
    for (const rect of rects) {
        const line = lines.find((l) => onSameLine(l, rect));
        if (line) {
            line.left = Math.min(line.left, rect.left);
            line.right = Math.max(line.right, rect.right);
            line.top = Math.min(line.top, rect.top);
            line.bottom = Math.max(line.bottom, rect.bottom);
        } else {
            lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
        }
    }
    return lines;
}
