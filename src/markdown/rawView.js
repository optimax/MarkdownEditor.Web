// The raw Markdown view: the document's source, shown and edited in the same view as the formatted text (the web
// counterpart of MaxPad.Projection's RawView and MaxPad's RawModeService; the user's model of 2026-09-22 in MarkdownTools):
//
// - Looking changes nothing. A view left as it was gives the document back exactly, with its history.
// - Text that was changed becomes the document when the view is left, as one step of the document's history: one undo
//   brings the document back as it was before the view began.
// - While the view is on it has a history of its own, its text edits undone one at a time, which ends with the view.
// - The paragraphs are the formatted view's: a paragraph of the raw view starts where a paragraph of the formatted view
//   starts its line, and holds the lines up to the next one (the blank line that separates two blocks too), its line
//   endings drawn as breaks inside it and the last as its end. So a place in the source is the same place in either view.
//
// The source has "\n" line endings (the controller's), and a break of the view is one character, as "\n" is: a position
// of the raw view is the start of its paragraph plus its index, and the source the view's text says is its paragraphs
// joined by "\n", each break a "\n".

import { SOFT_BREAK } from '../view/text.js';
import { MarkdownState } from './state.js';
import { parseStyleId } from './projection.js';

/** Where each paragraph of the raw view starts: the start of the line each projected paragraph begins on (the first 0). */
export function rawStarts(state) {
    const starts = [0];
    for (const paragraph of state.paragraphs) {
        const line = state.lineStart(state.lineAt(paragraph.start));
        if (line > starts[starts.length - 1]) starts.push(line);
    }
    return starts;
}

/**
 * The character that stands, in the raw view, for a break character of the document's own (U+2028, LINE SEPARATOR, in
 * the source itself): the view's breaks are that character, and its text made the source again would have a line ending
 * for each. Null for a source that has none, which is nearly every one; else a private-use character the source does
 * not have, as long as U+2028 is (the map between the view and the source is by lengths).
 */
export function standInFor(source) {
    if (!source.includes(SOFT_BREAK)) return null;
    for (let code = 0xE000; code <= 0xF8FF; code++) {
        const character = String.fromCharCode(code);
        if (!source.includes(character)) return character;
    }
    return null;
}

/**
 * The text of each paragraph of the raw view: the source from its start to the next one's, without the line ending that
 * ends it (its end is that), the line endings inside it made breaks. The last keeps everything to the end of the text.
 * A break character of the source's own is written `standIn` (`standInFor(source)`), if one is given.
 */
export function rawTexts(source, starts, standIn = null) {
    return starts.map((start, i) => {
        const last = i + 1 >= starts.length;
        let end = last ? source.length : starts[i + 1];
        if (!last && end > start && source[end - 1] === '\n') end--;
        const text = source.slice(start, end);
        return (standIn ? text.split(SOFT_BREAK).join(standIn) : text).split('\n').join(SOFT_BREAK);
    });
}

/** Where a place in the source is in the raw view. */
export function toRaw(offset, starts, texts) {
    let paragraph = 0;
    while (paragraph + 1 < starts.length && starts[paragraph + 1] <= offset) paragraph++;
    const index = Math.max(0, Math.min(offset - starts[paragraph], texts[paragraph].length));
    return { paragraph, index };
}

/**
 * The source the raw view's paragraphs say: joined by "\n", every break, and any line ending pasted in, a "\n"; and
 * `standIn`, if one is given, the break character of the source's own that it stands for.
 */
export function sourceOfRaw(texts, standIn = null) {
    const source = texts.map((text) => text.split(SOFT_BREAK).join('\n').replace(/\r\n?/g, '\n')).join('\n');
    return standIn ? source.split(standIn).join(SOFT_BREAK) : source;
}

/**
 * The kind of each paragraph of the raw view (MaxPad's RawView.Kinds): the style ID of the block of the formatted view
 * its first line is in -- of a table's row, its first cell's -- and null for a line in no block (the blank line between
 * two). A table's delimiter row on a line of its own is its header's.
 */
export function rawKinds(texts) {
    const lines = texts.map((text) => text.split(SOFT_BREAK).join('\n').replace(/\r\n?/g, '\n'));
    const state = new MarkdownState(lines.join('\n'));
    const blocks = state.paragraphs;
    const kinds = new Array(texts.length);
    let start = 0, next = 0;
    for (let i = 0; i < texts.length; i++) {
        const line = state.lineAt(start);
        while (next < blocks.length && blocks[next].lastLine < line) next++;
        const block = blocks[next];
        if (block && block.firstLine <= line) kinds[i] = block.styleId;
        else if (block?.cell && blocks[next - 1]?.cell?.table === block.cell.table) {
            kinds[i] = blocks[next - 1].styleId; // (a delimiter row on its own: its header's)
        } else {
            kinds[i] = null;
        }
        start += lines[i].length + 1;
    }
    return kinds;
}

