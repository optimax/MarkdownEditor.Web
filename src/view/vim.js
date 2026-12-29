// Vim's keys on the view (MaxPad's Tools > Vim Keys: the WPF control's `VirtualTextView.Vim.cs`; MarkPad's the same).
// In Normal mode the keys are commands: they move the caret, with a count before them, and change the text; a command
// that asks to type (i, a, I, A, o, O, c, s, S, C) goes to Insert mode, where the keys type as ever, and Escape (or
// Ctrl+[) comes back; R types over the text (Replace mode). The caret is a block on the character a command works on.
// v and V select characters and whole lines (Visual modes) for a command to work on, and Ctrl+V (or Ctrl+Q) a block:
// the same columns of several lines. / and ? type a search, and : a command, on a line of their own in the status
// (Enter does it, Escape leaves it): the search, and the commands but for a line's number and ":s", are the page's
// ('vimsearch', 'vimcommand'), and ":s" is worked out here and replaced by the page ('vimsubstitute'), as MaxPad's
// host does each. These are Parts 1 to 5 of those `documents/how-the-editor-works.md`, section 15, defines.
//
// A line of Vim's is a line on the screen (MaxPad's `VimScreenLines`, its Options' "a line is a line on the screen",
// checked at first): a paragraph wrapped into several lines is that many, for 0, ^, $, f and t, h and l, dd, cc, yy, D,
// I, A, and j and k move by them; o and O, and whole lines pasted, go after or before the line of the text (the
// paragraph's, or a break in it), as a line opened in the middle of a wrapped paragraph would split it; J joins those.
//
// The clipboard is the one register (MaxPad's): what is yanked or deleted goes onto it, and p pastes what it has; where
// a page may not read the clipboard, p pastes what Vim yanked or deleted last, in any editor of the page (`register`).

import { pos, paragraphText, SOFT_BREAK } from './model.js';
import { vimPattern, vimReplacement, replacementText } from './vimPattern.js';

const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === SOFT_BREAK || c === ' ';
const isWordCharacter = (c) => /[\p{L}\p{N}_]/u.test(c);

// The keys that are motions, alone; f, t, F and T take the character after them, g the key after it.
const MOTIONS = 'hljkwbeWBE0^$G{}%;,HML+-_ ';

// The motions that take whole lines, for an operator.
const LINEWISE = ['j', 'k', 'G', 'gg', '+', '-', '_', 'gj', 'gk'];

// What Vim yanked or deleted last, in any view of the page: its text, and whether it is whole lines (MaxPad's
// `_vimLinewiseText`), for p where the clipboard cannot be read, or has the same text.
let register = null;

// Whether two texts are the same, their line endings aside (a clipboard's may be CRLF).
const sameText = (a, b) => a.replace(/\r\n?/g, '\n') === b.replace(/\r\n?/g, '\n');

export class VimKeys {
    constructor(view) {
        this.view = view;
        this.mode = 'normal'; // ('normal', 'insert' or 'replace')
        this.pending = ''; // (the keys of a command not yet whole: "2", "g", "f", "d")
        this.message = null; // (what the last command said: a key that is no command), until the next key
        this.lastFind = null; // ({ kind, target }: the last f, t, F or T, which ; and , do again)
        this.lastChange = ''; // (the keys of the change made last, and what was typed after them: ".")
        this.lastInserted = '';
        this.recording = null; // (the keys of the change being made, while what is typed after them is remembered)
        this.inserted = '';
        this.overwriteBefore = false; // (overwrite mode as it was before R)
        // (V's: where it was pressed, and the cursor, which the motions move; the lines between them are selected)
        this.visualStart = null;
        this.visualCursor = null;
        // (Ctrl+V's: $ taking every line to its end, the column j and k keep, and what I, A or c types into at Escape)
        this.blockToEnd = false;
        this.blockColumn = 0;
        this.blockInsert = null;
        // (the ":" or "/" line being typed, its first character with it; the lines "'<,'>" stands for, which a Visual
        // mode selected when ":" was typed in it; the pattern looked for last, as Vim writes it; the last ":s")
        this.line = null;
        this.lastVisual = null;
        this.lastPattern = null;
        this.lastSubstitution = null;
    }

    /**
     * What a status bar says (MaxPad's `VimStatus`): the mode ("-- INSERT --"), with the keys of a command not yet whole
     * after it ("-- NORMAL -- 2d"), the ":" or "/" line being typed, or what the last command said.
     */
    get status() {
        if (this.line !== null) return this.line;
        if (this.message) return this.message;
        const mode = {
            insert: '-- INSERT --', replace: '-- REPLACE --', visual: '-- VISUAL --', 'visual-line': '-- VISUAL LINE --',
            'visual-block': '-- VISUAL BLOCK --',
        }[this.mode] ?? '-- NORMAL --';
        return this.pending ? `${mode} ${this.pending}` : mode;
    }

    // Whether the caret is a block over the character a command works on: in Normal mode, but while a line is typed.
    get blockCaret() {
        return this.mode === 'normal' && this.line === null;
    }

    // Whether text typed is Vim's: commands, or the ":" or "/" line's.
    get takesText() {
        return this.line !== null || !this._typing;
    }

    get _typing() {
        return this.mode === 'insert' || this.mode === 'replace';
    }

    get _visual() {
        return this.mode === 'visual' || this.mode === 'visual-line' || this.mode === 'visual-block';
    }

    _changed() {
        this.view._drawOverlay();
        this.view.dispatchEvent(new Event('vimstatuschange'));
    }

    // ---- The keyboard -----------------------------------------------------------------------------------------------

    /**
     * A key, before the view does what it does with it (MaxPad's `VimKey`): true if Vim took it. The letters and the
     * other characters come as text (`text`), as the keyboard types them.
     */
    key(e) {
        const view = this.view;
        if (!view.caret || view.paragraphs.length === 0) return false;
        const control = e.ctrlKey || e.metaKey;
        const escape = e.key === 'Escape' || (control && !e.altKey && e.key === '[');
        if (this.line !== null) { // (the ":" or "/" line: Enter does it, Backspace takes a key back, Escape leaves it)
            if (e.key === 'Enter') return this._do(() => this._runLine());
            if (e.key === 'Backspace') {
                return this._do(() => (this.line = this.line.length > 1 ? this.line.slice(0, -1) : null));
            }
            if (escape) return this._do(() => (this.line = null));
            return ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Delete'].includes(e.key);
        }
        if (this._typing) {
            if (escape) {
                this._leaveInsert();
                return true;
            }
            if (this.recording !== null && !control && !e.altKey) {
                // (what is typed is remembered for ".": Enter and Backspace with it; any other key ends the remembering)
                if (e.key === 'Enter') this.inserted += '\n';
                else if (e.key === 'Backspace' && this.inserted) this.inserted = this.inserted.slice(0, -1);
                else if (['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End',
                    'PageUp', 'PageDown'].includes(e.key)) this.recording = null;
            }
            return false;
        }
        if (escape) {
            const something = !!this.pending || !!this.message || !!view.selection || this._visual;
            this._toNormal();
            return something; // (an Escape with nothing to leave is the page's: its find bar's, say)
        }
        if (control && !e.altKey) {
            const key = e.key.toLowerCase();
            if (key === 'r') return this._do(() => this._times(this._count(), () => view.dispatchEvent(new Event('redo'))));
            // (a block: Vim's Ctrl+V, and its Ctrl+Q, where a page's Ctrl+V pastes -- the page's keys come first)
            if (key === 'v' || key === 'q') return this._do(() => this._toggleBlock());
            if (key === 'f' || key === 'd') return this._do(() => view._page(1, false));
            if (key === 'b' || key === 'u') return this._do(() => view._page(-1, false));
            return false;
        }
        if (e.altKey) return false;
        switch (e.key) {
            case 'Enter':
                this.type('+');
                return true;
            case 'Backspace':
                this.type('h');
                return true;
            case 'Delete':
                this.type('x');
                return true;
            case 'Tab':
                return !view.paragraphs[view.caret.paragraph]?.cell; // (no tab typed; a table's cell goes on)
            case 'ArrowLeft': case 'ArrowRight': case 'ArrowUp': case 'ArrowDown':
            case 'Home': case 'End': case 'PageUp': case 'PageDown': {
                this.pending = '';
                this.message = null;
                const motion = { ArrowLeft: 'h', ArrowRight: 'l', ArrowUp: 'k', ArrowDown: 'j', Home: '0', End: '$' }[e.key];
                if (this.mode === 'visual-block' && motion) return this._do(() => this._moveInBlock(motion, null));
                if (this._visual && motion && !e.shiftKey) return this._do(() => this._moveInVisual(motion, null));
                this._changed();
                return false; // (the arrows move as ever)
            }
            default:
                return false;
        }
    }

    /**
     * Text typed: true if Vim took it, as commands or onto the ":" or "/" line (anywhere but in Insert and Replace mode,
     * where it is typed). `replaced` is text just typed that it takes the place of (a script's: the view's `_type`).
     */
    text(text, replaced = '') {
        if (!this.takesText) {
            if (this.recording !== null) {
                if (this.inserted.endsWith(replaced)) {
                    this.inserted = this.inserted.slice(0, this.inserted.length - replaced.length);
                }
                this.inserted += text;
            }
            return false;
        }
        this.type(text);
        return true;
    }

