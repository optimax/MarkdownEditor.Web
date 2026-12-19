// The controller between the Markdown source, its projection and the view (the web counterpart of MaxPad.Editing's
// MarkdownViewController; MarkdownTools/Documents/maxpad-editing.md):
//
//   key or clipboard --> VirtualTextView --> 'editcommand' --> controller --> a new source (commands.js)
//   view <-- replaceParagraphs <-- the paragraphs that changed <-- the source read and projected again
//
// - The source is the authority. The view's text is a projection of it; the view's own editing never runs, because the
//   controller handles every command (including the ones it decides do nothing).
// - One primitive: every command ends in `apply`: the source is replaced, read again, the view given just the paragraphs
//   that changed, the caret put where the command leaves it, and the change recorded in the history.
// - The caret is a place in the source. The view maps a position to the source through the projection.
// - A line break asked for at the end of a paragraph waits for what is typed next: the view shows it, the source has it
//   not (`_waitBreak`, MaxPad's PendingBreak.cs).
// - The syntax of the paragraph the caret is in is shown, and hidden again when the caret leaves it (`restyleParagraph`:
//   the same text, so nothing is edited or recorded); the caret on either fence of a block of code shows both.

import { MarkdownState } from './state.js';
import { viewRunsOf, gapsOf, parseStyleId } from './projection.js';
import { EditHistory, difference } from './history.js';
import * as commands from './commands.js';
import { toggleInline, isInline, delimitersOf, takeOffInline } from './formatting.js';
import { endsAWord, isWordCharacter } from './autoCorrect.js';

// The formats Clear Formatting takes off: how text looks, not what it is (code and links stay; MaxPad's ClearedFormats).
const CLEARED_FORMATS = ['strong', 'em', 'underline', 'highlight', 'strike', 'sub', 'sup'];

// Where the formats that wait go round what is typed (`_withPending`), the outermost first: a code span is innermost,
// since nothing is a format inside it (MaxPad's `PendingOrder`).
// The most paragraphs of a note an embed shows (MaxPad's `MostEmbeddedParagraphs`): the rest are counted.
const EMBED_LIMIT = 50;

const PENDING_ORDER = ['strike', 'highlight', 'underline', 'strong', 'em', 'sup', 'sub', 'code'];
import * as blocks from './blocks.js';
import * as textCommands from './textCommands.js';
import * as tables from './tables.js';
import { shownLine, headingSlug, wikiLink, wikiShownText, headingIndex, blockParagraphs } from './wikiLinks.js';
import { markdownFromClipboard, markersOf } from './html.js';
import { readableText, readableHtml } from './readable.js';
import { SOFT_BREAK } from '../view/model.js';

// The Markdown an editor of the page copied last, and its text as it reads: a paste of that text is that Markdown where
// the clipboard does not give back the Markdown's own format (the page's Paste of a Ctrl+C, which the browser keeps
// apart; a browser that keeps no format of a page's own).
let lastCopy = null;
const sameText = (a, b) => a.replace(/\r\n?/g, '\n') === b.replace(/\r\n?/g, '\n');

/** The line ending a text uses ("\r\n", "\r" or "\n"; "\n" when it has none). */
export function lineEndingOf(text) {
    const match = /\r\n|\r|\n/.exec(text);
    return match ? match[0] : '\n';
}

export class MarkdownController extends EventTarget {
    constructor(view, options = {}) {
        super();
        this.view = view;
        this.options = { revealSyntax: true, ...options };
        this.history = new EditHistory();
        this.version = 0;
        this.selection = { anchor: 0, caret: 0 };
        this._placed = null; // (the view's selection as the controller last put it)
        this._embeds = new Map(); // (each embedded note's part, by its address and the note's text: `_embedOf`)
        this._revealed = []; // ({ paragraph object, index }: the view paragraphs whose syntax is shown)
        this._break = null; // (the line breaks that wait at the end of a paragraph: `_waitBreak`)
        // (where Tab put a blank line before an empty item under the text of the item above, and the version it did it
        // in: typing into the item, or Shift+Tab on it, before anything else changes takes the blank line out again --
        // MaxPad's `_emptyItemNestedAt`; `commands.typeIntoNestedEmptyItem`)
        this._nested = null;
        this._fenceTypedAt = -1; // (the version in which typing made the opening fence the caret is on: `_noteTypedFence`)
        this._pending = null; // (formats waiting for the text typed next on a line of no text: `_togglePending`)
        // (Auto-correct: what a word typed becomes, or null -- the editor's, from its list; null, none: `_autoCorrection`)
        this.autoCorrect = null;
        this.suspended = false; // (while the view shows something else: the raw Markdown view)
        // (the languages its blocks of code are highlighted in: highlighting.js's `CodeLanguages`, or the built-in ones)
        this.languages = options.languages ?? null;
        // (Copy puts the Markdown on the clipboard as its text, as it did before a copy read right: `_copied`)
        this.copyMarkdown = this.options.copyMarkdown === true;
        // (a copy's plain text, which other programs paste, the text as it reads; else its Markdown: `_copied`)
        this.copyTextAsItReads = this.options.copyTextAsItReads === true;
        const listen = (type, handler) => view.addEventListener(type, (event) => {
            if (!this.suspended) handler(event);
        });
        listen('editcommand', (event) => this._onEditCommand(event));
        listen('selectionchange', () => this._onViewSelection());
        listen('runclick', (event) => this._onRunClick(event));
        // (the line between two columns of a table dragged: the delimiter row written again, as MaxPad's)
        listen('tablecolumnsresize', (event) => this.resizeColumns(event.detail.position, event.detail.widths));
        // (a picture's handle dragged: its width written, as MaxPad's)
        listen('pictureresize', (event) => {
            event.preventDefault();
            this.resizePicture(event.detail.position, event.detail.width);
        });
        // (the browser's Edit menu: not in a read-only document, which it would change)
        listen('undo', () => view.readOnly || this.undo());
        listen('redo', () => view.readOnly || this.redo());
        // (on a page, an editor without the focus shows no syntax: it reads as the formatted text it is)
        for (const type of ['focus', 'blur']) listen(type, () => view.batch(() => this._reveal()));
        this.load(options.markdown ?? '');
    }

    /**
     * The view is another's for a while (the raw Markdown view): the controller does nothing with it -- its edit commands
     * are the view's own -- until `resume`.
     */
    suspend() {
        this.history.seal();
        this._break = null; // (the view is given another's text)
        this.suspended = true;
        this._revealed = [];
        this._placed = null;
    }

    /**
     * The view is the controller's again: it shows `source` (the document as it was, or the text the view made of it,
     * which is then one step of the history, undone back to the document before `suspend`), the caret and the selection
     * at `caret` and `anchor` in it.
     */
    resume(source, caret, anchor = caret) {
        this.suspended = false;
        this._break = null;
        const changed = source !== this.state.source;
        if (changed) {
            const change = difference(this.state.source, source, Math.min(caret, anchor));
            this.history.record({
                ...change, kind: 'raw', before: { ...this.selection }, after: { caret, anchor },
            });
            this.history.seal();
            const old = this.state.source;
            this.state = new MarkdownState(source, { caret, languages: this.languages });
            this._sourceEdited(change.start, old.slice(change.start, change.start + change.removed.length),
                change.inserted);
        }
        const clamp = (offset) => Math.max(0, Math.min(this.state.source.length, offset));
        this.selection = { anchor: clamp(anchor), caret: clamp(caret) };
        this._revealed = [];
        this.view.setParagraphs(this.state.paragraphs.map((p) => this._viewParagraph(p)));
        this._showSelection(true);
        if (changed) this._changed();
    }

    // ---- The document ------------------------------------------------------------------------------------------------

