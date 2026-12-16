// The Text menu's commands on paragraphs (MaxPad's Text menu, its MarkdownViewController.Breaks.cs and Blank.cs; MarkPad's
// the same): pure functions of the source and the selection, each giving `{ source, caret, anchor }` or null for nothing
// to do, as the commands of commands.js do. These are Part 1's of "The Text menu, in parts"
// (`documents/how-the-editor-works.md`, section 15): Join Paragraphs, Wrap at Column, Convert Soft Line Breaks to
// Paragraph Breaks, Delete and Insert Empty Paragraphs.

import { MarkdownState } from './state.js';
import { enter } from './commands.js';
import { textStartOf } from './wikiLinks.js';

const ordered = ({ anchor, caret }) => [Math.min(anchor, caret), Math.max(anchor, caret)];

// A run of the projection's: its formats a mask (projection.js's F_BOLD 1 ... F_CODE 64).
const F_CODE = 64;
const isPlain = (run) => !run.format && !run.link && !run.image && !run.note;

// The first and the last paragraph the selection touches (the caret's, with none).
function touched(state, selection) {
    const [start, end] = ordered(selection);
    return [state.paragraphIndexAt(start), state.paragraphIndexAt(end)];
}

// The same, or the whole document's where nothing is selected (MaxPad's `ParagraphsToTidy`).
function toTidy(state, selection) {
    const [start, end] = ordered(selection);
    return start === end ? [0, state.paragraphs.length - 1] : touched(state, selection);
}

// Whether a paragraph is one to break or to join (MaxPad's `IsBreakable`): a paragraph or a heading, not a cell, with
// text in it.
const isBreakable = (p) => (p?.kind === 'paragraph' || p?.kind === 'heading') && !p.cell &&
    p.runs.some((run) => run.owner === null && run.text.trim());

// How many quotes a paragraph is in (a callout is one).
function quoteDepth(p) {
    let depth = 0;
    for (let block = p.block; block; block = block.parent) if (block.type === 'blockquote') depth++;
    return depth;
}

// Whether two paragraphs may be joined (MaxPad's `CanJoin`): of one block, or paragraphs and headings in as many quotes.
const canJoin = (p, next) => (p.block && p.block === next.block) || quoteDepth(p) === quoteDepth(next);

// Edits of the source made one after another, the last first, each `[start, end, text]`, and the selection carried
// across them (MaxPad's `KeptPlaces`): a place after an edit moves with the text, one inside it goes to its end.
function applied(state, selection, edits) {
    if (!edits.length) return null;
    let source = state.source, { anchor, caret } = selection;
    const moved = (place, start, end, length) => (place >= end && (end > start || place > end)
        ? place - (end - start) + length : place > start ? start + length : place);
    for (const [start, end, text] of [...edits].sort((a, b) => b[0] - a[0])) {
        source = source.slice(0, start) + text + source.slice(end);
        anchor = moved(anchor, start, end, text.length);
        caret = moved(caret, start, end, text.length);
    }
    return source === state.source ? null : { source, caret, anchor };
}

/**
 * Join Paragraphs (MaxPad's): the paragraphs the selection touches -- or, with none, the caret's and the one after it --
 * made one, a space where each break was; what is in front of the second (its item's marker and box, its quote's markers,
 * its hashes) goes, as Delete at the end of the first joins them. Only paragraphs and headings with text, one right after
 * another, are joined.
 */
export function joinParagraphs(state, selection) {
    let [first, last] = touched(state, selection);
    if (first === last) last = Math.min(first + 1, state.paragraphs.length - 1);
    const edits = [];
    for (let i = first; i < last; i++) {
        const p = state.paragraphs[i], next = state.paragraphs[i + 1];
        if (isBreakable(p) && isBreakable(next) && canJoin(p, next)) edits.push([p.end, textStartOf(next), ' ']);
    }
    return applied(state, selection, edits);
}

// Where a line of `text` breaks so that none runs past `column` characters (MaxPad's `ParagraphBreaks.BreaksOf`): at the
// last space that keeps it within the column, or where a word longer than the column ends; each space broken at goes.
// `spaces`: the places of the spaces that may be broken at.
export function breaksOf(text, column, spaces) {
    const breaks = [];
    let lineStart = 0;
    for (;;) {
        if (text.length - lineStart <= column) break;
        const within = spaces.filter((at) => at > lineStart && at <= lineStart + column);
        const at = within.length ? within[within.length - 1] : spaces.find((each) => each > lineStart + column);
        if (at === undefined) break;
        breaks.push(at);
        lineStart = at + 1;
    }
    return breaks;
}

// The text a paragraph shows, a character for each of its own (a line ending a space), and where each space that may be
// broken at is: one of the source's, in plain text (not inside emphasis, a link, a code span: MaxPad's
// `IsInsideConstruct`), not a line ending shown as a space.
function breakable(state, p) {
    let text = '', at = 0;
    const spaces = [], places = [];
    for (const run of p.runs) {
        if (run.owner === null) {
            const plain = isPlain(run);
            for (let k = 0; k < run.text.length; k++) {
                const source = p.start + at + k;
                if (run.text[k] === ' ' && plain && state.source[source] === ' ') spaces.push(text.length);
                places.push(source);
                text += /\s/.test(run.text[k]) ? ' ' : run.text[k];
            }
        }
        at += run.text.length;
    }
    return { text, spaces, places };
}