    /** The keys of Vim commands, as if typed (MaxPad's `VimType`: a test's, and "." for the change made last). */
    type(keys) {
        for (const key of keys) {
            this.message = null;
            if (this.line !== null) {
                this.line += key;
                continue;
            }
            if (this._typing) {
                if (this.recording !== null) this.inserted += key; // (as text typed is: `text`)
                this._typeText(key);
                continue;
            }
            this.pending += key;
            const pending = this.pending;
            let result = 'invalid';
            this._do(() => (result = this._run(pending)));
            if (result !== 'incomplete' && this.pending === pending) this.pending = '';
            if (result === 'invalid' && !this.message) this.message = `${pending}: not a command here`;
        }
        this._changed();
    }

    // Something done with the view's own moves and commands: true, for a key.
    _do(action) {
        action();
        this._changed();
        return true;
    }

    // Text typed by a command (r, ~, what "." types again), as the keyboard types it: in place of a selection.
    _typeText(text) {
        for (const character of text) {
            if (character === '\n') {
                this.view._command('enter');
            } else {
                this.view._selectOverwritten(character); // (in Replace mode, over what follows, as a key types)
                this.view._command('insertText', character);
            }
        }
    }

    _times(count, action) {
        for (let i = 0; i < count; i++) action();
    }

    // The count typed before a command done from a key (Ctrl+R): the pending digits, which it uses up.
    _count() {
        const count = /^[1-9][0-9]*$/.test(this.pending) ? Math.min(100000, Number(this.pending)) : 1;
        this.pending = '';
        return count;
    }

    // ---- Modes ------------------------------------------------------------------------------------------------------

    // Insert (or Replace) mode, for the change whose keys are given (what "." does again, with what is typed before
    // Escape).
    _insert(change, replace = false) {
        this.mode = replace ? 'replace' : 'insert';
        this.pending = '';
        if (replace) {
            this.overwriteBefore = this.view.overwrite;
            this.view.overwrite = true;
        }
        this.recording = change;
        this.inserted = '';
    }

    // Escape in Insert mode: Normal mode, the caret on the character typed last, the change remembered for "."
    // (MaxPad's `VimLeaveInsert`).
    _leaveInsert() {
        if (this.mode === 'replace') this.view.overwrite = this.overwriteBefore;
        const typed = this.recording !== null ? this.inserted : null; // (null: the typing was left, an arrow)
        if (this.recording !== null) [this.lastChange, this.lastInserted] = [this.recording, this.inserted];
        this.recording = null;
        this.mode = 'normal';
        if (this.blockInsert) { // (I, A or c on a block: the others typed in too)
            this._typeOnBlock(typed);
            this._changed();
            return;
        }
        const caret = this.view.caret;
        if (caret && caret.index > this._lineStart(caret)) this.view.setCaret(pos(caret.paragraph, caret.index - 1));
        this._changed();
    }

    // Normal mode, from a Visual mode or a command typed so far: nothing selected, the caret on the character it was on
    // (the last selected, where it was the selection's end), or on V's cursor (MaxPad's `VimToNormal`); with
    // `keepSelection`, what is selected stays (after a search or a ":" command typed in a Visual mode).
    _toNormal(keepSelection = false) {
        const view = this.view;
        this.pending = '';
        this.message = null;
        const lines = this.mode === 'visual-line' || this.mode === 'visual-block';
        this.mode = 'normal';
        this.blockToEnd = false;
        if (keepSelection) {
            if (lines) this.visualStart = this.visualCursor = null;
        } else if (lines && this.visualCursor) view.setCaret(this._clamp(this.visualCursor), { scroll: false });
        else if (view.selection) {
            const { start, end } = view.selection, caret = view.caret;
            const atEnd = caret.paragraph === end.paragraph && caret.index === end.index;
            view.setCaret(atEnd ? this._before(end) : caret, { scroll: false });
        }
        this._changed();
    }

    // v and V (MaxPad's): characters selected, the one the caret is on to begin with, or whole lines, from where V was
    // pressed to the cursor; pressed again, Normal mode; one from the other, the same stretch selected the other way.
    _toVisual(lines) {
        const view = this.view, caret = view.caret, selection = view.selection;
        if (this.mode === (lines ? 'visual-line' : 'visual')) {
            this._toNormal();
            return;
        }
        if (lines) {
            const anchor = selection ? view.anchor : caret;
            const cursor = selection && view.caret.paragraph === selection.end.paragraph &&
                view.caret.index === selection.end.index ? this._before(selection.end) : caret;
            [this.visualStart, this.visualCursor] = [anchor, cursor];
            this.mode = 'visual-line';
            this._selectLines();
            return;
        }
        const fromLines = this.mode === 'visual-line';
        this.mode = 'visual';
        if (fromLines) { // (the characters from where V was pressed to the cursor, the cursor's too)
            const [from, to] = [this.visualStart, this.visualCursor];
            if (this._compare(to, from) >= 0) view.select(from, this._inLine(to, 1), { scroll: false });
            else view.select(this._inLine(from, 1), to, { scroll: false });
        } else if (!selection) {
            view.select(caret, this._inLine(caret, 1), { scroll: false });
        }
    }

    _compare(a, b) {
        return a.paragraph - b.paragraph || a.index - b.index;
    }

    _clamp(at) {
        const last = this.view.paragraphs.length - 1, paragraph = Math.max(0, Math.min(at.paragraph, last));
        return pos(paragraph, Math.max(0, Math.min(at.index, this._text(paragraph).length)));
    }

    // In Visual Line mode the lines from where V was pressed to the cursor are selected, whole (MaxPad's
    // `VimAfterVisualMove`).
    _selectLines() {
        const view = this.view, cursor = this._clamp(this.visualCursor), from = this._clamp(this.visualStart);
        if (this._compare(cursor, from) >= 0) {
            view.select(pos(from.paragraph, this._lineStart(from)), pos(cursor.paragraph, this._lineEnd(cursor)));
        } else {
            view.select(pos(from.paragraph, this._lineEnd(from)), pos(cursor.paragraph, this._lineStart(cursor)));
        }
    }

    // ---- Blocks (MaxPad's `VirtualTextView.VimBlock.cs`) --------------------------------------------------------------

    // Ctrl+V: a block, from where the selection began (or the caret) to the cursor; in one, Normal mode again.
    _toggleBlock() {
        const view = this.view, caret = view.caret;
        if (this.mode === 'visual-block') {
            this._toNormal();
            return;
        }
        let [start, cursor] = [caret, caret];
        if (this.mode === 'visual-line') [start, cursor] = [this.visualStart, this.visualCursor];
        else if (view.selection) {
            const end = view.selection.end, atEnd = caret.paragraph === end.paragraph && caret.index === end.index;
            [start, cursor] = [view.anchor, atEnd ? this._before(end) : caret];
        }
        this.pending = '';
        [this.visualStart, this.visualCursor] = [this._clamp(start), this._clamp(cursor)];
        [this.blockToEnd, this.blockColumn] = [false, this._column(this.visualCursor)];
        this.mode = 'visual-block';
        view.setCaret(this.visualCursor, { scroll: false });
        this._changed();
    }

    // A place's column: how far it is from the start of its line of the text.
    _column(at) {
        return at.index - this._textLineStart(at);
    }

    // The block (MaxPad's `VimBlock`): its lines of the text, top to bottom, each the place it starts at, and its
    // columns, from the first to the one after the last (Infinity: each line to its end, for $).
    _block() {
        const a = this._clamp(this.visualStart), b = this._clamp(this.visualCursor);
        const [top, bottom] = this._compare(a, b) <= 0 ? [a, b] : [b, a];
        const last = pos(bottom.paragraph, this._textLineStart(bottom));
        const lines = [];
        for (let line = pos(top.paragraph, this._textLineStart(top)); line; line = this._nextTextLine(line)) {
            lines.push(line);
            if (this._compare(line, last) >= 0) break;
        }
        const [ca, cb] = [this._column(a), this._column(b)];
        return { lines, left: Math.min(ca, cb), right: this.blockToEnd ? Infinity : Math.max(ca, cb) + 1 };
    }

    // A line's part of the block: its columns from `left` to `right`, as far as the line goes.
    _blockPart(line, left, right) {
        const start = this._textLineStart(line), end = this._textLineEnd(line);
        const from = Math.min(start + left, end), to = right === Infinity || right > end - start ? end : start + right;
        return { start: pos(line.paragraph, from), end: pos(line.paragraph, Math.max(from, to)) };
    }

    /** What the view draws of the block, while there is one: its part of each line. */
    blockRanges() {
        if (this.mode !== 'visual-block') return [];
        const { lines, left, right } = this._block();
        return lines.map((line) => this._blockPart(line, left, right)).filter((part) => part.end.index > part.start.index);
    }

    // A motion in a block: its cursor moved; j and k (+, -, the arrows) by the lines of the text, the column kept; $ every
    // line to its end.
    _moveInBlock(motion, count) {
        const view = this.view, times = count ?? 1;
        if (['j', 'k', '+', '-', 'gj', 'gk'].includes(motion)) {
            let on = this._clamp(this.visualCursor);
            for (let i = 0; i < times; i++) {
                const next = motion === 'k' || motion === 'gk' || motion === '-' ? this._previousTextLineEnd(on) : this._nextTextLine(on);
                if (!next) break;
                on = pos(next.paragraph, this._textLineStart(next));
            }
            const start = this._textLineStart(on), last = Math.max(start, this._textLineEnd(on) - 1);
            this.visualCursor = pos(on.paragraph, this.blockToEnd ? last : Math.min(start + this.blockColumn, last));
        } else {
            view.setCaret(this._clamp(this.visualCursor), { scroll: false });
            this._move(motion, count);
            this.visualCursor = view.caret;
            [this.blockColumn, this.blockToEnd] = [this._column(this.visualCursor), motion === '$'];
        }
        view.setCaret(this._clamp(this.visualCursor), { scroll: false });
    }