    /**
     * The languages the document's blocks of code are highlighted in (highlighting.js's `CodeLanguages`; null, the
     * built-in ones): the document projected again in them, its selection and its history as they were. In the raw view,
     * shown when it is left.
     */
    setLanguages(languages) {
        this.languages = languages ?? null;
        this._embeds.clear();
        this.state = new MarkdownState(this.state.source, { caret: this.selection.caret, languages: this.languages });
        if (this.suspended) return; // (`resume` shows the document as it is then)
        this._break = null;
        this._revealed = [];
        this.view.setParagraphs(this.state.paragraphs.map((p) => this._viewParagraph(p)));
        this._showSelection(false);
    }

    /** Loads a new document (no history); the caret at its start. */
    load(markdown) {
        this.lineEnding = lineEndingOf(markdown);
        const source = markdown.replace(/\r\n?/g, '\n');
        this.state = new MarkdownState(source, { caret: 0, languages: this.languages });
        this.history.clear();
        this._revealed = [];
        this._break = null;
        this._tocKey = null;
        this.view.setParagraphs(this.state.paragraphs.map((p) => this._viewParagraph(p)));
        this._tocKey = this._headingsKey();
        this.selection = { anchor: 0, caret: 0 };
        this._showSelection(false);
        this._changed();
    }

    /** The document's Markdown, in its own line endings. */
    getMarkdown() {
        const source = this.state.source;
        return this.lineEnding === '\n' ? source : source.replace(/\n/g, this.lineEnding);
    }

    /** An edit of the host's own: [start, end) of the source (line endings "\n") replaced, one undo step. */
    replace(start, end, text, caret = start + text.length) {
        const source = this.state.source.slice(0, start) + text.replace(/\r\n?/g, '\n') + this.state.source.slice(end);
        this.history.seal();
        this.apply({ source, caret, anchor: caret }, 'host');
        this.history.seal();
    }

    /**
     * Several edits made one step of the history: `edits` makes them (the view's `typeOver`, `replace`, the commands a
     * page calls), and one undo takes them all back, one redo makes them all again: a host's Replace All, or a command
     * of its own that changes several places. The step's caret before is the caret before the first of them, its caret
     * after where the last left it. Edits that leave the source as it was are no step.
     */
    inOneStep(edits) {
        this._syncFromView();
        this.history.seal();
        const steps = this.history.undoSteps, count = steps.length, last = steps[count - 1];
        const source = this.state.source, before = { ...this.selection };
        try {
            edits();
        } finally {
            // (the steps there were are all still there, and more were made: no document loaded meanwhile, no undo)
            if (this.history.undoSteps === steps && steps.length > count && steps[count - 1] === last) {
                const made = steps.splice(count);
                const change = difference(source, this.state.source, Math.min(...made.map((step) => step.start)));
                if (change.removed || change.inserted) {
                    steps.push({ ...change, kind: 'group', before, after: { ...this.selection }, sealed: true });
                }
            }
        }
    }

    /** Selects [anchor, caret) of the source (offsets in the source with "\n" line endings), the caret at `caret`. */
    select(anchor, caret = anchor) {
        const length = this.state.source.length;
        const clamp = (offset) => Math.max(0, Math.min(length, offset));
        this.history.seal();
        this._select(clamp(anchor), clamp(caret));
    }

    get canUndo() {
        return this.history.canUndo || !!this._break; // (a break that waits is taken back by Undo)
    }

    get canRedo() {
        return this.history.canRedo;
    }

    undo() {
        // (a break that waits is the last thing done: Undo takes it back)
        if (this._dropBreak()) {
            this._showSelection(true);
            return;
        }
        const step = this.history.undo();
        if (!step) return;
        const source = this.state.source;
        if (source.slice(step.start, step.start + step.inserted.length) !== step.inserted) {
            throw new Error('The source is not what the step to undo was made on.');
        }
        const before = source.slice(0, step.start) + step.removed + source.slice(step.start + step.inserted.length);
        this._setSource(before, step.before.caret, step.before.anchor,
            { start: step.start, removed: step.inserted.length, inserted: step.removed.length });
        if (step.fold) this._keepFolded(step.fold[0]);
    }

    redo() {
        const step = this.history.redo();
        if (!step) return;
        const source = this.state.source;
        if (source.slice(step.start, step.start + step.removed.length) !== step.removed) {
            throw new Error('The source is not what the step to redo was made on.');
        }
        const after = source.slice(0, step.start) + step.inserted + source.slice(step.start + step.removed.length);
        this._setSource(after, step.after.caret, step.after.anchor,
            { start: step.start, removed: step.removed.length, inserted: step.inserted.length });
        if (step.fold) this._keepFolded(step.fold[1]);
    }

    // A list item that an edit left in place, folded in the view, kept folded (`fold` of a command's result, kept with
    // its step for Undo and Redo: `commands.enter` on a folded item, MaxPad's `NewItemAfterFolded`). The view keeps a
    // fold across a replacement only where the item's text is as it was, and Enter in its line takes some of it away.
    _keepFolded(offset) {
        const index = this.state.paragraphIndexAt(offset);
        if (this.state.paragraphs[index]?.foldsNext > 0 && !this.view.isCollapsed(index)) {
            this.view.setCollapsed(index, true);
        }
    }

    // Where what is folded under the caret's list item ends in the source, when the item is folded in the view; null
    // otherwise (for `commands.enter`).
    _foldedEnd(selection) {
        if (selection.anchor !== selection.caret) return null;
        const index = this.state.paragraphIndexAt(selection.caret);
        const p = this.state.paragraphs[index];
        if (!p?.itemLine || !(p.foldsNext > 0) || !this.view.isCollapsed(index)) return null;
        return this.state.paragraphs[index + p.foldsNext]?.end ?? null;
    }

    // ---- Commands a page calls -------------------------------------------------------------------------------------

    /** Toggles an inline format: 'strong', 'em', 'highlight', 'underline', 'strike', 'code', 'sub', 'sup'. */
    toggleInline(format) {
        this._syncFromView();
        if (this._missingCell()) return; // (a cell its row does not have: no text to format, nor a place to put a pair)
        const result = toggleInline(this.state, this.selection, format);
        if (!result && this._togglePending(format)) {
            this.dispatchEvent(new Event('selectionchange'));
            return;
        }
        this._run(() => result, 'format');
    }

    /**
     * Clear Formatting (MaxPad's `ClearInline`, Ctrl+Space; its user's of 2026-09-27): every format of how text looks
     * taken off the text of the selection where it has one -- bold, italic, underline, highlight, strikethrough,
     * subscript, superscript -- one step of Undo, the selection on the same text. Code spans and links stay: they are
     * what the text is. False with no selection, or nothing to take off.
     */
    clearInline() {
        this._syncFromView();
        if (this.selection.anchor === this.selection.caret) return false;
        let state = this.state, selection = this.selection, last = null;
        for (const format of CLEARED_FORMATS) {
            const result = takeOffInline(state, selection, format);
            if (!result) continue;
            last = result;
            state = new MarkdownState(result.source);
            selection = { anchor: result.anchor, caret: result.caret };
        }
        if (!last) return false;
        this._run(() => last, 'format');
        return true;
    }

    /** Whether the selection (or the caret) is in an inline format, or the format waits at the caret. */
    isInline(format) {
        this._syncFromView();
        return isInline(this.state, this.selection, format) || !!this._pendingNow()?.formats.has(format);
    }

    // ---- Formats that wait for the text typed next (MaxPad's Pending.cs, its user's "A Format Pending for the Text Typed
    // Next", 2026-11-12) ---------------------------------------------------------------------------------------------

    // A format asked for with a caret on a line of no text (an empty paragraph, heading, item or cell), where a pair of
    // delimiters alone would be a rule (`****`) or a fence (`~~~~`), and the toggle found nothing to do: it waits for the
    // text typed next, or, waiting already, is taken back. Several can wait; strikethrough and subscript, both tildes,
    // take each other's place. False anywhere else, and nothing waits.
    _togglePending(format) {
        const { anchor, caret } = this.selection;
        if (anchor !== caret || !this._lineHasNoText(caret)) return false;
        let pending = this._pendingNow();
        if (!pending) pending = this._pending = { formats: new Set(), at: caret, version: this.version };
        if (pending.formats.has(format)) {
            pending.formats.delete(format);
        } else {
            if (format === 'strike') pending.formats.delete('sub');
            if (format === 'sub') pending.formats.delete('strike');
            pending.formats.add(format);
        }
        return true;
    }

