// Vim's keys on the view (MaxPad's Tools > Vim Keys: the WPF control's `VirtualTextView.Vim.cs`; MarkPad's the same).
// In Normal mode the keys are commands: they move the caret, with a count before them; a command that asks to type (i, a,
// I, A, o, O) goes to Insert mode, where the keys type as ever, and Escape (or Ctrl+[) comes back. The caret is a block
// on the character a command works on. This is Part 1 of the four `documents/how-the-editor-works.md`, section 15,
// defines, "Vim Keys, Part 1: Modes and Motions": the operators, Visual modes, search and the ":" line are the others',
// and a key of theirs is named in the status as no command here.
//
// A line of Vim's is a line on the screen (MaxPad's `VimScreenLines`, its Options' "a line is a line on the screen",
// checked at first): a paragraph wrapped into several lines is that many, for 0, ^, $, f and t, h and l, and j and k move
// by them; o and O open a line after or before the line of the text (the paragraph's, or a break in it), as a line
// opened in the middle of a wrapped paragraph would split it.

import { pos, paragraphText, SOFT_BREAK } from './model.js';

const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === SOFT_BREAK || c === ' ';
const isWordCharacter = (c) => /[\p{L}\p{N}_]/u.test(c);

// The keys that are motions, alone; f, t, F and T take the character after them, g the key after it.
const MOTIONS = 'hljkwbeWBE0^$G{}%;,HML+-_ ';

// The keys of the commands of the parts to come, named as no command here.
const LATER = 'dcyxXDCsSYpPJu.rR~vV/?nN*#:&';

export class VimKeys {
    constructor(view) {
        this.view = view;
        this.mode = 'normal'; // ('normal' or 'insert')
        this.pending = ''; // (the keys of a command not yet whole: "2", "g", "f")
        this.message = null; // (what the last command said: a key that is no command), until the next key
        this.lastFind = null; // ({ kind, target }: the last f, t, F or T, which ; and , do again)
    }

    /**
     * What a status bar says (MaxPad's `VimStatus`): the mode ("-- INSERT --"), with the keys of a command not yet whole
     * after it ("-- NORMAL -- 2g"), or what the last command said.
     */
    get status() {
        if (this.message) return this.message;
        const mode = this.mode === 'insert' ? '-- INSERT --' : '-- NORMAL --';
        return this.pending ? `${mode} ${this.pending}` : mode;
    }

    // Whether the caret is a block over the character a command works on: in Normal mode.
    get blockCaret() {
        return this.mode === 'normal';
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
        if (this.mode === 'insert') {
            if (!escape) return false;
            this._leaveInsert();
            return true;
        }
        if (escape) {
            const something = !!this.pending || !!this.message || !!view.selection;
            this.pending = '';
            this.message = null;
            if (view.selection) view.setCaret(view.caret, { scroll: false });
            this._changed();
            return something; // (an Escape with nothing to leave is the page's: its find bar's, say)
        }
        if (control && !e.altKey) {
            const key = e.key.toLowerCase();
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
            case 'Home': case 'End': case 'PageUp': case 'PageDown':
                this.pending = '';
                this.message = null;
                this._changed();
                return false; // (the arrows move as ever)
            default:
                return false;
        }
    }

    /** Text typed: true if Vim took it as commands (in Normal mode; in Insert mode it is typed). */
    text(text) {
        if (this.mode === 'insert') return false;
        this.type(text);
        return true;
    }

