// The Text menu's commands on paragraphs (MaxPad's Text menu, its MarkdownViewController.Breaks.cs and Blank.cs; MarkPad's
// the same): pure functions of the source and the selection, each giving `{ source, caret, anchor }` or null for nothing
// to do, as the commands of commands.js do. These are Part 1's of "The Text menu, in parts"
// (`documents/how-the-editor-works.md`, section 15): Join Paragraphs, Wrap at Column, Convert Soft Line Breaks to
// Paragraph Breaks, Delete and Insert Empty Paragraphs; Part 2's: Remove Redundant White Space and the Blank
// Operations; and Part 3's: Remove Duplicate Paragraphs, Reverse Paragraph Order, Sort, Add and Remove Prefix and Suffix.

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

// ---- White space (Part 2: MaxPad's Text > Remove Redundant White Space and Blank Operations, its BlankOperations.cs) ----

const TAB_SIZE = 4; // (the tab stops: every four columns, as Notepad++ and CommonMark have them)
const isBlank = (c) => c === ' ' || c === '\t';
const nextStop = (column) => (Math.floor(column / TAB_SIZE) + 1) * TAB_SIZE;

// The text a paragraph reads as, a character for each, and where each is in the source: its runs of text, its line
// endings "\n"; the Markdown's own syntax (a list's indent, a quote's markers) out of it, and a code span's characters
// in it as what they are not to be changed as (`null` places).
function blankText(state, p) {
    let text = '', at = 0;
    const places = [];
    for (const run of p.runs) {
        if (run.owner === null) {
            const code = (run.format & F_CODE) !== 0 || !!run.image; // (a code span and a picture: words)
            for (let k = 0; k < run.text.length; k++) {
                const source = p.start + at + k;
                const c = state.source[source] === '\n' ? '\n' : run.text[k];
                text += code && c !== '\n' ? 'x' : c;
                places.push(code ? null : source);
            }
        } else if (state.source.slice(p.start + at, p.start + at + run.text.length).includes('\n')) {
            text += '\n'; // (a line ending in the syntax: a hard break's, a quote's next line)
            places.push(null);
        }
        at += run.text.length;
    }
    return { text, places };
}

// What an operation changes of one line of a text (MaxPad's `BlankOperations.Line`): `[start, end, text]` of the text.
function lineChanges(text, start, end, operation, changes) {
    let first = start;
    while (first < end && isBlank(text[first])) first++;
    let trailing = end;
    while (trailing > start && isBlank(text[trailing - 1])) trailing--;
    const add = (from, to, replacement) => (to > from || replacement) && changes.push([from, to, replacement]);
    if (operation === 'trimLeading' || operation === 'trimBoth') add(start, first, '');
    if ((operation === 'trimTrailing' || operation === 'trimBoth') && trailing >= first) add(trailing, end, '');
    if (operation === 'redundant') { // (both ends, and all but the first of a run between two words: MaxPad's)
        add(start, first, '');
        for (let i = first; i < trailing;) {
            if (!isBlank(text[i])) {
                i++;
                continue;
            }
            let j = i;
            while (j < trailing && isBlank(text[j])) j++;
            add(i + 1, j, '');
            i = j;
        }
        if (trailing >= first) add(trailing, end, '');
    }
    if (operation === 'tabsToSpaces') {
        for (let i = start, column = 0; i < end; i++) {
            if (text[i] !== '\t') {
                column++;
                continue;
            }
            const stop = nextStop(column);
            add(i, i + 1, ' '.repeat(stop - column));
            column = stop;
        }
    }
    if (operation === 'spacesToTabs') { // (a run of two spaces or more reaching a stop, and spaces before a tab, a tab)
        for (let i = start, column = 0; i < end;) {
            if (text[i] === '\t' || text[i] !== ' ') {
                column = text[i] === '\t' ? nextStop(column) : column + 1;
                i++;
                continue;
            }
            const stop = nextStop(column);
            let spaces = 0;
            while (i + spaces < end && text[i + spaces] === ' ' && column + spaces < stop) spaces++;
            if (column + spaces === stop && spaces >= 2) {
                add(i, i + spaces, '\t');
                [column, i] = [stop, i + spaces];
            } else if (column + spaces < stop && text[i + spaces] === '\t' && i + spaces < end) {
                add(i, i + spaces + 1, '\t');
                [column, i] = [stop, i + spaces + 1];
            } else {
                [column, i] = [column + spaces, i + spaces];
            }
        }
    }
    if (operation === 'leadingSpacesToTabs') {
        let width = 0;
        for (let i = start; i < first; i++) width = text[i] === '\t' ? nextStop(width) : width + 1;
        const wanted = '\t'.repeat(Math.floor(width / TAB_SIZE)) + ' '.repeat(width % TAB_SIZE);
        if (wanted !== text.slice(start, first)) add(start, first, wanted);
    }
}