    // d, x, y and c (D and C to the lines' ends; X, Y and S the block's lines, whole) on the block (MaxPad's
    // `VimOperateOnBlock`): its part of each line yanked, as a block, and taken out (from the last line, so that the
    // ones before stay where they are); c then types at the column, which Escape types in the others.
    _operateOnBlock(key, change) {
        const view = this.view;
        const { lines, left } = this._block();
        let { right } = this._block();
        if ('XYS'.includes(key)) {
            this.blockToEnd = false;
            this._operate(key === 'X' ? 'd' : key === 'Y' ? 'y' : 'c', true, key === 'S' ? change : null, lines[0],
                pos(lines.at(-1).paragraph, this._textLineEnd(lines.at(-1))));
            return 'done';
        }
        if (key === 'D' || key === 'C') right = Infinity;
        const parts = lines.map((line) => this._blockPart(line, left, right));
        const into = lines.filter((line, i) => i === 0 || this._textLineEnd(line) - this._textLineStart(line) > left)
            .map((line) => this._lineKey(line)); // (the lines c types into, before the block is taken out)
        const op = key === 'y' ? 'y' : 'csC'.includes(key) ? 'c' : 'd';
        const topLeft = parts[0].start;
        this.mode = 'normal';
        this.blockToEnd = false;
        [this.lastChange, this.lastInserted] = ['', '']; // (a block's change is not done again by ".")
        if (view.readOnly && op !== 'y') {
            view.setCaret(topLeft);
            return 'done';
        }
        if (parts.some((part) => part.end.index > part.start.index)) {
            const text = parts.map((part) => this._text(part.start.paragraph).slice(part.start.index, part.end.index)).join('\n');
            register = { text, lines: false, block: true };
            const clipboard = view.clipboard ?? globalThis.navigator?.clipboard;
            clipboard?.writeText?.(text)?.catch?.(() => {});
        }
        if (op === 'y') {
            view.setCaret(topLeft);
            return 'done';
        }
        for (let i = parts.length - 1; i >= 0; i--) {
            if (parts[i].end.index === parts[i].start.index) continue;
            view.select(parts[i].start, parts[i].end, { scroll: false });
            view._command('delete');
        }
        view.setCaret(this._clamp(topLeft));
        if (op === 'c') this._blockInsert(into, left, key === 'C', false, change);
        return 'done';
    }

    // A line as a paragraph and its line in it (which an edit of the lines before it does not move); and back.
    _lineKey(at) {
        const text = this._text(at.paragraph), start = this._textLineStart(at);
        let line = 0;
        for (let i = 0; i < start; i++) if (text[i] === SOFT_BREAK) line++;
        return { paragraph: at.paragraph, line };
    }

    _lineAtKey({ paragraph, line }) {
        if (paragraph >= this.view.paragraphs.length) return null;
        const text = this._text(paragraph);
        let at = 0;
        for (let i = 0; i < line; i++) {
            const next = text.indexOf(SOFT_BREAK, at);
            if (next < 0) return null;
            at = next + 1;
        }
        return pos(paragraph, at);
    }

    // I, A or c on the block: typing in its first line at the column (or the line's end), which Escape then types in the
    // others (`_typeOnBlock`); a first line too short for A filled out with spaces (MaxPad's `VimBlockInsert`).
    _blockInsert(lines, column, atEnd, pad, change) {
        const first = this._lineAtKey(lines[0]) ?? this.view.caret;
        const start = this._textLineStart(first), end = this._textLineEnd(first);
        if (atEnd || start + column > end) {
            this._go(pos(first.paragraph, end));
            if (!atEnd && pad) this._typeText(' '.repeat(start + column - end));
        } else {
            this._go(pos(first.paragraph, start + column));
        }
        this._insert(change);
        this.blockInsert = { others: lines.slice(1), column, atEnd, pad };
    }

    // Escape after I, A or c on a block: what was typed in the first line typed in the others (nothing if it ran onto
    // lines of its own, or the typing was left by an arrow), the caret where the typing began (MaxPad's `VimTypeOnBlock`).
    _typeOnBlock(typed) {
        const { others, column, atEnd, pad } = this.blockInsert;
        this.blockInsert = null;
        [this.lastChange, this.lastInserted] = ['', ''];
        const caret = this.view.caret;
        if (typed && !typed.includes('\n')) {
            for (const key of others) {
                const line = this._lineAtKey(key);
                if (!line) continue;
                const start = line.index, end = this._textLineEnd(line);
                if (atEnd) this._go(pos(line.paragraph, end));
                else if (start + column <= end) this._go(pos(line.paragraph, start + column));
                else if (pad) {
                    this._go(pos(line.paragraph, end));
                    this._typeText(' '.repeat(start + column - end));
                } else continue;
                this._typeText(typed);
            }
        }
        this._go(this._clamp(pos(caret.paragraph, Math.max(0, caret.index - (typed?.length ?? 0)))));
    }

    // r, ~, u and U on the block: its characters replaced, or their case changed.
    _changeBlock(change) {
        const view = this.view, { lines, left, right } = this._block();
        if (view.readOnly) return;
        for (const line of lines) {
            const part = this._blockPart(line, left, right);
            const text = this._text(line.paragraph).slice(part.start.index, part.end.index);
            const changed = change(text);
            if (!text || changed === text) continue;
            view.select(part.start, part.end, { scroll: false });
            this._typeText(changed);
        }
        const top = this._blockPart(lines[0], left, right).start;
        this.mode = 'normal';
        this.blockToEnd = false;
        view.setCaret(top);
    }

    // A motion in a Visual mode (MaxPad's `VimMoveInVisual`): in Visual mode it moves the selection's end; in Visual
    // Line mode the cursor, from where it was, and the lines from where V was pressed to it are selected after.
    _moveInVisual(motion, count) {
        const view = this.view;
        if (this.mode === 'visual-line') {
            view.setCaret(this._clamp(this.visualCursor), { scroll: false });
            this._move(motion, count);
            this.visualCursor = view.caret;
            this._selectLines();
        } else {
            this._move(motion, count, true);
        }
    }

    // ---- Lines and characters ---------------------------------------------------------------------------------------

    _text(paragraph) {
        return paragraphText(this.view.paragraphs[paragraph]);
    }

    // Where the line of the text a place is on starts and ends: the paragraph's edges, or the breaks in it either side.
    _textLineStart(at) {
        const text = this._text(at.paragraph), index = Math.min(at.index, text.length);
        return index === 0 ? 0 : text.lastIndexOf(SOFT_BREAK, index - 1) + 1;
    }

    _textLineEnd(at) {
        const text = this._text(at.paragraph);
        const end = text.indexOf(SOFT_BREAK, Math.min(at.index, text.length));
        return end < 0 ? text.length : end;
    }

    // The line on the screen a place is on (MaxPad's `VimScreenLineOf`): where it starts, where its text ends (but for
    // the last line of a line of the text, without the white space it wraps at), where the next starts, and whether it
    // is the first and the last of its line of the text. The view's Home and End find its edges.
    _screenLine(at) {
        const view = this.view, text = this._text(at.paragraph);
        const textStart = this._textLineStart(at), textEnd = this._textLineEnd(at);
        const startAt = view._lineEdge(at, -1), endAt = view._lineEdge(at, 1);
        const start = startAt.paragraph === at.paragraph ? Math.max(textStart, Math.min(startAt.index, at.index)) : textStart;
        const next = endAt.paragraph === at.paragraph ? Math.min(Math.max(endAt.index, at.index), textEnd) : textEnd;
        const last = next >= textEnd;
        let end = next;
        while (!last && end > start && isSpace(text[end - 1])) end--;
        return { start, end, next, first: start === textStart, last };
    }

    _lineStart(at) {
        return this._screenLine(at).start;
    }

    _lineEnd(at) {
        return this._screenLine(at).end;
    }

    // The first place of a line that is not white space (its end, if it is all white space).
    _firstNonBlank(at) {
        const text = this._text(at.paragraph), { start, end } = this._screenLine(at);
        let index = start;
        while (index < end && isSpace(text[index])) index++;
        return index;
    }

    // The character after a place; a line's end is "\n".
    _charAt(at) {
        return at.index < this._lineEnd(at) ? this._text(at.paragraph)[at.index] : '\n';
    }

    // The same of the line of the text.
    _textCharAt(at) {
        const text = this._text(at.paragraph);
        return at.index < text.length && text[at.index] !== SOFT_BREAK ? text[at.index] : '\n';
    }

    // A place moved by characters, never out of its line.
    _inLine(at, delta) {
        const { start, end } = this._screenLine(at);
        return pos(at.paragraph, Math.max(start, Math.min(end, at.index + delta)));
    }

    // One character on, or back, over the ends of the paragraphs.
    _step(at, direction) {
        return this.view._charMove(at, direction);
    }

    _before(at) {
        return at.index > this._lineStart(at) ? pos(at.paragraph, at.index - 1) : at;
    }

    // The caret put at a place, or with `extend` the selection's end (from where it began).
    _go(target, extend = false) {
        const view = this.view;
        if (extend) view.select(view.anchor ?? view.caret, target, { scroll: false });
        else view.setCaret(target);
    }