    /** The keys of Vim commands, as if typed (MaxPad's `VimType`: a test's). */
    type(keys) {
        for (const key of keys) {
            this.message = null;
            if (this.mode === 'insert') {
                this.view._command('insertText', key);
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

    // Something done with the view's own moves (`_do`): true, for a key.
    _do(action) {
        action();
        this._changed();
        return true;
    }

    // ---- Modes ------------------------------------------------------------------------------------------------------

    _insert() {
        this.mode = 'insert';
        this.pending = '';
    }

    // Escape in Insert mode: Normal mode, the caret on the character typed last (MaxPad's `VimLeaveInsert`).
    _leaveInsert() {
        this.mode = 'normal';
        const caret = this.view.caret;
        if (caret && caret.index > this._lineStart(caret)) this.view.setCaret(pos(caret.paragraph, caret.index - 1));
        this._changed();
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
    // the last line of a line of the text, without the white space it wraps at), and whether it is the last of its line
    // of the text. The view's Home and End find its edges.
    _screenLine(at) {
        const view = this.view, text = this._text(at.paragraph);
        const textStart = this._textLineStart(at), textEnd = this._textLineEnd(at);
        const startAt = view._lineEdge(at, -1), endAt = view._lineEdge(at, 1);
        const start = startAt.paragraph === at.paragraph ? Math.max(textStart, Math.min(startAt.index, at.index)) : textStart;
        let next = endAt.paragraph === at.paragraph ? Math.min(Math.max(endAt.index, at.index), textEnd) : textEnd;
        const last = next >= textEnd;
        let end = next;
        while (!last && end > start && isSpace(text[end - 1])) end--;
        return { start, end, next, last };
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

    // A place moved by characters, never out of its line.
    _inLine(at, delta) {
        const { start, end } = this._screenLine(at);
        return pos(at.paragraph, Math.max(start, Math.min(end, at.index + delta)));
    }

    // One character on, or back, over the ends of the paragraphs.
    _step(at, direction) {
        return this.view._charMove(at, direction);
    }

    _go(target) {
        this.view.setCaret(target);
    }

    // ---- Commands ---------------------------------------------------------------------------------------------------

    // Does the command the keys make, if they make one: 'done', 'incomplete' (more keys are wanted) or 'invalid'.
    _run(keys) {
        let at = 0;
        while (at < keys.length && /[0-9]/.test(keys[at]) && (at > 0 || keys[at] !== '0')) at++;
        const count = at > 0 ? Math.min(100000, Math.max(1, Number(keys.slice(0, at)))) : null;
        if (at >= keys.length) return 'incomplete';
        const key = keys[at];
        const rest = keys.slice(at + 1);
        // (a motion)
        if (MOTIONS.includes(key)) return rest ? 'invalid' : this._move(key, count);
        if ('fFtT'.includes(key)) {
            if (!rest) return 'incomplete';
            if (rest.length > 1) return 'invalid';
            this.lastFind = { kind: key, target: rest };
            return this._find(key, rest, count ?? 1, false);
        }
        if (key === 'g') {
            if (!rest) return 'incomplete';
            if (rest.length > 1) return 'invalid';
            if ('gjk_'.includes(rest)) return this._move('g' + rest, count);
            return 'invalid';
        }
        if (key === 'z') {
            if (!rest) return 'incomplete';
            if (rest.length > 1) return 'invalid';
            return this._scroll(rest);
        }
        if (rest) return 'invalid';
        // (the keys that go into Insert mode)
        const view = this.view, caret = view.caret;
        switch (key) {
            case 'i':
                this._insert();
                return 'done';
            case 'a':
                this._go(this._inLine(caret, 1));
                this._insert();
                return 'done';
            case 'I':
                this._go(pos(caret.paragraph, this._firstNonBlank(caret)));
                this._insert();
                return 'done';
            case 'A':
                this._go(pos(caret.paragraph, this._lineEnd(caret)));
                this._insert();
                return 'done';
            case 'o': // (below the line of the text: one opened in a wrapped paragraph would split it)
                this._go(pos(caret.paragraph, this._textLineEnd(caret)));
                view._command('enter');
                this._insert();
                return 'done';
            case 'O': {
                this._go(pos(caret.paragraph, this._textLineStart(caret)));
                view._command('enter');
                const below = view.caret;
                const above = below.index > 0 ? pos(below.paragraph, below.index - 1) : view._acrossParagraphs(below, -1);
                if (above.paragraph !== below.paragraph || above.index !== below.index) this._go(above);
                this._insert();
                return 'done';
            }
            default:
                if (LATER.includes(key)) this.message = `${key}: not a command here yet`;
                return 'invalid';
        }
    }

    // A motion (MaxPad's `VimMove`): the caret moved, `count` times.
    _move(motion, count) {
        const view = this.view, start = view.caret, times = count ?? 1;
        const repeat = (action) => {
            for (let i = 0; i < times; i++) action();
        };
        switch (motion) {
            case 'h':
                this._go(this._inLine(start, -times));
                break;
            case 'l': case ' ':
                this._go(this._inLine(start, times));
                break;
            case 'j': case 'gj':
                repeat(() => view._vertical(1, false));
                break;
            case 'k': case 'gk':
                repeat(() => view._vertical(-1, false));
                break;
            case '+': case '-': case '_': {
                let line = start;
                for (let i = motion === '_' ? 1 : 0; i < times; i++) {
                    const next = motion === '-' ? this._previousLineEnd(line) : this._nextLine(line);
                    if (!next) break;
                    line = next;
                }
                this._go(pos(line.paragraph, this._firstNonBlank(line)));
                break;
            }
            case 'w': case 'W': {
                let target = start;
                for (let i = 0; i < times; i++) target = this._wordStart(target, motion === 'W');
                this._go(target);
                break;
            }
            case 'b': case 'B': {
                let target = start;
                for (let i = 0; i < times; i++) target = this._wordBack(target, motion === 'B');
                this._go(target);
                break;
            }
            case 'e': case 'E': {
                let target = start;
                for (let i = 0; i < times; i++) target = this._wordEnd(this._step(target, 1), motion === 'E');
                this._go(this._before(target));
                break;
            }
            case '0':
                this._go(pos(start.paragraph, this._lineStart(start)));
                break;
            case '^':
                this._go(pos(start.paragraph, this._firstNonBlank(start)));
                break;
            case '$': case 'g_': {
                let line = start;
                for (let i = 1; i < times; i++) line = this._nextLine(line) ?? line;
                let end = this._lineEnd(line);
                if (motion === 'g_') {
                    const text = this._text(line.paragraph), lineStart = this._lineStart(line);
                    while (end > lineStart && isSpace(text[end - 1])) end--;
                }
                this._go(pos(line.paragraph, end));
                break;
            }
            case 'G': case 'gg': { // (the first paragraph, the last, or the one of that number)
                const last = view.paragraphs.length - 1;
                const line = pos(count !== null ? Math.min(count, last + 1) - 1 : motion === 'G' ? last : 0, 0);
                this._go(pos(line.paragraph, this._firstNonBlank(line)));
                break;
            }
            case '}': {
                const last = view.paragraphs.length - 1;
                const paragraph = Math.min(last, start.paragraph + times);
                this._go(pos(paragraph, start.paragraph + times > last ? this._text(paragraph).length : 0));
                break;
            }
            case '{': {
                const back = start.index > 0 ? times - 1 : times;
                this._go(pos(Math.max(0, start.paragraph - back), 0));
                break;
            }
            case '%': {
                const match = this._match(start);
                if (!match) return 'invalid';
                this._go(match);
                break;
            }
            case 'H': case 'M': case 'L': {
                const scroller = view.scroller, page = view._pageRect(), box = scroller.getBoundingClientRect();
                const height = scroller.clientHeight;
                const y = (motion === 'H' ? 4 : motion === 'L' ? Math.max(4, height - 8) : height / 2) + box.top - page.top;
                const hit = view._hit(view._caretRect(start)?.left ?? 0, y);
                if (!hit) return 'invalid';
                this._go(pos(hit.position.paragraph, this._firstNonBlank(hit.position)));
                break;
            }
            case ';': case ',': {
                if (!this.lastFind) return 'invalid';
                let { kind } = this.lastFind;
                if (motion === ',') kind = kind === kind.toUpperCase() ? kind.toLowerCase() : kind.toUpperCase();
                return this._find(kind, this.lastFind.target, times, true);
            }
            default:
                return 'invalid';
        }
        return 'done';
    }

    // The start of the line after the one a place is on (on the screen); null on the last.
    _nextLine(at) {
        const { next, last } = this._screenLine(at);
        if (!last) return pos(at.paragraph, next);
        const textEnd = this._textLineEnd(at), text = this._text(at.paragraph);
        if (textEnd < text.length) return pos(at.paragraph, textEnd + 1);
        const paragraph = this.view._shownFrom(at.paragraph + 1, 1);
        return paragraph < this.view.paragraphs.length ? pos(paragraph, 0) : null;
    }

    // The end of the line before the one a place is on (on the screen); null on the first.
    _previousLineEnd(at) {
        const start = this._lineStart(at);
        if (start > 0) return pos(at.paragraph, start - 1);
        const paragraph = this.view._shownFrom(at.paragraph - 1, -1);
        return paragraph >= 0 ? pos(paragraph, this._text(paragraph).length) : null;
    }

    _before(at) {
        return at.index > this._lineStart(at) ? pos(at.paragraph, at.index - 1) : at;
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
    _find(kind, target, times, again) {
        const start = this.view.caret, text = this._text(start.paragraph);
        const { start: lineStart, end: lineEnd } = this._screenLine(start);
        const forward = kind === 'f' || kind === 't';
        let at = start.index;
        // (t and T again, from beside the character found: on to the next)
        if (again && kind === 't' && at + 1 < lineEnd && text[at + 1] === target) at++;
        if (again && kind === 'T' && at - 1 >= lineStart && text[at - 1] === target) at--;
        for (let i = 0; i < times; i++) {
            at = forward ? text.indexOf(target, Math.min(at + 1, text.length)) : at > 0 ? text.lastIndexOf(target, at - 1) : -1;
            if (at < 0 || at >= lineEnd || at < lineStart) return 'invalid';
        }
        const place = kind === 'f' || kind === 'F' ? at : kind === 't' ? at - 1 : at + 1;
        this._go(pos(start.paragraph, Math.max(lineStart, Math.min(lineEnd, place))));
        return 'done';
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
}