    // Whether the caret's line has no text of its own: nothing but what a quote, a list item and its box or a heading
    // puts in front of it (MaxPad's `LineHasNoText`).
    _lineHasNoText(at) {
        const state = this.state, p = state.paragraphAt(at);
        if (!p || !['blank', 'paragraph', 'heading', 'cell'].includes(p.kind)) return false;
        if (p.kind === 'cell') return !/\S/.test(state.source.slice(p.start, p.end));
        const line = state.lineAt(at);
        const from = Math.max(state.lineStart(line), state.marksEnd(line), p.kind === 'blank' ? 0 : p.contentStart);
        return !/\S/.test(state.source.slice(from, state.lineEnd(line)));
    }

    // The formats that wait, while the caret is where they wait and nothing has changed since; null otherwise. Moving the
    // caret, or any edit but typing there, drops them.
    _pendingNow() {
        const pending = this._pending, { anchor, caret } = this.selection;
        if (!pending || pending.version !== this.version || anchor !== pending.at || caret !== pending.at) return null;
        return pending.formats.size ? pending : null;
    }

    // What is typed where formats wait (`{ text, caretBack, keep }`): the text with their delimiters round it, outside the
    // white space at its ends, the caret `caretBack` before its end, before the closing ones, so that what is typed after
    // it is in the formats too. White space alone goes in as it is, and the formats wait after it (`keep`); so does text of
    // nothing but the delimiters' own characters, which with them would be a rule or a fence, and then nothing waits.
    _withPending(text) {
        const pending = this._pendingNow();
        this._pending = null;
        if (!pending || /[\r\n]/.test(text)) return { text, caretBack: 0, keep: null };
        const core = text.trim();
        if (!core) return { text, caretBack: 0, keep: pending.formats };
        let open = '', close = '';
        for (const format of PENDING_ORDER) {
            if (!pending.formats.has(format)) continue;
            const [opening, closing] = delimitersOf(format, core);
            open += opening;
            close = closing + close;
        }
        if ([...core].every((ch) => open.includes(ch))) return { text, caretBack: 0, keep: null };
        const lead = text.length - text.trimStart().length, trail = text.length - text.trimEnd().length;
        const wrapped = text.slice(0, lead) + open + core + close + text.slice(text.length - trail);
        return { text: wrapped, caretBack: close.length + trail, keep: null };
    }

    /** Makes the paragraphs of the selection a type ('paragraph', 'h1'...'h6', 'quote', 'bullet', 'number', 'task', 'code'). */
    setBlockType(type) {
        this._syncFromView();
        this._run(() => blocks.setBlockType(this.state, this.selection, type), 'block');
    }

    /** Makes the paragraphs of the selection headings of `level` (1 to 6), or paragraphs (0); not a toggle. */
    setHeadingLevel(level) {
        this._run(() => blocks.setHeadingLevel(this.state, this.selection, level), 'block');
    }

    /**
     * Gives the picture at `position` of the view (the character its syntax starts with: a Markdown picture's "!", an img
     * element's "<") a width, in pixels: written as an img element of that width, one step of the history (MaxPad's
     * `ResizePictureAt`, a handle of it dragged).
     */
    resizePicture(position, width) {
        this._syncFromView();
        this._run(() => blocks.resizePicture(this.state, this.state.projection.toSource(position), width), 'block');
    }

    /**
     * A table's columns made to share its width as `widths` do (MaxPad's ResizeColumns): its delimiter row written again
     * (`blocks.resizeColumns`), one step of Undo, the text staying where it is on the screen, however far the caret is
     * (MaxPad's user, 2026-09-30: "Resizing a table column jumps the scroll position"). `position` is a view position of
     * one of its cells.
     */
    resizeColumns(position, widths) {
        if (this.view.readOnly) return;
        this._syncFromView();
        const top = this.view.scroller.scrollTop;
        this._run(() => blocks.resizeColumns(this.state, position.paragraph, widths, this.selection), 'block');
        this.view.scroller.scrollTop = top;
    }

    /** What the caret is in made an ordinary paragraph, whatever its type (MaxPad's Ctrl+0). */
    makeParagraph() {
        this._syncFromView();
        this._run(() => blocks.makeParagraph(this.state, this.selection), 'block');
    }

    /**
     * A command of the Text menu (textCommands.js: 'joinParagraphs', 'wrapAtColumn', 'convertSoftLineBreaks',
     * 'deleteEmptyParagraphs', 'insertEmptyParagraphs'), with its arguments, one step. False where nothing changed.
     */
    textCommand(name, ...args) {
        if (this.view.readOnly || typeof textCommands[name] !== 'function') return false;
        this._syncFromView();
        const result = textCommands[name](this.state, this.selection, ...args);
        if (!result) return false;
        this._run(() => result, 'block');
        return true;
    }

    /** A command of the Table menu (tables.js) on the caret's table, by its name; false where it did nothing. */
    tableCommand(name, ...args) {
        if (this.view.readOnly || !['insertRow', 'deleteRows', 'insertColumn', 'deleteColumn', 'alignColumn',
            'deleteTable', 'convertTextToTable', 'convertTableToText'].includes(name)) return false;
        this._syncFromView();
        const result = tables[name](this.state, this.selection, ...args);
        if (!result) return false;
        this._run(() => result, 'block');
        return true;
    }

    /** Whether Convert Text to Table, and Convert Table to Text, can be done where the selection is. */
    tableConversions() {
        this._syncFromView();
        return {
            textToTable: tables.canConvertTextToTable(this.state, this.selection),
            tableToText: tables.canConvertTableToText(this.state, this.selection),
        };
    }

    /** What the Table menu asks of the caret's table (tables.js's `tableInfo`, and what can be deleted), or null. */
    tableInfo() {
        this._syncFromView();
        const info = tables.tableInfo(this.state, this.selection);
        return info && {
            ...info, canDeleteRows: tables.canDeleteRows(this.state, this.selection),
            canDeleteColumn: tables.canDeleteColumn(this.state, this.selection),
        };
    }

    /**
     * The outline's commands on the section of the heading at paragraph `index` (MaxPad's): 'promote', 'demote', 'up',
     * 'down', 'before' (to before the heading at paragraph `before`, or the end) and 'delete' (blocks.js's `stepSection`,
     * `moveSection`, `moveSectionBefore`, `deleteSection`), one step each. False where it could not be done.
     */
    sectionCommand(name, index, before = null) {
        if (this.view.readOnly) return false;
        this._syncFromView();
        const command = {
            promote: () => blocks.stepSection(this.state, this.selection, index, -1),
            demote: () => blocks.stepSection(this.state, this.selection, index, 1),
            up: () => blocks.moveSection(this.state, this.selection, index, -1),
            down: () => blocks.moveSection(this.state, this.selection, index, 1),
            before: () => blocks.moveSectionBefore(this.state, this.selection, index, before),
            delete: () => blocks.deleteSection(this.state, this.selection, index),
        }[name];
        const result = command?.();
        if (!result) return false;
        this._run(() => result, 'block');
        return true;
    }

    /** One heading level deeper (`by` 1: a paragraph becomes Heading 1) or shallower (-1), for each paragraph. */
    stepHeadingLevel(by) {
        this._run(() => blocks.stepHeadingLevel(this.state, this.selection, by), 'block');
    }

    /** The type of the paragraph at the caret. */
    get blockType() {
        this._syncFromView();
        return blocks.blockTypeAt(this.state, this.selection.caret);
    }

