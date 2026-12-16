// The Table menu's commands on the table the caret is in (MaxPad's TableService; MarkPad's the same): pure functions of
// the source and the selection, each giving `{ source, caret, anchor }` or null for nothing to do, as the commands of
// commands.js do. A table is taken as its lines -- the header row, the delimiter row and the body rows, each with what
// holds it in front of its first pipe (a quote's markers, a list item's indent) -- and a command writes lines of it again.
// These are Part 1's of "Table commands, in parts" (`documents/how-the-editor-works.md`, section 15): rows and columns
// put in and taken out, a column aligned, the table deleted; Part 2's: text made a table, and a table text; and Part
// 3's: a whole table selected replaced, and a column's cells emptied.

const ordered = ({ anchor, caret }) => [Math.min(anchor, caret), Math.max(anchor, caret)];

/**
 * Where a line's `index`th pipe is, or its length if it has no such pipe (MaxPad's `PipeAt`). A "\|" is a pipe of the
 * text, not the edge of a cell (GFM).
 */
export function pipeAt(line, index) {
    let found = 0;
    for (let i = 0; i < line.length; i++) {
        if (line[i] !== '|' || (i > 0 && line[i - 1] === '\\')) continue;
        if (found === index) return i;
        found++;
    }
    return line.length;
}

/** What is between a line's `column`th pair of pipes, padding and all (MaxPad's `CellOf`). */
export function cellOf(line, column) {
    const from = pipeAt(line, column) + 1, to = pipeAt(line, column + 1);
    return from <= to && to <= line.length ? line.slice(from, to) : '';
}

/** What a delimiter cell says: 'left', 'center', 'right', or '' for one that says nothing (MaxPad's `AlignmentOf`). */
export function alignmentOf(cell) {
    const trimmed = cell.trim();
    const left = trimmed.startsWith(':'), right = trimmed.length > 1 && trimmed.endsWith(':');
    return left && right ? 'center' : left ? 'left' : right ? 'right' : '';
}

// A delimiter cell aligned as asked, of the length given: a colon at each side it is aligned to, dashes between them, one
// at least (MaxPad's `Delimiter`).
function delimiterCell(alignment, length) {
    const left = alignment === 'left' || alignment === 'center', right = alignment === 'right' || alignment === 'center';
    return (left ? ':' : '') + '-'.repeat(Math.max(1, length - left - right)) + (right ? ':' : '');
}

/**
 * The table a place of the source is in, as its lines (MaxPad's `Spot`): `{ start, end, lines, row, column, columns }`,
 * `row` 0 for the header and 1 on for the body rows, line 0 the header row, line 1 the delimiter row and line r + 1 body
 * row r. Null outside a table, or for one whose lines are not its rows one after another (one this cannot take apart).
 */
export function tableAt(state, offset) {
    const p = state.paragraphAt(offset);
    if (!p?.cell) return null;
    const leaf = p.cell.table.block, rows = leaf.rows ?? [];
    if (rows.length < 2 || rows.some((row, k) => row.line !== rows[0].line + k)) return null;
    const start = state.lineStart(rows[0].line), end = state.lineEnd(rows[rows.length - 1].line);
    const lines = state.source.slice(start, end).split('\n');
    if (lines.length !== rows.length) return null;
    return { start, end, lines, row: p.cell.row, column: p.cell.column, columns: leaf.columns };
}

// Where a body row (or the header) is among the table's lines, and where a line begins in the source as the lines stand.
const lineOf = (row) => (row === 0 ? 0 : row + 1);
const offsetOf = (table, line) => table.start + table.lines.slice(0, line).reduce((sum, text) => sum + text.length + 1, 0);

// The table written again from its lines, the caret where the command put it.
function rewritten(state, table, caret) {
    const text = table.lines.join('\n');
    return { source: state.source.slice(0, table.start) + text + state.source.slice(table.end), caret, anchor: caret };
}

/** What the Table menu asks of the caret's table: `{ row, column, rows, columns, alignment }`, or null outside one. */
export function tableInfo(state, selection) {
    const table = tableAt(state, selection.caret);
    if (!table) return null;
    return {
        row: table.row, column: table.column, rows: table.lines.length - 1, columns: table.columns,
        alignment: alignmentOf(cellOf(table.lines[1], table.column)),
    };
}

/**
 * Insert Table Row Above or Below (MaxPad's `InsertRow`): an empty row on a line of its own beside the caret's, with
 * what holds the table in front of it, the caret in its first cell. Below the header row is below the delimiter row;
 * nothing goes above the header.
 */
