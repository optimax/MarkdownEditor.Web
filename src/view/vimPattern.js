// Vim's patterns and replacements, as JavaScript's regular expressions take them, for ":s" (MaxPad's `VimPattern.cs`;
// MarkPad's the same). Vim's own rules, as its help (":help pattern") gives them: in the "magic" mode a pattern starts
// in, ".", "*", "[" and "~" mean what they mean unescaped, and "\(", "\)", "\|", "\+", "\?", "\=" and "\{" escaped, the
// others being themselves; "\v" (very magic) makes all of those mean it unescaped, "\M" (nomagic) and "\V" (very
// nomagic) fewer. "^" is the start of the line only at the start of the pattern (or of a group, or an alternative), "$"
// its end only at the end. What JavaScript has no like of here -- \zs and \ze, \@ (looking around an atom), \%[ and its
// kin, \_ (across lines), and changing the case in a replacement -- is said to be so, not taken for something else.
//
// The expression is one for the `u` flag: "\<" and "\>", the edges of a word, take a word's letters and digits in any
// script, as MaxPad's .NET does; "\w", "\d" and "\s" are JavaScript's, which are Vim's own for "\w" and "\d".

const WORD = '[\\p{L}\\p{N}_]';

// A character that is itself, as an expression writes it (with the `u` flag, only what means more is escaped).
const escaped = (c) => (/[\\^$.*+?()[\]{}|/]/.test(c) ? '\\' + c : c);

// Whether a character means more than itself, in a mode, escaped or not (":help /magic").
function isSpecial(c, escape, mode) {
    if ('.*[~'.includes(c)) {
        return escape ? mode === 'nomagic' || mode === 'verynomagic' : mode === 'verymagic' || mode === 'magic';
    }
    if (c === '^' || c === '$') return escape ? mode === 'verynomagic' : mode !== 'verynomagic';
    if ('()|+?={@%<>'.includes(c)) return escape ? mode !== 'verymagic' : mode === 'verymagic';
    return false;
}

// Whether "$" at `at` is the end of the line: the pattern's end, or the end of a group or an alternative after it.
function endsHere(vim, at, mode) {
    if (at >= vim.length) return true;
    if (mode === 'verymagic') return vim[at] === '|' || vim[at] === ')';
    return at + 1 < vim.length && vim[at] === '\\' && (vim[at + 1] === '|' || vim[at + 1] === ')');
}

// The classes Vim names with a letter: letters, small and capital ones, hex and octal digits, and the head of a word.
const CLASSES = {
    a: '[A-Za-z]', A: '[^A-Za-z]', l: '[a-z]', L: '[^a-z]', u: '[A-Z]', U: '[^A-Z]', x: '[0-9A-Fa-f]', X: '[^0-9A-Fa-f]',
    o: '[0-7]', O: '[^0-7]', h: '[A-Za-z_]', H: '[^A-Za-z_]',
};

const NAMED = {
    alpha: 'A-Za-z', digit: '0-9', alnum: 'A-Za-z0-9', lower: 'a-z', upper: 'A-Z', space: '\\s', blank: ' \\t',
    xdigit: '0-9A-Fa-f', punct: '!-/:-@\\[-`{-~',
};

// "[...]" from `at` (after its "["): { end, set }, the class as JavaScript writes it and where its "]" is; a null set
// where there is no "]" to end it; { error } for what has no equivalent here.
function characterClass(vim, at) {
    let body = '[', i = at;
    if (i < vim.length && vim[i] === '^') {
        body += '^';
        i++;
    }
    for (let first = true; i < vim.length; i++, first = false) {
        const c = vim[i];
        if (c === ']' && !first) return { end: i, set: body + ']' };
        const close = c === '[' && vim[i + 1] === ':' ? vim.indexOf(':]', i + 2) : -1;
        if (close > 0) {
            const name = vim.slice(i + 2, close);
            if (!(name in NAMED)) return { error: `[:${name}:]: not supported here` };
            body += NAMED[name];
            i = close + 1;
            continue;
        }
        if (c === '\\' && i + 1 < vim.length) {
            const next = vim[++i];
            const known = { e: '\\x1B', t: '\\t', r: '\\r', n: '\\n', d: '\\d', s: '\\s', w: '\\w' }[next];
            // ("\]", "\\", "\^", "\-": themselves; another letter as the expression reads it)
            body += known ?? (/[\\^$.*+?()[\]{}|/\-\p{L}\p{N}]/u.test(next) ? '\\' + next : next);
            continue;
        }
        body += c === '[' || c === '\\' || c === ']' ? '\\' + c : c; // (a "]" first is itself)
    }
    return { end: at, set: null }; // (no "]": not a class)
}