    // The start of the line of the text after the one a place is on; null on the last.
    _nextTextLine(at) {
        const end = this._textLineEnd(at);
        if (end < this._text(at.paragraph).length) return pos(at.paragraph, end + 1);
        const paragraph = this.view._shownFrom(at.paragraph + 1, 1);
        return paragraph < this.view.paragraphs.length ? pos(paragraph, 0) : null;
    }

    // The end of the line of the text before the one a place is on; null on the first.
    _previousTextLineEnd(at) {
        const start = this._textLineStart(at);
        if (start > 0) return pos(at.paragraph, start - 1);
        const paragraph = this.view._shownFrom(at.paragraph - 1, -1);
        return paragraph >= 0 ? pos(paragraph, this._text(paragraph).length) : null;
    }

    // The same of Vim's lines, on the screen: the next line of a wrapped line of the text, or the end of the one before.
    _nextLine(at) {
        const line = this._screenLine(at);
        return line.last ? this._nextTextLine(at) : pos(at.paragraph, line.next);
    }

    _previousLineEnd(at) {
        const line = this._screenLine(at);
        if (line.first) return this._previousTextLineEnd(at);
        const before = pos(at.paragraph, line.start - 1); // (on the line before: the white space it wraps at)
        return pos(at.paragraph, this._screenLine(before).end);
    }

    // ---- Commands ---------------------------------------------------------------------------------------------------

    // A count at `at` of the keys: [the count or null, where it ends].
    _readCount(keys, at) {
        const start = at;
        while (at < keys.length && /[0-9]/.test(keys[at]) && (at > start || keys[at] !== '0')) at++;
        return [at > start ? Math.min(100000, Math.max(1, Number(keys.slice(start, at)))) : null, at];
    }

    // The motion, or after an operator the text object, that starts at `at`: [its keys, 'done', 'incomplete' or
    // 'invalid'].
    _readMotion(keys, at, operatorPending) {
        if (at >= keys.length) return ['', 'incomplete'];
        const key = keys[at];
        if (MOTIONS.includes(key)) return [key, 'done'];
        if ('fFtT'.includes(key)) return at + 1 < keys.length ? [keys.slice(at, at + 2), 'done'] : ['', 'incomplete'];
        if (key === 'g') {
            if (at + 1 >= keys.length) return ['', 'incomplete'];
            return 'gjk_'.includes(keys[at + 1]) ? [keys.slice(at, at + 2), 'done'] : ['', 'invalid'];
        }
        if ((key === 'i' || key === 'a') && operatorPending) {
            if (at + 1 >= keys.length) return ['', 'incomplete'];
            return 'wWp"\'`()b[]{}B<>'.includes(keys[at + 1]) ? [keys.slice(at, at + 2), 'done'] : ['', 'invalid'];
        }
        return ['', 'invalid'];
    }

    // Does the command the keys make, if they make one: 'done', 'incomplete' (more keys are wanted) or 'invalid'.
    _run(keys) {
        const [count, at] = this._readCount(keys, 0);
        if (at >= keys.length) return 'incomplete';
        const key = keys[at];
        const times = count ?? 1;
        // (an operator: with a motion or an object, or doubled for lines; and the synonyms, as what they stand for)
        const visual = this._visual || (!!this.view.selection && this.mode === 'normal');
        if ('dcyxXDCsSY'.includes(key) && visual) { // (on what is selected: MaxPad's)
            if (at + 1 < keys.length) return 'invalid';
            if (this.mode === 'visual-block') return this._operateOnBlock(key, keys);
            const op = 'dxXD'.includes(key) ? 'd' : 'yY'.includes(key) ? 'y' : 'c';
            const lines = this.mode === 'visual-line' || 'DXSCY'.includes(key);
            const selection = this.view.selection;
            const range = selection ?? (this.mode === 'visual-line'
                ? [this._clamp(this.visualStart), this._clamp(this.visualCursor)].sort((a, b) => this._compare(a, b))
                : null);
            const [from, to] = Array.isArray(range) ? range : range ? [range.start, range.end] : [this.view.caret, this.view.caret];
            this._operate(op, lines, op === 'y' ? null : keys, from, to);
            if (!this._typing) this._afterVisual();
            return 'done';
        }
        if ('dcyxXDCsSY'.includes(key)) {
            const synonyms = { x: 'dl', X: 'dh', D: 'd$', C: 'c$', s: 'cl', S: 'cc', Y: 'yy' };
            const full = synonyms[key] ?? key + keys.slice(at + 1);
            if (synonyms[key] && at + 1 < keys.length) return 'invalid'; // (a synonym takes no more keys)
            return this._operator(full, times, keys);
        }
        const [motion, read] = this._readMotion(keys, at, this._visual);
        if (read === 'incomplete') return 'incomplete';
        if (read === 'done') {
            if (at + motion.length !== keys.length) return 'invalid';
            if (motion.length === 2 && (motion[0] === 'i' || motion[0] === 'a')) { // (a text object, selected)
                if (this.mode === 'visual-block') return 'invalid'; // (no text object of a block here)
                const object = this._object(motion);
                if (!object) return 'invalid';
                this.view.select(object.from, object.to, { scroll: false });
                if (object.lines) {
                    [this.mode, this.visualStart, this.visualCursor] = ['visual-line', object.from, this._before(object.to)];
                } else if (this.mode === 'visual-line') {
                    this.mode = 'visual';
                }
                return 'done';
            }
            if ('fFtT'.includes(motion[0]) && motion.length === 2) this.lastFind = { kind: motion[0], target: motion[1] };
            if (this.mode === 'visual-block') this._moveInBlock(motion, count);
            else if (this._visual) this._moveInVisual(motion, count);
            else this._move(motion, count); // (nowhere to go: nothing done, as MaxPad's)
            return 'done';
        }
        return this._simple(key, keys, at + 1, times, count);
    }

    // The commands that are neither an operator nor a motion.
    _simple(key, keys, at, times, count) {
        const view = this.view, caret = view.caret, whole = at === keys.length;
        const shared = this._shared(key, keys, at, times);
        if (shared) return shared;
        if (this.mode === 'visual-block') {
            const block = this._block();
            const flip = (text) => [...text].map((c) => (c.toUpperCase() === c ? c.toLowerCase() : c.toUpperCase())).join('');
            switch (key) {
                case 'I': case 'A':
                    if (!whole) return 'invalid';
                    this.mode = 'normal';
                    this._blockInsert(block.lines.map((line) => this._lineKey(line)),
                        key === 'I' ? block.left : block.right === Infinity ? 0 : block.right, key === 'A' && this.blockToEnd,
                        key === 'A', '');
                    this.blockToEnd = false;
                    return 'done';
                case 'r':
                    if (whole) return 'incomplete';
                    if (at + 1 !== keys.length) return 'invalid';
                    this._changeBlock((text) => keys[at].repeat([...text].length));
                    return 'done';
                case '~': case 'u': case 'U':
                    if (!whole) return 'invalid';
                    this._changeBlock(key === '~' ? flip : key === 'u' ? (text) => text.toLowerCase() : (text) => text.toUpperCase());
                    return 'done';
                case 'o': // (the opposite corner)
                    if (!whole) return 'invalid';
                    [this.visualStart, this.visualCursor] = [this.visualCursor, this.visualStart];
                    this.blockColumn = this._column(this.visualCursor);
                    view.setCaret(this._clamp(this.visualCursor), { scroll: false });
                    return 'done';
                case 'O': { // (the other corner on the same line)
                    if (!whole) return 'invalid';
                    const [start, cursor] = [this.visualStart, this.visualCursor];
                    const columnOf = (line, column) => pos(line.paragraph, this._textLineStart(line) + column);
                    this.visualStart = this._clamp(columnOf(start, this._column(cursor)));
                    this.visualCursor = this._clamp(columnOf(cursor, this._column(start)));
                    this.blockColumn = this._column(this.visualCursor);
                    view.setCaret(this.visualCursor, { scroll: false });
                    return 'done';
                }
                case 'v': case 'V':
                    if (!whole) return 'invalid';
                    this._toNormal();
                    this._toVisual(key === 'V');
                    return 'done';
                default:
                    return 'invalid';
            }
        }
        if (this._visual || (view.selection && this.mode === 'normal')) {
            switch (key) {
                case 'v': case 'V':
                    if (!whole) return 'invalid';
                    this._toVisual(key === 'V');
                    return 'done';
                case 'o': // (the other end of the selection)
                    if (!whole) return 'invalid';
                    if (this.mode === 'visual-line') {
                        [this.visualStart, this.visualCursor] = [this.visualCursor, this.visualStart];
                        this._selectLines();
                    } else if (view.selection) {
                        view.select(view.caret, view.anchor, { scroll: false });
                    }
                    return 'done';
                case 'p': case 'P': // (what is selected, replaced by what the clipboard has)
                    if (!whole) return 'invalid';
                    this._paste(true, 1, true);
                    this._afterVisual();
                    return 'done';
                case 'J': {
                    if (!whole) return 'invalid';
                    const { start, end } = view.selection ?? { start: caret, end: caret };
                    let lines = 0;
                    for (let line = start; line && this._compare(line, end) < 0; line = this._nextTextLine(line)) lines++;
                    view.setCaret(start, { scroll: false });
                    this._times(Math.max(1, lines - 1), () => this._join());
                    this._afterVisual();
                    return 'done';
                }
                default:
                    break;
            }
        }
        switch (key) {
            case 'v': case 'V':
                if (!whole) return 'invalid';
                this._toVisual(key === 'V');
                return 'done';
            case 'i':
                if (!whole) return 'invalid';
                this._insert(keys);
                return 'done';
            case 'a':
                if (!whole) return 'invalid';
                this._go(this._inLine(caret, 1));
                this._insert(keys);
                return 'done';
            case 'I':
                if (!whole) return 'invalid';
                this._go(pos(caret.paragraph, this._firstNonBlank(caret)));
                this._insert(keys);
                return 'done';
            case 'A':
                if (!whole) return 'invalid';
                this._go(pos(caret.paragraph, this._lineEnd(caret)));
                this._insert(keys);
                return 'done';
            case 'o': // (below the line of the text: one opened in a wrapped paragraph would split it)
                if (!whole) return 'invalid';
                this._go(pos(caret.paragraph, this._textLineEnd(caret)));
                view._command('enter');
                this._insert(keys);
                return 'done';
            case 'O':
                if (!whole) return 'invalid';
                this._openAbove();
                this._insert(keys);
                return 'done';
            case 'R':
                if (!whole) return 'invalid';
                this._insert(keys, true);
                return 'done';
            case 'r': {
                if (whole) return 'incomplete';
                if (at + 1 !== keys.length) return 'invalid';
                if (view.readOnly) return 'done';
                for (let i = 0; i < times && this._charAt(view.caret) !== '\n'; i++) {
                    const on = view.caret;
                    view.select(on, this._inLine(on, 1), { scroll: false });
                    this._typeText(keys[at]);
                }
                this._go(this._inLine(view.caret, -1));
                [this.lastChange, this.lastInserted] = [keys, ''];
                return 'done';
            }
            case '~':
                if (!whole) return 'invalid';
                for (let i = 0; i < times && this._charAt(view.caret) !== '\n'; i++) {
                    const on = view.caret, next = this._inLine(on, 1);
                    const character = this._text(on.paragraph).slice(on.index, next.index);
                    const upper = character.toUpperCase(), other = upper === character ? character.toLowerCase() : upper;
                    if (other === character || view.readOnly) {
                        this._go(next);
                    } else {
                        view.select(on, next, { scroll: false });
                        this._typeText(other);
                    }
                }
                [this.lastChange, this.lastInserted] = [keys, ''];
                return 'done';
            case 'p': case 'P':
                if (!whole) return 'invalid';
                this._paste(key === 'p', times);
                [this.lastChange, this.lastInserted] = [keys, ''];
                return 'done';
            case 'J':
                if (!whole) return 'invalid';
                this._times(Math.max(1, times - 1), () => this._join());
                [this.lastChange, this.lastInserted] = [keys, ''];
                return 'done';
            case 'u':
                if (!whole) return 'invalid';
                this._times(times, () => view.dispatchEvent(new Event('undo')));
                return 'done';
            case '.':
                if (!whole) return 'invalid';
                this._repeatChange(count);
                return 'done';
            case 'z':
                if (whole) return 'incomplete';
                if (at + 1 !== keys.length) return 'invalid';
                return this._scroll(keys[at]);
            default:
                if ('mq@"\'`><=!&KU'.includes(key)) this.message = `${key}: not supported`;
                return 'invalid';
        }
    }

