// What WebMark, the example editor, works out about text, with no page in it: the text a paragraph of the view shows
// (its Markdown syntax left out), where a term is found in it, a change of case, the counts for the status bar, and a
// file's bytes as text and back. (test/webmark.test.js tests these.)

import { SOFT_BREAK, parseMarkdown } from '../../src/index.js';

// ---- The quick switcher -------------------------------------------------------------------------------------------

/**
 * How a name matches what is typed in the quick switcher (MaxMark's `QuickSwitch`, its 9bda3c0, as Obsidian's): the
 * letters typed, in their order, anywhere in it, case aside ("bn" finds "Beta Notes"); `{ score, at }` -- the lower the
 * score the better (the letters together, and early), `at` the indexes of the letters matched -- or null.
 */
export function switchMatch(name, typed) {
    const a = name.toLowerCase(), b = typed.toLowerCase().replace(/\s+/g, '');
    const at = [];
    let from = 0;
    for (const letter of b) {
        const found = a.indexOf(letter, from);
        if (found < 0) return null;
        at.push(found);
        from = found + 1;
    }
    let score = at[0] ?? 0;
    for (let i = 1; i < at.length; i++) score += (at[i] - at[i - 1] - 1) * 2;
    return { score, at };
}

// ---- Slides -------------------------------------------------------------------------------------------------------

/**
 * A document's slides (MaxMark's View > Present as Slides, its 222a27f, as Obsidian's): the blocks of its top level
 * between its horizontal rules, each `{ start, end }` of the source; the front matter, link definitions and comments are
 * no part of one, a rule in a list, a quote or a callout parts nothing, and two rules in a row make no empty slide.
 */
export function slidesOf(source) {
    const doc = parseMarkdown(source);
    const slides = [];
    let slide = null;
    for (const block of doc.root.children) {
        if (block.type === 'thematic_break') {
            slide = null;
            continue;
        }
        if (['front_matter', 'definitions', 'comment_block'].includes(block.type) ||
            (block.type === 'html_block' && block.htmlType === 2)) continue;
        const start = doc.lines[block.firstLine].start, end = doc.lines[block.lastLine].end;
        if (slide) slide.end = end;
        else slides.push(slide = { start, end });
    }
    return slides;
}

// ---- Extract to New Document --------------------------------------------------------------------------------------

/**
 * What Extract to New Document offers to name the new document (MaxMark's `ExtractService.NameOffered`, its 1088a28):
 * the text of the extract's first heading, else of its first line, as it reads, made a name a file can have
 * (`fileNameOf`); "Untitled" where it has none.
 */