// "\{...}" from `at` (after its "{"): { end, count }, its count as JavaScript writes it ("\{-}" lazily) and where it
// ends -- at "}" or "\}"; { error } for one that is not one.
function multi(vim, at) {
    const close = vim.indexOf('}', at);
    if (close < 0) return { error: '\\{: no } to end it' };
    let inside = vim.slice(at, close);
    if (inside.endsWith('\\')) inside = inside.slice(0, -1);
    const lazy = inside.startsWith('-');
    if (lazy) inside = inside.slice(1);
    const numbers = inside.split(','), isNumber = (text) => /^[0-9]+$/.test(text);
    let greedy = null;
    if (numbers.length === 1 && inside === '') greedy = '*';
    else if (numbers.length === 1 && isNumber(inside)) greedy = `{${Number(inside)}}`;
    else if (numbers.length === 2) {
        const [least, most] = numbers;
        if (least === '' && most === '') greedy = '*';
        else if (least === '' && isNumber(most)) greedy = `{0,${Number(most)}}`;
        else if (isNumber(least) && most === '') greedy = `{${Number(least)},}`;
        else if (isNumber(least) && isNumber(most)) {
            const [a, b] = [Number(least), Number(most)];
            greedy = `{${Math.min(a, b)},${Math.max(a, b)}}`;
        }
    }
    if (greedy === null) return { error: `\\{${vim.slice(at, close)}}: not a count` };
    return { end: close, count: lazy ? greedy + '?' : greedy };
}

/**
 * The JavaScript expression of a Vim pattern (MaxPad's `VimPattern.ToNet`): { source, literal, matchCase }, `literal`
 * the text itself where the pattern has nothing in it but text to find (else null), `matchCase` what \c (false) or \C
 * (true) says of letters' case (null where it says nothing); or { error } for one that uses what has no equivalent
 * here. Whether the expression is one JavaScript can read is JavaScript's to say.
 */