    // After a command on what was selected: Normal mode, nothing selected.
    _afterVisual() {
        this.mode = 'normal';
        this.visualStart = this.visualCursor = null;
    }

    // O: a paragraph opened before the line of the text, the caret in it.
    _openAbove() {
        const view = this.view, caret = view.caret;
        this._go(pos(caret.paragraph, this._textLineStart(caret)));
        view._command('enter');
        const above = this._previousTextLineEnd(view.caret);
        if (above) this._go(above);
    }

    // d, c or y with what follows it: itself again (lines), a motion or a text object, with a count either side
    // (MaxPad's `VimOperator`).
    _operator(keys, times, typed) {
        const view = this.view, op = keys[0];
        const [second, at] = this._readCount(keys, 1);
        if (at >= keys.length) return 'incomplete';
        const count = times * (second ?? 1);
        const caret = view.caret;
        const change = op === 'y' ? null : typed;
        if (keys[at] === op) { // (dd, cc, yy: this line, and the lines after it for a count)
            if (at + 1 !== keys.length) return 'invalid';
            let last = caret;
            for (let i = 1; i < count; i++) last = this._nextLine(last) ?? last;
            this._operate(op, true, change, pos(caret.paragraph, this._lineStart(caret)), pos(last.paragraph, this._lineEnd(last)));
            return 'done';
        }
        const [motion, read] = this._readMotion(keys, at, true);
        if (read !== 'done') return read;
        if (at + motion.length !== keys.length) return 'invalid';
        if ((motion[0] === 'i' || motion[0] === 'a') && motion.length === 2) {
            const object = this._object(motion);
            if (!object) return 'invalid';
            this._operate(op, object.lines, change, object.from, object.to);
            return 'done';
        }
        // (cw changes to the end of the word, not into the room after it: as Vim has it)
        let move = motion;
        if (op === 'c' && (move === 'w' || move === 'W') && !isSpace(this._charAt(caret))) move = move === 'w' ? 'e' : 'E';
        if ('fFtT'.includes(move[0]) && move.length === 2) this.lastFind = { kind: move[0], target: move[1] };
        view.setCaret(caret, { scroll: false });
        if (!this._move(move, second === null && times === 1 ? null : count, true, true)) {
            view.setCaret(caret, { scroll: false });
            return 'done'; // (nowhere to go: nothing to do)
        }
        const linewise = LINEWISE.includes(move);
        let from, to;
        if (linewise) {
            const a = caret, b = view.caret;
            const [first, end] = a.paragraph < b.paragraph || (a.paragraph === b.paragraph && a.index <= b.index) ? [a, b] : [b, a];
            [from, to] = [pos(first.paragraph, this._lineStart(first)), pos(end.paragraph, this._lineEnd(end))];
        } else {
            const selection = view.selection;
            if (!selection) {
                view.setCaret(caret, { scroll: false });
                return 'done';
            }
            [from, to] = [selection.start, selection.end];
        }
        this._operate(op, linewise, change, from, to);
        return 'done';
    }

    // d, c or y on [from, to) (MaxPad's `VimOperateOnSelection`). Whole lines are yanked as their text, and a deletion
    // takes the break that ends them too (the one before them, for the last lines), so that no empty line is left; a
    // change leaves one, to type in. What is yanked or deleted goes onto the clipboard, and into `register`.
    _operate(op, lines, change, from, to) {
        const view = this.view;
        let start = from, end = to;
        if (lines) {
            start = pos(start.paragraph, this._lineStart(start));
            end = pos(end.paragraph, this._lineEnd(end));
        }
        view.select(start, end, { scroll: false });
        const empty = start.paragraph === end.paragraph && start.index === end.index;
        this.mode = 'normal';
        if (view.readOnly && op !== 'y') {
            view.setCaret(start);
            return;
        }
        if (!empty) this._yank(lines);
        if (op === 'y') {
            view.setCaret(start);
            return;
        }
        if (op === 'c') {
            if (!empty) view._command('delete');
            this._insert(change);
            return;
        }
        if (lines) {
            // (the lines, and the break after them -- or, for the last lines, the one before; for the last lines on the
            // screen of a wrapped line of the text, the white space it wraps at before them, the line of the text staying)
            let before = start, after;
            if (start.index > this._textLineStart(start) && end.index === this._textLineEnd(end)) {
                before = this._previousLineEnd(start) ?? start;
                after = end;
            } else {
                after = this._nextLine(end) ?? end;
                const atEnd = after.paragraph === end.paragraph && after.index === end.index;
                if (atEnd) before = this._previousLineEnd(start) ?? start;
            }
            view.select(before, after, { scroll: false });
            if (view.selection) view._command('delete');
            const caret = view.caret;
            this._go(pos(caret.paragraph, this._firstNonBlank(pos(caret.paragraph, this._lineStart(caret)))));
        } else if (!empty) {
            view._command('delete');
        }
        if (change !== null) [this.lastChange, this.lastInserted] = [change, ''];
    }

    // What is selected put onto the clipboard and into `register`: the text as the page copies it (its Markdown kept by
    // the page's copy, which a paste of the same text takes back).
    _yank(lines) {
        const view = this.view;
        const copied = view._copied();
        if (!copied?.text) return;
        register = { text: copied.text, lines };
        const clipboard = view.clipboard ?? globalThis.navigator?.clipboard;
        clipboard?.writeText?.(copied.text)?.catch?.(() => {}); // (where the page may not write it: the register alone)
    }