/**
 * The Blank Operations (MaxPad's, as Notepad++ has them) and Remove Redundant White Space, on each line of the paragraphs
 * the selection touches, or of the whole document, lines of code too (but for Remove Redundant White Space). `operation`:
 * 'trimTrailing', 'trimLeading', 'trimBoth', 'tabsToSpaces', 'spacesToTabs' (all), 'leadingSpacesToTabs', or 'redundant'
 * (Remove Redundant White Space: both ends of each line, and all but the first of the spaces and tabs between two words).
 * The Markdown's own syntax, such as a list's indent or a hard break's spaces, and code spans are left as they are.
 */
export function blankOperation(state, selection, operation) {
    const [first, last] = toTidy(state, selection), edits = [];
    // (MaxPad's: the lines of paragraphs, headings, cells and blank lines, and for the Blank Operations of code)
    const kinds = ['paragraph', 'heading', 'cell', 'blank'].concat(operation === 'redundant' ? [] : ['code']);
    for (let i = first; i <= last; i++) {
        if (!kinds.includes(state.paragraphs[i].kind)) continue;
        const { text, places } = blankText(state, state.paragraphs[i]);
        const changes = [];
        for (let start = 0, k = 0; k <= text.length; k++) {
            if (k < text.length && text[k] !== '\n') continue;
            lineChanges(text, start, k, operation, changes);
            start = k + 1;
        }
        for (const [from, to, replacement] of changes) {
            const covered = places.slice(from, Math.max(from + 1, to));
            const at = from < places.length ? places[from] : (places[from - 1] ?? -1) + 1;
            if (covered.some((place, k) => place === null || (k > 0 && place !== covered[k - 1] + 1))) continue;
            if (at === null || at < 0) continue;
            edits.push([at, to > from ? places[to - 1] + 1 : at, replacement]);
        }
    }
    return applied(state, selection, edits);
}

/**
 * EOL to Space (MaxPad's Blank Operations): each line ending of the paragraphs the selection touches (or of the whole
 * document) made a space, a hard break's too, what holds the next line (a quote's markers, a list's indent) going with
 * it, and the paragraphs joined as Join Paragraphs joins them; with `trim`, each line trimmed first (Trim Both and EOL to
 * Space).
 */
export function eolToSpace(state, selection, trim = false) {
    if (trim) {
        const trimmed = blankOperation(state, selection, 'trimBoth');
        if (trimmed) {
            const after = eolToSpace(new MarkdownState(trimmed.source), trimmed, false);
            return after ?? trimmed;
        }
    }
    const [first, last] = toTidy(state, selection), source = state.source, edits = [];
    for (let i = first; i <= last; i++) {
        const p = state.paragraphs[i];
        if (!isBreakable(p)) continue;
        const content = []; // (where each character of its text is in the source)
        let at = 0;
        for (const run of p.runs) {
            if (run.owner === null && !(run.format & F_CODE)) {
                for (let k = 0; k < run.text.length; k++) content.push(p.start + at + k);
            }
            at += run.text.length;
        }
        for (let offset = p.start; offset < p.end; offset++) {
            if (source[offset] !== '\n') continue;
            let start = offset;
            while (start > p.start && /[ \t\\]/.test(source[start - 1])) start--;
            const next = content.find((place) => place > offset && source[place] !== '\n') ?? offset + 1;
            edits.push([start, next, ' ']);
        }
        const following = state.paragraphs[i + 1];
        if (i < last && isBreakable(following) && canJoin(p, following)) edits.push([p.end, textStartOf(following), ' ']);
    }
    return applied(state, selection, edits);
}

