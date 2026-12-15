// The inline formats as edits of the source: a port of MaxPad.Editing's InlineFormatting (MarkdownTools'
// MaxMark.Editing/InlineFormatting.cs, its rules in MarkdownTools/Documents/maxpad-editing.md, "The formats"), worked out
// from the inlines the parser reads, not from the characters round the selection:
//
// - With a selection, the format is on if all the text of it is in the format, and the toggle takes it off; otherwise it
//   puts it on all of the text. The text is what the selection takes of each paragraph, heading or cell, without the
//   white space at its ends and without what is not text (a quote's marker, a table's pipes).
// - The format goes round each stretch of text that no construct is cut by: text that starts inside a link or another
//   format and goes on outside it is two stretches, each formatted in its own place (`*a «b* c»` made bold is
//   `*a **b*** **c**`). Text in the format already is left as it is (`**foo «bar** baz»` is `**foo bar** **baz**`), and
//   a stretch with whole constructs of the format inside takes their delimiters away (`a **b** c` made bold is
//   `**a b c**`). A code span, a picture, an address and an escape are kept whole.
// - Taking it off part of a construct splits the construct round that part, its ends moved out of any construct they
//   would cut; the same format inside what comes off goes with it (`**a __«b»__ c**` is `**a** b **c**`).
// - A caret in a construct of the format (or at either end of it) takes the construct off; in a word it puts the format
//   on the word, the caret keeping its place in it; elsewhere in text it puts in a pair of delimiters with the caret
//   between them -- not where they would be all there is on the line, at a line's start for a strikethrough, or inside
//   an escape or a character reference (`&amp;`).
// - The selection afterwards is on the same text: from the start of its first text to the end of its last.
//
// Until 2026-12-15 this was a rule of this editor's own, which wrote broken Markdown for formats on nested formats
// (`***«x»***` with italic taken off was `****x****`); MaxPad's own cases are in test/commands.test.js.

export const DELIMITERS = {
    strong: '**', em: '*', highlight: '==', underline: '++', strike: '~~', code: '`', sub: '~', sup: '^',
};
export const FORMATS = Object.keys(DELIMITERS);

const EMPHASIS = new Set(['strong', 'em', 'highlight', 'underline', 'strike', 'sub', 'sup']);

const isWhite = (ch) => ch !== undefined && /\s/.test(ch);

/** The inlines of a projected paragraph's own text (a cell's of its cell). */
export function inlinesOf(paragraph) {
    if (!paragraph.block) return [];
    if (paragraph.kind === 'cell') {
        const rows = paragraph.block.rows.filter((row) => !row.delimiter);
        return rows[paragraph.cell.row]?.cells[paragraph.cell.column]?.inlines ?? [];
    }
    if (paragraph.kind === 'paragraph' || paragraph.kind === 'heading') return paragraph.block.inlines ?? [];
    return [];
}

const formattable = (paragraph) => paragraph.kind === 'paragraph' || paragraph.kind === 'heading' || paragraph.kind === 'cell';

// ---- The formats -------------------------------------------------------------------------------------------------------

const matches = (node, format) => node.type === format;

// How many characters of its delimiter a construct has at each end: an emphasis's, a code span's backticks.
function delimiterLength(node, source) {
    if (EMPHASIS.has(node.type)) return node.delimiter ?? 0;
    if (node.type === 'code') {
        let ticks = 0;
        while (source[node.start + ticks] === '`') ticks++;
        return ticks;
    }
    return 0;
}

/**
 * What goes before and after `content` to make it the format. A code span has as many backticks as it takes to be no
 * run of them in it, and a space on each side if what is in it starts or ends with a backtick, or has a space at both
 * ends (which the reader would take off).
 */