    // A text object at the caret (MaxPad's `VimObject`): { from, to, lines }. iw and aw are the word (with the white
    // space after it, or before it where there is none after); ip and ap the paragraph, whole; the others what is
    // between a pair of marks round the caret, or the next pair in the line, without them (i) or with them (a).
    _object(keys) {
        const caret = this.view.caret, text = this._text(caret.paragraph);
        const lineStart = this._textLineStart(caret), lineEnd = this._textLineEnd(caret); // (as %: the line of the text)
        const around = keys[0] === 'a', kind = keys[1];
        const at = (index) => pos(caret.paragraph, index);
        if (kind === 'p') return { from: at(0), to: at(text.length), lines: true };
        if (kind === 'w' || kind === 'W') {
            if (lineEnd === lineStart) return null;
            const index = Math.min(caret.index, Math.max(lineStart, lineEnd - 1));
            const classOf = (i) => this._classOf(text[i], kind === 'W');
            const own = classOf(index);
            let from = index, to = index + 1;
            while (from > lineStart && classOf(from - 1) === own) from--;
            while (to < lineEnd && classOf(to) === own) to++;
            if (around) {
                let after = to;
                while (after < lineEnd && isSpace(text[after]) && own !== 0) after++;
                if (after === to) while (from > lineStart && isSpace(text[from - 1]) && own !== 0) from--;
                to = after;
            }
            return { from: at(from), to: at(to), lines: false };
        }
        const pairs = { '(': '()', ')': '()', b: '()', '[': '[]', ']': '[]', '{': '{}', '}': '{}', B: '{}', '<': '<>', '>': '<>' };
        const [open, close] = pairs[kind] ?? [kind, kind];
        let first = -1, second = -1;
        if (open === close) { // (quotes: the pair the caret is in, or the next one in the line)
            const marks = [];
            for (let i = lineStart; i < lineEnd; i++) if (text[i] === open) marks.push(i);
            for (let i = 0; i + 1 < marks.length; i += 2) {
                if (caret.index <= marks[i + 1]) {
                    [first, second] = [marks[i], marks[i + 1]];
                    break;
                }
            }
            if (first < 0) return null;
        } else {
            let depth = 0;
            for (let i = Math.min(caret.index, lineEnd - 1); i >= lineStart; i--) {
                if (text[i] === close && i !== caret.index) depth++;
                else if (text[i] === open && depth-- === 0) {
                    first = i;
                    break;
                }
            }
            if (first < 0) return null;
            depth = 0;
            for (let i = first + 1; i < lineEnd; i++) {
                if (text[i] === open) depth++;
                else if (text[i] === close && depth-- === 0) {
                    second = i;
                    break;
                }
            }
            if (second < 0) return null;
        }
        return around ? { from: at(first), to: at(second + 1), lines: false } : { from: at(first + 1), to: at(second), lines: false };
    }

    // p and P (MaxPad's `VimPaste`): what the clipboard has, after the caret or before it; whole lines (what Vim yanked
    // as lines) below the line of the text or above it. The clipboard is read as a page reads it, which a browser may
    // ask about once; where it cannot be read, `register` is pasted.
    async _paste(after, times, over = false) {
        const view = this.view;
        let text = null;
        try {
            const clipboard = view.clipboard ?? globalThis.navigator?.clipboard;
            text = (await clipboard?.readText?.()) ?? null;
        } catch {
            text = null;
        }
        if (!text) text = register?.text ?? null;
        if (!text || !view.caret || view.readOnly) return;
        if (over) { // (in a Visual mode: in place of what is selected)
            view._command('paste', text, { html: null, markdown: null, plain: false });
            this._changed();
            return;
        }
        const lines = !!register?.lines && sameText(text, register.text);
        for (let i = 0; i < times; i++) {
            const caret = view.caret;
            if (lines) {
                if (after) {
                    this._go(pos(caret.paragraph, this._textLineEnd(caret)));
                    view._command('enter');
                } else {
                    this._openAbove();
                }
                const line = view.caret;
                view._command('paste', text, { html: null, markdown: null, plain: false });
                this._go(pos(line.paragraph, this._firstNonBlank(pos(line.paragraph, 0))));
            } else {
                if (after) this._go(this._inLine(caret, 1));
                view._command('paste', text, { html: null, markdown: null, plain: false });
                this._go(this._inLine(view.caret, -1));
            }
        }
        this._changed();
    }

    // J: the next line of the text joined to this one, a space between them (MaxPad's `VimJoin`).
    _join() {
        const view = this.view, caret = view.caret;
        const end = pos(caret.paragraph, this._textLineEnd(caret));
        if (!this._nextTextLine(end) || view.readOnly) return;
        this._go(end);
        view._command('delete');
        let joined = view.caret;
        while (this._textCharAt(joined) === ' ' || this._textCharAt(joined) === '\t') { // (what the next line began with)
            view.select(joined, pos(joined.paragraph, joined.index + 1), { scroll: false });
            view._command('delete');
            joined = view.caret;
        }
        const text = this._text(joined.paragraph), lineStart = this._textLineStart(joined);
        const spaceBefore = joined.index > lineStart && isSpace(text[joined.index - 1]);
        if (!spaceBefore && this._textCharAt(joined) !== '\n' && joined.index > lineStart) {
            this._typeText(' ');
            this._go(pos(view.caret.paragraph, view.caret.index - 1));
        }
    }

    // ".": the change made last, again -- its keys, what was typed after them, and Escape (MaxPad's `VimRepeatChange`).
    _repeatChange(count) {
        if (!this.lastChange) return;
        let keys = this.lastChange;
        const inserted = this.lastInserted;
        if (count !== null) keys = String(count) + keys.slice(this._readCount(keys, 0)[1]); // (in place of its own)
        this.pending = '';
        for (const key of keys) {
            this.pending += key;
            if (this._run(this.pending) !== 'incomplete') this.pending = '';
        }
        if (this._typing) {
            this._typeText(inserted);
            this.recording = null;
            this._leaveInsert();
        }
        [this.lastChange, this.lastInserted] = [keys, inserted];
    }

    // A motion (MaxPad's `VimMove`): the caret moved, `count` times, or with `extend` the selection's end. For an
    // operator (`taking`), a motion that takes the character it lands on (e, f, t, %) lands after it, and w on a line's
    // last word stops at the line's end. False where there was nowhere to go.
    _move(motion, count, extend = false, taking = false) {
        const view = this.view, start = view.caret, times = count ?? 1;
        const repeat = (action) => this._times(times, action);
        switch (motion) {
            case 'h':
                this._go(this._inLine(start, -times), extend);
                break;
            case 'l': case ' ':
                this._go(this._inLine(start, times), extend);
                break;
            case 'j': case 'gj':
                repeat(() => view._vertical(1, extend));
                break;
            case 'k': case 'gk':
                repeat(() => view._vertical(-1, extend));
                break;
            case '+': case '-': case '_': {
                let line = start;
                for (let i = motion === '_' ? 1 : 0; i < times; i++) {
                    const next = motion === '-' ? this._previousLineEnd(line) : this._nextLine(line);
                    if (!next) break;
                    line = next;
                }
                this._go(pos(line.paragraph, this._firstNonBlank(line)), extend);
                break;
            }
            case 'w': case 'W': {
                let target = start;
                for (let i = 0; i < times; i++) target = this._wordStart(target, motion === 'W');
                // (an operator stops at the end of the line the last word is on: dw on a line's last word leaves the break)
                const offLine = target.paragraph !== start.paragraph || target.index > this._lineEnd(start);
                if (taking && offLine && times === 1) target = pos(start.paragraph, this._lineEnd(start));
                this._go(target, extend);
                break;
            }
            case 'b': case 'B': {
                let target = start;
                for (let i = 0; i < times; i++) target = this._wordBack(target, motion === 'B');
                this._go(target, extend);
                break;
            }
            case 'e': case 'E': {
                let target = start;
                for (let i = 0; i < times; i++) {
                    target = this._wordEnd(i === 0 && taking && !view.selection ? target : this._step(target, 1), motion === 'E');
                }
                this._go(taking ? target : this._before(target), extend);
                break;
            }
            case '0':
                this._go(pos(start.paragraph, this._lineStart(start)), extend);
                break;
            case '^':
                this._go(pos(start.paragraph, this._firstNonBlank(start)), extend);
                break;
            case '$': case 'g_': {
                let line = start;
                for (let i = 1; i < times; i++) line = this._nextLine(line) ?? line;
                let end = this._lineEnd(line);
                if (motion === 'g_') {
                    const text = this._text(line.paragraph), lineStart = this._lineStart(line);
                    while (end > lineStart && isSpace(text[end - 1])) end--;
                }
                this._go(pos(line.paragraph, end), extend);
                break;
            }
            case 'G': case 'gg': { // (the first paragraph, the last, or the one of that number)
                const last = view.paragraphs.length - 1;
                const line = pos(count !== null ? Math.min(count, last + 1) - 1 : motion === 'G' ? last : 0, 0);
                this._go(pos(line.paragraph, this._firstNonBlank(line)), extend);
                break;
            }
            case '}': {
                const last = view.paragraphs.length - 1;
                const paragraph = Math.min(last, start.paragraph + times);
                this._go(pos(paragraph, start.paragraph + times > last ? this._text(paragraph).length : 0), extend);
                break;
            }
            case '{': {
                const back = start.index > 0 ? times - 1 : times;
                this._go(pos(Math.max(0, start.paragraph - back), 0), extend);
                break;
            }
            case '%': {
                const match = this._match(start);
                if (!match) return false;
                const after = match.paragraph === start.paragraph && match.index > start.index;
                this._go(taking && after ? pos(match.paragraph, match.index + 1) : match, extend);
                break;
            }
            case 'H': case 'M': case 'L': {
                const scroller = view.scroller, page = view._pageRect(), box = scroller.getBoundingClientRect();
                const height = scroller.clientHeight;
                const y = (motion === 'H' ? 4 : motion === 'L' ? Math.max(4, height - 8) : height / 2) + box.top - page.top;
                const hit = view._hit(view._caretRect(start)?.left ?? 0, y);
                if (!hit) return false;
                this._go(pos(hit.position.paragraph, this._firstNonBlank(hit.position)), extend);
                break;
            }
            case ';': case ',': {
                if (!this.lastFind) return false;
                let { kind } = this.lastFind;
                if (motion === ',') kind = kind === kind.toUpperCase() ? kind.toLowerCase() : kind.toUpperCase();
                return this._find(kind, this.lastFind.target, times, extend, taking, true);
            }
            default:
                if (motion.length === 2 && 'fFtT'.includes(motion[0])) {
                    return this._find(motion[0], motion[1], times, extend, taking, false);
                }
                return false;
        }
        return true;
    }

