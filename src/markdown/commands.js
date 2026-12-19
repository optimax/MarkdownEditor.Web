// What each edit command does to the Markdown source: pure functions of a state (the source, read) and a selection
// ({ anchor, caret }, offsets in the source) that give the source after the command and where the caret is in it --
// `{ source, caret, anchor }` -- or null when the command does nothing there. The rules are MaxPad's
// (MarkdownTools/Documents/maxpad-editing.md, section 2): Enter and Shift+Enter by the block, Backspace and Delete at
// a block's edges, lists, quotes, code, tables, and blank lines (the first blank line after a block only separates it
// from what follows; each further one is an empty paragraph).

import { MarkdownState, lineEndOf } from './state.js';
import { isRevealed } from './projection.js';
import { backspaceStart, deleteEnd, previousWordBoundary, nextWordBoundary } from '../view/text.js';

const ordered = (selection) =>
    selection.anchor <= selection.caret ? [selection.anchor, selection.caret] : [selection.caret, selection.anchor];

const result = (source, caret, anchor = caret) => ({ source, caret, anchor });

const isTextKind = (paragraph) => paragraph.kind === 'paragraph' || paragraph.kind === 'heading';

/**
 * Where the text of a paragraph ends in the source. A heading's block writes syntax after its text, which its paragraph
 * holds too, hidden: an ATX heading's closing #s, with the white space round them, and a setext heading's underline, on
 * the line after. Any other paragraph's text ends where the paragraph does.
 */
function textEnd(state, p) {
    const block = p.block;
    if (p.kind !== 'heading' || !block) return p.end;
    if (block.setext) return Math.min(p.end, state.lineEnd(block.lines[block.lines.length - 1].line));
    return Math.min(p.end, Math.max(p.contentStart, block.contentEnd ?? p.end));
}

/**
 * What is typed or pasted over a paragraph a triple click selected takes the place of its text alone (the view has given
 * the selection back the paragraph's end): from the start of its text, what its block puts in front of it -- an item's
 * marker, a heading's hashes, a quote's `>` -- left out, to the end of its text, a heading's closing hashes and
 * underline left out, so that the paragraph stays what it was, as Word keeps a paragraph's kind (the user's answer (a),
 * 2026-12-19, to "Delete After a Triple Click"). Any other selection is given back as it is.
 */
export function paragraphTextOf(state, selection) {
    const [from, to] = ordered(selection);
    const p = state.paragraphAt(from);
    if (!p || !isTextKind(p) || from < p.start || from > p.contentStart || to < p.contentStart || to > p.end) {
        return selection;
    }
    return { anchor: p.contentStart, caret: Math.min(to, textEnd(state, p)) };
}

/**
 * Whether the view of paragraph `p` has nothing but syntax in [from, to) of the source: what a run's owner says is syntax,
 * shown at the caret or hidden (a marker, a heading's hashes, an inline construct's delimiters), and white space too with
 * `spaces`; a picture and a footnote's number are text. A caret with nothing but syntax before it is at the start of the
 * paragraph's text, and with nothing but syntax after it at its end, for Enter, Backspace and Delete: MaxPad's
 * `OnlySyntaxBefore` and `OnlySyntaxAfter`. (A click at the end of "Some **bold**" puts the caret before the closing
 * delimiter, which Enter took for text: "Some **bold", a blank line, "**".)
 */
function onlySyntax(p, from, to, spaces = false) {
    const a = from - p.start, b = to - p.start; // (the view's index: a paragraph's runs are its source from its start)
    for (const run of p.runs ?? []) {
        if (run.start + run.text.length <= a || run.start >= b) continue;
        if (run.image || run.note) return false;
        if (run.owner !== null) continue;
        const text = run.text.slice(Math.max(0, a - run.start), b - run.start);
        if (spaces ? /\S/.test(text) : text.length > 0) return false;
    }
    return true;
}

const onlySyntaxBefore = (p, c) => onlySyntax(p, p.start, c);

const onlySyntaxAfter = (p, c, end = p.end, spaces = false) => onlySyntax(p, c, end, spaces);

/**
 * Two paragraphs of text made one: the text of `second`, from `from`, goes to the end of the text of `first`, the caret
 * between them. What the block of `first` writes after its text stays after it -- a setext heading's underline under all
 * of it, an ATX heading's closing #s on the heading's own line, after the first line that joins it -- and what the block
 * of `second` writes round its text goes: its hashes or its marker, its closing #s or its underline.
 */
function joinParagraphs(state, first, second, from = second.contentStart) {
    const source = state.source;
    const at = textEnd(state, first);
    const text = source.slice(Math.max(from, second.contentStart), Math.max(from, textEnd(state, second)));
    const closing = source.slice(at, first.end);
    const cut = closing && !first.block.setext && text.includes('\n') ? text.indexOf('\n') : text.length;
    return result(source.slice(0, at) + text.slice(0, cut) + closing + text.slice(cut) + source.slice(second.end), at);
}

// ---- Selections ------------------------------------------------------------------------------------------------------

/**
 * The range a selection takes of the source when it is deleted, cut or copied: a construct whose text the selection takes
 * all of is taken with its syntax (selecting "bold" in **bold** takes the asterisks too), and a selection from the start
 * of a paragraph's text that takes its whole text and its end -- it ends at the start of a later line, or in what the
 * block of a later paragraph puts in front of its text, or at the start of that text -- takes the lines before there
 * whole, what the block puts in front of the text ("# ", "- ") with them, and nothing of the later paragraph: its
 * marker stays (`taken`). A selection of less takes only what it selects.
 */
export function selectedRange(state, selection) {
    const { a, b } = taken(state, selection);
    return [a, b];
}

/**
 * What a selection takes (`selectedRange`), and whether it is from the start of a text: `{ a, b, fromText }`. It is,
 * when it starts at the start of the text of a paragraph or a heading -- or inside what the block puts in front of that
 * text, or after a delimiter that opens the text and goes with it -- and takes its whole text and its end: it ends,
 * where `beforeALaterText` says, at the start of a line after the paragraph's last. Then it takes what is in front of
 * the text too, from the start of its line. A selection that takes less is taken as it is: `# «Title »here` leaves
 * `# here`, a heading (MaxPad's rule, its user's "Only take as much text as is actually selected", 2026-12-03, its
 * revert `df06bf5` of the rule it had taken from here; this editor's user's answer (a), 2026-12-05). A selection from
 * the very start of its line is taken as it is, with a later paragraph's marker if it reaches past one: the marker
 * shown at the caret is text selected like any other. These are the conditions of MaxPad's `Deletion` (the user,
 * 2026-12-02: "Do what MaxMark and MarkPad are doing").
 */
function taken(state, selection) {
    const [from, to] = ordered(selection);
    let a = from, b = to;
    if (a === b) return { a, b, fromText: false };
    for (let round = 0; round < 8; round++) {
        let changed = false;
        for (const construct of constructsAround(state, a, b)) {
            const [contentStart, contentEnd] = contentOf(construct);
            if (a <= contentStart && b >= contentEnd && (a > construct.start || b < construct.end)) {
                a = Math.min(a, construct.start);
                b = Math.max(b, construct.end);
                changed = true;
            }
        }
        if (!changed) break;
    }
    const first = state.paragraphAt(a);
    if (!first || !isTextKind(first) || from <= first.start || a > first.contentStart || b <= first.contentStart) {
        return { a, b, fromText: false };
    }
    // (the paragraph's whole text and its end: to the start of a line after its last)
    const end = beforeALaterText(state, first, b);
    if (end <= state.lineEnd(first.lastLine) || state.lineStart(state.lineAt(end)) !== end) {
        return { a, b, fromText: false };
    }
    return { a: first.start, b: end, fromText: true };
}

/**
 * Where a selection from the start of the text of `first` ends that reaches `b`: at the start of the line of `b` when
 * `b` is in a later paragraph, in what its block puts in front of its text or at the start of that text, and at `b`
 * otherwise. `- «a`, `- »b` takes the first item's line and leaves `- b`, an item: Shift+Down from the start of an
 * item's text ends there, and deleted with the marker of the next, it left that one a paragraph (MaxPad's
 * `InFrontOfALaterParagraph`; the user, 2026-12-02: "Yes, keep it"). What is in front of the later paragraph's text is
 * its block's whatever it is, as in MaxPad: an item's marker, a heading's hashes, a quote's marker, the indentation of
 * code or of an item's second paragraph.
 */
function beforeALaterText(state, first, b) {
    const last = state.paragraphAt(b);
    if (!last || last.start <= first.start || b <= last.start || b > last.contentStart) return b;
    return state.lineAt(last.contentStart) === last.firstLine ? state.lineStart(last.firstLine) : b;
}