/**
 * Wrap at Column (MaxPad's): the paragraphs the selection touches, or the caret's, broken where a line of their text would
 * run past `column` characters, at a space, which goes (Join Paragraphs puts it back); each break is what Enter makes
 * there (a list item going on in an item of its own, a heading in a paragraph after it, a quote in another of its
 * paragraphs). A space inside a construct is not broken at.
 */
export function wrapAtColumn(state, selection, column) {
    if (!(column >= 1)) return null;
    const [first, last] = touched(state, selection);
    let current = state, { anchor, caret } = selection, wrapped = false;
    for (let i = last; i >= first; i--) {
        const p = state.paragraphs[i];
        if (!isBreakable(p)) continue;
        const { text, spaces, places } = breakable(state, p);
        const breaks = breaksOf(text, column, spaces);
        for (let b = breaks.length - 1; b >= 0; b--) { // (the part before a break is as it was)
            const space = places[breaks[b]];
            if (current.source[space] !== ' ') continue;
            // (Enter after the space, then the space taken out: the space made what Enter puts there)
            const entered = enter(current, { anchor: space + 1, caret: space + 1 });
            if (!entered) continue;
            // (Enter may have taken the space out itself, as it trims what it leaves at a line's end)
            const spaced = entered.source[space] === ' ';
            const source = spaced ? entered.source.slice(0, space) + entered.source.slice(space + 1) : entered.source;
            const added = source.length - current.source.length;
            const moved = (place) => (place > space ? place + added : place);
            [anchor, caret] = [moved(anchor), moved(caret)];
            current = new MarkdownState(source);
            wrapped = true;
        }
    }
    return wrapped ? { source: current.source, caret, anchor } : null;
}

/**
 * Delete Empty Paragraphs (MaxPad's): every empty paragraph -- a blank line more than the one that keeps two blocks apart
 * -- taken out, among the paragraphs the selection touches or in the whole document with no selection.
 */
export function deleteEmptyParagraphs(state, selection) {
    const [first, last] = toTidy(state, selection), source = state.source, edits = [];
    for (let i = first; i <= last; i++) {
        const p = state.paragraphs[i];
        if (p.kind !== 'blank') continue;
        const start = source.lastIndexOf('\n', p.start - 1) + 1, lineEnd = source.indexOf('\n', p.start);
        edits.push([start, lineEnd < 0 ? source.length : lineEnd + 1, '']);
    }
    return applied(state, selection, edits);
}

// The block of the document's own a paragraph is in (a list, a quote, a table, a paragraph); null for none.
function topBlockOf(p) {
    let block = p.block;
    while (block?.parent && block.parent.type !== 'document') block = block.parent;
    return block ?? null;
}

/**
 * Insert Empty Paragraphs (MaxPad's): an empty paragraph put between every two blocks of the document -- not inside a
 * list, a quote or a table, nor after front matter -- among the paragraphs the selection touches, or in the whole document
 * with no selection, as Enter at the end of a block puts one.
 */
export function insertEmptyParagraphs(state, selection) {
    const [first, last] = toTidy(state, selection), source = state.source, edits = [];
    for (let i = first; i < last; i++) {
        const p = state.paragraphs[i], next = state.paragraphs[i + 1];
        const block = topBlockOf(p), nextBlock = topBlockOf(next);
        if (p.kind === 'blank' || next.kind === 'blank' || !block || !nextBlock || block === nextBlock ||
            block.type === 'front_matter' || /^front-matter/.test(p.styleId ?? '')) continue;
        const lineEnd = source.indexOf('\n', p.end);
        if (lineEnd < 0) continue;
        edits.push([lineEnd + 1, lineEnd + 1, '\n']);
    }
    return applied(state, selection, edits);
}

/**
 * Convert Soft Line Breaks to Paragraph Breaks (MaxPad's): each line ending inside the paragraphs the selection touches --
 * or, with no selection, all of them -- soft or hard, made a paragraph break, so that each line is a paragraph of its
 * own: how hard-wrapped text that was pasted becomes paragraphs. A hard break's backslash or spaces go; in a quote the
 * blank line is the quote's, and a line written without the quote's markers is given them. Headings, code and cells
 * keep their line endings, and so does a code span.
 */
export function convertSoftLineBreaks(state, selection) {
    const [first, last] = toTidy(state, selection), source = state.source, edits = [];
    for (let i = first; i <= last; i++) {
        const p = state.paragraphs[i];
        if (p.kind !== 'paragraph' || p.cell) continue;
        const own = source.slice(source.lastIndexOf('\n', p.start - 1) + 1, p.start).match(/^(?:[ \t]*>[ \t]?)*/)[0];
        const quote = own.includes('>') ? own : null;
        let at = 0;
        for (const run of p.runs) {
            const code = (run.format & F_CODE) !== 0;
            for (let k = 0; k < run.text.length; k++) {
                const offset = p.start + at + k;
                if (code || source[offset] !== '\n' || offset >= p.end) continue;
                let start = offset; // (the spaces or the backslash that made it hard go)
                while (start > p.start && /[ \t\\]/.test(source[start - 1])) start--;
                const lineEnd = source.indexOf('\n', offset + 1);
                const nextLine = source.slice(offset + 1, lineEnd < 0 ? source.length : lineEnd);
                const next = nextLine.match(/^(?:[ \t]*>[ \t]?)*/)[0];
                const blank = next.includes('>') ? next.trimEnd() : quote ? quote.trimEnd() : '';
                const lazy = quote && !next.includes('>') ? quote : '';
                edits.push([start, offset + 1, '\n' + blank + '\n' + lazy]);
            }
            at += run.text.length;
        }
    }
    return applied(state, selection, edits);
}