    // Of a character: white space 0, a word's (letters, digits, "_"; for a WORD, anything but white space) 1, other 2.
    _classOf(c, big) {
        return isSpace(c) ? 0 : big || isWordCharacter(c) ? 1 : 2;
    }

    // w and W: the start of the next word (a run of word characters, or of other characters; for a WORD, of anything but
    // white space), over line ends; an empty line is a word.
    _wordStart(from, big) {
        let at = from, guard = 0;
        const kind = this._classOf(this._charAt(at), big);
        if (kind !== 0) { // (past the word the caret is on)
            while (guard++ < 1e6) {
                const next = this._step(at, 1);
                if (next.paragraph === at.paragraph && next.index === at.index) return at; // (the document's end)
                const crossed = next.paragraph !== at.paragraph;
                at = next;
                if (crossed || this._classOf(this._charAt(at), big) !== kind) break;
            }
        }
        while (isSpace(this._charAt(at)) && guard++ < 1e6) { // (past white space and line ends; an empty line a word)
            if (this._text(at.paragraph).length === 0 && at.paragraph !== from.paragraph) return at;
            const next = this._step(at, 1);
            if (next.paragraph === at.paragraph && next.index === at.index) return at;
            at = next;
        }
        return at;
    }

    // b and B: the start of the word before.
    _wordBack(from, big) {
        let at = from, guard = 0;
        const back = () => {
            const previous = this._step(at, -1);
            if (previous.paragraph === at.paragraph && previous.index === at.index) return false;
            at = previous;
            return true;
        };
        const before = () => (at.index > 0 ? this._text(at.paragraph)[at.index - 1] : '\n');
        if (!back()) return at;
        while (isSpace(this._charAt(at)) && guard++ < 1e6) {
            if (this._text(at.paragraph).length === 0 && at.paragraph !== from.paragraph) return at;
            if (!back()) return at;
        }
        const kind = this._classOf(this._charAt(at), big);
        while (at.index > 0 && this._classOf(before(), big) === kind && guard++ < 1e6) at = pos(at.paragraph, at.index - 1);
        return at;
    }

    // The end of the word at or after a place (MaxPad's `VimWordEnd`): past the white space, then past the word.
    _wordEnd(from, big) {
        let at = from, guard = 0;
        while (isSpace(this._charAt(at)) && guard++ < 1e6) {
            const next = this._step(at, 1);
            if (next.paragraph === at.paragraph && next.index === at.index) return at;
            at = next;
        }
        const kind = this._classOf(this._charAt(at), big);
        while (kind !== 0 && this._classOf(this._charAt(at), big) === kind && guard++ < 1e6) {
            at = pos(at.paragraph, at.index + 1);
        }
        return at;
    }

    // f, F, t and T: to the next (or the one before) of a character in the line (MaxPad's `VimFind`).
    _find(kind, target, times, extend, taking, again) {
        const start = this.view.caret, text = this._text(start.paragraph);
        const { start: lineStart, end: lineEnd } = this._screenLine(start);
        const forward = kind === 'f' || kind === 't';
        let at = start.index;
        // (t and T again, from beside the character found: on to the next)
        if (again && kind === 't' && at + 1 < lineEnd && text[at + 1] === target) at++;
        if (again && kind === 'T' && at - 1 >= lineStart && text[at - 1] === target) at--;
        for (let i = 0; i < times; i++) {
            at = forward ? text.indexOf(target, Math.min(at + 1, text.length)) : at > 0 ? text.lastIndexOf(target, at - 1) : -1;
            if (at < 0 || at >= lineEnd || at < lineStart) return false;
        }
        const place = { f: taking ? at + 1 : at, t: taking ? at : at - 1, F: at }[kind] ?? at + 1;
        this._go(pos(start.paragraph, Math.max(lineStart, Math.min(lineEnd, place))), extend);
        return true;
    }

    // %: the bracket that pairs with the one at the caret, or the next one in the line (MaxPad's `VimMatch`).
    _match(from) {
        const open = '([{', close = ')]}';
        const text = this._text(from.paragraph), end = this._textLineEnd(from);
        let at = from.index;
        while (at < end && !open.includes(text[at]) && !close.includes(text[at])) at++;
        if (at >= end) return null;
        const forward = open.includes(text[at]);
        const self = text[at], other = forward ? close[open.indexOf(self)] : open[close.indexOf(self)];
        let depth = 0;
        for (let i = at; i >= 0 && i < text.length; i += forward ? 1 : -1) {
            if (text[i] === self) depth++;
            else if (text[i] === other && --depth === 0) return pos(from.paragraph, i);
        }
        return null;
    }

    // zz, zt and zb: the caret's line scrolled to the middle, the top or the bottom.
    _scroll(key) {
        const view = this.view, caret = view.caret, height = view.scroller.clientHeight;
        const line = view._caretRect(caret)?.height ?? 20;
        if (key === 'z' || key === '.') view.scrollToLineAt(caret, Math.max(0, (height - line) / 2));
        else if (key === 't') view.scrollToLineAt(caret, 0);
        else if (key === 'b') view.scrollToLineAt(caret, Math.max(0, height - line * 1.5));
        else return 'invalid';
        return 'done';
    }

    // ---- The ":" and "/" lines (MaxPad's `VimShared`, `VimRunLine` and `VirtualTextView.VimSubstitute.cs`) -------------

    // What Normal and the Visual modes share besides the motions: the lines of commands and searches, and the commands
    // a page does (ZZ, ZQ, gt, gT). Null for a key that is none of them.
    _shared(key, keys, at, times) {
        const whole = at === keys.length;
        switch (key) {
            case ':': case '/': case '?':
                if (!whole) return 'invalid';
                if (key === ':' && this._visual) { // (the lines selected, as Vim puts them: "'<,'>")
                    this.lastVisual = this._visualLines();
                    this.line = ":'<,'>";
                } else {
                    this.line = key;
                }
                return 'done';
            case 'n': case 'N':
                if (!whole) return 'invalid';
                this._times(times, () => this._search(null, key === 'n', false));
                return 'done';
            case '*': case '#': {
                if (!whole) return 'invalid';
                const object = this._object('iw');
                if (object && object.to.index > object.from.index) {
                    const word = this._text(object.from.paragraph).slice(object.from.index, object.to.index);
                    // (for ":s//", the pattern this is: the word whole, what means more than itself in it escaped)
                    this.lastPattern = /^[\p{L}\p{N}_]+$/u.test(word) ? `\\<${word}\\>`
                        : [...word].map((c) => ('\\.*[~^$/'.includes(c) ? '\\' + c : c)).join('');
                    this._search(word, key === '*', true);
                }
                return 'done';
            }
            case 'Z': case 'g': {
                if (whole) return 'incomplete';
                const [first, second] = key === 'Z' ? ['Z', 'Q'] : ['t', 'T'];
                if (at + 1 !== keys.length || (keys[at] !== first && keys[at] !== second)) return 'invalid';
                this._runCommand({ Z: 'x', Q: 'q!', t: 'tabnext', T: 'tabprevious' }[keys[at]]);
                return 'done';
            }
            default:
                return null;
        }
    }

    // A search, the page's (MaxPad's `VimSearch`): 'vimsearch', with { text, forward, wholeWord }; text null for the
    // last search again (n and N). A page that does it calls preventDefault.
    _search(text, forward, wholeWord) {
        const asked = new CustomEvent('vimsearch', { detail: { text, forward, wholeWord }, cancelable: true });
        if (this.view.dispatchEvent(asked)) this.message = 'No search here';
    }

    // Enter on the ":" or "/" line: its command done, or its text looked for; a Visual mode left, what is selected kept.
    _runLine() {
        const line = this.line ?? '';
        this.line = null;
        if (line.length > 1) {
            const text = line.slice(1);
            if (line[0] === ':') {
                this._runCommand(text.trim());
            } else {
                this.lastPattern = text; // (for ":s//")
                this._search(text, line[0] === '/', false);
            }
        }
        if (this._visual) {
            const said = this.message; // (what the command said, ":s"'s count: kept)
            this._toNormal(true);
            this.message = said;
        }
        this._changed();
    }

    // A command of the ":" line: a line's number (or $, the last, or a range) gone to here, and ":s" worked out here
    // and done by the page; any other is the page's, 'vimcommand' with { command }, which a page that does it prevents.
    _runCommand(command) {
        if (!command || this._runRanged(command)) return;
        const asked = new CustomEvent('vimcommand', { detail: { command }, cancelable: true });
        if (this.view.dispatchEvent(asked)) this.message = `Not an editor command: ${command}`;
    }

    // The lines a Visual mode has selected, for "'<,'>": [start, end], the whole lines from its start's to its last
    // character's; a block's lines, whole lines of the text.
    _visualLines() {
        const at = (place, index) => pos(place.paragraph, index);
        if (this.mode === 'visual-block') {
            const lines = this._block().lines, last = lines[lines.length - 1];
            return [lines[0], at(last, this._textLineEnd(last))];
        }
        const caret = this.view.caret, selection = this.view.selection;
        if (!selection) return [at(caret, this._lineStart(caret)), at(caret, this._lineEnd(caret))];
        const { start, end } = selection;
        let last = end;
        if (this.mode === 'visual' && this._compare(end, start) > 0) { // (the end is after the last character selected)
            last = end.index > this._lineStart(end) ? this._before(end) : this._previousLineEnd(end) ?? end;
        }
        return [at(start, this._lineStart(start)), at(last, this._lineEnd(last))];
    }