export function delimitersOf(format, content) {
    if (format !== 'code') return [DELIMITERS[format], DELIMITERS[format]];
    let length = 1;
    while (hasBacktickRun(content, length)) length++;
    const ticks = '`'.repeat(length);
    const pad = content.length > 0 && (content[0] === '`' || content[content.length - 1] === '`' ||
        (content[0] === ' ' && content[content.length - 1] === ' ' && content.trim().length > 0));
    return pad ? [ticks + ' ', ' ' + ticks] : [ticks, ticks];
}

function hasBacktickRun(text, length) {
    for (let i = 0; i < text.length; i++) {
        if (text[i] !== '`') continue;
        let run = 1;
        while (text[i + run] === '`') run++;
        if (run === length) return true;
        i += run - 1;
    }
    return false;
}

// ---- Where the text is -------------------------------------------------------------------------------------------------

// The inlines of each paragraph, heading and table cell that [start, end] touches (its ends included).
function inlineBlocks(state, start, end) {
    const blocks = [];
    const seen = new Set();
    const first = state.paragraphIndexAt(start), last = state.paragraphIndexAt(end);
    for (let index = first; index <= last; index++) {
        const paragraph = state.paragraphs[index];
        if (!paragraph || !formattable(paragraph)) continue;
        const inlines = inlinesOf(paragraph);
        if (!inlines.length || seen.has(inlines)) continue;
        seen.add(inlines);
        blocks.push(inlines);
    }
    return blocks;
}

// Whether an inline's own inlines are text to format (the text of a link or of a format), not something to keep whole.
const holdsText = (node) => (node.type === 'link' && node.children?.length > 0 && node.textStart > node.start) ||
    (EMPHASIS.has(node.type) && node.children?.length > 0);

// The part of an inline that a selection takes for its own, as where its text is: null for none (a line break, white
// space). Of a text it is the text the selection covers, without the white space at its ends; of anything else (a code
// span, a picture, an address, an escape, a character reference, HTML) all of it, since it is not cut.
function contentOf(node, start, end, source) {
    switch (node.type) {
        case 'softbreak':
        case 'hardbreak':
            return null;
        case 'text': {
            let from = Math.max(start, node.start), to = Math.min(end, node.end);
            while (from < to && isWhite(source[from])) from++;
            while (to > from && isWhite(source[to - 1])) to--;
            return from < to ? [from, to] : null;
        }
        default:
            return [node.start, node.end];
    }
}

// What looking over the text of a selection finds: whether some of it is in the format and whether some is not, where
// the text starts and ends, and the outermost constructs of the format it is in.
function scanOf(blocks, start, end, format, source) {
    const scan = { formatted: false, unformatted: false, start: Infinity, end: -Infinity, constructs: [] };
    const look = (nodes, formatted) => {
        for (const node of nodes) {
            if (node.end <= start || node.start >= end) continue;
            let inFormat = formatted;
            if (!formatted && matches(node, format)) {
                inFormat = true;
                scan.constructs.push(node);
            }
            if (holdsText(node)) {
                look(node.children, inFormat);
                continue;
            }
            const content = contentOf(node, start, end, source);
            if (!content) continue;
            if (inFormat) scan.formatted = true;
            else scan.unformatted = true;
            // (where the selection is afterwards: what it covers of a construct that is not cut, not all of it; an escape
            // is not cut in two)
            let [from, to] = content;
            if (node.type !== 'text' && node.type !== 'escape') {
                let a = Math.max(from, start), b = Math.min(to, end);
                while (a < b && isWhite(source[a])) a++;
                while (b > a && isWhite(source[b - 1])) b--;
                if (a < b) [from, to] = [a, b];
            }
            scan.start = Math.min(scan.start, from);
            scan.end = Math.max(scan.end, to);
        }
    };
    for (const inlines of blocks) look(inlines, false);
    return scan;
}

// ---- Toggling ----------------------------------------------------------------------------------------------------------

const order = (selection) =>
    selection.anchor <= selection.caret ? [selection.anchor, selection.caret] : [selection.caret, selection.anchor];