// The inline constructs of the paragraphs from a to b that reach either of them.
function constructsAround(state, a, b) {
    const out = [];
    const firstIndex = state.paragraphIndexAt(a), lastIndex = state.paragraphIndexAt(b);
    const leaves = new Set();
    for (let i = firstIndex; i <= lastIndex; i++) {
        const block = state.paragraphs[i]?.block;
        if (block && !leaves.has(block)) leaves.add(block);
    }
    const walk = (nodes) => {
        for (const node of nodes ?? []) {
            if (node.end < a || node.start > b) continue;
            if (hasDelimiters(node)) out.push(node);
            if (node.children) walk(node.children);
        }
    };
    for (const leaf of leaves) {
        walk(leaf.inlines);
        if (leaf.rows) for (const row of leaf.rows) for (const cell of row.cells) walk(cell.inlines);
    }
    return out;
}

const hasDelimiters = (node) =>
    ['em', 'strong', 'highlight', 'underline', 'strike', 'sub', 'sup', 'code', 'link', 'image', 'autolink'].includes(node.type);

/** Where a construct's own text is: [start, end) inside its delimiters. */
export function contentOf(node) {
    switch (node.type) {
        case 'code':
        case 'autolink':
            return [node.contentStart, node.contentEnd];
        case 'link':
        case 'image':
            return [node.textStart, node.textEnd];
        default:
            return [node.start + (node.delimiter ?? 0), node.end - (node.delimiter ?? 0)];
    }
}

/** The Markdown a selection copies (its source, with the syntax of what it takes whole). */
export function copiedText(state, selection) {
    const [a, b] = selectedRange(state, selection);
    return state.source.slice(a, b);
}

/**
 * Whether a selection has an end in a table cell and the other end out of that cell: what it takes would have the
 * table's own pipes in it, so it is not typed over, cut or deleted (MaxPad's `SpansCells`). A selection that starts
 * before a table and ends after it takes the table whole, and is none.
 */
export function spansCells(state, a, b) {
    if (a === b) return false;
    const first = state.paragraphAt(a), last = state.paragraphAt(b);
    return first !== last && (first?.kind === 'cell' || last?.kind === 'cell');
}

/**
 * Deletes the selection (Delete, Backspace or Cut over it, and Enter and Shift+Enter before they make their break):
 * nothing, if it reaches across the cells of a table. What goes is what `selectedRange` says. Where it ends at the start
 * of a line, what follows comes up as it is, and nothing is put in: after a selection from the start of a paragraph's
 * text (`taken`) the caret is at the start of the text that comes up, when that is on that line (`- «a`, `- »b` is
 * `- ¦b`; MaxPad's `Deletion`). Text left on a line whose marker went, by a selection from the start of the paragraph's
 * text or of its line, or of the marker alone, is set apart from a paragraph on the line before it by a line ending,
 * the caret at its start (`continuesTheLineBefore`).
 */
export function deleteSelection(state, selection) {
    const { a, b, fromText } = taken(state, selection);
    if (a === b || spansCells(state, a, b)) return null;
    if (state.paragraphAt(a)?.kind === 'cell') return cellEdit(state, a, b, '');
    if (state.lineStart(state.lineAt(b)) === b) {
        const text = fromText && b < state.source.length ? state.paragraphAt(b).contentStart : b;
        const kept = text >= b && state.lineAt(text) === state.lineAt(b) ? text - b : 0;
        return result(state.replaced(a, b, ''), a + kept);
    }
    const put = continuesTheLineBefore(state, a, b) ? '\n' : '';
    return result(state.replaced(a, b, put), a + put.length);
}

/**
 * Whether what is left of a line, when [a, b) goes, would be more of the paragraph on the line before it: [a, b) takes
 * what a paragraph's block puts in front of its text, from the start of its line -- all of it, alone (a selection of
 * the marker, shown at the caret: the user, 2026-12-02, asked whether it should be set apart as Backspace sets it,
 * "Yes") or with some of the text (a selection from the start of the text, `taken`, or of the line) -- text is left
 * after it on the line, and the line before is a line of a paragraph. CommonMark
 * reads such a line as that paragraph's own, a lazy continuation line: `- a`, `- «b »c` would be one item, "a c", and
 * `a`, `# «T»x` one paragraph. After a heading, code, a table or a blank line nothing continues, and nothing is put
 * in. (MaxPad's `ContinuesTheLineBefore`, with its conditions; as Backspace at the start of an item's text sets what
 * is left apart, `removeItemMarker`.)
 */
function continuesTheLineBefore(state, a, b) {
    const first = state.paragraphAt(a);
    if (!first || !isTextKind(first) || a !== first.start || first.contentStart <= first.start) return false;
    if (b < first.contentStart) return false;
    const line = state.lineAt(a);
    if (line === 0 || state.lineStart(line) !== a || state.isBlankLine(line - 1)) return false;
    if (!/\S/.test(state.source.slice(b, state.lineEnd(state.lineAt(b))))) return false;
    // (the paragraph that the line before is a line of: a table's delimiter row is of none, and the paragraph found
    // for its end is the one after it)
    const end = state.lineEnd(line - 1), before = state.paragraphAt(end);
    return before?.kind === 'paragraph' && end >= before.start && end <= before.end;
}

// ---- Rows pasted as a table -------------------------------------------------------------------------------------

/**
 * The rows of text whose cells are between tabs, as a spreadsheet copies them (MaxPad's 9855cca): every line has a tab
 * (one line of two cells is rows too), a line ending at the end left out; null for any other text.
 */
export function rowsOf(text) {
    const lines = text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
    if (!lines.length || !lines.every((line) => line.includes('\t'))) return null;
    return lines.map((line) => line.split('\t').map((cell) => cell.trim()));
}

/** Rows as a pipe table, as Insert Table writes one: the first row its header, a pipe in a cell escaped. */
export function pipeTable(rows) {
    const columns = Math.max(...rows.map((row) => row.length));
    const line = (row) => '| ' + Array.from({ length: columns }, (_, i) => cellText(row[i] ?? '')).join(' | ') + ' |';
    return [line(rows[0]), '|' + ' --- |'.repeat(columns), ...rows.slice(1).map(line)].join('\n');
}

/**
 * Rows pasted outside a table: a pipe table where the selection was, a blank line before and after it where the text
 * has none, the caret at its end (MaxPad's 9855cca). Null in code, HTML, a table or a container (a quote, a list
 * item), where the rows are pasted as their text.
 */
export function pasteRowsAsTable(state, selection, rows) {
    const deleted = ordered(selection)[0] === ordered(selection)[1] ? null : deleteSelection(state, selection);
    if (ordered(selection)[0] !== ordered(selection)[1] && !deleted) return null;
    const at = deleted ? deleted.caret : selection.caret;
    const next = deleted ? new MarkdownState(deleted.source) : state;
    const p = next.paragraphAt(at);
    if (p && !['paragraph', 'heading', 'blank'].includes(p.kind)) return null;
    if (state.doc.flavor === 'commonmark') return null; // (a flavor of no tables: the rows as text)
    if (next.marks(next.lineAt(at)).length) return null;
    const before = next.source.slice(0, at), after = next.source.slice(at);
    const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
    const tail = !after || after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
    const table = pipeTable(rows);
    return result(before + lead + table + tail + after, at + lead.length + table.length);
}

/**
 * Rows pasted with the caret in a table cell (`p`): its cells filled from that one, across and down, the cells past
 * the table's last column left out and rows added where it has too few; the caret at the end of the first cell's text
 * (MaxPad's 00a78e7).
 */
export function fillCells(state, p, rows) {
    const block = p.cell.table.block, columns = p.cell.table.columns;
    const table = block.rows.filter((row) => !row.delimiter);
    const r0 = p.cell.row, c0 = p.cell.column;
    const edits = [];
    const added = [];
    let first = null;
    rows.forEach((cells, i) => {
        const texts = cells.slice(0, Math.max(0, columns - c0)).map((cell) => cellText(cell));
        const row = table[r0 + i];
        if (!row) {
            added.push(Array.from({ length: columns }, (_, k) => (k >= c0 ? texts[k - c0] ?? '' : '')));
            return;
        }
        const missing = [];
        texts.forEach((text, j) => {
            const cell = row.cells[c0 + j];
            if (cell) {
                edits.push({ start: cell.start, end: cell.end, text });
                if (i === 0 && j === 0) first = { start: cell.start, length: text.length };
            } else {
                missing[c0 + j] = text;
            }
        });
        if (missing.length) {
            // (the cells the row lacks, made at its end: an empty one for each one before them)
            let end = state.lineEnd(row.line);
            while (end > row.start && /[ \t]/.test(state.source[end - 1])) end--;
            const closed = state.source[end - 1] === '|';
            let text = closed ? '' : ' |';
            for (let k = row.cells.length; k < missing.length; k++) text += ` ${missing[k] ?? ''} |`;
            edits.push({ start: end, end, text });
        }
    });
    let source = state.source;
    for (const edit of [...edits].sort((x, y) => y.start - x.start)) {
        source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
    }
    if (added.length) {
        const shift = edits.reduce((sum, edit) => sum + edit.text.length - (edit.end - edit.start), 0);
        const end = state.lineEnd(block.lastLine) + shift;
        const lines = added.map((row) => '\n| ' + row.join(' | ') + ' |').join('');
        source = source.slice(0, end) + lines + source.slice(end);
    }
    if (source === state.source) return null;
    return result(source, first ? first.start + first.length : p.start);
}