export function insertRow(state, selection, above = false) {
    const table = tableAt(state, selection.caret);
    if (!table || (above && table.row === 0)) return null;
    const beside = table.lines[lineOf(table.row)];
    const prefix = beside.slice(0, pipeAt(beside, 0));
    const row = prefix + '|' + '  |'.repeat(table.columns);
    const line = above ? lineOf(table.row) : lineOf(table.row + 1);
    if (line < table.lines.length) {
        const at = offsetOf(table, line), caret = at + prefix.length + 2;
        return { source: state.source.slice(0, at) + row + '\n' + state.source.slice(at), caret, anchor: caret };
    }
    // (a row after the last: the line ending goes in front of it, since the table's last line has none of its own)
    const caret = table.end + 1 + prefix.length + 2;
    return { source: state.source.slice(0, table.end) + '\n' + row + state.source.slice(table.end), caret, anchor: caret };
}

// The body rows a delete would take (MaxPad's `RowsToDelete`): those the selection reaches into in the caret's table, or
// the caret's; never the header. Null where that leaves none.
function rowsToDelete(state, selection, table) {
    let first = table.row, last = table.row;
    const [a, b] = ordered(selection);
    if (a !== b) {
        const from = tableAt(state, a), to = tableAt(state, b);
        if (from && to && from.start === table.start && to.start === table.start) {
            first = Math.min(from.row, to.row);
            last = Math.max(from.row, to.row);
        }
    }
    first = Math.max(first, 1);
    return first <= last ? [first, last] : null;
}

/** Whether Delete Row would take anything: a body row the selection touches. */
export function canDeleteRows(state, selection) {
    const table = tableAt(state, selection.caret);
    return !!table && !!rowsToDelete(state, selection, table);
}

/**
 * Delete Row (MaxPad's `DeleteRows`): the rows the selection reaches into, or the caret's; the header row never, though
 * a selection that reaches into it still takes the body rows it covers.
 */
export function deleteRows(state, selection) {
    const table = tableAt(state, selection.caret);
    const rows = table && rowsToDelete(state, selection, table);
    if (!rows) return null;
    const first = lineOf(rows[0]), last = lineOf(rows[1]);
    let from = offsetOf(table, first), to;
    if (last + 1 < table.lines.length) {
        to = offsetOf(table, last + 1);
    } else {
        // (the last rows: they have no line ending of their own to take, so the one in front of them goes instead, or the
        // table would be left ending in a blank line)
        to = table.end;
        from -= 1;
    }
    return { source: state.source.slice(0, from) + state.source.slice(to), caret: from, anchor: from };
}

/**
 * Insert Table Column Left or Right (MaxPad's `InsertColumn`): a cell put in on every line at the caret column's left
 * edge (or its right one), the delimiter's dashes spaced as its first cell is, the others empty; the caret in the new
 * cell of its row.
 */
export function insertColumn(state, selection, right = false) {
    const table = tableAt(state, selection.caret);
    if (!table) return null;
    const hyphens = cellOf(table.lines[1], 0).startsWith(' ') ? ' --- ' : '---';
    const pipe = table.column + (right ? 1 : 0), caretLine = lineOf(table.row);
    table.lines = table.lines.map((line, k) => {
        const at = pipeAt(line, pipe);
        return line.slice(0, at) + '|' + (k === 1 ? hyphens : '') + line.slice(at);
    });
    const caret = offsetOf(table, caretLine) + pipeAt(table.lines[caretLine], pipe) + 1;
    return rewritten(state, table, caret);
}

/** Whether Delete Column would take anything: a table is never left without a column. */
export function canDeleteColumn(state, selection) {
    return (tableAt(state, selection.caret)?.columns ?? 0) > 1;
}

/**
 * Delete Column (MaxPad's `DeleteColumn`): the caret's column, from every line, with the pipe that was its left edge;
 * the caret where the column was, in the one now in its place (or, for the last, in the one now last). Never the last.
 */
export function deleteColumn(state, selection) {
    const table = tableAt(state, selection.caret);
    if (!table || table.columns <= 1) return null;
    const landing = Math.min(table.column, table.columns - 2), caretLine = lineOf(table.row);
    table.lines = table.lines.map((line) => line.slice(0, pipeAt(line, table.column)) +
        line.slice(pipeAt(line, table.column + 1)));
    const caret = offsetOf(table, caretLine) + pipeAt(table.lines[caretLine], landing) + 1;
    return rewritten(state, table, caret);
}

/**
 * Align Column Left, Center, Right or by Style (MaxPad's `AlignColumn`): `alignment` 'left', 'center', 'right', or ''
 * for a column that says nothing (its cells as the stylesheet aligns them). Only the column's cell of the delimiter row
 * is written, spaced as it was and as long (its length is how wide the column is drawn); the selection stays on its text.
 */