/**
 * Toggles `format` ('strong', 'em', 'highlight', 'underline', 'strike', 'code', 'sub', 'sup') on the selection, or at the
 * caret: `{ source, caret, anchor }`, the selection on the same text (backward if it was); null when nothing can be done
 * there (no text in the selection, or no place for the format at the caret).
 */
export function toggleInline(state, selection, format) {
    const [a, b] = order(selection);
    const plan = a === b ? atCaret(state, a, format) : onSelection(state, a, b, format);
    return plan && resultOf(state, plan, selection.anchor > selection.caret);
}

/**
 * Takes `format` off all the text of the selection that is in it, whatever of the rest is not (MaxPad's `TakeOffAll`,
 * which its Clear Formatting does format by format); null where none of it is, and for a caret.
 */
export function takeOffInline(state, selection, format) {
    const [a, b] = order(selection);
    if (a === b) return null;
    const scan = scanOf(inlineBlocks(state, a, b), a, b, format, state.source);
    if (!scan.formatted) return null;
    const edits = [];
    for (const construct of scan.constructs) takeOff(construct, a, b, format, state.source, edits);
    const plan = planOf(edits, scan.start, scan.end);
    return plan && resultOf(state, plan, selection.anchor > selection.caret);
}

/**
 * Whether the selection is in `format`: all of its text in the format; a caret in a construct of it (or at either end of
 * one). What a toolbar shows as pressed.
 */
export function isInline(state, selection, format) {
    const [a, b] = order(selection);
    if (a === b) return inlineBlocks(state, a, a).some((inlines) => innermost(inlines, a, format) !== null);
    const scan = scanOf(inlineBlocks(state, a, b), a, b, format, state.source);
    return scan.formatted && !scan.unformatted;
}

function resultOf(state, plan, backward) {
    let source = state.source;
    for (let i = plan.edits.length - 1; i >= 0; i--) {
        const edit = plan.edits[i];
        source = source.slice(0, edit.start) + edit.inserted + source.slice(edit.start + edit.removed.length);
    }
    const { start, end } = plan;
    return backward ? { source, caret: start, anchor: end } : { source, caret: end, anchor: start };
}

function onSelection(state, start, end, format) {
    const source = state.source;
    const blocks = inlineBlocks(state, start, end);
    const scan = scanOf(blocks, start, end, format, source);
    if (!scan.formatted && !scan.unformatted) return null;
    const edits = [];
    if (!scan.unformatted) {
        for (const construct of scan.constructs) takeOff(construct, start, end, format, source, edits);
    } else {
        for (const inlines of blocks) putOn(inlines, start, end, format, source, edits);
    }
    return planOf(edits, scan.start, scan.end);
}

// The plan of edits made in any order (`{ start, removed, inserted }`), in order of place, an insertion before a
// deletion that starts at the same place, with the selection that had the given ends before them; null for none.
function planOf(edits, selectionStart, selectionEnd) {
    if (!edits.length) return null;
    const ordered = [...edits].sort((x, y) => x.start - y.start || x.removed.length - y.removed.length);
    return { edits: ordered, start: map(ordered, selectionStart, true), end: map(ordered, selectionEnd, false) };
}

// Where a place of the source is after the edits: an insertion at the place itself is before it or after it, as asked;
// a place in what an edit removed is where the edit was.
function map(edits, position, insertionsBefore) {
    let shift = 0;
    for (const edit of edits) {
        const removedEnd = edit.start + edit.removed.length;
        if (edit.start > position) break;
        if (edit.start === position) {
            if (edit.removed.length === 0 && insertionsBefore) {
                shift += edit.inserted.length;
                continue;
            }
            break;
        }
        if (removedEnd > position) return edit.start + shift;
        shift += edit.inserted.length - edit.removed.length;
    }
    return position + shift;
}

const edit = (start, removed, inserted) => ({ start, removed, inserted });