// ---- Order and prefixes (Part 3: MaxPad's MarkdownViewController.Order.cs and .Affixes.cs, its ParagraphOrder.cs) ----

// The text of a paragraph the reader sees: not its syntax.
const visibleText = (p) => p.runs.filter((run) => run.owner === null).map((run) => run.text).join('');

// The number of a numbered list item's marker, on the first line of its source, after any indent and quote markers.
const ITEM_NUMBER = /^([ \t>]*)(\d{1,9})(?=[.)])/;

// The list a paragraph is the first of an item of, if it is.
function listOf(p) {
    const item = p.block?.parent;
    return item?.type === 'item' && item.children[0] === p.block && item.parent?.type === 'list' ? item.parent : null;
}

// The number in the source of a numbered list item's marker; null for a paragraph that is not the first of such an item.
function numberOf(source, p) {
    if (!listOf(p)?.ordered) return null;
    return ITEM_NUMBER.exec(source.slice(p.start, p.end))?.[2] ?? null;
}

// Whether two paragraphs are items of one kind of list (the same bullet, or numbered with the same delimiter): one may
// follow the other on the next line, as the next item of its list.
function ofOneList(above, below) {
    const one = listOf(above), other = listOf(below);
    const delimiter = (list) => (list.ordered ? list.delimiter : list.bulletChar);
    return !!one && !!other && delimiter(one) === delimiter(other);
}

// The paragraphs the selection touches (or all of them) in the order `change` gives them, as their indexes, each with its
// lines of the source -- its list marker, its hashes, its quote's markers -- and what is between them where it was
// (MaxPad's `Reorder`): the line endings and blank lines, and every paragraph that does not move. Where the document would
// then read otherwise (a paragraph put right after a list item, which it would join), a blank line goes between the
// paragraphs that were not side by side. An item of a numbered list put in the place of another takes its number.
function reorder(state, selection, change) {
    const plain = new MarkdownState(state.source); // (the document as it reads with no caret in it)
    const ps = plain.paragraphs, source = plain.source;
    if (!ps.length) return null;
    const [first, last] = toTidy(plain, selection);
    const given = [];
    for (let i = first; i <= last; i++) given.push(i);
    const order = change(given.filter((i) => isBreakable(ps[i])), given, ps);
    if (!order) return null;
    const start = ps[first].start, end = ps[last].end, removing = order.length < given.length;
    const compose = (separate) => {
        let text = '', slot = first, previous = -1;
        const startOf = new Map();
        for (const index of order) {
            if (removing) slot = index; // (what is left keeps its place: the gap in front of each is its own)
            if (slot > first) {
                let gap = source.slice(ps[slot - 1].end, ps[slot].start);
                if (separate && previous >= 0 && (previous !== slot - 1 || index !== slot) &&
                    gap.split('\n').length === 2 && !ofOneList(ps[previous], ps[index])) gap += gap;
                text += gap;
            }
            const p = ps[index];
            startOf.set(index, start + text.length);
            let lines = source.slice(p.start, p.end);
            const number = slot !== index ? numberOf(source, ps[slot]) : null;
            if (number !== null && numberOf(source, p) !== null) {
                lines = lines.replace(ITEM_NUMBER, (all, lead) => lead + number);
            }
            text += lines;
            [previous, slot] = [index, slot + 1];
        }
        return { text, startOf };
    };
    // Whether the document reads as the same paragraphs, in the new order: none part of another, no item a paragraph.
    const readsAsExpected = (text) => {
        const after = new MarkdownState(source.slice(0, start) + text + source.slice(end)).paragraphs;
        const expected = [...ps.keys()].slice(0, first).concat(order, [...ps.keys()].slice(last + 1));
        return after.length === expected.length && expected.every((index, k) => ps[index].kind === after[k].kind &&
            ps[index].styleId === after[k].styleId && visibleText(ps[index]) === visibleText(after[k]));
    };
    let composed = compose(false);
    if (!readsAsExpected(composed.text)) composed = compose(true);
    const { text, startOf } = composed;
    // The caret on the same text of its paragraph, wherever that is now; at the start of the next paragraph that is left,
    // if its own went (else at the end); at the start of the paragraph after a gap it was in.
    const placed = (place) => {
        if (place < start) return place;
        if (place > end) return place + text.length - (end - start);
        for (let i = first; i <= last; i++) {
            if (place > ps[i].end) continue;
            if (place >= ps[i].start && startOf.has(i)) return startOf.get(i) + place - ps[i].start;
            for (let j = i; j <= last; j++) if (startOf.has(j)) return startOf.get(j);
            break;
        }
        return start + text.length;
    };
    const result = source.slice(0, start) + text + source.slice(end);
    if (result === source) return null;
    const [from, to] = ordered(selection);
    return from !== to ? { source: result, anchor: start, caret: start + text.length }
        : { source: result, anchor: placed(selection.caret), caret: placed(selection.caret) };
}