// ---- Typing ------------------------------------------------------------------------------------------------------

/**
 * Text typed or pasted at the caret, over the selection: nothing, over one that reaches across the cells of a table.
 * `cell` is the paragraph the caret is in when that is a cell its row does not have (`isMissingCell`), which only the
 * view's caret can say: such a cell is at the row's end, a place of the source that the end of the row's last cell may
 * be too, and that place alone is taken for the end of that cell's text.
 */
export function insertText(state, selection, text, cell = null) {
    let [a, b] = ordered(selection);
    if (spansCells(state, a, b)) return null;
    text = text.replace(/\r\n?/g, '\n');
    const paragraph = a === b && cell ? cell : state.paragraphAt(a);
    if (paragraph?.kind === 'cell') {
        // (a table cell is one line, and a pipe in it is text: the cell's own pipes stay the cell's)
        const typed = text.replace(/\n/g, ' ');
        if (a === b && isMissingCell(paragraph)) return typeInMissingCell(state, paragraph, cellText(typed));
        return cellEdit(state, a, b, cellText(typed, backslashesBefore(state.source, a)));
    }
    if (a === b && paragraph?.kind === 'blank' && /\S/.test(text) && paragraph.lastLine + 1 < state.lines.length) {
        // (text typed on an empty paragraph is a block of its own: the blank line after it is kept)
        const at = Math.max(a, paragraph.contentStart);
        const after = '\n' + state.blankPrefix(paragraph.firstLine);
        return result(state.replaced(at, at, text + after), at + text.length);
    }
    return result(state.replaced(a, b, text), a + text.length);
}

/**
 * Text put into a table cell, whose pipes are all text: each pipe of it escaped that is not escaped already -- after an
 * odd number of backslashes, `before` of them the source's in front of it -- ("a||b" is "a\|\|b").
 */
function cellText(text, before = 0) {
    let out = '', backslashes = before;
    for (const ch of text) {
        if (ch === '|' && backslashes % 2 === 0) out += '\\';
        out += ch;
        backslashes = ch === '\\' ? backslashes + 1 : 0;
    }
    return out;
}

/**
 * [from, to) of a table cell replaced by `text` (typed, pasted, or nothing: a delete), the cell's pipes kept what they
 * were. Only the first pipe after the edit can be changed by it, past the backslashes that follow the edit: a pipe is
 * escaped by an odd number of them. The cell's own pipe (not escaped) that the edit would escape gets a space before it,
 * padding of the cell ("x\|" of "x\\|" Backspaced is "x\ |", which shows "x\"); a pipe of the cell's text (escaped) that
 * it would leave bare gets back a backslash at the end of `text` (the caret before it). Null when that leaves the
 * source as it was (the backslash of an escaped pipe taken out: a cell has no bare pipe in its text).
 */
function cellEdit(state, from, to, text) {
    const source = state.source;
    let run = 0; // (the backslashes the edit is followed by)
    while (source[to + run] === '\\') run++;
    let insert = text, pad = '';
    if (source[to + run] === '|') {
        const escaped = (run + backslashesBefore(source, to)) % 2 === 1;
        const ending = text.length - text.replace(/\\+$/, '').length;
        const before = ending === text.length ? ending + backslashesBefore(source, from) : ending;
        const escapes = (run + before) % 2 === 1;
        if (escapes && !escaped) pad = ' ';
        else if (!escapes && escaped) insert += '\\';
    }
    const after = source.slice(0, from) + insert + source.slice(to, to + run) + pad + source.slice(to + run);
    if (after === source) return null;
    return result(after, from + text.length);
}

// The row of its table that a cell's paragraph is of.
const rowOf = (p) => p.cell.table.block.rows.find((row) => !row.delimiter && row.line === p.firstLine);

/**
 * Whether a cell's paragraph is a cell its row does not have: the row is written with fewer cells than the table has
 * columns ("| c" under a header of two), and the view shows the ones it lacks empty, at the row's end.
 */
export function isMissingCell(p) {
    return p?.kind === 'cell' && p.cell.missing === true;
}

// Text typed into a cell its row does not have: the cell is made, with the pipes the row lacks -- its last cell closed,
// an empty cell for each one missing before this one -- so that the text is this cell's. Put at the row's end as it
// was, it was more of the row's last cell ("| c" became "| cx").
function typeInMissingCell(state, p, text) {
    if (!text) return null;
    const source = state.source, row = rowOf(p);
    let at = state.lineEnd(p.firstLine);
    while (at > state.marksEnd(p.firstLine) && (source[at - 1] === ' ' || source[at - 1] === '\t')) at--;
    const last = row.cells[row.cells.length - 1];
    const closed = source[at - 1] === '|' && (!last || last.right === at - 1);
    const before = (closed ? '' : ' |') + '  |'.repeat(p.cell.column - row.cells.length) + ' ';
    const after = source.slice(0, at) + before + text + ' |' + source.slice(state.lineEnd(p.firstLine));
    return result(after, at + before.length + text.length);
}

const backslashesBefore = (source, at) => {
    let count = 0;
    while (at - count > 0 && source[at - count - 1] === '\\') count++;
    return count;
};

// ---- Enter ---------------------------------------------------------------------------------------------------------

/**
 * Enter: the paragraph or line operation for the block the caret is in. What only the editor knows: `foldedEnd`, for a
 * caret in a list item that is folded in the view, where what is folded under it ends in the source; `fenceTyped`,
 * whether typing has just made the opening fence the caret is on (or went on typing it), with nothing else changed since.
 */
export function enter(state, selection, { foldedEnd = null, fenceTyped = false } = {}) {
    const [a, b] = ordered(selection);
    if (a !== b) {
        const deleted = deleteSelection(state, selection);
        if (!deleted) return null;
        const next = new MarkdownState(deleted.source);
        return enter(next, { anchor: deleted.caret, caret: deleted.caret }) ?? deleted;
    }
    const c = a;
    const index = state.paragraphIndexAt(c);
    const p = state.paragraphs[index];
    switch (p.kind) {
        case 'code':
        case 'html':
        case 'comment':
        case 'definition':
        case 'other':
            return newLine(state, p, c);
        case 'fence':
            return enterOnOpeningFence(state, p, c, fenceTyped);
        case 'fence-close':
            if (c >= state.lineEnd(p.firstLine)) return endOfBlock(state, p);
            return newCodeLineBefore(state, p);
        case 'cell':
            return enterInCell(state, p);
        case 'rule':
            return endOfBlock(state, p);
        case 'blank':
            return enterOnBlank(state, p, c);
        default:
            break;
    }
    if (p.itemLine) return enterInItem(state, p, c, foldedEnd);
    if (p.kind === 'heading' && p.isEmpty) return endOfBlock(state, p);
    // (at the end of the text -- nothing after the caret but syntax or white space: a closing delimiter, what a heading
    // writes after its text, its closing #s, its underline -- or at its start, nothing but syntax before the caret: an
    // opening delimiter too; MaxPad's OnlySyntaxAfter and OnlySyntaxBefore)
    const end = textEnd(state, p);
    if (c >= end || !/\S/.test(state.source.slice(c, end)) || (!p.isEmpty && onlySyntaxAfter(p, c, end, true))) {
        return endOfBlock(state, p);
    }
    if (c <= p.contentStart || (!p.isEmpty && onlySyntaxBefore(p, c))) return emptyParagraphBefore(state, p, c);
    return split(state, p, c);
}

// A new empty paragraph after the block of `p`, the caret in it: one more than there were. (With another block right
// under it -- a callout's title, and its text -- what is typed in it is set apart from that block then, `insertText`:
// MaxPad's Enter writes the blank line after it at once, its `NewQuoteParagraph`.)
function endOfBlock(state, p, bp = state.blankPrefix(p.firstLine)) {
    const last = p.lastLine;
    const at = state.lineEnd(last);
    const insert = state.isBlankLineOf(last + 1, bp) ? '\n' + bp : '\n' + bp + '\n' + bp;
    const source = state.replaced(at, at, insert);
    return result(source, lineEndOf(source, last + 2));
}