export function alignColumn(state, selection, alignment) {
    const table = tableAt(state, selection.caret);
    if (!table) return null;
    const line = table.lines[1];
    const from = pipeAt(line, table.column) + 1, to = pipeAt(line, table.column + 1);
    if (from > to) return null;
    const cell = line.slice(from, to);
    const written = line.slice(0, from) + (cell.startsWith(' ') ? ' ' : '') + delimiterCell(alignment, cell.trim().length) +
        (cell.endsWith(' ') && cell.length > 1 ? ' ' : '') + line.slice(to);
    if (written === line) return null;
    const at = offsetOf(table, 1), end = at + line.length, moved = written.length - line.length;
    const kept = (place) => (place >= end ? place + moved : place); // (never in the delimiter row itself)
    return {
        source: state.source.slice(0, at) + written + state.source.slice(end),
        caret: kept(selection.caret), anchor: kept(selection.anchor),
    };
}

/**
 * Delete Table (MaxPad's `DeleteTable`): the whole table, with the line endings after it where there is more of the
 * document, else with those before it.
 */
export function deleteTable(state, selection) {
    const table = tableAt(state, selection.caret);
    if (!table) return null;
    const source = state.source;
    let { start, end } = table;
    while (source[end] === '\n') end++;
    if (end === source.length) while (start > 0 && source[start - 1] === '\n') start--;
    return { source: source.slice(0, start) + source.slice(end), caret: start, anchor: start };
}

// ---- Converting (Part 2: MaxPad's ConvertTextToTable and ConvertTableToText) ----------------------------------------

// Whether the text up to a place ends with a blank line (two line endings, or nothing but one); whether what follows a
// place is a blank line, or nothing at all (MaxPad's `EndsBlank` and `StartsBlank`).
const endsBlank = (text, at) => text[at - 1] === '\n' && (at - 1 === 0 || text[at - 2] === '\n');
const startsBlank = (text, at) => (text[at] === '\n' ? at + 1 >= text.length || text[at + 1] === '\n' : at >= text.length);

// The source of a block's inlines: its text as it is written, without a heading's marks.
function inlineText(source, block) {
    const inlines = block?.inlines ?? [];
    return inlines.length ? source.slice(inlines[0].start, inlines[inlines.length - 1].end) : '';
}

/**
 * A paragraph's or a heading's text as a cell of a table has it (MaxPad's `CellText`): as it is written, without a
 * heading's marks, its lines trimmed and joined by a space (a row is one line, so a break at a line's end goes) and a
 * pipe of the text escaped, which would otherwise end the cell.
 */
export function cellText(source, block) {
    const lines = inlineText(source, block).split('\n').map((line, k, all) => {
        const trimmed = line.trim();
        return k < all.length - 1 && trimmed.endsWith('\\') ? trimmed.slice(0, -1).trimEnd() : trimmed;
    });
    return lines.filter((line) => line).join(' ').replace(/(?<!\\)\|/g, '\\|'); // (a pipe not escaped already)
}

// The paragraphs Convert Text to Table makes cells of (MaxPad's `TextToConvert`): those from the selection's first to
// its last (not one it ends at the start of the text of, which it does not reach into), or the caret's; each a paragraph
// or a heading of the document's own, not in a list, a quote or a table; the blank ones between are only gaps. Null if
// one is anything else, or there is none.
function textToConvert(state, selection) {
    const [a, b] = ordered(selection), ps = state.paragraphs;
    if (!ps.length) return null;
    const first = state.paragraphIndexAt(a);
    let last = state.paragraphIndexAt(b);
    if (a !== b && last > first && b <= ps[last].contentStart) last--;
    const chosen = [];
    for (let i = first; i <= last; i++) {
        const p = ps[i];
        if (p.kind === 'blank') continue;
        if ((p.kind !== 'paragraph' && p.kind !== 'heading') || p.cell || p.block?.parent?.type !== 'document') return null;
        chosen.push(p);
    }
    return chosen.length ? chosen : null;
}

/** Whether Convert Text to Table can make a table of what the selection touches. */
export function canConvertTextToTable(state, selection) {
    return !!textToConvert(state, selection);
}

/**
 * Convert Text to Table (MaxPad's): the paragraphs the selection touches made a table `columns` wide, each one a cell in
 * their order, row by row, the first row its header; empty cells fill a last row they leave short. A gap is left on
 * either side where there is none; the caret goes to the first cell.
 */
export function convertTextToTable(state, selection, columns) {
    const chosen = columns >= 1 ? textToConvert(state, selection) : null;
    if (!chosen) return null;
    const source = state.source;
    const start = chosen[0].start, end = state.lineEnd(chosen[chosen.length - 1].lastLine);
    const cells = chosen.map((p) => cellText(source, p.block));
    const rows = Math.ceil(cells.length / columns);
    while (cells.length < rows * columns) cells.push('');
    const lines = [];
    for (let row = 0; row < rows; row++) {
        lines.push('| ' + cells.slice(row * columns, (row + 1) * columns).join(' | ') + ' |');
        if (row === 0) lines.push('| ' + Array(columns).fill('---').join(' | ') + ' |');
    }
    // (without a gap after it, a line of text after the table would be a row of it)
    const before = start === 0 || endsBlank(source, start) ? '' : '\n';
    const after = startsBlank(source, end) ? '' : '\n';
    const caret = start + before.length + 2;
    return { source: source.slice(0, start) + before + lines.join('\n') + after + source.slice(end), caret, anchor: caret };
}