// The format put on the stretches of text the selection has in a paragraph's inlines, each round the text of one place
// in the tree.
function putOn(inlines, start, end, format, source, edits) {
    const runs = [];
    stretches(inlines, start, end, format, source, runs);
    for (const [from, to] of runs) putAround(inlines, from, to, format, source, edits);
}

// The format round the text from one place to another, and the constructs of the format inside it taken apart (it is
// all in the format now, and what is in it twice is the same as once).
function putAround(inlines, from, to, format, source, edits) {
    const inside = [];
    constructsWithin(inlines, from, to, format, inside);
    const removed = [];
    for (const construct of inside) {
        const length = delimiterLength(construct, source);
        removed.push([construct.start, construct.start + length], [construct.end - length, construct.end]);
    }
    removed.sort((x, y) => x[0] - y[0]);
    let content = '', position = from;
    for (const [a, b] of removed) {
        content += source.slice(position, a);
        position = b;
    }
    content += source.slice(position, to);
    const [open, close] = delimitersOf(format, content);
    edits.push(edit(from, '', open), edit(to, '', close));
    for (const [a, b] of removed) edits.push(edit(a, source.slice(a, b), ''));
}

// The stretches of text a selection has in a list of inlines that are not in the format: runs of neighbours, cut where
// a construct is only partly in the selection (its own text is looked at in its own list) or is in the format.
function stretches(inlines, start, end, format, source, runs) {
    let runStart = -1, runEnd = -1;
    const flush = () => {
        if (runStart >= 0) runs.push([runStart, runEnd]);
        runStart = -1;
    };
    for (const node of inlines) {
        if (node.end <= start || node.start >= end) continue;
        const whole = node.start >= start && node.end <= end;
        if (matches(node, format) && !whole) {
            flush();
            continue;
        }
        if (holdsText(node) && !whole) {
            flush();
            stretches(node.children, start, end, format, source, runs);
            continue;
        }
        const content = contentOf(node, start, end, source);
        if (content) {
            if (runStart < 0) runStart = content[0];
            runEnd = content[1];
        }
    }
    flush();
}

// The constructs of the format that lie wholly within a stretch, at any depth.
function constructsWithin(inlines, from, to, format, found) {
    for (const node of inlines) {
        if (node.end <= from || node.start >= to) continue;
        if (matches(node, format) && node.start >= from && node.end <= to) found.push(node);
        if (holdsText(node)) constructsWithin(node.children, from, to, format, found);
    }
}

// Takes the format off the text of a selection that a construct of it has: all of the construct if the selection has
// all of its text, otherwise the part it has, so that the construct is split round it (or shortened, at one end of it).
// What is left either side keeps the construct's own delimiter.
function takeOff(construct, start, end, format, source, edits) {
    const length = delimiterLength(construct, source);
    const contentStart = construct.start + length, contentEnd = construct.end - length;
    let from = Math.max(start, contentStart), to = Math.min(end, contentEnd);
    while (from < to && isWhite(source[from])) from++;
    while (to > from && isWhite(source[to - 1])) to--;
    if (from >= to) return;
    if (from > contentStart || to < contentEnd) [from, to] = keepConstructsWhole(construct, from, to);
    // (what of the format is inside what comes off goes too: a bold inside a bold)
    if (construct.children) {
        const inside = [];
        constructsWithin(construct.children, from, to, format, inside);
        for (const inner of inside) unwrap(inner, source, edits);
    }
    // (a code span is not split: what is in it is literal, and a piece of it is not a span of its own)
    if (format === 'code' || (from <= contentStart && to >= contentEnd)) {
        unwrap(construct, source, edits);
        return;
    }
    const delimiter = source.slice(construct.start, contentStart);
    const leftCore = source.slice(contentStart, from).trimEnd().length;
    const rightCore = source.slice(to, contentEnd).trimStart().length;
    if (leftCore === 0) edits.push(edit(construct.start, delimiter, ''));
    else edits.push(edit(contentStart + leftCore, '', delimiter));
    if (rightCore === 0) edits.push(edit(contentEnd, delimiter, ''));
    else edits.push(edit(contentEnd - rightCore, '', delimiter));
}