// An empty paragraph before the one the caret is at the start of; the caret stays with its text.
function emptyParagraphBefore(state, p, c) {
    const bp = state.blankPrefix(p.firstLine);
    const line = p.firstLine;
    const insert = line > 0 && !state.isBlankLineOf(line - 1, bp) ? bp + '\n' + bp + '\n' : bp + '\n';
    const at = state.lineStart(line);
    return result(state.replaced(at, at, insert), c + insert.length);
}

/**
 * What a break made at the caret takes the place of, in a paragraph (`{ start, end, ending }`): the spaces round the
 * caret, and a line ending of the paragraph's own that the caret is at -- before it at the end of a line, after it at
 * the start of the next (`ending`, where it is; -1 with none) -- with what the next line starts with (a quote's marker,
 * an indentation) and, a hard break being one, its backslash or its spaces. Left in, that line ending made a blank
 * line more beside the break's own: an empty paragraph.
 */
function breakRange(state, p, c, limit = p.end) {
    const source = state.source;
    const blank = (ch) => ch === ' ' || ch === '\t';
    const contentOf = (line) => Math.min(limit, firstNonSpace(state, state.marksEnd(line), state.lineEnd(line)));
    let start = c, end = c, ending = -1;
    const line = state.lineAt(c);
    if (line > p.firstLine && c <= contentOf(line)) {
        ending = state.lineStart(line) - 1;
        start = ending;
        end = contentOf(line);
    } else {
        while (end < limit && blank(source[end])) end++;
        const hard = source[end] === '\\' && source[end + 1] === '\n' && backslashesBefore(source, end) % 2 === 0;
        const at = hard ? end + 1 : end;
        if (at < limit && source[at] === '\n') {
            ending = at;
            end = contentOf(state.lineAt(at) + 1);
        }
    }
    while (start > p.contentStart && blank(source[start - 1])) start--;
    if (start === ending && source[start - 1] === '\\' && backslashesBefore(source, start - 1) % 2 === 0) start--;
    return { start, end, ending };
}

// The line break of a paragraph's inlines that the source's line ending at `at` is: 'softbreak', 'hardbreak', or null
// (a line ending inside a code span).
function breakAt(nodes, at) {
    for (const node of nodes ?? []) {
        if (at < node.start || at >= node.end) continue;
        if (node.type === 'softbreak' || node.type === 'hardbreak') return node.type;
        const inside = breakAt(node.children, at);
        if (inside) return inside;
    }
    return null;
}

// The paragraph split in two at the caret: the second goes on in the same containers, a blank line between. What a
// heading writes after its text (its closing #s, its underline) stays with the heading, the first of the two.
function split(state, p, c) {
    const bp = state.blankPrefix(p.firstLine);
    const lp = state.continuationPrefix(p.firstLine);
    const limit = textEnd(state, p);
    const { start, end } = breakRange(state, p, c, limit); // (no spaces to end the first or to start the second)
    const insert = '\n' + bp + '\n' + lp;
    if (limit < p.end) {
        const source = state.source;
        const closing = source.slice(limit, p.end);
        const after = source.slice(0, start) + closing + insert + source.slice(end, limit) + source.slice(p.end);
        return result(after, start + closing.length + insert.length);
    }
    return result(state.replaced(start, end, insert), start + insert.length);
}

// The line of a block of code (or HTML) goes on in a new line, indented as this one.
function newLine(state, p, c) {
    const line = state.lineAt(c);
    const prefix = state.continuationPrefix(line) + state.source.slice(state.marksEnd(line), p.contentStart);
    const indent = /^[ \t]*/.exec(state.source.slice(p.contentStart, state.lineEnd(line)))[0];
    const insert = '\n' + prefix + indent;
    return result(state.replaced(c, c, insert), c + insert.length);
}

function newCodeLineBefore(state, p) {
    const line = p.firstLine;
    const prefix = state.continuationPrefix(line) + ' '.repeat(p.block.fenceOffset ?? 0);
    const at = state.lineStart(line);
    return result(state.replaced(at, at, prefix + '\n'), at + prefix.length);
}

// Enter on a code fence's opening line: at its end, with nothing to close it, or just typed (`fenceTyped`), the block is
// made -- a line for the code, the caret in it, and the closing fence -- so that what follows is out of the code again: a
// fence typed above a block of code is closed by that block's opening fence, which took all between into its code (MaxPad's
// `_fenceTypedAt`, its user's of 2026-09-27: "The closing fence is not being inserted"). Else the line breaks at the caret,
// as a line of code does (MaxPad's `NewLine`: in the middle of the fence's text it put a line after the fence).
function enterOnOpeningFence(state, p, c, fenceTyped = false) {
    const block = p.block;
    if (block.type === 'front_matter') return newLineAt(state, c, '');
    const line = p.firstLine;
    const prefix = state.continuationPrefix(line) + ' '.repeat(block.fenceOffset ?? 0);
    const at = state.lineEnd(line);
    if ((block.closeLine === undefined || fenceTyped) && c >= at) {
        const fence = block.fenceChar.repeat(block.fenceLength);
        const source = state.replaced(at, at, '\n' + prefix + '\n' + prefix + fence);
        return result(source, at + 1 + prefix.length);
    }
    return newLineAt(state, c, prefix);
}

function newLineAt(state, c, prefix) {
    return result(state.replaced(c, c, '\n' + prefix), c + 1 + prefix.length);
}

/**
 * Whether the caret is on the opening fence of a block of code: what the editor asks before and after typing, to know
 * whether the typing made the fence (`fenceTyped` of `enter`; MaxPad's `IsAtOpeningFence`).
 */
export function atOpeningFence(state, selection) {
    const [a, b] = ordered(selection);
    const p = a === b ? state.paragraphAt(a) : null;
    return p?.kind === 'fence' && p.block?.type !== 'front_matter';
}

// Enter on an empty paragraph: in a quote it leaves the quote; anywhere else it makes one more.
function enterOnBlank(state, p, c) {
    const line = p.firstLine;
    const marks = state.marks(line);
    const quotes = marks.filter((mark) => mark.kind === 'quote');
    if (quotes.length) {
        const outer = state.blankPrefix(line, quotes[quotes.length - 1].start);
        return exitQuote(state, line, quotes[quotes.length - 1].block, outer) ?? emptyParagraphAt(state, line, outer);
    }
    const bp = state.blankPrefix(line);
    const at = state.lineEnd(line);
    return result(state.replaced(at, at, '\n' + bp), at + 1 + bp.length);
}

/**
 * Enter on an empty paragraph of a quote: out of the quote (MaxPad's `ExitQuote`, its user's of 2026-09-22: "Enter
 * twice leaves a quote, as it leaves a list"). The caret's line goes, and at the quote's end the blank lines of the
 * quote before it go too, the lines the first Enter made: `> quote¦`, Enter twice, is `> quote`, a blank line, `¦`, the
 * quote as it was (it kept a `>` line). An empty paragraph after what is left takes its place, in the containers round
 * the quote (`outer`); in the middle of a quote, the quote is split there. Null where nothing of the quote is left.
 */
function exitQuote(state, line, quote, outer) {
    let first = line;
    if (quote && line >= quote.lastLine) {
        const bp = state.blankPrefix(line);
        while (first > 0 && state.isBlankLineOf(first - 1, bp)) first--;
    }
    if (first === 0) return null;
    const left = new MarkdownState(state.replaced(state.lineStart(first) - 1, state.lineEnd(line), ''));
    return endOfBlock(left, { firstLine: first - 1, lastLine: first - 1 }, outer);
}

// Line `line` made an empty paragraph of the containers `bp` says (a blank line more before it, where it would else be
// only the separator), the caret in it.
function emptyParagraphAt(state, line, bp) {
    const extra = line > 0 && !state.isBlankLineOf(line - 1, bp);
    const text = extra ? bp + '\n' + bp : bp;
    const start = state.lineStart(line);
    const source = state.replaced(start, state.lineEnd(line), text);
    return result(source, start + text.length);
}