    // A command of the ":" line with a range before it: true if it was one of those done here (a line gone to, ":s").
    _runRanged(command) {
        let at = 0;
        while (at < command.length && (/[0-9.$%,;+\- ]/.test(command[at]) ||
            (command[at] === '\'' && (command[at + 1] === '<' || command[at + 1] === '>')))) {
            at += command[at] === '\'' ? 2 : 1;
        }
        const range = command.slice(0, at).trim(), rest = command.slice(at).trim();
        if (!rest) {
            if (!range) return false;
            const lines = this._range(range);
            if (!lines) return true; // (said why)
            // (a paragraph's number, or "$", names the paragraph: its start)
            const end = lines[1];
            const to = end.index === this._text(end.paragraph).length ? pos(end.paragraph, 0)
                : pos(end.paragraph, this._lineStart(end));
            this.view.setCaret(pos(to.paragraph, this._firstNonBlank(to)));
            return true;
        }
        const substitute = this._substituteOf(rest);
        if (substitute === null) {
            if (!range) return false;
            this.message = `Not an editor command: ${command}`; // (a command of the page's, with a range it does not take)
            return true;
        }
        this._runSubstitute(range || '.', substitute);
        return true;
    }

    // What follows a command's name if it is ":s" (":substitute", or any start of it from "s"), or ":&" or ":&&"
    // (themselves); null for another.
    _substituteOf(command) {
        if (command.startsWith('&')) return command;
        const letters = /^[A-Za-z]*/.exec(command)[0];
        if (!letters || !'substitute'.startsWith(letters)) return null;
        const rest = command.slice(letters.length);
        return !rest || !/[A-Za-z0-9"|\\]/.test(rest[0]) || rest.trimStart().startsWith('&') ? rest : null;
    }

    // ":s" with what follows its name: "/pattern/replacement/flags count"; nothing, or "&", for the last one again
    // (MaxPad's `VimRunSubstitute`). The page replaces: 'vimsubstitute', with { start, end, regExp, replace, everyMatch,
    // countOnly }, and it says what came of it in { count, lines, last, problem }, preventing the event.
    _runSubstitute(range, rest) {
        let pattern, replacement, flags, count = null;
        const trimmed = rest.trim();
        if (!trimmed || trimmed[0] === '&' || /\s/.test(rest[0])) { // (":s g": again, with g)
            if (!this.lastSubstitution) {
                this.message = 'No previous substitute';
                return;
            }
            // (":&&" keeps the flags; ":s" and ":&" do not, but for what is typed after them)
            const keep = trimmed.startsWith('&&');
            ({ pattern, replacement } = this.lastSubstitution);
            flags = (keep ? this.lastSubstitution.flags : '') + trimmed.replace(/^&+/, '');
        } else {
            const delimiter = rest[0], at = { index: 1 };
            pattern = this._until(rest, delimiter, at);
            replacement = at.index <= rest.length ? this._until(rest, delimiter, at) : '';
            flags = at.index <= rest.length ? rest.slice(Math.min(at.index, rest.length)) : '';
        }
        // (a count after the flags: that many lines from the range's last)
        flags = flags.trim();
        const digits = /[0-9]*$/.exec(flags)[0];
        if (digits) {
            count = Number(digits);
            flags = flags.slice(0, -digits.length).trim();
        }
        const odd = [...flags].find((flag) => !'gciInep#lr&'.includes(flag));
        if (odd) {
            this.message = `Trailing characters: ${odd}`;
            return;
        }
        if (flags.includes('c')) {
            this.message = 'c: asking about each replacement is not supported here';
            return;
        }
        if (!pattern) {
            if (this.lastPattern === null) {
                this.message = 'No previous regular expression';
                return;
            }
            pattern = this.lastPattern;
        }
        this.lastPattern = pattern;
        this.lastSubstitution = { pattern, replacement, flags };

        const lines = this._range(range);
        if (!lines) return; // (said why)
        let [start, end] = lines;
        if (count !== null) {
            start = pos(end.paragraph, this._lineStart(end));
            for (let i = 1; i < Math.max(1, count); i++) end = this._nextLine(end) ?? end;
            end = pos(end.paragraph, this._lineEnd(end));
        }
        const translated = vimPattern(pattern);
        if (translated.error) {
            this.message = translated.error;
            return;
        }
        const written = vimReplacement(replacement);
        if (written.error) {
            this.message = written.error;
            return;
        }
        const countOnly = flags.includes('n');
        if (this.view.readOnly && !countOnly) {
            this.message = 'The document is only read: nothing is changed';
            return;
        }
        // (the case: the pattern's \c or \C, else the last of the flags i and I, else matched)
        const small = flags.lastIndexOf('i'), capital = flags.lastIndexOf('I');
        const matchCase = translated.matchCase ?? (small < 0 || capital > small);
        let regExp;
        try {
            regExp = new RegExp(translated.source, matchCase ? 'gu' : 'giu');
        } catch {
            this.message = `Not a pattern here: ${pattern}`;
            return;
        }
        const detail = {
            start, end, regExp, replace: (match) => replacementText(written.parts, match), everyMatch: flags.includes('g'),
            countOnly, count: 0, lines: 0, last: null, problem: null,
        };
        if (this.view.dispatchEvent(new CustomEvent('vimsubstitute', { detail, cancelable: true }))) {
            this.message = `Not an editor command: s${rest}`;
        } else if (detail.problem) {
            this.message = detail.problem;
        } else if (detail.count === 0) {
            this.message = flags.includes('e') ? null : `Pattern not found: ${pattern}`;
        } else {
            const matches = `${detail.count} ` + (countOnly ? (detail.count === 1 ? 'match' : 'matches')
                : detail.count === 1 ? 'substitution' : 'substitutions');
            this.message = `${matches} on ${detail.lines} line${detail.lines === 1 ? '' : 's'}`;
            if (!countOnly && detail.last && this.view.paragraphs.length) {
                const line = this._clamp(detail.last);
                this.view.setCaret(pos(line.paragraph, this._firstNonBlank(pos(line.paragraph, this._lineStart(line)))));
            }
        }
    }

    // A part of ":s" up to its delimiter, from `at.index`, which it leaves after the delimiter (past the end where there
    // is none). A backslash before the delimiter makes it a character of the part: "\/" is "/" in a pattern of /s.
    _until(text, delimiter, at) {
        let part = '';
        for (; at.index < text.length; at.index++) {
            const c = text[at.index];
            if (c === delimiter) {
                at.index++;
                return part;
            }
            if (c === '\\' && at.index + 1 < text.length) {
                if (text[at.index + 1] !== delimiter || delimiter === '\\') part += '\\';
                part += text[++at.index];
                continue;
            }
            part += c;
        }
        at.index = text.length + 1;
        return part;
    }

    // The range of the ":" line: [start, end], from the start of its first line to the end of its last; null, said in
    // the status, for one that is not one.
    _range(range) {
        const caret = this.view.caret, last = this.view.paragraphs.length - 1;
        if (range === '%') return [pos(0, 0), pos(last, this._text(last).length)];
        let addresses = range.replace(/;/g, ',').split(',');
        if (addresses.length > 2) addresses = addresses.slice(-2);
        const lines = [];
        for (const address of addresses) {
            const line = this._address(address.trim(), caret);
            if (!line) return null;
            lines.push(line);
        }
        let [first, second] = [lines[0], lines[lines.length - 1]];
        if (this._compare(second[0], first[0]) < 0) [first, second] = [second, first]; // (backwards: Vim asks, and swaps)
        return [first[0], second[1]];
    }

    // One address of a range: the line it names, [its start, its end] (a paragraph's number names the paragraph).
    _address(address, caret) {
        const lineOf = (on) => [pos(on.paragraph, this._lineStart(on)), pos(on.paragraph, this._lineEnd(on))];
        const paragraphLine = (p) => [pos(p, 0), pos(p, this._text(p).length)];
        let at = 0, line;
        if (!address || address[0] === '+' || address[0] === '-') {
            line = lineOf(caret);
        } else if (address[0] === '.') {
            line = lineOf(caret);
            at = 1;
        } else if (address[0] === '$') {
            line = paragraphLine(this.view.paragraphs.length - 1);
            at = 1;
        } else if (address[0] === '\'') {
            if (!this.lastVisual) {
                this.message = 'Mark not set';
                return null;
            }
            // ('< is where the selection began, '> where it ended)
            const [from, to] = this.lastVisual.map((place) => this._clamp(place));
            line = address[1] === '<' ? [from, pos(from.paragraph, this._lineEnd(from))]
                : [pos(to.paragraph, this._lineStart(to)), to];
            at = 2;
        } else {
            const digits = /^[0-9]*/.exec(address)[0];
            if (!digits) {
                this.message = `Invalid range: ${address}`;
                return null;
            }
            at = digits.length;
            line = paragraphLine(Math.max(1, Math.min(Number(digits), this.view.paragraphs.length)) - 1);
        }
        // (then lines on or back: "+2", "-", "++")
        while (at < address.length) {
            const sign = address[at++];
            if (sign !== '+' && sign !== '-') {
                this.message = `Invalid range: ${address}`;
                return null;
            }
            const digits = /^[0-9]*/.exec(address.slice(at))[0];
            const by = digits ? Number(digits) : 1;
            at += digits.length;
            let on = sign === '+' ? line[1] : line[0];
            for (let i = 0; i < by; i++) {
                const next = sign === '+' ? this._nextLine(on) : this._previousLineEnd(on);
                if (!next) break;
                on = next;
            }
            line = lineOf(on);
        }
        return line;
    }
}