// The paragraphs that move put in the places of those that move, in the order `order` gives them; null if it is theirs.
function moved(moving, given, order) {
    const ordered = order(moving.slice());
    if (ordered.every((index, k) => index === moving[k])) return null;
    const result = given.slice();
    moving.forEach((index, k) => (result[given.indexOf(index)] = ordered[k]));
    return result;
}

/**
 * Remove Duplicate Paragraphs (MaxPad's): every paragraph of those the selection touches (or of the whole document) that
 * is the same as one before it, the same text in the same style, taken out; one with a picture is no paragraph's
 * duplicate.
 */
export function removeDuplicateParagraphs(state, selection) {
    return reorder(state, selection, (moving, given, ps) => {
        const seen = new Set();
        const kept = given.filter((i) => {
            if (!moving.includes(i) || ps[i].runs.some((run) => run.image)) return true;
            const key = ps[i].styleId + '\n' + visibleText(ps[i]);
            return !seen.has(key) && !!seen.add(key);
        });
        return kept.length < given.length ? kept : null;
    });
}

/** Reverse Paragraph Order (MaxPad's): the paragraphs the selection touches (or all of them) the last first. */
export function reverseParagraphOrder(state, selection) {
    return reorder(state, selection, (moving, given) => moved(moving, given, (list) => list.reverse()));
}

/**
 * Sort Paragraphs in Ascending (or, with `descending`, Descending) Order (MaxPad's): the paragraphs the selection touches
 * (or all of them) in the order of their text, as the language `locales` (the browser's, if not given) orders words: a
 * capital and a small letter told apart only where the text is otherwise the same; the same texts keep their order.
 */
export function sortParagraphs(state, selection, descending = false, locales = undefined) {
    const collator = new Intl.Collator(locales);
    return reorder(state, selection, (moving, given, ps) => moved(moving, given, (list) => list.sort((a, b) =>
        collator.compare(visibleText(ps[a]), visibleText(ps[b])) * (descending ? -1 : 1))));
}

/**
 * Add Prefix and Suffix, Remove Prefix and Suffix (MaxPad's `Affix`): `text` put at the start of the text of each
 * paragraph and heading the selection touches (the caret's, with none), after what a quote, a list or a heading puts in
 * front of it, or at the end of its last line with `atEnd`; with `add` false, taken from each whose text starts (or ends)
 * with it, or, for a prefix, whose line does (a "- " that made it an item). What is put in is Markdown, as what is typed is.
 */
export function affix(state, selection, text, atEnd = false, add = true) {
    if (!text) return null;
    const [first, last] = touched(state, selection), source = state.source, edits = [];
    for (let i = first; i <= last; i++) {
        const p = state.paragraphs[i];
        if (!isBreakable(p)) continue;
        const start = p.contentStart, end = p.end;
        const holds = (at, lowest) => at >= lowest && at + text.length <= end && source.startsWith(text, at);
        if (add) {
            const at = atEnd ? end : start;
            edits.push([at, at, text]);
            continue;
        }
        const from = atEnd ? end - text.length : holds(start, start) ? start : p.start;
        if (holds(from, atEnd ? start : p.start)) edits.push([from, from + text.length, '']);
    }
    return applied(state, selection, edits);
}