// Enter in a list item: a new item after the caret (a number one more, a task unchecked), or after the item's text when
// nothing but syntax is after the caret; in front of the text, a new empty item before the item (MaxPad's
// `EnterInListItem`); in an empty item it leaves the list, an empty paragraph where the item was. In an item folded in
// the view (`foldedEnd`: where what is folded under it ends) the new item goes after what is folded (`newItemAfterFolded`).
function enterInItem(state, p, c, foldedEnd = null) {
    const item = p.itemLine;
    const line = p.firstLine;
    const mark = state.marks(line).find((each) => each.kind === 'item' && each.block === item);
    if (!mark) return split(state, p, c);
    // (an item folded away under an empty first line is no empty item: what is under it is the item's)
    const folded = foldedEnd !== null && foldedEnd > p.end;
    const hasText = !p.emptyItem && /\S/.test(state.source.slice(p.contentStart, p.end));
    if (!hasText && !folded) return exitItem(state, line, mark);
    if (c <= p.contentStart && hasText) {
        // (before the item's text -- Home puts the caret before its marker -- a new item goes before it, with the same
        // marker and what the line starts with, a task's box unchecked; the caret stays with the text, and a checked
        // task keeps its check. It made "- - item", an item in an item, and gave a task's check to the empty item.)
        const lineStart = state.lineStart(line);
        const ahead = state.source.slice(lineStart, mark.end) + (p.task ? '[ ] ' : '') + '\n';
        const made = result(state.replaced(lineStart, lineStart, ahead), c + ahead.length);
        return folded ? { ...made, fold: [p.start, p.start + ahead.length] } : made;
    }
    if (onlySyntaxAfter(p, c, p.end, true)) c = p.end;
    const outer = state.continuationPrefix(line, mark.start);
    let marker = state.source.slice(mark.start, mark.end);
    if (item.parent.ordered) {
        const number = (item.parent.start ?? 1) + item.parent.children.indexOf(item) + 1;
        marker = marker.replace(/\d+/, String(number));
    }
    if (p.task) marker += '[ ] ';
    const { start, end } = breakRange(state, p, c);
    const insert = '\n' + outer + marker;
    if (folded) return newItemAfterFolded(state, p, start, end, insert, foldedEnd);
    return result(state.replaced(start, end, insert), start + insert.length);
}

/**
 * Enter in an empty item: out of the list (MaxPad's `ExitListItem`). In a list of more items than this one, the item and
 * the line ending before it go, and an empty paragraph after what is left of the list takes its place, one more than
 * the blank lines there (`- a`, `- ¦`, a blank line and `after` is `- a`, a blank line, `¦`, `after`: it made the
 * item's line an empty paragraph, which left two before `after`). The only item: an empty paragraph where it was.
 */
function exitItem(state, line, mark) {
    const list = mark.block.parent;
    if (list?.children?.length > 1 && line > 0) {
        const start = state.lineStart(line) - 1;
        const left = new MarkdownState(state.replaced(start, state.lineEnd(line), ''));
        return endOfBlock(left, { firstLine: line - 1, lastLine: line - 1 });
    }
    return emptyParagraphAt(state, line, state.blankPrefix(line, mark.start));
}

/**
 * Enter in the first line of a list item that is folded in the view (MaxPad's `NewItemAfterFolded`, its user's "Lists
 * Folded", as Obsidian's): the new item goes after what is folded, where it is seen just under the item, and the text
 * after the caret ([end, p.end)) goes with it; the item keeps the rest of its line ([.., start)), and what is under it.
 * The result says which item to keep folded (`fold`: where it starts in the source before the edit and after it), for
 * the controller, which folds it again after the edit and after Undo and Redo. (The new item took over what was folded,
 * which then was its own.)
 */
function newItemAfterFolded(state, p, start, end, insert, foldedEnd) {
    const source = state.source;
    const partEnd = state.lineEnd(state.lineAt(foldedEnd));
    const tail = source.slice(end, p.end);
    const after = source.slice(0, start) + source.slice(p.end, partEnd) + insert + tail + source.slice(partEnd);
    return { ...result(after, start + (partEnd - p.end) + insert.length), fold: [p.start, p.start] };
}

/**
 * Enter in a table cell (MaxPad's `EnterInCell`, its user's of 2026-09-22): in a blank last row of the body, the row goes
 * and an empty paragraph after the table takes its place -- the table is left, as Enter on an empty item leaves a list;
 * in the last cell of the last row (of the header, in a table that has nothing else), the table is left, the caret in an
 * empty paragraph after it; anywhere else, a row under the caret's (`addTableRow`). Until 2026-12-15 Enter always added a
 * row, and never left a table.
 */
function enterInCell(state, p) {
    const table = p.cell.table.block;
    const rows = table.rows.filter((row) => !row.delimiter);
    const lastRow = p.cell.row >= rows.length - 1;
    const row = rowOf(p);
    if (!row) return addTableRow(state, p);
    const tableEnd = table.rows[table.rows.length - 1].line;
    if (lastRow && p.cell.row > 0 && isBlankRow(state.source.slice(state.lineStart(row.line), state.lineEnd(row.line)))) {
        const left = new MarkdownState(state.replaced(state.lineStart(row.line) - 1, state.lineEnd(row.line), ''));
        return endOfBlock(left, { firstLine: row.line - 1, lastLine: row.line - 1 });
    }
    if (lastRow && p.cell.column === p.cell.table.columns - 1) {
        // (after the table's last line, the delimiter row in a table that is nothing but its header; in a quote or an
        // item, a blank line of it and a new line of it, as MaxPad writes them: "> | c | d¦ |" is ">", "> ¦")
        const prefix = state.continuationPrefix(row.line);
        if (!prefix) return endOfBlock(state, { firstLine: tableEnd, lastLine: tableEnd });
        const at = state.lineEnd(tableEnd), insert = '\n' + prefix.trimEnd() + '\n' + prefix;
        return result(state.replaced(at, at, insert), at + insert.length);
    }
    return addTableRow(state, p);
}

// A row with nothing in any of its cells: nothing on its line but what is in front of the table, pipes and white space.
const isBlankRow = (line) => /^[ \t>]*[| \t]*$/.test(line);

// Enter in a table cell: a row of empty cells under the caret's (under the delimiter row, from the header), the caret
// in its first cell.
export function addTableRow(state, p, atEnd = false) {
    const table = p.cell.table.block;
    const rows = table.rows;
    let rowLine = atEnd ? rows[rows.length - 1].line : p.firstLine;
    if (!atEnd && p.cell.row === 0) rowLine = rows[1].line; // (after the delimiter row)
    const prefix = state.source.slice(state.lineStart(rowLine), state.marksEnd(rowLine));
    const row = '|' + '  |'.repeat(table.columns);
    const at = state.lineEnd(rowLine);
    const insert = '\n' + prefix + row;
    return result(state.replaced(at, at, insert), at + 1 + prefix.length + 2);
}

// ---- Shift+Enter ---------------------------------------------------------------------------------------------------

/**
 * Where Shift+Enter's break waits for what is typed next (MaxPad's `PendingBreak.cs`, its 5dbea0a; its user's "BUG: Press
 * Shift+Enter at End of Para"): at the end of a paragraph's text -- the caret with nothing after it in its paragraph but
 * syntax, or white space -- where CommonMark has no break (a backslash there is a backslash, and the empty line after it
 * would end the paragraph). `{ at, continuation }`: the end of the paragraph, where the break is written when text
 * follows it, and what each new line of it starts with (a quote's markers, an item's indentation); null where the break
 * is written at once (`softBreak`).
 */
export function waitingBreak(state, selection) {
    const [a, b] = ordered(selection);
    if (a !== b) return null;
    const p = state.paragraphAt(a);
    if (!p || p.kind !== 'paragraph' || p.isEmpty || a < p.start || a > p.end) return null;
    const index = a - p.start; // (the view's index: a paragraph's runs are its source from its start)
    let at = 0;
    for (const run of p.runs) {
        const end = at + run.text.length;
        if (run.owner === null && end > index && /\S/.test(run.text.slice(Math.max(0, index - at)))) return null;
        at = end;
    }
    return { at: p.end, continuation: state.continuationPrefix(p.firstLine) };
}

/** Shift+Enter: a hard break in a paragraph (a backslash and a line ending); a new line in code; nothing elsewhere. */
export function softBreak(state, selection) {
    const [a, b] = ordered(selection);
    if (a !== b) {
        const deleted = deleteSelection(state, selection);
        if (!deleted) return null;
        return softBreak(new MarkdownState(deleted.source), { anchor: deleted.caret, caret: deleted.caret }) ?? deleted;
    }
    const p = state.paragraphAt(a);
    // (on a fence, the line breaks at the caret, as on a line of code: it made the block, as Enter does at the end of a
    // fence nothing closes; MaxPad's SoftBreak, its NewLine)
    if (p.kind === 'fence' || p.kind === 'fence-close') return newLine(state, p, a);
    if (['code', 'html', 'definition', 'other'].includes(p.kind)) return enter(state, selection);
    if (p.kind !== 'paragraph' || p.isEmpty) return null;
    const lp = state.continuationPrefix(p.firstLine);
    const insert = '\\\n' + lp;
    // (at a line ending of the paragraph's own that is no hard break yet, the break takes its place: beside it, its
    // backslash would end a line with nothing after it, and be text)
    const range = breakRange(state, p, a);
    const soft = range.ending >= 0 && breakAt(p.block.inlines, range.ending) === 'softbreak';
    const [start, end] = soft ? [range.start, range.end] : [a, a];
    return result(state.replaced(start, end, insert), start + insert.length);
}