/**
 * The type of each paragraph of the raw view, as the gutter's names show it: the name (`nameOf(styleId)`) of its kind
 * (`rawKinds`), and '' for a line in no block.
 */
export function rawTypes(texts, nameOf) {
    return rawKinds(texts).map((styleId) => (styleId === null ? '' : nameOf(styleId)));
}

/**
 * The style of a paragraph of the raw view of a kind (MaxPad's RawView.StyleOf): the kind of its block, which the raw
 * look gives a look of its own (`RawStyleProvider`); 'raw' for none.
 */
export const rawStyleOf = (styleId) => (styleId ? parseStyleId(styleId).kind : 'raw');

// How long the raw view waits after its text last changed before its lines take the looks of their kinds again: a burst
// of typing reads the document once.
const RESTYLE_DELAY = 150;

/** Where a place in the source the raw view's paragraphs say is in the view (the way back of `rawToSource`). */
export function rawFromSource(offset, texts) {
    let at = Math.max(0, offset);
    for (let paragraph = 0; paragraph < texts.length; paragraph++) {
        if (at <= texts[paragraph].length || paragraph === texts.length - 1) {
            return { paragraph, index: Math.min(at, texts[paragraph].length) };
        }
        at -= texts[paragraph].length + 1;
    }
    return { paragraph: 0, index: 0 };
}

/** Where a position of the raw view is in the source its paragraphs say. */
export function rawToSource(position, texts) {
    let offset = 0;
    for (let i = 0; i < position.paragraph && i < texts.length; i++) offset += texts[i].length + 1;
    return offset + Math.max(0, Math.min(position.index, texts[position.paragraph]?.length ?? 0));
}

/**
 * The history of the raw view: its edits (TextEdits from the view), undone and redone one at a time. It is not the
 * document's: it ends with the view, whose changes are then one step of the document's history.
 */
export class RawHistory {
    constructor() {
        this.done = [];
        this.undone = [];
    }

    get canUndo() {
        return this.done.length > 0;
    }

    get canRedo() {
        return this.undone.length > 0;
    }

    recordEdit(edit) {
        this.done.push(edit);
        this.undone = [];
    }

    undo(view) {
        const edit = this.done.pop();
        if (!edit) return false;
        this.undone.push(edit);
        view.applyEdit(edit.inverse());
        return true;
    }

    redo(view) {
        const edit = this.undone.pop();
        if (!edit) return false;
        this.done.push(edit);
        view.applyEdit(edit);
        return true;
    }
}

/**
 * The raw view on a MarkdownController's view. `enter()` puts the source in the view, the controller standing aside;
 * `exit()` gives the view back to the controller, the text it holds made the document if it was changed.
 */
export class RawMode {
    constructor(view, controller, styles) {
        this.view = view;
        this.controller = controller;
        this.styles = styles; // (the raw view's look: a RawStyleProvider)
        this.session = null;
        // (each line in the look of its kind: again after the text changes, `restyle`)
        view.addEventListener('documentchange', () => this._textChanged());
        // (what is copied or cut in the view: a break character of the document's own as itself, not as its stand-in)
        view.addEventListener('editcommand', (event) => {
            const standIn = this.session?.standIn;
            if (!standIn || event.detail.command !== 'copy') return;
            event.detail.result = view.selectedText.split(SOFT_BREAK).join('\n').split(standIn).join(SOFT_BREAK);
            event.preventDefault();
        });
    }

    get isOn() {
        return this.session !== null;
    }

    get canUndo() {
        return !!this.session?.history.canUndo;
    }

    get canRedo() {
        return !!this.session?.history.canRedo;
    }

    undo() {
        return !!this.session && this.session.history.undo(this.view);
    }

    redo() {
        return !!this.session && this.session.history.redo(this.view);
    }

    /** The text of the view, as it is now. */
    texts() {
        return Array.from({ length: this.view.paragraphCount }, (_, i) => this.view.getParagraphText(i));
    }

    /** The source the view says now (line endings "\n"). */
    source() {
        return sourceOfRaw(this.texts(), this.session?.standIn ?? null);
    }

    /** Whether the view's text is still what it was given. */
    get changed() {
        if (!this.session) return false;
        const texts = this.texts();
        return texts.length !== this.session.texts.length || texts.some((text, i) => text !== this.session.texts[i]);
    }

    // The source in the view, cut where the formatted view's paragraphs begin, the caret and the selection where they were.
    enter() {
        if (this.session) return;
        const controller = this.controller, view = this.view;
        const state = controller.state;
        const { anchor, caret } = controller.selection;
        const starts = rawStarts(state);
        const standIn = standInFor(state.source);
        const texts = rawTexts(state.source, starts, standIn);
        const history = new RawHistory();
        const kinds = rawKinds(texts);
        controller.suspend();
        this.session = { texts, history, styles: view.styleProvider, standIn, restyleTimer: 0 };
        view.batch(() => {
            view.styleProvider = this.styles;
            view.editRecorder = history;
            // (each line in the look of its kind: MaxPad's, its user's of 2026-09-29)
            view.setParagraphs(texts.map((text, i) => ({ runs: [{ text }], styleId: rawStyleOf(kinds[i]) })));
            if (anchor === caret) view.setCaret(toRaw(caret, starts, texts), { scroll: false });
            else view.select(toRaw(anchor, starts, texts), toRaw(caret, starts, texts), { scroll: false });
            view.paragraphLabels = (index) => this.typeOf(index);
        });
        this.session.loadedVersion = this.session.styledVersion = view.version;
        this.session.kinds = kinds;
        this.session.kindsVersion = view.version;
    }