export function vimPattern(vim) {
    let source = '', literal = '', plain = true, atStart = true, matchCase = null, mode = 'magic';
    const text = (c) => { // (a character that is itself)
        source += escaped(c);
        literal += c;
        atStart = false;
    };
    const expression = (part, startsAnAtom = false) => {
        source += part;
        plain = false;
        atStart = startsAnAtom;
    };
    for (let i = 0; i < vim.length; i++) {
        let c = vim[i];
        const escape = c === '\\' && i + 1 < vim.length;
        if (escape) c = vim[++i];
        else if (c === '\\') { // (a backslash at the very end: itself)
            text('\\');
            continue;
        }
        if (escape && 'vmMV'.includes(c)) {
            mode = { v: 'verymagic', m: 'magic', M: 'nomagic', V: 'verynomagic' }[c];
            continue;
        }
        if (escape && (c === 'c' || c === 'C')) {
            matchCase = c === 'C';
            continue;
        }
        if (!isSpecial(c, escape, mode)) {
            if (!escape) {
                text(c);
                continue;
            }
            if ('sSdDwW'.includes(c)) expression('\\' + c);
            else if (c in CLASSES) expression(CLASSES[c]);
            else if (c === 't') text('\t');
            else if (c === 'e') text('\u001B');
            else if (c === 'r') text('\r');
            else if (c === 'n') text('\n');
            else if (c === 'b') text('\b');
            else if (c >= '1' && c <= '9') expression('\\' + c);
            else if (c === 'z') return { error: `\\z${vim[i + 1] ?? ''}: not supported here` };
            else if (c === '_') return { error: '\\_: a match across lines is not supported here' };
            else if ('iIkKfFpPZ'.includes(c)) return { error: `\\${c}: not supported here` };
            else text(c); // (any other character escaped is itself: "\/", "\.", "\\")
            continue;
        }
        switch (c) {
            case '.':
                expression('.');
                break;
            case '*':
                if (atStart) text('*'); // (nothing before it to repeat: itself, as Vim has it)
                else expression('*');
                break;
            case '~': // (Vim's latest replacement: not kept here, so the character itself)
                text('~');
                break;
            case '[': {
                const found = characterClass(vim, i + 1);
                if (found.error) return { error: found.error };
                if (found.set === null) text('['); // (no "]" to end it: the character itself)
                else {
                    expression(found.set);
                    i = found.end;
                }
                break;
            }
            case '^':
                if (atStart) expression('^', true);
                else text('^');
                break;
            case '$':
                if (endsHere(vim, i + 1, mode)) expression('$');
                else text('$');
                break;
            case '(':
                expression('(', true);
                break;
            case ')':
                expression(')');
                break;
            case '|':
                expression('|', true);
                break;
            case '+': case '?': case '=':
                if (atStart) text(c);
                else expression(c === '+' ? '+' : '?');
                break;
            case '{': {
                if (atStart) return { error: '{: it follows nothing' };
                const found = multi(vim, i + 1);
                if (found.error) return { error: found.error };
                expression(found.count);
                i = found.end;
                break;
            }
            case '<':
                expression(`(?<!${WORD})(?=${WORD})`);
                break;
            case '>':
                expression(`(?<=${WORD})(?!${WORD})`);
                break;
            case '%':
                if (vim[i + 1] === '(') {
                    expression('(?:', true);
                    i++;
                    break;
                }
                return { error: `\\%${vim[i + 1] ?? ''}: not supported here` };
            default: // ('@': an atom looked around)
                return { error: `${escape ? '\\' : ''}${c}: not supported here` };
        }
    }
    return { source, literal: plain ? literal : null, matchCase };
}

// What a replacement has no like of here, as said.
const NO_LIKE = {
    lineBreak: 'a line break in the replacement is not supported here',
    caseChange: 'a change of case in the replacement is not supported here',
};

/**
 * A replacement of Vim's (":s"'s, MaxPad's `VimPattern.ReplacementToNet`): { parts }, each a text or the number of a
 * group (0 the whole match): "&" and "\0" the whole match, "\1" to "\9" the groups, "\&" and "\\" themselves, "\t" a
 * tab; or { error } for what has no equivalent here: a line break ("\r", "\n"), a change of case (\u, \U, \l, \L, \e,
 * \E) and an expression ("\="). `replacementText` makes the text that replaces a match of them.
 */
export function vimReplacement(vim) {
    const parts = [];
    const add = (part) => {
        if (typeof part === 'string' && typeof parts[parts.length - 1] === 'string') parts[parts.length - 1] += part;
        else parts.push(part);
    };
    for (let i = 0; i < vim.length; i++) {
        const c = vim[i];
        if (c === '&') {
            add(0);
            continue;
        }
        if (c !== '\\' || i + 1 >= vim.length) {
            add(c);
            continue;
        }
        const next = vim[++i];
        if (next >= '0' && next <= '9') add(Number(next));
        else if (next === 't') add('\t');
        else if (next === 'r' || next === 'n') return { error: `\\${next}: ${NO_LIKE.lineBreak}` };
        else if ('uUlLeE'.includes(next)) return { error: `\\${next}: ${NO_LIKE.caseChange}` };
        else if (next === '=') return { error: '\\=: an expression is not supported here' };
        else add(next); // ("\&", "\\", "\/", "\~", "\$": themselves)
    }
    return { parts };
}

/** The text that replaces a match (the array `RegExp.exec` gives): a group that took part in no match is nothing. */
export const replacementText = (parts, match) =>
    parts.map((part) => (typeof part === 'string' ? part : match[part] ?? '')).join('');