    /** Insert > Footnote: a reference at the caret, its note at the end of the document, the caret there. */
    insertFootnote() {
        this._syncFromView();
        this._run(() => blocks.insertFootnote(this.state, this.selection), 'block');
    }

    /** Where the text of the footnote of `label` (as the parser keeps it: normalized) starts in the source, or null. */
    noteOffset(label) {
        const note = this.state.doc.footnotes?.get(label);
        if (!note) return null;
        const mark = this.state.marks(note.firstLine).find((each) => each.kind === 'footnote' && each.block === note);
        return mark ? mark.end : this.state.lineStart(note.firstLine);
    }

    /** The kind of the callout the caret's paragraph is directly a part of ('note', 'tip'...), or null. */
    get calloutKind() {
        this._syncFromView();
        return blocks.calloutKindAt(this.state, this.selection.caret);
    }

    /**
     * Makes the paragraphs of the selection a callout of `kind`, or the callout they are in one of that kind; its marker
     * written as GitHub writes one ("[!TIP]") with `github`, else as Obsidian does ("[!tip]").
     */
    makeCallout(kind, github = false) {
        this._syncFromView();
        this._run(() => blocks.makeCallout(this.state, this.selection, kind, github), 'block');
    }

    insertRule() {
        this._run(() => blocks.insertRule(this.state, this.selection), 'block');
    }

    /** Insert > Table of Contents: `[TOC]` after the block at the caret (`blocks.insertToc`). */
    insertToc() {
        this._run(() => blocks.insertToc(this.state, this.selection), 'block');
    }

    insertTable(columns = 3, rows = 2) {
        this._run(() => blocks.insertTable(this.state, this.selection, columns, rows), 'block');
    }

    insertCodeBlock(language = '') {
        this._run(() => blocks.insertCodeBlock(this.state, this.selection, language), 'block');
    }

    /**
     * The selection made a link to `address`, or the address of the link the caret is in changed (an empty one takes
     * that link away, leaving its text): blocks.insertLink.
     */
    insertLink(address, title = '') {
        if (address === null || address === undefined) return;
        this._run(() => blocks.insertLink(this.state, this.selection, String(address), title), 'block');
    }

    insertImage(address, description = '') {
        if (address) this._run(() => blocks.insertImage(this.state, this.selection, address, description), 'block');
    }

    /** Pictures (`[{ address, text }]`) put in at the caret, in place of the selection: one step, as a paste is. */
    insertImages(pictures) {
        if (pictures.length) this._run(() => blocks.insertImages(this.state, this.selection, pictures), 'paste');
    }

    /**
     * The link the caret (or the whole of the selection) is inside of, the one `insertLink` changes: { destination,
     * title, start, end } (source offsets), or null.
     */
    linkAtCaret() {
        this._syncFromView();
        const { anchor, caret } = this.selection;
        const found = blocks.linkAt(this.state, Math.min(anchor, caret), Math.max(anchor, caret));
        if (!found) return null;
        // (an Obsidian link's: itself, written without its text -- MaxPad's LinkAddressAtCaret)
        const destination = found.type === 'wikilink' ? `[[${found.destination}]]` : found.destination;
        return { destination, title: found.title ?? null, start: found.start, end: found.end };
    }

    // ---- The one primitive ---------------------------------------------------------------------------------------------

    // A command of the page's: worked out on the caret as it is now (`command` is a function of the state), one step.
    _run(command, kind) {
        this._syncFromView();
        const result = command();
        if (!result) return;
        this.history.seal();
        this.apply(result, kind);
        this.history.seal();
    }

    /** A command's result made the document: `{ source, caret, anchor }`, recorded as one step of `kind`. */
    apply(result, kind = 'edit') {
        if (!result) return;
        const before = this.state.source;
        const caret = result.caret ?? this.selection.caret;
        const anchor = result.anchor ?? (result.caret === null || result.caret === undefined ? this.selection.anchor : caret);
        if (result.source === before) {
            this._select(anchor, caret);
            return;
        }
        const hint = Math.min(this.selection.anchor, this.selection.caret, caret);
        const change = difference(before, result.source, hint);
        this.history.record({
            ...change, kind, before: { caret: this.selection.caret, anchor: this.selection.anchor }, after: { caret, anchor },
            ...(result.fold ? { fold: result.fold } : {}),
        });
        this._setSource(result.source, caret, anchor,
            { start: change.start, removed: change.removed.length, inserted: change.inserted.length });
        if (result.fold) this._keepFolded(result.fold[1]);
    }

    // The source changed (`change`: where, and how many characters went and came; read again only where it can have
    // made a difference, MarkdownState.edited), and the view is given the paragraphs that differ.
    _setSource(source, caret, anchor = caret, change = null) {
        this._dropBreak(); // (the view shows the paragraph as the projection has it before the edit replaces it)
        const old = this.state;
        caret = Math.max(0, Math.min(caret, source.length));
        anchor = Math.max(0, Math.min(anchor, source.length));
        this.state = MarkdownState.edited(old, source, change, { caret, languages: this.languages });
        if (change) {
            this._sourceEdited(change.start, old.source.slice(change.start, change.start + change.removed),
                source.slice(change.start, change.start + change.inserted));
        } else {
            const edit = difference(old.source, source, caret);
            this._sourceEdited(edit.start, edit.removed, edit.inserted);
        }
        const update = changedParagraphs(old.paragraphs, this.state.paragraphs);
        this.selection = { anchor, caret };
        this.view.batch(() => {
            this._unrevealAll(update);
            if (update) {
                const inserted = this.state.paragraphs.slice(update.first, update.first + update.insertCount)
                    .map((p) => this._viewParagraph(p));
                this.view.replaceParagraphs(update.first, update.removeCount, inserted, { scrollCaretIntoView: true });
            }
            this._refreshTocs();
            this._showSelection(true);
        });
        this._changed();
    }

    // ---- A table of contents (MaxPad's `[TOC]`) ------------------------------------------------------------------

    // The lines of a table of contents' list (`p.toc`: the levels): the headings of the document of those levels, each
    // a link to its heading, set in by its level; not a heading just above it, with nothing but empty paragraphs
    // between, which is its own title.
    _tocLines(p) {
        const paragraphs = this.state.paragraphs, index = paragraphs.indexOf(p);
        let title = index - 1;
        while (title >= 0 && paragraphs[title].kind === 'blank') title--;
        const lines = [];
        paragraphs.forEach((heading, i) => {
            if (heading.kind !== 'heading' || i === title) return;
            const level = heading.block.level, text = shownLine(heading).trim();
            if (level < p.toc.from || level > p.toc.to || !text) return;
            lines.push({ text, depth: level - p.toc.from, target: '#' + headingSlug(text) });
        });
        return lines;
    }

    // What the tables of contents list depends on: the headings, their levels and texts (null where there is none).
    _headingsKey() {
        const paragraphs = this.state.paragraphs;
        if (!paragraphs.some((p) => p.toc)) return null;
        const said = (p, i) => (p.kind === 'heading' ? [i, p.block.level, shownLine(p)] : p.toc ? i : 0);
        return JSON.stringify(paragraphs.map(said));
    }

    // The tables of contents drawn again where the headings changed ("The list follows your edits": an edit of a
    // heading leaves the paragraph of `[TOC]` as it was, which the view keeps).
    _refreshTocs() {
        const key = this._headingsKey();
        if (key === this._tocKey) return;
        this._tocKey = key;
        this.state.paragraphs.forEach((p, i) => {
            if (p.toc) this.view.replaceParagraphs(i, 1, [this._viewParagraph(p)], { scrollCaretIntoView: false });
        });
    }

    // ---- Obsidian's embedded notes (MaxPad's `![[Note]]`) ------------------------------------------------------------