// The ends of a stretch inside a construct, moved out to the ends of any construct within it that they cut (an escape
// is one: it is not cut in two).
function keepConstructsWhole(within, from, to) {
    const all = [];
    const collect = (nodes) => {
        for (const node of nodes ?? []) {
            if (node.type !== 'text') all.push(node);
            collect(node.children);
        }
    };
    collect(within.children);
    let moved;
    do {
        moved = false;
        for (const inner of all) {
            if (inner.start < from && from < inner.end) {
                from = inner.start;
                moved = true;
            }
            if (inner.start < to && to < inner.end) {
                to = inner.end;
                moved = true;
            }
        }
    } while (moved);
    return [from, to];
}

// Takes a construct's delimiters away, and the space a code span has on each side if it has one on both (it is not part
// of the code).
function unwrap(construct, source, edits) {
    const length = delimiterLength(construct, source);
    let contentStart = construct.start + length, contentEnd = construct.end - length;
    if (construct.type === 'code' && contentEnd - contentStart >= 2 && source[contentStart] === ' ' &&
        source[contentEnd - 1] === ' ' && /\S/.test(source.slice(contentStart, contentEnd))) {
        contentStart++;
        contentEnd--;
    }
    edits.push(edit(construct.start, source.slice(construct.start, contentStart), ''));
    edits.push(edit(contentEnd, source.slice(contentEnd, construct.end), ''));
}

// ---- At the caret ------------------------------------------------------------------------------------------------------

// The innermost construct of the format that a place is in (at either end of it too).
function innermost(inlines, position, format) {
    for (const node of inlines) {
        if (position < node.start || position > node.end) continue;
        if (holdsText(node)) {
            const deeper = innermost(node.children, position, format);
            if (deeper) return deeper;
        }
        if (matches(node, format)) return node;
    }
    return null;
}

// Whether some of the inlines' text, or a construct that is not cut, is in [from, to).
function hasContent(inlines, from, to, source) {
    for (const node of inlines) {
        if (node.end <= from || node.start >= to) continue;
        if (holdsText(node) ? hasContent(node.children, from, to, source) : contentOf(node, from, to, source)) return true;
    }
    return false;
}