// ---- Backspace and Delete -------------------------------------------------------------------------------------------

/**
 * Backspace (Ctrl+Backspace with `word`). `isFolded(index)`, which only the view can say, is whether paragraph `index`
 * is folded away (in the part of a collapsed heading, callout or list item).
 */
export function backspace(state, selection, word = false, isFolded = null) {
    const [a, b] = ordered(selection);
    if (a !== b) return deleteSelection(state, selection);
    const c = a;
    const index = state.paragraphIndexAt(c);
    const p = state.paragraphs[index];
    if (c < p.start) return null;
    const blockStart = p.kind === 'cell' ? p.start : p.contentStart;
    // (nothing but syntax between the start of the text and the caret -- a delimiter that opens the text, hidden or shown:
    // the caret is at the start of the text, as MaxPad's OnlySyntaxBefore takes it, and Backspace does what it does there.
    // At "**¦two**" it took a "*".)
    const atText = isTextKind(p) && c > blockStart && !p.isEmpty && onlySyntaxBefore(p, c);
    if (!atText && (c > blockStart || (c > p.start && c < blockStart))) {
        // (at the start of a line after the paragraph's first, what is before the caret is the line ending: it goes
        // with what the line starts with -- a quote's marker, an item's indentation, which the view hides and Backspace
        // took a character at a time, nothing seen to happen -- and a hard break with its backslash or its spaces, as
        // Delete takes them from the end of the line above)
        if (isTextKind(p)) {
            const { start, end, ending } = breakRange(state, p, c, textEnd(state, p));
            if (ending >= 0 && ending < c) return result(state.replaced(start, end, ''), start);
        }
        // (a character -- or a word -- of the text, or of the syntax shown at the caret)
        const i = c - p.start;
        let from = p.start + (word ? previousWordBoundary(p.text, i) : backspaceStart(p.text, i));
        if (c > blockStart && from < blockStart) from = blockStart;
        return takeOut(state, p, from, c);
    }
    if (p.kind === 'cell') return null;
    if (p.kind === 'blank') return removeBlank(state, index, c, isFolded);
    if (!isTextKind(p)) return backspaceAtLineStart(state, index, c);
    // (spaces in front of the text -- Markdown's indentation, shown as syntax with the caret on the line -- go one at a
    // time, as the text's own do, and all at once with Ctrl, before the paragraph joins the one above)
    const indentation = indentationBefore(state, p, c);
    if (indentation > 0) {
        const from = c - (word ? indentation : 1);
        return result(state.replaced(from, c, ''), from);
    }
    const at = atText ? blockStart : c;
    if (at === p.contentStart && p.contentStart > p.start) {
        if (p.itemLine) return removeNestedEmptyItem(state, p) ?? removeItemMarker(state, p);
        if (p.kind === 'heading' && p.isEmpty) return takeOutLine(state, p, state.blankPrefix(p.firstLine));
        const quotes = state.marks(p.firstLine).filter((mark) => mark.kind === 'quote');
        if (quotes.length && p.kind === 'paragraph') return unquote(state, p);
    }
    return joinWithPrevious(state, index, c, Math.max(at, p.contentStart));
}

/**
 * Whether two paragraphs can be one, joined by Backspace or Delete (MaxPad's `CanJoin`): lines of the same block (code,
 * HTML, front matter), or paragraphs and headings in the same quote, as deep; never a table's cell, an empty paragraph
 * or a fence. (A paragraph joined one of another quote depth: `> a`, a blank line, `¦b` was `> ab`.)
 */
function canJoin(state, first, second) {
    const apart = ['cell', 'blank', 'fence', 'fence-close'];
    if (apart.includes(first.kind) || apart.includes(second.kind)) return false;
    if (first.block && first.block === second.block) return true;
    return isTextKind(first) && isTextKind(second) && quoteDepth(state, first) === quoteDepth(state, second);
}

// How many quotes a paragraph is in (MaxPad's `QuoteDepth`).
const quoteDepth = (state, p) => state.marks(p.firstLine).filter((mark) => mark.kind === 'quote').length;

/**
 * Backspace at the start of a line of code, HTML, front matter, a fence, a rule and the like (MaxPad's
 * `BackspaceAtStart`): an empty paragraph before it goes; a line of the same block before it takes this one's text,
 * after what its containers put in front of it (`canJoin`); otherwise the caret goes to the end of the paragraph before,
 * and nothing changes. (A line of HTML joined nothing, and the caret stayed at the start of a closing fence.)
 */
function backspaceAtLineStart(state, index, c) {
    const p = state.paragraphs[index], previous = state.paragraphs[index - 1];
    if (!previous) return null;
    if (previous.kind === 'blank') return joinWithPrevious(state, index, c);
    if (canJoin(state, previous, p)) return result(state.replaced(previous.end, Math.max(c, p.contentStart), ''), previous.end);
    return result(state.source, previous.end);
}

/**
 * How many spaces and tabs before the caret are the indentation of a paragraph or a heading: the white space Markdown
 * takes off the front of its line, at the start of the line or after a quote's marker and the space that goes with it
 * (MaxPad's `IndentationBefore`, its user's of 2026-10-07: Backspace joined the paragraph to the one above, spaces and
 * all). In a list item what is in front of the text is the item's, and none is counted: Backspace there takes the
 * marker off, or joins, as before.
 */
function indentationBefore(state, p, c) {
    if (p.kind !== 'paragraph' && p.kind !== 'heading') return 0;
    const line = state.lineAt(c);
    if (p.itemLine || state.marks(line).some((mark) => mark.kind === 'item' || mark.kind === 'indent')) return 0;
    const source = state.source, lineStart = state.lineStart(line);
    let from = c;
    while (from > lineStart && (source[from - 1] === ' ' || source[from - 1] === '\t')) from--;
    if (from > lineStart) {
        if (source[from - 1] !== '>') return 0;
        if (from < c && source[from] === ' ') from++;
    }
    return c - from;
}

// [from, to) of a paragraph taken out; a paragraph on a line of its own left blank by it goes with the line ending
// after it when a blank line and more follow, so that one empty paragraph is left, not two. A table cell's pipes stay
// what they were (cellEdit).
function takeOut(state, p, from, to) {
    if (p.kind === 'cell') return cellEdit(state, from, to, '');
    let start = from, end = to;
    const line = p.firstLine;
    if (p.kind === 'paragraph' && p.firstLine === p.lastLine && !p.itemLine) {
        const rest = state.source.slice(p.contentStart, from) + state.source.slice(to, p.end);
        const bp = state.blankPrefix(line);
        if (!/\S/.test(rest) && from <= p.contentStart && state.isBlankLineOf(line + 1, bp) && line + 2 < state.lines.length) {
            start = state.lineStart(line);
            end = state.lineEnd(line);
            const source = state.replaced(start, state.lineEnd(line + 1), bp);
            return result(source, start + bp.length);
        }
    }
    return result(state.replaced(start, end, ''), start);
}

// An empty heading's hashes (or the like) taken off: the line left blank, one empty paragraph.
function takeOutLine(state, p, bp) {
    const line = p.firstLine;
    const start = state.lineStart(line);
    if (state.isBlankLineOf(line + 1, bp) && line + 2 < state.lines.length) {
        return result(state.replaced(start, state.lineEnd(line + 1), bp), start + bp.length);
    }
    return result(state.replaced(start, state.lineEnd(line), bp), start + bp.length);
}

// Backspace on an empty paragraph: the paragraph goes, the caret to the end of the one before that is seen, not into a
// part folded away there, which it would open (MaxPad's `SeenBefore`, its user's "Lists Folded").
function removeBlank(state, index, c, isFolded = null) {
    const p = state.paragraphs[index];
    if (index === 0) return null;
    let seen = index - 1;
    while (isFolded && seen > 0 && isFolded(seen)) seen--;
    const previous = state.paragraphs[seen];
    const start = state.lineStart(p.firstLine) - 1;
    const source = state.replaced(start, state.lineEnd(p.firstLine), '');
    return result(source, Math.min(previous.end, start));
}

