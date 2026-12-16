// A fenced block's code highlighted in its language (MaxPad's Highlighting: CodeHighlighter, CodeLanguage and
// CodeLanguages; MarkPad's MarkPad.Highlighting): a language is MaxPad's JSON form (codeLanguages.js has the built-in
// ones), made ready as regular expressions, and a block is highlighted a line at a time, in order, the span a line ends
// inside of (a block comment) carried to the next. At each place of a line, the rule or span that matches first is the
// token its match is, the one listed first winning of those that match there, spans before rules; text that nothing
// matches is the code's own. A token is a name the stylesheet gives a look (keyword, type, string, comment, number...).

import { BUILT_IN_LANGUAGES } from './codeLanguages.js';

const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A language made ready to highlight (MaxPad's `CodeHighlighter`). Throws a SyntaxError for a pattern that is no regular
 * expression. (MaxPad gives a pattern a twentieth of a second, and gives up one that takes longer; a browser's regular
 * expressions cannot be stopped, so a language's patterns are trusted to be quick, as the built-in ones are.)
 */
export class CodeHighlighter {
    constructor(language) {
        this.language = language;
        const flags = language.ignoreCase ? 'giu' : 'gu';
        const regex = (pattern) => {
            try {
                return new RegExp(pattern, flags);
            } catch {
                return new RegExp(pattern, flags.replace('u', '')); // (a pattern that is one only without `u`)
            }
        };
        this.candidates = [];
        for (const span of language.spans ?? []) {
            this.candidates.push({ pattern: regex(span.begin), token: span.token, end: regex(span.end) });
        }
        for (const rule of language.rules ?? []) {
            const pattern = rule.pattern ||
                '(?<![\\w$@])(?:' + (rule.words ?? []).map(escape).join('|') + ')(?![\\w$])'; // (whole words)
            this.candidates.push({ pattern: regex(pattern), token: rule.token, end: null });
        }
    }

    /**
     * The tokens of a line, `[{ start, length, token }]` in order and apart, the text between them the code's own.
     * `state.open` is the span the line before ended inside of (-1 for none), and is the one this line ends inside of
     * when it returns.
     */
    line(line, state) {
        const tokens = [], candidates = this.candidates;
        let position = 0;
        const openSpan = state.open ?? -1;
        if (openSpan >= 0 && candidates[openSpan]?.end) {
            // (the span the line before ended inside of goes on: to its end here, or to the end of this line too)
            const stop = endOf(candidates[openSpan].end, line, 0);
            const to = stop < 0 ? line.length : stop;
            if (to > 0) tokens.push({ start: 0, length: to, token: candidates[openSpan].token });
            if (stop < 0) return tokens;
            position = to;
        }
        state.open = -1;
        const next = new Array(candidates.length).fill(undefined);
        while (position < line.length) {
            let best = -1;
            for (let i = 0; i < candidates.length; i++) {
                let known = next[i];
                if (known === undefined || (known && known.index < position)) {
                    next[i] = known = find(candidates[i].pattern, line, position);
                }
                if (known && (best < 0 || known.index < next[best].index)) best = i;
            }
            if (best < 0) break;
            const match = next[best], from = match.index;
            let after = from + match[0].length;
            const end = candidates[best].end;
            if (end) {
                const stop = endOf(end, line, after);
                tokens.push({ start: from, length: (stop < 0 ? line.length : stop) - from, token: candidates[best].token });
                if (stop < 0) {
                    state.open = best;
                    return tokens;
                }
                after = stop;
            } else {
                tokens.push({ start: from, length: match[0].length, token: candidates[best].token });
            }
            position = after;
        }
        return tokens;
    }
}

// Where a pattern next matches something, at `from` or after (a match of nothing passed over), or null.
function find(pattern, line, from) {
    pattern.lastIndex = from;
    let match = pattern.exec(line);
    while (match && match[0].length === 0) {
        pattern.lastIndex = match.index + 1;
        match = pattern.lastIndex <= line.length ? pattern.exec(line) : null;
    }
    return match;
}

// Just past where a span's end matches, at `from` or after; -1 if it does not end on this line.
function endOf(end, line, from) {
    end.lastIndex = from;
    const close = end.exec(line);
    return close ? close.index + close[0].length : -1;
}

/** The language a fence's info string names (MaxPad's `NameIn`): its first word, `{` `}` and a leading `.` taken off. */
export function languageNameIn(info) {
    return (info ?? '').trim().split(/[ \t]/, 1)[0].replace(/^\{+|\}+$/g, '').replace(/^\.+/, '');
}

const isNamed = (language, name) => [language.name, ...(language.aliases ?? [])]
    .some((each) => each.toLowerCase() === name.toLowerCase());

const builtIn = new Map(); // (the built-in languages made ready, each the first time it is asked for)

/**
 * The highlighter of the language a fence's info string names (MaxPad's `CodeLanguages.Find`), or null for a block that
 * names none, or one not known.
 */
export function highlighterFor(info) {
    const name = languageNameIn(info);
    if (!name) return null;
    const language = BUILT_IN_LANGUAGES.find((each) => isNamed(each, name));
    if (!language) return null;
    if (!builtIn.has(language)) builtIn.set(language, new CodeHighlighter(language));
    return builtIn.get(language);
}

/** A token's name as the stylesheet's class has it: letters, digits and hyphens, small (`mde-content-token-keyword`). */
export const tokenClassName = (token) => String(token).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