    /**
     * An embedded note's box (MaxPad's, its user's "Obsidian's Links and Pictures, Part 3"): `title`, what its address
     * says ("Notes > Plan"), and `link`, to the note, which Ctrl+click follows; `paragraphs`, the view's paragraphs of the
     * note's part -- all of it, the part under a heading, or a block -- its front matter and its comments left out, the
     * first 50 (`more`, how many more), or null where the page gives no note of that name (`readNote`), or the part is
     * not in it: the box is then its link alone. Worked out once for each address and text of the note.
     */
    _embedOf({ note, headings, block, address }) {
        const link = wikiLink(address);
        const title = wikiShownText(address);
        let markdown = null;
        try {
            markdown = typeof this.options.readNote === 'function' ? this.options.readNote(note) : null;
        } catch {
            markdown = null; // (a page's reader that fails: the note is not there)
        }
        if (typeof markdown !== 'string') return { title, link, paragraphs: null, more: 0 };
        const key = address + '\n' + markdown;
        let part = this._embeds.get(key);
        if (!part) {
            if (this._embeds.size > 50) this._embeds.clear();
            part = this._notePart(markdown, headings, block);
            this._embeds.set(key, part);
        }
        return { title, link, ...part };
    }

    // The view's paragraphs of a note's part (MaxPad's `NoteParts`): from the heading named to the next of its level or a
    // higher one, the block named, or the whole note; no front matter and no comment; an embed in it by its address.
    _notePart(markdown, headings, block) {
        const state = new MarkdownState(markdown, { languages: this.languages });
        const all = state.paragraphs;
        let [from, to] = [0, all.length];
        const level = (p) => Number(/^h([1-6])$/.exec(parseStyleId(p.styleId).kind)?.[1] ?? 0);
        if (block) {
            const found = blockParagraphs(state, block);
            if (!found) return { paragraphs: null, more: 0 };
            [from, to] = found;
        } else if (headings.length) {
            const at = headingIndex(all, headings);
            if (at === null) return { paragraphs: null, more: 0 };
            from = at;
            to = at + 1;
            while (to < all.length && !(level(all[to]) > 0 && level(all[to]) <= level(all[at]))) to++;
        }
        const shown = all.slice(from, to).filter((p) => !/^(front-matter|comment)/.test(parseStyleId(p.styleId).kind));
        const paragraphs = shown.slice(0, EMBED_LIMIT).map((p) => {
            const { runs, listMarker, markerTextLength } = viewRunsOf(p, null, state.doc, this.options);
            const paragraph = {
                runs: p.embed ? [{ text: `![[${p.embed.address}]]` }] : runs, styleId: p.styleId, listMarker,
                markerTextLength,
            };
            if (p.cell) {
                const { table, row, column, align, header } = p.cell;
                paragraph.cell = { table, row, column, align, header };
            }
            return paragraph;
        });
        return { paragraphs, more: Math.max(0, shown.length - EMBED_LIMIT) };
    }

    /**
     * The embedded notes drawn again as the page's notes are now (`readNote`): what a page calls after another note
     * changed (WebMark, as a tab comes to the front; MaxPad, as a document is read again).
     */
    refreshEmbeds() {
        this._embeds.clear();
        this.state.paragraphs.forEach((p, i) => {
            if (p.embed) this.view.replaceParagraphs(i, 1, [this._viewParagraph(p)], { scrollCaretIntoView: false });
        });
    }

    _select(anchor, caret) {
        this._dropBreak();
        this.selection = { anchor, caret };
        this.view.batch(() => {
            this._unrevealAll(null);
            this._showSelection(true);
        });
    }

    _changed() {
        this.version++;
        this.dispatchEvent(new Event('change'));
    }

    // What an edit of the source took and gave (MaxPad's SourceEdited): 'sourceedit', whose `detail` is `{ start,
    // removed, inserted }`, the texts that went and came at `start`, for what keeps places in it (the bookmarks). Not
    // for a document loaded, which is another document.
    _sourceEdited(start, removed, inserted) {
        this.dispatchEvent(new CustomEvent('sourceedit', { detail: { start, removed, inserted } }));
    }

    // ---- The view --------------------------------------------------------------------------------------------------

    // A paragraph's runs as the view draws them (`viewRunsOf`, the syntax at `caret` shown), with what the controller
    // draws before its text: a table of contents' list, an embedded note's box -- with the caret on its line too.
    _viewRuns(p, caret = null) {
        const result = viewRunsOf(p, caret, this.state.doc, this.options);
        const runs = result.runs;
        const drawn = (more) => ({ text: '', bold: false, italic: false, hidden: false, styleId: null, link: null,
            image: null, ...more });
        // (a table of contents: its list drawn before its text, which is hidden until the caret is on it)
        if (p.toc && runs.length) runs[0] = { ...runs[0], before: drawn({ toc: this._tocLines(p) }) };
        // (an Obsidian note embedded: its box drawn before its text, which is hidden until the caret is on it)
        if (p.embed && runs.length) runs[0] = { ...runs[0], before: drawn({ embed: this._embedOf(p.embed) }) };
        return result;
    }

    _viewParagraph(p, caret = null) {
        const { runs, listMarker, markerTextLength } = this._viewRuns(p, caret);
        const paragraph = { runs, styleId: p.styleId, listMarker, markerTextLength };
        if (p.foldsNext) {
            Object.assign(paragraph, { foldsNext: p.foldsNext, startsCollapsed: !!p.startsCollapsed });
            if (p.foldMark) paragraph.foldMark = p.foldMark;
        }
        if (p.cell) {
            const { table, row, column, align, header } = p.cell;
            paragraph.cell = { table, row, column, align, header };
        }
        return paragraph;
    }

    // Puts the view's selection where the source selection is, and shows the syntax at the caret.
    _showSelection(scroll) {
        if (!this._break) {
            // (never inside white space the view does not show: at its end, where typing goes after it)
            const caret = this._outOfGaps(this.selection.caret) ?? this.selection.caret;
            const anchor = this.selection.anchor === this.selection.caret ? caret
                : this._outOfGaps(this.selection.anchor) ?? this.selection.anchor;
            if (caret !== this.selection.caret || anchor !== this.selection.anchor) this.selection = { anchor, caret };
        }
        const projection = this.state.projection;
        const caret = projection.toView(this.selection.caret);
        const anchor = projection.toView(this.selection.anchor);
        this._placed = { caret, anchor };
        this._reveal();
        if (this.selection.anchor === this.selection.caret) this.view.setCaret(caret, { scroll });
        else this.view.select(anchor, caret, { scroll });
        // (a place the view does not show -- a paragraph its style hides, hidden front matter's -- the view moves on to
        // one it shows, and the source selection goes with it: typing never goes where it cannot be seen)
        if (this.view.caret.paragraph !== caret.paragraph || this.view.anchor.paragraph !== anchor.paragraph) {
            this.selection = { anchor: projection.toSource(this.view.anchor), caret: projection.toSource(this.view.caret) };
            this._showSelection(scroll); // (once more, for the syntax shown there: the view shows that place)
            return;
        }
        this._placed = { caret: this.view.caret, anchor: this.view.anchor };
        this.dispatchEvent(new Event('selectionchange'));
    }

    _onViewSelection() {
        if (this._syncFromView()) this.dispatchEvent(new Event('selectionchange'));
    }