// Backspace at the start of an item's text: its marker comes off (a task's box with it); after another item, a blank
// line goes before it, so that it is a paragraph of its own and not more of that item (MaxPad's `TryRemoveListMarker`).
// The first item of a list that is not in an item loses its marker and nothing else: right under a paragraph, Markdown
// reads it as more of that paragraph, as MaxPad does (the user's answer (a) of 2026-12-15). The first item of a list in
// an item follows that item's text, and needs the blank line too.
function removeItemMarker(state, p) {
    const item = p.itemLine;
    const line = p.firstLine;
    const mark = state.marks(line).find((each) => each.kind === 'item' && each.block === item);
    if (!mark) return null;
    const outer = state.continuationPrefix(line, mark.start);
    const lineStart = state.lineStart(line);
    const bp = state.blankPrefix(line, mark.start);
    const list = item.parent;
    const first = list?.type === 'list' && list.parent?.type !== 'item' && list.children[0] === item;
    const replacement = (!first && line > 0 && !state.isBlankLine(line - 1) ? bp + '\n' : '') + outer;
    const source = state.replaced(lineStart, p.contentStart, replacement);
    return result(source, lineStart + replacement.length);
}

// Backspace in an empty item that starts on the line of the item it is in (`- - ¦`): only its own marker goes, from its
// marker to the end of the line, and the outer item is left, empty (MaxPad's `TryRemoveEmptyItem`). Null for any other.
// (Both markers went, and the item with them: `- - ¦` was `  ¦`.)
function removeNestedEmptyItem(state, p) {
    const line = p.firstLine;
    if (/\S/.test(state.source.slice(p.contentStart, state.lineEnd(line)))) return null;
    const marks = state.marks(line);
    const mark = marks.find((each) => each.kind === 'item' && each.block === p.itemLine);
    if (!mark || !marks.some((each) => each.kind === 'item' && each.block !== p.itemLine && each.start < mark.start)) {
        return null;
    }
    return result(state.replaced(mark.start, state.lineEnd(line), ''), mark.start);
}

// Backspace at the start of a quote's paragraph: one level of quote comes off its lines. Where that would make it more
// of the paragraph on the line before it ("a", "> b" would be "a b"), a blank line goes before it, as before an item
// whose marker comes off: it stays a paragraph of its own.
function unquote(state, p) {
    let source = state.source;
    let caret = p.contentStart;
    let outer = '';
    for (let line = p.lastLine; line >= p.firstLine; line--) {
        const quotes = state.marks(line).filter((mark) => mark.kind === 'quote');
        if (!quotes.length) continue;
        const mark = quotes[quotes.length - 1];
        source = source.slice(0, mark.start) + source.slice(mark.end);
        if (line === p.firstLine) {
            caret -= mark.end - mark.start;
            outer = state.blankPrefix(line, mark.start);
        }
    }
    const first = p.firstLine;
    if (first > 0 && !state.isBlankLine(first - 1) && new MarkdownState(source).paragraphAt(caret).firstLine < first) {
        const at = state.lineStart(first);
        source = source.slice(0, at) + outer + '\n' + source.slice(at);
        caret += outer.length + 1;
    }
    return result(source, caret);
}

// Backspace at the very start of a paragraph: it joins the one before it, what its block puts in front of its text
// going; an empty paragraph before it goes instead; a rule before it goes; code, a table or a fence is not joined.
// `from` is where its text is taken from: the start of its text, or the caret after it.
function joinWithPrevious(state, index, c, from = Math.max(c, state.paragraphs[index].contentStart)) {
    const p = state.paragraphs[index];
    const previous = state.paragraphs[index - 1];
    if (!previous) {
        if (p.contentStart > p.start && isTextKind(p) && from <= p.contentStart) {
            // (a first heading made a paragraph: its hashes go, and its closing #s with them)
            const text = state.source.slice(p.contentStart, textEnd(state, p));
            return result(state.source.slice(0, p.start) + text + state.source.slice(p.end), p.start);
        }
        return null;
    }
    if (previous.kind === 'blank') {
        const start = state.lineStart(previous.firstLine) - (previous.firstLine > 0 ? 1 : 0);
        const end = previous.firstLine > 0 ? state.lineEnd(previous.firstLine) : state.lineStart(previous.firstLine + 1);
        return result(state.replaced(start, end, ''), c - (end - start));
    }
    // (what cannot be one with it -- a rule, code, a table, a paragraph of another quote depth -- is not joined into: the
    // caret goes to its end, as MaxPad's BackspaceAtStart; a rule before it went until 2026-12-15)
    if (!canJoin(state, previous, p)) return result(state.source, previous.end);
    return joinParagraphs(state, previous, p, from);
}

/** Delete (Ctrl+Delete with `word`). */
export function deleteForward(state, selection, word = false) {
    const [a, b] = ordered(selection);
    if (a !== b) return deleteSelection(state, selection);
    const c = a;
    const index = state.paragraphIndexAt(c);
    const p = state.paragraphs[index];
    // (the end of a heading's text is the end of its paragraph here: Delete there, or in the closing #s or the
    // underline after it, joins the next paragraph, and takes nothing of them)
    const end = textEnd(state, p);
    // (nothing but syntax between the caret and the end of the text -- a delimiter that closes it, hidden or shown: the
    // caret is at the end of the text, as MaxPad's OnlySyntaxAfter takes it, and the next paragraph joins it, the caret
    // staying where it was. At "**two¦**" it took a "*".)
    const atEnd = isTextKind(p) && c < end && !p.isEmpty && onlySyntaxAfter(p, c, end);
    if (c < end && !atEnd) {
        // (at the end of a line of the paragraph, what is after the caret is the line ending: it goes with the spaces
        // before it, a hard break's backslash, and what the next line starts with)
        if (isTextKind(p)) {
            const range = breakRange(state, p, c, end);
            if (range.ending >= c) return result(state.replaced(c, range.end, ''), c);
        }
        const i = c - p.start;
        let to = Math.min(end, p.start + (word ? nextWordBoundary(p.text, i) : deleteEnd(p.text, i)));
        // (a line ending inside a paragraph goes with what the next line starts with: a quote's marker, an indent)
        if (state.source[to - 1] === '\n' || state.source.slice(c, to).includes('\n')) {
            const line = state.lineAt(to);
            const content = Math.min(p.end, firstNonSpace(state, state.marksEnd(line), state.lineEnd(line)));
            to = Math.max(to, content);
        }
        return takeOut(state, p, c, to);
    }
    if (p.kind === 'cell') return null;
    if (p.kind === 'blank') return deleteBlank(state, index);
    const next = state.paragraphs[index + 1];
    if (!next) return null;
    if (next.kind === 'blank') {
        return result(state.replaced(state.lineStart(next.firstLine) - 1, state.lineEnd(next.firstLine), ''), c);
    }
    if (!isTextKind(p) || !isTextKind(next)) {
        // (lines of one block -- code, HTML, front matter -- join, what the next line's containers put in front of it
        // going; nothing else that is not text does: MaxPad's CanJoin)
        return canJoin(state, p, next) ? result(state.replaced(p.end, next.contentStart, ''), c) : null;
    }
    if (!canJoin(state, p, next)) return null; // (not into a quote, nor out of one: MaxPad's CanJoin)
    const joined = joinParagraphs(state, p, next);
    return atEnd ? result(joined.source, c) : joined;
}

// Delete on an empty paragraph: its line goes, and what follows comes up to the caret as it is -- a heading with its
// hashes, an item with its marker, code, a table (MaxPad's DeleteAtEnd on a blank paragraph: its BlankLineRange). The
// empty last line of the text goes too, and the caret goes up to the end of the paragraph before it, as a word
// processor's does.
function deleteBlank(state, index) {
    const p = state.paragraphs[index];
    const next = state.paragraphs[index + 1];
    const start = state.lineStart(p.firstLine), end = state.lineEnd(p.lastLine);
    if (!next) {
        if (index === 0) return null;
        return result(state.replaced(start - 1, end, ''), Math.min(state.paragraphs[index - 1].end, start - 1));
    }
    return result(state.replaced(start, end + 1, ''), next.contentStart - (end + 1 - start));
}

function firstNonSpace(state, from, to) {
    let at = from;
    while (at < to && (state.source[at] === ' ' || state.source[at] === '\t')) at++;
    return at;
}

// ---- Tab ---------------------------------------------------------------------------------------------------------

/**
 * Tab and Shift+Tab: at the start of a list item's text the item goes one level in or out; at the start of a heading's
 * text, one level deeper or shallower; in the last cell of a table a row is added; elsewhere a tab character.
 */
export function tab(state, selection, back = false, nested = null) {
    const [a, b] = ordered(selection);
    const p = state.paragraphAt(a);
    if (p.kind === 'cell') return back ? null : addTableRow(state, p, true);
    if (a === b && a <= p.contentStart) {
        if (p.itemLine) return back ? outdentItem(state, p, nested) : indentItem(state, p);
        if (p.kind === 'heading' && p.block.markerStart !== undefined) return headingLevel(state, p, back ? -1 : 1);
        if (p.kind === 'heading' && p.block.setext) return setextLevel(state, p, back ? -1 : 1);
    }
    if (back) {
        if (a === b && state.source[a - 1] === '\t') return result(state.replaced(a - 1, a, ''), a - 1);
        return null;
    }
    return insertText(state, selection, '\t');
}