// A character reference (`&amp;`, `&#38;`): a text node of its own, as the parser reads it.
const reEntity = /^&(?:#[xX][a-f0-9]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});$/i;
const isEntity = (node, source) => node.type === 'entity' ||
    (node.type === 'text' && source[node.start] === '&' && reEntity.test(source.slice(node.start, node.end)));

// The text a place is in, or at an end of: `{ start, end }` of the run of text nodes round it (the parser reads text in
// pieces, at a "_" or a "*" that delimits nothing), or of a character reference (`&amp;`, `entity`), which is a text of
// its own as in MaxPad's DOM; null for none.
function textAt(inlines, position, source) {
    const text = (node) => node?.type === 'text' && !isEntity(node, source);
    for (let i = 0; i < inlines.length; i++) {
        const node = inlines[i];
        if (position < node.start || position > node.end) continue;
        if (isEntity(node, source)) return { start: node.start, end: node.end, entity: true };
        if (text(node)) {
            let first = i, last = i;
            while (text(inlines[first - 1]) && inlines[first - 1].end === inlines[first].start) first--;
            while (text(inlines[last + 1]) && inlines[last + 1].start === inlines[last].end) last++;
            return { start: inlines[first].start, end: inlines[last].end, entity: false };
        }
        if (holdsText(node)) {
            const deeper = textAt(node.children, position, source);
            if (deeper) return deeper;
        }
    }
    return null;
}

// Whether a place is between a backslash that escapes and what it escapes.
function insideEscape(source, position) {
    if (position <= 0 || position >= source.length || source[position - 1] !== '\\') return false;
    if (!/[!-/:-@[-`{-~]/.test(source[position])) return false;
    let backslashes = 0;
    for (let i = position - 1; i >= 0 && source[i] === '\\'; i--) backslashes++;
    return backslashes % 2 === 1;
}

function atCaret(state, caret, format) {
    const source = state.source;
    // (a paragraph ends where its text does: a caret after the spaces typed at its end is not in it, but next to it)
    let trimmed = caret;
    while (trimmed > 0 && (source[trimmed - 1] === ' ' || source[trimmed - 1] === '\t')) trimmed--;
    const blocks = inlineBlocks(state, trimmed, caret);
    // (in a construct of the format: it comes off)
    for (const inlines of blocks) {
        const construct = innermost(inlines, caret, format);
        if (!construct) continue;
        const edits = [];
        unwrap(construct, source, edits);
        return planOf(edits, caret, caret);
    }
    for (const inlines of blocks) {
        const leaf = textAt(inlines, caret, source);
        const afterTheText = !leaf && caret > trimmed && inlines[inlines.length - 1].end === trimmed;
        if (!leaf && !afterTheText) continue;
        if (leaf) {
            // (in a word: it goes on the word, the caret keeping its place in it)
            const [from, to] = leaf.entity ? [caret, caret] : wordAround(source, leaf, caret);
            if (from < to) {
                const [open, close] = delimitersOf(format, source.slice(from, to));
                const around = [edit(from, '', open), edit(to, '', close)];
                const place = map(around, caret, caret !== to);
                return { edits: around, start: place, end: place };
            }
            // (anywhere else in text: a pair, if it is not all there is on its line, which would make a rule of it, and
            // not at the start of the line for a strikethrough, whose tildes would open a fence there, and not inside
            // an escape or a character reference, which the pair would break)
            const lineStart = state.lineStart(state.lineAt(caret)), lineEnd = state.lineEnd(state.lineAt(caret));
            const inEntity = (leaf.entity && caret > leaf.start && caret < leaf.end) || insideEntity(source, leaf, caret);
            if (!hasContent(inlines, lineStart, lineEnd, source) || insideEscape(source, caret) || inEntity ||
                (format === 'strike' && !hasContent(inlines, lineStart, caret, source))) return null;
        }
        const [opening, closing] = delimitersOf(format, '');
        return { edits: [edit(caret, '', opening + closing)], start: caret + opening.length, end: caret + opening.length };
    }
    return null;
}

// The word a place touches, within a text: letters, digits and the underscore, and an apostrophe between two letters or
// digits; an empty range for none (or for only underscores and apostrophes).
function wordAround(source, leaf, position) {
    const letter = (ch) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
    const isWord = (i) => letter(source[i]) || source[i] === '_' ||
        ((source[i] === "'" || source[i] === '’') && letter(source[i - 1]) && letter(source[i + 1]));
    let from = position, to = position;
    while (from > leaf.start && isWord(from - 1)) from--;
    while (to < leaf.end && isWord(to)) to++;
    while (from < to && insideEscape(source, from)) from++;
    if (!/[^_'’]/.test(source.slice(from, to))) return [position, position];
    // (the name of a character reference, `&amp;`, is no word)
    if (source[from - 1] === '&' && source[to] === ';') return [position, position];
    return [from, to];
}

// Whether a place is inside a character reference (`&am¦p;`) of a text, which the parser reads with the text round it.
function insideEntity(source, leaf, position) {
    for (let i = position - 1; i >= leaf.start && i >= position - 33; i--) {
        if (source[i] === ';' || isWhite(source[i])) return false;
        if (source[i] !== '&') continue;
        const match = /^&(?:#[xX][a-f0-9]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});/i.exec(source.slice(i, leaf.end));
        return match !== null && position < i + match[0].length;
    }
    return false;
}