    // The source selection made what the view's is, if the user moved it (the view tells of a move a little later, and a
    // command must not act on the caret before it): true if it changed.
    _syncFromView() {
        const view = this.view;
        if (!view.caret || this.suspended) return false; // (suspended, the view's caret is in another's text)
        const placed = this._placed;
        if (placed && samePosition(placed.caret, view.caret) && samePosition(placed.anchor, view.anchor)) return false;
        const projection = this.state.projection;
        if (this._break) {
            // (the caret moved from where breaks wait: they wait no longer, and the paragraph is shown as it is, the
            // caret and the anchor in it held inside its text)
            const { index } = this._break, moved = { caret: view.caret, anchor: view.anchor };
            this._dropBreak();
            const p = this.state.paragraphs[index];
            const inside = (at) => projection.toSource(at.paragraph === index
                ? { paragraph: index, index: Math.min(at.index, p.end - p.start) } : at);
            this.selection = { anchor: inside(moved.anchor), caret: inside(moved.caret) };
            this.history.seal();
            this.view.batch(() => this._showSelection(false));
            return true;
        }
        const caret = projection.toSource(view.caret), anchor = projection.toSource(view.anchor);
        // (the caret moved into white space the view does not show is taken out of it: `_outOfGaps`)
        const outCaret = this._outOfGaps(caret, this.selection.caret);
        const outAnchor = samePosition(view.anchor, view.caret) ? outCaret : this._outOfGaps(anchor);
        if (outCaret !== null || outAnchor !== null) {
            this.selection = { anchor: outAnchor ?? anchor, caret: outCaret ?? caret };
            this.history.seal();
            view.batch(() => this._showSelection(false));
            return true;
        }
        this.selection = { anchor, caret };
        this._placed = { caret: view.caret, anchor: view.anchor };
        this.history.seal();
        view.batch(() => this._reveal());
        return true;
    }

    // A source offset inside white space that the view never shows (`gapsOf`: in a list item, what a line starts with
    // after a soft break) taken out of it: to its end, where typing goes after the indentation, as it looks; but a step
    // left from its end (from `from`) goes on before the line ending, the space the view shows there, as a step over a
    // character does. Null for an offset in none.
    _outOfGaps(at, from = null) {
        const p = this.state.paragraphs[this.state.projection.paragraphAt(at)];
        if (!p?.leads) return null;
        for (const [a, b] of gapsOf(p, this.state.doc)) {
            const start = p.start + a, end = p.start + b;
            if (at < start || at >= end) continue;
            return from === end && at === end - 1 ? start - 1 : end;
        }
        return null;
    }

    /** Shows or hides the syntax at the caret again, after what decides it changed (the view made read-only). */
    refreshReveal() {
        if (!this.suspended) this.view.batch(() => this._reveal());
    }

    // The paragraphs whose syntax is shown at the caret: its own, and the other fence of a block of code. (None in a
    // read-only document, which is read as the formatted text it is: the user, 2026-11-03.)
    _reveal() {
        if (this._break) return; // (its paragraph is shown with the breaks, and the syntax at the caret: `_waitBreak`)
        const caret = this.selection.caret;
        const paragraphs = this.state.paragraphs;
        const wanted = [];
        const focused = this.view.hasFocus || this.options.revealUnfocused === true;
        if (this.options.revealSyntax !== false && focused && !this.view.readOnly) {
            const index = this.state.projection.paragraphAt(caret);
            const p = paragraphs[index];
            if (p && caret >= p.start && caret <= p.end) {
                wanted.push({ index, caret });
                if (p.kind === 'fence' || p.kind === 'fence-close') {
                    const partner = this._fencePartner(index);
                    if (partner !== null) wanted.push({ index: partner, caret: paragraphs[partner].start });
                }
            }
        }
        // (what is shown and is no longer wanted is hidden again)
        const keep = [];
        for (const shown of this._revealed) {
            const index = this._indexOfViewParagraph(shown);
            if (index < 0) continue;
            if (wanted.some((w) => w.index === index)) {
                keep.push({ paragraph: shown.paragraph, index });
                continue;
            }
            const p = paragraphs[index];
            const { runs, listMarker, markerTextLength } = this._viewRuns(p);
            this.view.restyleParagraph(index, runs, listMarker, markerTextLength);
        }
        this._revealed = keep;
        for (const { index, caret: at } of wanted) {
            const { runs, listMarker, markerTextLength } = this._viewRuns(paragraphs[index], at);
            this.view.restyleParagraph(index, runs, listMarker, markerTextLength);
            if (!this._revealed.some((shown) => shown.index === index)) {
                this._revealed.push({ paragraph: this.view.paragraphs[index], index });
            } else {
                this._revealed.find((shown) => shown.index === index).paragraph = this.view.paragraphs[index];
            }
        }
    }

    _fencePartner(index) {
        const paragraphs = this.state.paragraphs;
        const p = paragraphs[index];
        const step = p.kind === 'fence' ? 1 : -1;
        const other = p.kind === 'fence' ? 'fence-close' : 'fence';
        for (let k = index + step; k >= 0 && k < paragraphs.length && paragraphs[k].block === p.block; k += step) {
            if (paragraphs[k].kind === other) return k;
        }
        return null;
    }

    _indexOfViewParagraph(shown) {
        const paragraphs = this.view.paragraphs;
        if (paragraphs[shown.index] === shown.paragraph) return shown.index;
        return paragraphs.indexOf(shown.paragraph);
    }

    // Before the paragraphs are replaced: what is shown outside them is hidden again; what is inside them goes with them.
    _unrevealAll(update) {
        const paragraphs = this.state.paragraphs;
        const keep = [];
        for (const shown of this._revealed) {
            const index = this._indexOfViewParagraph(shown);
            if (index < 0) continue;
            if (update && index >= update.first && index < update.first + update.removeCount) continue;
            // (its index in the new projection: moved by the difference, if it is after the replaced paragraphs)
            const after = update && index >= update.first + update.removeCount;
            const p = paragraphs[after ? index + update.insertCount - update.removeCount : index];
            if (!p) continue;
            keep.push({ paragraph: shown.paragraph, index });
        }
        for (const shown of keep) {
            const newIndex = update && shown.index >= update.first + update.removeCount
                ? shown.index + update.insertCount - update.removeCount : shown.index;
            const p = paragraphs[newIndex];
            const { runs, listMarker, markerTextLength } = this._viewRuns(p);
            if (runs.map((run) => run.text).join('') === shown.paragraph.runs.map((run) => run.text).join('')) {
                this.view.restyleParagraph(shown.index, runs, listMarker, markerTextLength);
            }
        }
        this._revealed = [];
    }

    // ---- Edit commands from the view -------------------------------------------------------------------------------

    // The paragraph of the view's caret when it is a cell its row does not have (a row written with fewer cells than the
    // table has columns), which the view shows at the row's end. That place of the source may be the end of the row's
    // last cell too, and is taken for it (`toView`): only the view's caret says that the caret is in the cell.
    _missingCell() {
        const { anchor, caret } = this.selection;
        const p = anchor === caret ? this.state.paragraphs[this.view.caret?.paragraph] : null;
        return commands.isMissingCell(p) && p.start === caret ? p : null;
    }