    // The kinds of the view's paragraphs as its text is now (`rawKinds`), read once for each version of it.
    _kindsNow() {
        const session = this.session;
        if (session.kindsVersion !== this.view.version) {
            session.kinds = rawKinds(this.texts());
            session.kindsVersion = this.view.version;
        }
        return session.kinds;
    }

    // The text changed: the lines take the looks of their kinds again a moment after it last does (`restyle`).
    _textChanged() {
        const session = this.session;
        if (!session || session.styledVersion === this.view.version) return;
        clearTimeout(session.restyleTimer);
        session.restyleTimer = setTimeout(() => this.restyle(), RESTYLE_DELAY);
    }

    /**
     * Each paragraph of the raw view in the look of its kind as the text is now (MaxPad's RawModeService.Restyle): those
     * whose kind the text changed get the style of their new one, each stretch of one kind in one go, and not as an edit
     * of the text (nothing for Undo: the kinds follow the text back). Done by itself a moment after the text changes.
     */
    restyle() {
        const session = this.session;
        if (!session) return;
        clearTimeout(session.restyleTimer);
        if (session.styledVersion === this.view.version) return;
        const view = this.view, kinds = this._kindsNow(), recorder = view.editRecorder;
        const count = Math.min(kinds.length, view.paragraphCount);
        view.editRecorder = null;
        try {
            view.batch(() => {
                for (let i = 0; i < count;) {
                    const style = rawStyleOf(kinds[i]);
                    if (view.getParagraph(i).styleId === style) {
                        i++;
                        continue;
                    }
                    let last = i;
                    while (last + 1 < count && rawStyleOf(kinds[last + 1]) === style &&
                        view.getParagraph(last + 1).styleId !== style) last++;
                    view.setParagraphStyles(i, last, style);
                    i = last + 1;
                }
            });
        } finally {
            view.editRecorder = recorder;
        }
        session.styledVersion = session.kindsVersion = view.version;
    }

    /**
     * The type of the raw view's paragraph `index`, as the formatted view names its block (`rawTypes`): read again from
     * the view's text when it has changed since, and only when asked (the gutter asks only when it shows the names).
     */
    typeOf(index) {
        const session = this.session;
        if (!session) return null;
        if (session.typesVersion !== this.view.version) {
            const styles = session.styles;
            session.types = this._kindsNow().map((styleId) => (styleId === null ? ''
                : styles?.getParagraphStyle?.(styleId)?.name ?? styleId));
            session.typesVersion = this.view.version;
        }
        return session.types[index] ?? null;
    }

    // The view given back to the controller: the text it holds is the document if it was changed (one step of its
    // history), and the caret and the selection are where they were in the text.
    exit() {
        const session = this.session;
        if (!session) return;
        clearTimeout(session.restyleTimer);
        const view = this.view;
        const texts = this.texts();
        const caret = rawToSource(view.caret ?? { paragraph: 0, index: 0 }, texts);
        const anchor = rawToSource(view.anchor ?? view.caret ?? { paragraph: 0, index: 0 }, texts);
        const source = this.changed ? sourceOfRaw(texts, session.standIn) : this.controller.state.source;
        this.session = null;
        view.batch(() => {
            view.paragraphLabels = null;
            view.editRecorder = null;
            view.styleProvider = session.styles;
            this.controller.resume(source, caret, anchor);
        });
    }

    /**
     * The view's text made the document while staying in the view (what a page that saves wants first). Leaving the view
     * and entering it again each load its paragraphs, which puts it at its top: the caret's line goes back where it was
     * on the screen, as when the views are switched, or, the caret out of sight, the view where it was scrolled to.
     */
    commit() {
        if (!this.session) return;
        const view = this.view;
        const top = view.caret ? view.lineTopInView(view.caret) : null;
        const scrolled = view.scroller.scrollTop;
        this.exit();
        this.enter();
        if (top !== null && view.caret) view.scrollToLineAt(view.caret, top);
        else view.scroller.scrollTop = scrolled;
    }

    /** Another document is coming: the view's text is not wanted, and nothing of it becomes the document. */
    abandon() {
        const session = this.session;
        if (!session) return;
        clearTimeout(session.restyleTimer);
        this.session = null;
        this.view.paragraphLabels = null;
        this.view.editRecorder = null;
        this.view.styleProvider = session.styles;
        this.controller.resume(this.controller.state.source, 0, 0);
    }
}