// The table Convert Table to Text makes paragraphs of: the caret's, if it is one of the document's own -- not inside a
// list or a quote, whose marks its paragraphs would have to carry.
function tableToConvert(state, selection) {
    const table = tableAt(state, selection.caret);
    const leaf = table && state.paragraphAt(selection.caret).cell.table.block;
    return table && leaf.parent?.type === 'document' ? { table, leaf } : null;
}

/** Whether Convert Table to Text can make text of the caret's table. */
export function canConvertTableToText(state, selection) {
    return !!tableToConvert(state, selection);
}

/**
 * Convert Table to Text (MaxPad's): the caret's table made paragraphs again, one of each cell, row by row, a blank line
 * between them: the cell's text as it is written, a pipe of it unescaped. An empty cell makes none (Markdown has no empty
 * paragraph), so after Convert Text to Table this gives back the very text there was. A gap is left after them where the
 * table had none; the caret goes to the first paragraph.
 */
export function convertTableToText(state, selection) {
    const found = tableToConvert(state, selection);
    if (!found) return null;
    const { table, leaf } = found, source = state.source;
    const texts = [];
    for (const row of leaf.rows) {
        if (row.delimiter) continue;
        for (const cell of row.cells) {
            const text = source.slice(cell.start, cell.end).replace(/\\\|/g, '|').trim();
            if (text) texts.push(text);
        }
    }
    const after = startsBlank(source, table.end) ? '' : '\n';
    const written = texts.join('\n\n') + after;
    return {
        source: source.slice(0, table.start) + written + source.slice(table.end), caret: table.start, anchor: table.start,
    };
}

// ---- Selecting (Part 3: MaxPad's ReplaceSelectedTable and EmptyCells) -----------------------------------------------

/**
 * The table the selection is, whole -- what Select Table selects, from its first cell's start to its last cell's end --
 * as `{ start, end }`, its lines in the source; null for any other selection (MaxPad's `SelectedTableSource`).
 */
export function selectedTable(state, selection) {
    const [a, b] = ordered(selection);
    if (a === b) return null;
    const ps = state.paragraphs, i = state.paragraphIndexAt(a), j = state.paragraphIndexAt(b);
    const first = ps[i], last = ps[j];
    if (!first?.cell || !last?.cell || first.cell.table !== last.cell.table) return null;
    if (ps[i - 1]?.cell?.table === first.cell.table || ps[j + 1]?.cell?.table === last.cell.table) return null;
    if (a > first.start || b < last.end) return null;
    const table = tableAt(state, a);
    return table && { start: table.start, end: table.end };
}

/**
 * A whole table selected replaced whole by `text`, what is typed or pasted, or nothing (Backspace, Delete, Cut), not
 * emptied cell by cell as a selection across cells would be (MaxPad's `ReplaceSelectedTable`). Nothing in its place
 * leaves one empty paragraph where it was, not two: where a blank line and more follow, the line ending after it goes too.
 * Null if the selection is not a whole table.
 */
export function replaceSelectedTable(state, selection, text) {
    const table = selectedTable(state, selection);
    if (!table) return null;
    const source = state.source, put = text.replace(/\r\n?/g, '\n');
    let end = table.end;
    const next = source.indexOf('\n', end + 1), line = source.slice(end + 1, next < 0 ? source.length : next);
    if (!put && source[end] === '\n' && end + 1 < source.length && !/\S/.test(line)) end++;
    const caret = table.start + put.length;
    return { source: source.slice(0, table.start) + put + source.slice(end), caret, anchor: caret };
}

/**
 * A column's cells emptied (Delete, Backspace or Cut with a table's column selected, the view's 'emptyCells' command:
 * `indexes` are its cells' paragraphs), as one edit, their pipes staying; the caret at the start of the first. Null where
 * every one of them is empty already.
 */
export function emptyCells(state, selection, indexes) {
    const ps = state.paragraphs;
    const cells = indexes.map((i) => ps[i]).filter((p) => p?.kind === 'cell' && !p.cell.missing && p.end > p.start);
    if (!cells.length) return null;
    let source = state.source;
    for (const p of [...cells].sort((x, y) => y.start - x.start)) source = source.slice(0, p.start) + source.slice(p.end);
    const caret = ps[indexes[0]]?.start ?? cells[0].start;
    return { source, caret, anchor: caret };
}