/**
 * Tab or Shift+Tab at the start of a setext heading (`Title` over `=====`) of one line of text: an ATX heading one level
 * deeper or shallower, the underline gone (MaxPad's `ChangeHeadingLevel`); nothing for one of several lines, which the
 * paragraph types join, nor past Heading 1 or 6. (Tab typed a tab there, and Shift+Tab did nothing.)
 */
function setextLevel(state, p, change) {
    const block = p.block;
    const level = Math.min(6, Math.max(1, block.level + change));
    if (level === block.level || block.lines?.length !== 1) return null;
    const line = block.lines[0].line;
    const textStart = Math.max(p.contentStart, state.marksEnd(line));
    const hashes = '#'.repeat(level) + ' ';
    const text = state.source.slice(textStart, state.lineEnd(line));
    return result(state.replaced(textStart, state.lineEnd(p.lastLine), hashes + text), textStart + hashes.length);
}

function headingLevel(state, p, change) {
    const block = p.block;
    const level = block.level + change;
    if (level < 1 || level > 6) return null;
    const start = block.markerStart;
    return result(state.replaced(start, start + block.level, '#'.repeat(level)), p.contentStart + change);
}

// An item into the item above it (indented by that item's marker), with all its lines.
function indentItem(state, p) {
    const item = p.itemLine;
    const siblings = item.parent.children;
    const position = siblings.indexOf(item);
    if (position <= 0) return null;
    const above = siblings[position - 1];
    const width = above.markerOffset + above.padding - item.markerOffset;
    if (width <= 0) return null;
    let source = state.source;
    const inserts = [];
    for (let line = item.firstLine; line <= item.lastLine; line++) {
        const mark = state.marks(line).find((each) => each.block === item && (each.kind === 'item' || each.kind === 'indent'));
        if (mark) inserts.push(mark.start);
    }
    // (an ordered item that starts a list of its own is numbered 1; one that joins the ordered list the item above ends
    // with goes on from it, MaxPad's ChangeItemLevel: it kept its own number there, `2.` after `1.` and `2.`)
    let renumber = null;
    if (item.parent.ordered) {
        const last = above.children?.[above.children.length - 1];
        const joined = last?.type === 'list' && last.ordered ? (last.start ?? 1) + last.children.length : 1;
        const mark = state.marks(p.firstLine).find((each) => each.kind === 'item' && each.block === item);
        const digits = /\d+/.exec(state.source.slice(mark.start, mark.end));
        if (digits && digits[0] !== String(joined)) {
            renumber = { at: mark.start + digits.index, length: digits[0].length, text: String(joined) };
        }
    }
    let caret = p.contentStart;
    const edits = inserts.map((at) => ({ at, length: 0, text: ' '.repeat(width) }));
    if (renumber) edits.push({ at: renumber.at, length: renumber.length, text: renumber.text });
    // (an empty item put straight under the text of the item above, where it starts a list of its own: a blank line goes
    // before it, after the indentation in the order, so that it goes in front of it)
    const lineStart = state.lineStart(p.firstLine);
    const ahead = isEmptyUnderText(state, p, above)
        ? state.source.slice(lineStart, itemMark(state, p).start).trimEnd() + '\n' : '';
    if (ahead) edits.push({ at: lineStart, length: 0, text: ahead });
    // (from the end; at the same offset, the number replaced before the indentation goes in front of it)
    edits.sort((x, y) => y.at - x.at || y.length - x.length);
    for (const edit of edits) {
        source = source.slice(0, edit.at) + edit.text + source.slice(edit.at + edit.length);
        if (edit.at < caret) caret += edit.text.length - edit.length;
    }
    if (!ahead) return result(source, caret);
    return { ...result(source, caret), nested: { blankLine: lineStart, line: lineStart + ahead.length } };
}

const itemMark = (state, p) => state.marks(p.firstLine).find((each) => each.kind === 'item' && each.block === p.itemLine);

/**
 * Whether the item of `p` has nothing after its marker, and Tab puts it straight under the text of the item above it
 * (`above` ends with a paragraph, and no blank line is between them), where it starts a list of its own. CommonMark lets
 * no empty item interrupt a paragraph: "- a", "  - " reads as a heading, "a" over its underline, and the item is gone.
 * A blank line between them keeps it an item (MaxPad's `IsEmptyUnderText`, its user's of 2026-09-28): Tab puts one in,
 * and says where (`nested` of its result: `{ blankLine, line }`), so that what is typed into the item next takes it out
 * again (`typeIntoNestedEmptyItem`), and Shift+Tab right after takes it with the indentation (`outdentItem`).
 */
function isEmptyUnderText(state, p, above) {
    if (above.children?.[above.children.length - 1]?.type !== 'paragraph') return false;
    if (/\S/.test(state.source.slice(p.contentStart, state.lineEnd(p.firstLine)))) return false;
    return p.firstLine > 0 && !state.isBlankLine(p.firstLine - 1);
}

/**
 * Text typed into the empty item that Tab has just put under the text of the item above it (`nested`: where the blank
 * line before it starts, and where the item's line starts; nothing else changed since, which the caller knows), with the
 * caret at the end of the item's line: the blank line goes, since an item with text may interrupt a paragraph, and the
 * list is as tight as one whose item was typed first and then put in with Tab. Null if that is not what is happening:
 * the text is then typed as any is (MaxPad's `TypeIntoNestedEmptyItem`).
 */
export function typeIntoNestedEmptyItem(state, selection, text, nested) {
    const [a, b] = ordered(selection);
    if (!nested || a !== b || !text || /[\r\n]/.test(text) || nested.line > state.source.length) return null;
    const line = state.lineAt(nested.line);
    if (state.lineStart(line) !== nested.line || a !== state.lineEnd(line)) return null;
    if (/\S/.test(state.source.slice(nested.blankLine, nested.line).replace(/>/g, ''))) return null;
    const kept = state.source.slice(nested.line, a);
    const source = state.source.slice(0, nested.blankLine) + kept + text + state.source.slice(a);
    return result(source, nested.blankLine + kept.length + text.length);
}

// An item out of the item it is in, with all its lines: the parent's indentation taken off them. Straight after the Tab
// that put a blank line before it (`nested`, of that Tab's result), the blank line goes too.
function outdentItem(state, p, nested = null) {
    const item = p.itemLine;
    const parentItem = item.parent.parent;
    if (!parentItem || parentItem.type !== 'item') return null;
    let source = state.source;
    let caret = p.contentStart;
    const removals = [];
    for (let line = item.firstLine; line <= item.lastLine; line++) {
        const mark = state.marks(line).find((each) => each.kind === 'indent' && each.block === parentItem);
        if (mark) removals.push(mark);
    }
    if (!removals.length) return null;
    const lineStart = state.lineStart(p.firstLine);
    if (nested && nested.line === lineStart && nested.blankLine < lineStart &&
        !/\S/.test(state.source.slice(nested.blankLine, lineStart).replace(/>/g, ''))) {
        removals.push({ start: nested.blankLine, end: lineStart });
    }
    if (item.parent.ordered) {
        const mark = state.marks(p.firstLine).find((each) => each.kind === 'item' && each.block === item);
        const digits = mark && /\d+/.exec(state.source.slice(mark.start, mark.end));
        if (parentItem.parent.ordered && digits) {
            const number = (parentItem.parent.start ?? 1) + parentItem.parent.children.indexOf(parentItem) + 1;
            const start = mark.start + digits.index;
            removals.push({ start, end: start + digits[0].length, text: String(number) });
        }
    }
    removals.sort((x, y) => y.start - x.start);
    for (const removal of removals) {
        const text = removal.text ?? '';
        source = source.slice(0, removal.start) + text + source.slice(removal.end);
        if (removal.start < caret) caret += text.length - (removal.end - removal.start);
    }
    return result(source, caret);
}

// ---- Clicks ----------------------------------------------------------------------------------------------------------

/** A task's box checked or unchecked (the source offset of its "["). */
export function toggleTask(state, offset) {
    const box = state.source.slice(offset, offset + 3);
    if (!/^\[[ xX]\]$/.test(box)) return null;
    const checked = box[1] !== ' ';
    return { source: state.replaced(offset + 1, offset + 2, checked ? ' ' : 'x'), caret: null, anchor: null };
}

/** Whether the syntax of `owner` shows at `caret` (for a host that asks of a construct). */
export { isRevealed };