    _onEditCommand(event) {
        event.preventDefault(); // (the view's own editing never runs: the source is the authority)
        this._syncFromView();
        const { command, text } = event.detail;
        // (typed or pasted over a paragraph a triple click selected: over its text, its marker kept, `paragraphTextOf`)
        if (event.detail.wholeParagraph && (command === 'insertText' || command === 'paste')) {
            this.selection = commands.paragraphTextOf(this.state, this.selection);
        }
        // (breaks that wait at the end of a paragraph wait for typing or a paste; Backspace takes them back, and any other
        // command drops them first: `_waitBreak`)
        if (this._break && !['insertText', 'paste', 'softBreak', 'copy'].includes(command)) {
            this._dropBreak();
            this.view.batch(() => this._showSelection(true));
            if (command === 'backspace' || command === 'deleteWordBack') return undefined;
        }
        // (a whole table selected -- Select Table -- replaced whole by what is typed or pasted, or taken away by
        // Backspace, Delete and Cut, as one step: MaxPad's ReplaceSelectedTable; and a column's cells emptied)
        const deletes = ['backspace', 'deleteWordBack', 'delete', 'deleteWordForward', 'cut'];
        if (command === 'insertText' || command === 'paste' || deletes.includes(command)) {
            const put = command === 'insertText' ? text ?? ''
                : command === 'paste' ? this._copiedMarkdown(event.detail, text) ?? text ?? '' : '';
            const replaced = tables.replaceSelectedTable(this.state, this.selection, put);
            if (replaced) {
                this.history.seal();
                const kind = command === 'insertText' ? 'typing' : command === 'paste' ? 'paste' : 'delete-selection';
                this.apply(replaced, kind);
                return this.history.seal();
            }
        } else if (command === 'emptyCells') {
            const emptied = tables.emptyCells(this.state, this.selection, event.detail.cells ?? []);
            if (emptied) {
                this.history.seal();
                this.apply(emptied, 'delete-selection');
                this.history.seal();
            }
            return undefined;
        }
        // (Auto-correct: the word a character ends put right with it, one step, which Undo takes back whole; before
        // Enter, Shift+Enter and Tab, a step of its own)
        if (command === 'insertText') {
            const corrected = this._autoCorrection(text);
            if (corrected) {
                this.history.seal();
                this.apply(corrected, 'typing');
                return this.history.seal();
            }
        } else if (command === 'enter' || command === 'softBreak' || command === 'tab') {
            const corrected = this._autoCorrection('');
            if (corrected) {
                this.history.seal();
                this.apply(corrected, 'autocorrect');
            }
        }
        const state = this.state, selection = this.selection;
        const collapsed = selection.anchor === selection.caret;
        const missing = this._missingCell();
        switch (command) {
            case 'insertText': {
                const atFence = commands.atOpeningFence(state, selection), versionBefore = this.version;
                const breaks = this._takeBreaks();
                if (!breaks) {
                    // (into the empty item that Tab has just put under the text of the item above it: the blank line
                    // that kept it an item goes, MaxPad's TypeIntoNestedEmptyItem)
                    const nested = this._nestedNow();
                    // (where formats wait, in them: `_withPending`)
                    const waiting = this._withPending(text);
                    const typed = nested && commands.typeIntoNestedEmptyItem(state, selection, waiting.text, nested);
                    const edit = typed || commands.insertText(state, selection, waiting.text, missing);
                    if (edit && waiting.caretBack) edit.caret = edit.anchor = edit.caret - waiting.caretBack;
                    this.apply(edit, 'typing');
                    if (waiting.keep) {
                        this._pending = { formats: waiting.keep, at: this.selection.caret, version: this.version };
                    }
                } else {
                    // (after the breaks that wait there: they and the first letter one step)
                    this.history.seal();
                    this.apply(commands.insertText(this.state, this.selection, breaks + text), 'typing');
                    this.history.seal();
                }
                this._noteTypedFence(atFence, versionBefore);
                return undefined;
            }
            case 'paste': {
                // (a copy of an editor's own: its Markdown, before anything else -- MaxPad's MarkdownClipboard.GetText)
                const own = this._copiedMarkdown(event.detail, text);
                // (no text to paste -- the clipboard holds a picture, a file, nothing: the selection stays, and the
                // host is told, which may know what to do with what the clipboard does hold)
                if (!text && !own) {
                    this.dispatchEvent(new CustomEvent('pasteother', { detail: event.detail }));
                    return;
                }
                const breaks = this._takeBreaks();
                if (breaks) {
                    // (after the breaks that wait there, the text, or its HTML as Markdown: no table of rows)
                    const html = event.detail.plain || own ? null : event.detail.html;
                    const markdown = own ?? (html ? markdownFromClipboard(html, markersOf(state.doc)) : null);
                    this.history.seal();
                    this.apply(commands.insertText(this.state, this.selection, breaks + (markdown ?? text)), 'paste');
                    return this.history.seal();
                }
                // (rows of cells between tabs, as a spreadsheet copies them, with the caret in a table: its cells
                // filled -- MaxPad's 00a78e7, before the HTML, which Excel puts on the clipboard too)
                const plain = event.detail.plain || !!own;
                const rows = plain ? null : commands.rowsOf(text);
                const from = Math.min(selection.anchor, selection.caret), to = Math.max(selection.anchor, selection.caret);
                const at = missing ?? state.paragraphAt(from);
                let edit = null;
                if (rows && at?.kind === 'cell' && !commands.spansCells(state, from, to)) {
                    edit = commands.fillCells(state, at, rows);
                }
                // (text copied from a web page, Word or a mail program: its HTML as Markdown, in the document's own
                // marks, where it says more than its plain text does -- MaxPad's Paste of formatted text; not for Paste
                // as Plain Text, whose `plain` the view says)
                const html = plain || edit ? null : event.detail.html;
                const markdown = own ?? (html ? markdownFromClipboard(html, markersOf(state.doc)) : null);
                // (rows outside a table, with no HTML that says more: a table of them -- MaxPad's 9855cca)
                if (!edit && !markdown && rows) edit = commands.pasteRowsAsTable(state, selection, rows);
                this.history.seal();
                this.apply(edit ?? commands.insertText(state, selection, markdown ?? text, missing), 'paste');
                return this.history.seal();
            }
            case 'enter':
                this.history.seal();
                this.apply(commands.enter(state, selection, {
                    foldedEnd: this._foldedEnd(selection), fenceTyped: this._fenceTypedAt === this.version,
                }), 'enter');
                return this.history.seal();
            case 'softBreak': {
                let waiting = commands.waitingBreak(state, selection);
                if (!waiting && !collapsed) {
                    // (a selection to the end of a paragraph: taken out, one step, and then the break waits there)
                    const deleted = commands.deleteSelection(state, selection);
                    const at = deleted && { anchor: deleted.caret, caret: deleted.caret };
                    if (deleted && commands.waitingBreak(new MarkdownState(deleted.source, { caret: deleted.caret }), at)) {
                        this.history.seal();
                        this.apply(deleted, 'delete-selection');
                        waiting = commands.waitingBreak(this.state, this.selection);
                    }
                }
                if (waiting) return this._waitBreak(waiting);
                this._dropBreak();
                this.history.seal();
                this.apply(commands.softBreak(state, selection), 'enter');
                return this.history.seal();
            }
            case 'backspace':
                if (missing) return undefined; // (nothing in it to take: not the end of the cell before it)
                return this.apply(commands.backspace(state, selection, false, (i) => this.view.isFolded(i)),
                    collapsed ? 'backspace' : 'delete-selection');
            case 'deleteWordBack':
                if (missing) return undefined;
                return this.apply(commands.backspace(state, selection, true, (i) => this.view.isFolded(i)), 'backspace');
            case 'delete':
                return this.apply(commands.deleteForward(state, selection), collapsed ? 'delete' : 'delete-selection');
            case 'deleteWordForward':
                return this.apply(commands.deleteForward(state, selection, true), 'delete');
            case 'tab':
            case 'shiftTab': {
                this.history.seal();
                const edit = commands.tab(state, selection, command === 'shiftTab', this._nestedNow());
                this.apply(edit, 'tab');
                this._nested = edit?.nested ? { ...edit.nested, version: this.version } : null;
                return this.history.seal();
            }
            case 'cut':
                this.history.seal();
                this.apply(commands.deleteSelection(state, selection), 'cut');
                return this.history.seal();
            case 'copy':
                event.detail.result = this._copied(commands.copiedText(state, selection));
                return undefined;
            default:
                return undefined;
        }
    }

    // After typing: the version of the document if the caret is on an opening fence that the typing made (it was on no
    // fence before) or went on typing (its language), and -1 otherwise; Enter at its end makes its block whatever closes
    // it (MaxPad's `NoteTypedFence` and `_fenceTypedAt`; `commands.enter`'s `fenceTyped`).
    _noteTypedFence(wasAtFence, versionBefore) {
        const atFence = commands.atOpeningFence(this.state, this.selection);
        this._fenceTypedAt = atFence && (!wasAtFence || this._fenceTypedAt === versionBefore) ? this.version : -1;
    }