export function extractName(markdown) {
    const lines = markdown.split(/\r\n?|\n/);
    const heading = lines.find((line) => /^ {0,3}#{1,6}[ \t]/.test(line));
    const first = heading ?? lines.find((line) => /\S/.test(line)) ?? '';
    const text = first.replace(/^ {0,3}(?:#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d{1,9}[.)][ \t]+)*/, '')
        .replace(/[*_`~=+[\]]/g, '').replace(/\(.*?\)/g, '').trim();
    return fileNameOf(text) || 'Untitled';
}

/** A name a file can have: what Windows and the others will not take in one left out, and no more than 80 characters. */
export function fileNameOf(text) {
    return text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80);
}

/** The standard link Extract to New Document leaves to a file of the same folder: `[Name](Name%20encoded.md)`. */
export function linkToFile(fileName) {
    const name = fileName.replace(/\.(md|markdown|txt|text)$/i, '');
    return `[${name.replace(/([[\]\\])/g, '\\$1')}](${encodeURI(fileName).replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
}

// ---- Backlinks ----------------------------------------------------------------------------------------------------

// A document's name as a link names it: the last part of a path, with no extension, in capitals or not.
const noteKey = (name) => String(name ?? '').split(/[\\/]/).pop().replace(/\.(md|markdown|mdown|mkd|txt|text)$/i, '')
    .trim().toLowerCase();

/**
 * Backlinks (MaxMark's View > Backlinks, as Obsidian's): where other documents link to the one called `name`, and where
 * they name it without a link. `documents`: `[{ id, name, source }]`, the others' sources (one of that name is left
 * out). `linked`: a Markdown link whose address is its file (`[the plan](Project%20Plan.md#goals)`), an Obsidian link
 * (`[[Project Plan]]`) or an embed (`![[Project Plan]]`); `unlinked`: its name without the extension, as a whole word, in
 * any capitals, outside links and code. Each `{ id, start, end, text, line }`: where it is in the source, what it is,
 * and the line it is on.
 */
export function backlinksOf(name, documents) {
    const own = noteKey(name), linked = [], unlinked = [];
    if (!own) return { linked, unlinked };
    const word = new RegExp(`(?<![\\p{L}\\p{N}_])${own.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}_])`, 'giu');
    for (const doc of documents) {
        if (noteKey(doc.name) === own) continue;
        const source = doc.source, code = [], links = [];
        for (const m of source.matchAll(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}\1[^\n]*(?=\n|$)|$)/g)) {
            code.push([m.index, m.index + m[0].length]);
        }
        for (const m of source.matchAll(/`[^`\n]+`/g)) code.push([m.index, m.index + m[0].length]);
        const inCode = (at) => code.some(([a, b]) => at >= a && at < b);
        const mention = (list, start, end) => {
            const lineStart = source.lastIndexOf('\n', start - 1) + 1, lineEnd = source.indexOf('\n', end);
            list.push({ id: doc.id, start, end, text: source.slice(start, end),
                line: source.slice(lineStart, lineEnd < 0 ? source.length : lineEnd).trim() });
        };
        for (const m of source.matchAll(/!?\[\[([^\]\n]+)\]\]/g)) {
            links.push([m.index, m.index + m[0].length]);
            if (!inCode(m.index) && noteKey(m[1].split('|')[0].split('#')[0]) === own) {
                mention(linked, m.index, m.index + m[0].length);
            }
        }
        for (const m of source.matchAll(/!?\[(?:[^\]\\\n]|\\.)*\]\(\s*<?([^)\s>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
            links.push([m.index, m.index + m[0].length]);
            let address = m[1].split('#')[0];
            try {
                address = decodeURIComponent(address);
            } catch {
                // (as it is written)
            }
            const file = /\.(md|markdown|mdown|mkd|txt|text)$/i.test(address) && !/^[a-z][a-z0-9+.-]*:/i.test(address);
            if (!inCode(m.index) && file && noteKey(address) === own) mention(linked, m.index, m.index + m[0].length);
        }
        for (const m of source.matchAll(word)) {
            if (!inCode(m.index) && !links.some(([a, b]) => m.index >= a && m.index < b)) {
                mention(unlinked, m.index, m.index + m[0].length);
            }
        }
    }
    return { linked, unlinked };
}

// ---- What a paragraph shows ---------------------------------------------------------------------------------------

// A run of the view that is Markdown syntax: hidden, or shown at the caret in the syntax's style.
const SYNTAX_STYLE = /(^|\+)(syntax|rule-syntax|concealed)($|\+)/;
export const isSyntax = (run) => !!run.hidden || SYNTAX_STYLE.test(run.styleId ?? '');

const CODE_STYLE = /(^|\+)code($|\+)/;

/**
 * The text a paragraph of the view shows, as MaxMark and MarkPad search it: `text`, its runs' text without the
 * Markdown syntax (a line ending inside the paragraph a space), and `pieces`, where each stretch of it is in the
 * paragraph: `{ at` (its index in `text`), `start` (its index in the paragraph), `length`, `code` (inline code) `}`.
 * The view shows a line ending inside a paragraph as a space, which is then a character of a piece like any other,
 * and a hard break's as U+2028, which is of no piece.
 */
export function shownOf(paragraph) {
    const pieces = [];
    let text = '', index = 0;
    const add = (from, chars, code) => {
        if (!chars.length) return;
        const last = pieces[pieces.length - 1];
        if (last && last.start + last.length === from && last.code === code) last.length += chars.length;
        else pieces.push({ at: text.length, start: from, length: chars.length, code });
        text += chars;
    };
    for (const run of paragraph.runs ?? []) {
        if (!isSyntax(run)) {
            const code = CODE_STYLE.test(run.styleId ?? '');
            let from = 0;
            for (let k = 0; k <= run.text.length; k++) {
                if (k < run.text.length && run.text[k] !== SOFT_BREAK) continue;
                add(index + from, run.text.slice(from, k), code);
                if (k < run.text.length) text += ' '; // (the line ending: in the text that is searched, in no piece)
                from = k + 1;
            }
        } else if (run.text.includes(SOFT_BREAK) && !text.endsWith(' ')) {
            text += ' '; // (a line ending that is syntax's, a hard break's: the words either side of it stay two)
        }
        index += run.text.length;
    }
    return { text, pieces };
}

/**
 * The stretches of the paragraph that [from, to) of its shown text is: `[{ start, end }]`, indexes in the paragraph,
 * one for each run of text between syntax and line endings.
 */
export function stretchesOf(shown, from, to) {
    const out = [];
    for (const piece of shown.pieces) {
        const a = Math.max(from, piece.at), b = Math.min(to, piece.at + piece.length);
        if (a < b) out.push({ start: piece.start + a - piece.at, end: piece.start + b - piece.at, code: piece.code });
    }
    return out;
}

/**
 * The stretches of the paragraph's shown text between two of its own indexes, `from` and `to`: as `stretchesOf` gives
 * them, each with `at`, where it starts in the shown text.
 */
export function stretchesBetween(shown, from, to) {
    const out = [];
    for (const piece of shown.pieces) {
        const a = Math.max(from, piece.start), b = Math.min(to, piece.start + piece.length);
        if (a < b) out.push({ start: a, end: b, code: piece.code, at: piece.at + a - piece.start });
    }
    return out;
}

/** How many characters of the paragraph's shown text are before its index `index` (the caret's column, less one). */
export function shownBefore(shown, index) {
    let count = 0;
    for (const piece of shown.pieces) {
        if (piece.start >= index) break;
        count = piece.at + Math.min(piece.length, index - piece.start);
    }
    return count;
}

// ---- Finding ------------------------------------------------------------------------------------------------------

const WORD = /[\p{L}\p{N}_]/u;
const isWordAt = (text, index) => index >= 0 && index < text.length && WORD.test(text[index]);

/**
 * Where `term` is in `text`: `[{ start, end, match }]`, in order, none over another (`match` as `exec` gives it).
 * `matchCase` tells capitals from small letters; `wholeWord` takes only a match with no letter, digit or _ right before
 * or after it; `regex` takes `term` for a regular expression, MaxMark's .NET one as JavaScript reads it, `^` and `$`
 * the ends of `text` (a paragraph), a match of nothing passed over: the three boxes of MaxMark's and MarkPad's find
 * bars. Throws a SyntaxError for a pattern that is none (`patternOf`).
 */
export function findIn(text, term, { matchCase = false, wholeWord = false, regex = false } = {}) {
    const out = [];
    if (!term) return out;
    const pattern = patternOf(term, { matchCase, regex });
    for (const match of text.matchAll(pattern)) {
        const start = match.index, end = start + match[0].length;
        if (end === start) continue;
        if (wholeWord && (isWordAt(text, start - 1) || isWordAt(text, end))) continue;
        out.push({ start, end, match });
    }
    return out;
}

/**
 * Find in Files over documents (MaxMark's, its open tabs'): `documents` are `[{ name, text }]`, each searched as Markdown,
 * line by line, as the raw view shows it, with `options` as `findIn` takes them. `[{ index, name, matches }]` for each
 * document with a match (`index` its place in `documents`), each match `{ line, text, start, end, offset }`: its line's
 * number from 0 and text, where it is in the line, and where the line begins in the document's text ("\n" its line
 * endings). At most `limit` matches in all. Throws a SyntaxError for a pattern that is none, as `findIn`.
 */
export function findInDocuments(documents, term, options = {}, limit = 1000) {
    const out = [];
    let count = 0;
    if (term) patternOf(term, options); // (a pattern that is none, said before anything is searched)
    documents.forEach((document, index) => {
        const matches = [];
        let offset = 0;
        document.text.replace(/\r\n?/g, '\n').split('\n').forEach((text, line) => {
            for (const match of count < limit ? findIn(text, term, options) : []) {
                if (count++ >= limit) break;
                matches.push({ line, text, start: match.start, end: match.end, offset });
            }
            offset += text.length + 1;
        });
        if (matches.length) out.push({ index, name: document.name, matches });
    });
    return out;
}

/**
 * The regular expression Find looks for (a `g` one): `term` as it is with `regex`, else its characters escaped. A
 * pattern JavaScript reads only without its Unicode mode (`\-` outside brackets, as .NET takes it) is read so. Throws a
 * SyntaxError for a pattern that is none.
 */
export function patternOf(term, { matchCase = false, regex = false } = {}) {
    const flags = matchCase ? 'g' : 'gi';
    if (!regex) return new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags + 'u');
    try {
        return new RegExp(term, flags + 'u');
    } catch {
        return new RegExp(term, flags);
    }
}

/**
 * A replacement for a match of a regular expression, as MaxMark's (.NET's) replacements say it: `$1`, `$2`... what
 * the groups found (the most digits that name a group), `${name}` what a group `(?<name>...)` found, `$&` the whole
 * match, `$$` a dollar sign; anything else, a `$` that names nothing among it, as it is.
 */
export function regexReplacement(replacement, match) {
    return replacement.replace(/\$(\$|&|\{([^}]*)\}|(\d+))/g, (all, what, name, digits) => {
        if (what === '$') return '$';
        if (what === '&') return match[0];
        if (name !== undefined) {
            const value = /^\d+$/.test(name) ? match[Number(name)] : match.groups?.[name];
            return value === undefined && !(/^\d+$/.test(name) && Number(name) < match.length) ? all : value ?? '';
        }
        for (let k = digits.length; k > 0; k--) {
            const group = Number(digits.slice(0, k));
            if (group < match.length) return (match[group] ?? '') + digits.slice(k);
        }
        return all;
    });
}

/**
 * Vim's ":s" in a paragraph of the view (MaxMark's SearchService.Substitute): the matches of `regExp` (a `g` one) in
 * each of its lines between its indexes `from` and `to` -- a line from its start or a break inside it to the next, the
 * text a match is looked for in, as Vim has it, so that "^" and "$" are its ends and an empty match counts
 * (":s/^/# /") -- the first in each line, or with `everyMatch` every one; in the text as it is shown, as Find looks in
 * it. { matches, lines }: each match `{ index` (where it starts in the paragraph), `stretches` (as `stretchesOf` gives
 * them; none for an empty match), `match` (as `exec` gives it) `}`, and in how many lines there were any.
 */
export function lineMatches(paragraph, from, to, regExp, everyMatch) {
    const text = (paragraph.runs ?? []).map((run) => run.text).join(''), shown = shownOf(paragraph), matches = [];
    let lines = 0;
    to = Math.min(to, text.length);
    // (where a line is in the shown text: from its first piece to its last, without the line ending's space before it)
    const edgesOf = (start, end) => {
        const inside = shown.pieces.filter((piece) => piece.start < end && piece.start + piece.length > start);
        if (!inside.length) return { start, end, a: 0, b: 0 };
        const first = inside[0], last = inside[inside.length - 1];
        return {
            start, end, a: first.at + Math.max(0, start - first.start), b: last.at + Math.min(last.length, end - last.start),
        };
    };
    // (where an empty match is in the paragraph: at a line's own edges, those, before any syntax there)
    const indexOf = (at, line) => {
        if (at === line.a) return line.start;
        if (at === line.b) return line.end;
        const piece = shown.pieces.find((each) => at >= each.at && at <= each.at + each.length);
        return piece ? piece.start + at - piece.at : line.start;
    };
    for (let start = Math.max(0, from); ;) {
        const stop = text.indexOf(SOFT_BREAK, start), end = stop < 0 || stop > to ? to : stop;
        const line = edgesOf(start, end);
        let any = false;
        for (const match of shown.text.slice(line.a, line.b).matchAll(regExp)) {
            const at = line.a + match.index, length = match[0].length;
            const stretches = length ? stretchesOf(shown, at, at + length) : [];
            matches.push({ index: stretches.length ? stretches[0].start : indexOf(at, line), stretches, match });
            any = true;
            if (!everyMatch) break;
        }
        if (any) lines++;
        if (end >= to) break;
        start = end + 1;
    }
    return { matches, lines };
}

// ---- Going back ---------------------------------------------------------------------------------------------------

/**
 * The Markdown file a link's address names, as MaxMark follows one to open it in a tab of its own (`[x](notes.md)`,
 * `[x](Notes/Plan.md#steps)`): `{ name, heading }`, its path as written (its %20 a space) and the heading after its "#"
 * (null for none); null for an address of anything else -- the web, a picture, this document's own heading.
 */
export function markdownFileOf(href) {
    if (typeof href !== 'string' || /^[a-z][a-z0-9+.-]*:/i.test(href.trim())) return null;
    const hash = href.indexOf('#');
    const path = (hash < 0 ? href : href.slice(0, hash)).trim(), fragment = hash < 0 ? null : href.slice(hash + 1);
    if (!/\.(md|markdown|mdown|mkd)$/i.test(path)) return null;
    const decoded = (text) => {
        try {
            return decodeURIComponent(text);
        } catch {
            return text;
        }
    };
    return { name: decoded(path), heading: fragment ? decoded(fragment) : null };
}

/**
 * When the document in front has been still long enough to be saved by itself (MaxMark's `AutoSaveService.Tick`):
 * `tick(doc, version, now)`, every second or so, says true once `doc` has been in front at `version` for `delay`
 * milliseconds; a document brought to the front, or changed, starts the wait again.
 */
export class Stillness {
    constructor(delay) {
        this.delay = delay;
        this.seen = null;
        this.version = null;
        this.since = 0;
    }

    tick(doc, version, now) {
        if (doc !== this.seen || version !== this.version) {
            [this.seen, this.version, this.since] = [doc, version, now];
            return false;
        }
        return now - this.since >= this.delay;
    }
}

/**
 * Where the user has been, as a browser keeps it (MaxMark's NavigationHistory, for Edit > Go Back and Go Forward): the
 * page tells it each place it leaves when it jumps (`visit`); `back` gives the last place left, keeping the one the
 * user is at to go forward to, and `forward` the place `back` left. A jump made after going back forgets what was
 * ahead, as a browser does. What a place is, is the page's. At most `capacity` places back are kept, the oldest going
 * first.
 */
export class NavigationHistory {
    constructor(capacity = 100) {
        this.capacity = Math.max(1, capacity);
        this._back = [];
        this._forward = [];
    }

    /** Whether there is a place to go back to. */
    get canGoBack() {
        return this._back.length > 0;
    }

    /** Whether there is a place to go forward to (after going back). */
    get canGoForward() {
        return this._forward.length > 0;
    }

    /** A jump from `from`: kept to go back to; what was ahead of it forgotten. */
    visit(from) {
        this._back.push(from);
        if (this._back.length > this.capacity) this._back.shift();
        this._forward = [];
    }

    /** Back: the place to go to, the one the user is at (`current`) kept to go forward to; null where there is none. */
    back(current) {
        if (!this._back.length) return null;
        this._forward.push(current);
        return this._back.pop();
    }

    /** Forward: the place `back` left, the one the user is at kept to go back to; null where there is none. */
    forward(current) {
        if (!this._forward.length) return null;
        this._back.push(current);
        return this._forward.pop();
    }
}

// ---- Case ---------------------------------------------------------------------------------------------------------

const flipped = (ch) => {
    const upper = ch.toUpperCase(), lower = ch.toLowerCase();
    return ch === lower ? upper : lower;
};

/**
 * `text` in another case: 'upper', 'lower', 'title' (each word's first letter a capital, the rest small) or 'reverse'
 * (each letter the other way). `before` is the character before the text, which says whether a title's first letter
 * starts a word.
 */
export function convertCase(kind, text, before = '') {
    switch (kind) {
        case 'upper': return text.toUpperCase();
        case 'lower': return text.toLowerCase();
        case 'reverse': return [...text].map(flipped).join('');
        case 'title': {
            let inWord = WORD.test(before), out = '';
            for (const ch of text) {
                const letter = WORD.test(ch) || ((ch === '\'' || ch === '’') && inWord);
                out += !letter ? ch : inWord ? ch.toLowerCase() : ch.toUpperCase();
                inWord = letter;
            }
            return out;
        }
        default: return text;
    }
}

// ---- Counts -------------------------------------------------------------------------------------------------------

/** The characters and the words of a text (a word: what stands between spaces and has a letter or a digit in it). */
export function countsOf(text) {
    let words = 0;
    for (const word of text.split(/\s+/)) if (/[\p{L}\p{N}]/u.test(word)) words++;
    return { characters: text.length, words };
}

/**
 * What the status bar says of the counts (MaxMark's, its user's answer A1 (a) of "Counts of the Selection"): the
 * document's words, "1,234 words", and while text is selected the selection's words and characters, "56 of 1,234 words
 * (310 characters)". `selection` is null or the selection's `{ characters, words }`.
 */
export function countsSaid(words, selection) {
    const said = (count, one, many) => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
    if (!selection) return said(words, 'word', 'words');
    return `${selection.words.toLocaleString('en-US')} of ${said(words, 'word', 'words')} ` +
        `(${said(selection.characters, 'character', 'characters')})`;
}

// ---- A CSV opened -------------------------------------------------------------------------------------------------

/**
 * The rows of a CSV's or a TSV's text (MaxMark's a239087): its fields separated by tabs (a TSV, `tabs`, or a first line
 * with tabs), by semicolons where the first line has more of them than commas (Excel's in some languages), else by
 * commas; a field in quotes keeps its separators and its doubled quotes, and its line breaks are spaces. Empty lines
 * are left out, and each field's white space at its ends.
 */
export function csvRows(text, tabs = false) {
    text = text.replace(/^﻿/, '');
    const firstLine = text.split(/\r\n?|\n/, 1)[0] ?? '';
    const count = (ch) => firstLine.split(ch).length - 1;
    const separator = tabs || count('\t') > 0 ? '\t' : count(';') > count(',') ? ';' : ',';
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') {
                field += '"';
                i++;
            } else if (ch === '"') {
                quoted = false;
            } else if (ch === '\r' || ch === '\n') {
                field += ' ';
                if (ch === '\r' && text[i + 1] === '\n') i++;
            } else {
                field += ch;
            }
        } else if (ch === '"' && !field.trim()) {
            quoted = true;
            field = '';
        } else if (ch === separator) {
            row.push(field.trim());
            field = '';
        } else if (ch === '\r' || ch === '\n') {
            row.push(field.trim());
            rows.push(row);
            row = [];
            field = '';
            if (ch === '\r' && text[i + 1] === '\n') i++;
        } else {
            field += ch;
        }
    }
    if (field || row.length) {
        row.push(field.trim());
        rows.push(row);
    }
    return rows.filter((cells) => cells.some((cell) => cell !== ''));
}

/** Whether a file's name is a CSV's or a TSV's (`.csv`, `.tsv`, any case): 'csv', 'tsv' or null. */
export function tableFileKind(name) {
    const extension = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase();
    return extension === 'csv' || extension === 'tsv' ? extension : null;
}

// ---- Tasks: hidden until a day ------------------------------------------------------------------------------------

// (a start day, as Obsidian's Tasks plugin writes one: "🛫 2026-12-10", MaxMark's answer (a) of "A Tasks Pane: How 'Hide
// Until Later' Is Written")
const START = /\s*\u{1F6EB}\s*(\d{4}-\d{2}-\d{2})/u;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** A day as it is written, "2026-12-10" (of the date's own calendar day, as the user's clock has it). */
export function dayOf(date) {
    const two = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The day a task's text says it starts ("🛫 2026-12-10"), or null. */
export function taskStartOf(text) {
    return START.exec(text)?.[1] ?? null;
}

/**
 * A day as the user writes it, from `today` (a Date): "2026-12-10", "today", "tomorrow", a weekday's name ("friday",
 * "next friday": the next one after today), "in 3 days"; "" for none (the day taken off), null for what is no day.
 */
export function parseDay(text, today = new Date()) {
    const words = text.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!words) return '';
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(words);
    if (iso) {
        const day = new Date(+iso[1], +iso[2] - 1, +iso[3]);
        return day.getMonth() === +iso[2] - 1 ? dayOf(day) : null;
    }
    if (words === 'today') return dayOf(date);
    if (words === 'tomorrow') return dayOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
    const later = /^in (\d{1,3}) days?$/.exec(words);
    if (later) return dayOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + +later[1]));
    const weekday = WEEKDAYS.indexOf(words.replace(/^next /, ''));
    if (weekday >= 0) {
        const ahead = (weekday - date.getDay() + 7) % 7 || 7;
        return dayOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + ahead));
    }
    return null;
}

/** A task's line with its start day written at its end, in place of one there; "" takes it off. */
export function withTaskStart(line, day) {
    const kept = line.replace(START, '').replace(/\s+$/, '');
    return day ? `${kept} \u{1F6EB} ${day}` : kept;
}

// ---- Line endings -------------------------------------------------------------------------------------------------

export const ENDING_NAMES = { '\r\n': 'CRLF', '\n': 'LF', '\r': 'CR' };

/** `text` with every line ending made `ending`. */
export function withLineEnding(text, ending) {
    return text.replace(/\r\n?|\n/g, ending);
}

// ---- A file's bytes -----------------------------------------------------------------------------------------------

/** The encodings WebMark saves in. A file in another one is read (as Windows-1252) and saved as UTF-8. */
export const SAVED_ENCODINGS = ['UTF-8', 'UTF-8 BOM', 'UTF-16 LE', 'UTF-16 BE'];

/**
 * A file's bytes as text: `{ text, encoding }`, the encoding told by its byte order mark, 'UTF-8' when it has none and
 * is UTF-8, and 'Windows-1252' when it is not (bytes that are no UTF-8: an old file, whose every byte is then a
 * character).
 */
export function decodeBytes(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const decode = (label, from, options = {}) =>
        new TextDecoder(label, { ignoreBOM: true, ...options }).decode(b.subarray(from));
    if (b[0] === 0xEF && b[1] === 0xBB && b[2] === 0xBF) return { text: decode('utf-8', 3), encoding: 'UTF-8 BOM' };
    if (b[0] === 0xFF && b[1] === 0xFE) return { text: decode('utf-16le', 2), encoding: 'UTF-16 LE' };
    if (b[0] === 0xFE && b[1] === 0xFF) return { text: decode('utf-16be', 2), encoding: 'UTF-16 BE' };
    try {
        return { text: decode('utf-8', 0, { fatal: true }), encoding: 'UTF-8' };
    } catch {
        return { text: decode('windows-1252', 0), encoding: 'Windows-1252' };
    }
}

/** `text` as the bytes of a file in `encoding` (one of SAVED_ENCODINGS; any other is saved as UTF-8). */
export function encodeText(text, encoding) {
    if (encoding === 'UTF-16 LE' || encoding === 'UTF-16 BE') {
        const little = encoding === 'UTF-16 LE';
        const out = new Uint8Array(2 + text.length * 2), view = new DataView(out.buffer);
        view.setUint16(0, 0xFEFF, little);
        for (let i = 0; i < text.length; i++) view.setUint16(2 + i * 2, text.charCodeAt(i), little);
        return out;
    }
    const utf8 = new TextEncoder().encode(text);
    if (encoding !== 'UTF-8 BOM') return utf8;
    const out = new Uint8Array(utf8.length + 3);
    out.set([0xEF, 0xBB, 0xBF]);
    out.set(utf8, 3);
    return out;
}

// ---- A web page of a document (MaxMark's File > Export As, a web page; and what File > Print prints) ---------------

/** The look of a document as a page: its text in a column, its headings, code, quotes and tables, in the light theme. */
export const PAGE_CSS = `article { max-width: 800px; margin: 2em auto; padding: 0 1em; color: #1f2328;
  font: 16px/1.6 "Segoe UI", system-ui, -apple-system, sans-serif; }
article h1, article h2 { padding-bottom: 0.2em; border-bottom: 1px solid #d0d7de; }
article h1, article h2, article h3, article h4, article h5, article h6 { margin: 1.2em 0 0.5em; line-height: 1.25; }
article p, article ul, article ol, article blockquote, article pre, article table { margin: 0 0 1em; }
article a { color: #0969da; }
article code { font-family: Consolas, "Cascadia Mono", monospace; font-size: 0.92em; background: #eff1f3;
  padding: 0 0.2em; border-radius: 3px; }
article pre { background: #f5f6f8; border: 1px solid #dddddd; border-radius: 4px; padding: 0.6em 0.8em; overflow: auto; }
article pre code { background: none; padding: 0; }
article blockquote { border-left: 3px solid #d0d7de; padding-left: 1em; color: #57606a; margin-left: 0; }
article table { border-collapse: collapse; }
article th, article td { border: 1px solid #d0d7de; padding: 0.3em 0.6em; }
article th { background: #f6f8fa; }
article img { max-width: 100%; }
article hr { border: 0; border-top: 2px solid #d0d7de; }
article mark { background: #fff3a3; }
@media print { article { max-width: none; margin: 0; padding: 0; } article pre { white-space: pre-wrap; } }`;

const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * A document's title as a page has it (MaxMark's `{{title}}`): its front matter's `title:`, else its first heading's
 * text, else its name without its extension.
 */
export function pageTitleOf(markdown, firstHeading, name) {
    const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
    const title = /^title:[ \t]*(.+?)[ \t]*$/m.exec(front)?.[1]?.replace(/^(["'])(.*)\1$/, '$2');
    return title || firstHeading || name.replace(/\.[^.]+$/, '');
}

/** A whole web page of `body`, a document's HTML (the editor's `readableHtml`), its look in it: one file. */
export function htmlPage(body, title) {
    return `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n` +
        `<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHtml(title)}</title>\n` +
        `<style>\n${PAGE_CSS}\n</style>\n</head>\n<body>\n<article>\n${body}\n</article>\n</body>\n</html>\n`;
}

/** What File > Print prints of the raw Markdown view: the Markdown as it is shown, as text. */
export const printedMarkdown = (markdown) => `<pre>${escapeHtml(markdown)}</pre>`;