    // Auto-correct (MaxPad's, the WPF control's `AutoCorrect`): where `text` -- a character typed, or '' for Enter, Shift+
    // Enter or Tab -- ends a word just before the caret, in the text of a paragraph, a heading or a cell and not in a code
    // span, and `autoCorrect` has a correction for it, the edit that writes the correction with `text` after it; null
    // otherwise. A word is letters and digits with apostrophes inside it; white space and punctuation but an apostrophe
    // end one (a pipe in a cell is the cell's).
    _autoCorrection(text) {
        if (!this.autoCorrect || this._break) return null;
        if (text && ([...text].length !== 1 || !endsAWord(text) || text === '|')) return null;
        const { anchor, caret } = this.selection;
        if (anchor !== caret) return null;
        const state = this.state, source = state.source, p = state.paragraphAt(caret);
        if (!p || !['paragraph', 'heading', 'cell'].includes(p.kind)) return null;
        const from = p.kind === 'cell' ? p.start : p.contentStart;
        let start = caret;
        while (start > from && isWordCharacter(source[start - 1])) start--;
        while (start < caret && (source[start] === "'" || source[start] === '\u2019')) start++; // (a quote's)
        if (start === caret) return null;
        const lineStart = state.lineStart(state.lineAt(caret));
        if ((source.slice(lineStart, start).match(/`/g) ?? []).length % 2 === 1) return null; // (in a code span)
        const correction = this.autoCorrect(source.slice(start, caret));
        if (!correction) return null;
        const end = start + correction.length + text.length;
        return { source: state.replaced(start, caret, correction + text), caret: end, anchor: end };
    }

    // Where Tab put a blank line before an empty item (`_nested`), while nothing else has changed since; null otherwise.
    _nestedNow() {
        return this._nested && this._nested.version === this.version ? this._nested : null;
    }

    // ---- A copy that reads right (MaxPad's 7426d9d, its user's "Copy That Reads Right") ----------------------------

    // What a copy of `markdown` (what the selection takes of the source) puts on the clipboard: its plain text, which
    // programs that take plain text paste, the Markdown, or with `copyTextAsItReads` the text as it reads; the same as
    // HTML, for mail and Word; and the Markdown, which a paste in an editor takes first (`_copiedMarkdown`). (The
    // Markdown as the plain text to begin with, as MaxMark's 616c901 gives it: its user's "BUG: Copy and Paste Loses
    // Formatting", 2026-12-18, answered (c), "Default is copy as markdown".) With `copyMarkdown`, the Markdown alone.
    _copied(markdown) {
        if (this.copyMarkdown) return markdown;
        const flavor = this.state.doc.flavor;
        const text = this.copyTextAsItReads ? readableText(markdown, flavor) : markdown;
        lastCopy = { text, markdown };
        return { text, html: readableHtml(markdown, { flavor, base: this.options.copyBase?.() ?? null }), markdown };
    }

    // The Markdown of an editor's own copy that a paste finds on the clipboard: in the Markdown's own format, or, where
    // that did not come back, the Markdown copied last when the clipboard's text is that copy's text. None for Paste as
    // Plain Text, which takes the text as it reads.
    _copiedMarkdown(detail, text) {
        if (detail.plain) return null;
        if (detail.markdown) return detail.markdown;
        return lastCopy && text && sameText(text, lastCopy.text) ? lastCopy.markdown : null;
    }

    // ---- A line break that waits (MaxPad's PendingBreak.cs, its 5dbea0a) --------------------------------------------

    // Shift+Enter at the end of a paragraph (`commands.waitingBreak`): CommonMark has no way to write a break there -- a
    // backslash at the end of a paragraph is a backslash, and the empty line after it ends the paragraph -- so the break
    // waits for what is typed next, as MaxPad's does: the view shows the paragraph with it (one more for each Shift+Enter),
    // the syntax at the caret shown, the caret on the new line; the source is as it was, and the caret in it at the
    // paragraph's end. What is typed or pasted there goes in after the breaks (`_takeBreaks`); Backspace or Undo takes
    // them back, and anything else drops them first: a move of the caret, Enter, a command.
    _waitBreak({ at, continuation }) {
        const index = this.state.projection.paragraphAt(at);
        if (this._break && (this._break.at !== at || this._break.index !== index)) this._dropBreak();
        const count = (this._break?.count ?? 0) + 1;
        const shown = this._viewParagraph(this.state.paragraphs[index], at);
        shown.runs.push({ text: SOFT_BREAK.repeat(count), bold: false, italic: false, hidden: false, styleId: null,
            link: null, image: null });
        const length = shown.runs.reduce((sum, run) => sum + run.text.length, 0);
        this.history.seal();
        this.selection = { anchor: at, caret: at };
        this.view.batch(() => {
            this._unrevealAll(null);
            this.view.replaceParagraphs(index, 1, [shown], { scrollCaretIntoView: true });
            this._break = { at, index, count, continuation, shown: this.view.paragraphs[index] };
            this.view.setCaret({ paragraph: index, index: length }, { scroll: true });
            this._placed = { caret: this.view.caret, anchor: this.view.anchor };
        });
        this.dispatchEvent(new Event('selectionchange'));
    }

    // What is typed or pasted where breaks wait goes in after them: the breaks as the source writes them (a backslash, a
    // line ending, and what the paragraph's next line starts with), the caret at their place; '' where none wait.
    _takeBreaks() {
        if (!this._break) return '';
        const { at, count, continuation } = this._break;
        this._dropBreak();
        this.selection = { anchor: at, caret: at };
        return ('\\\n' + continuation).repeat(count);
    }

    // The breaks that wait no longer: the view shows the paragraph as the projection has it again (if it still shows the
    // one with them). True if any waited.
    _dropBreak() {
        if (!this._break) return false;
        const { index, shown } = this._break;
        this._break = null;
        const p = this.state.paragraphs[index];
        if (p && this.view.paragraphs[index] === shown) {
            const paragraph = this._viewParagraph(p);
            this.view.batch(() => this.view.replaceParagraphs(index, 1, [paragraph], { scrollCaretIntoView: false }));
        }
        return true;
    }

    /** The view's paragraph that shows breaks waiting at its end (`_waitBreak`), and how many; null if none wait. */
    get waitingBreak() {
        return this._break ? { paragraph: this._break.index, count: this._break.count } : null;
    }

    // A click on a task's box checks or unchecks it (the caret stays where it was).
    _onRunClick(event) {
        const { position } = event.detail;
        const p = this.state.paragraphs[position.paragraph];
        if (!p?.task) return;
        const index = p.start + position.index;
        if (index < p.task.start || index > p.task.start + 3) return;
        event.preventDefault();
        if (this.view.readOnly) return;
        const result = commands.toggleTask(this.state, p.task.start);
        if (!result) return;
        this.history.seal();
        this.apply({ source: result.source, caret: this.selection.caret, anchor: this.selection.anchor }, 'task');
        this.history.seal();
    }
}

const samePosition = (a, b) => !!a && !!b && a.paragraph === b.paragraph && a.index === b.index;

// Which paragraphs of a projection differ from those of the one before: { first, removeCount, insertCount }, or null when
// none do. A table is replaced whole, so that its cells are of one table.
function changedParagraphs(before, after) {
    let first = 0;
    const limit = Math.min(before.length, after.length);
    // (a paragraph kept from the projection before is the very object: no key to compare)
    const same = (x, y) => x === y || x.key === y.key;
    while (first < limit && same(before[first], after[first])) first++;
    if (first === before.length && first === after.length) return null;
    let tail = 0;
    while (tail < limit - first && same(before[before.length - 1 - tail], after[after.length - 1 - tail])) tail++;
    let removeEnd = before.length - tail, insertEnd = after.length - tail;
    // (whole tables, both sides: a paragraph at `at` that is a cell of the same table as the one before it)
    const inTable = (list, at) => at > 0 && at < list.length && !!cellOf(list[at]) && cellOf(list[at - 1]) === cellOf(list[at]);
    while (first > 0 && (inTable(before, first) || inTable(after, first))) first--;
    while (inTable(before, removeEnd) || inTable(after, insertEnd)) {
        removeEnd++;
        insertEnd++;
    }
    return { first, removeCount: removeEnd - first, insertCount: insertEnd - first };
}

const cellOf = (p) => p?.cell?.table ?? null;
