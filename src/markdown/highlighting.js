// A fenced block's code highlighted in its language (MaxPad's Highlighting: CodeHighlighter, CodeLanguage and
// CodeLanguages; MarkPad's MarkPad.Highlighting): a language is MaxPad's JSON form (codeLanguages.js has the built-in
// ones), made ready as regular expressions, and a block is highlighted a line at a time, in order, the span a line ends
// inside of (a block comment) carried to the next. At each place of a line, the rule or span that matches first is the
// token its match is, the one listed first winning of those that match there, spans before rules; text that nothing
// matches is the code's own. A token is a name the stylesheet gives a look (keyword, type, string, comment, number...).
// A page gives languages of its own in the same form (`CodeLanguages`), one of a built-in's name taking its place.

import { BUILT_IN_LANGUAGES, BUILT_IN_FILE_NAMES } from './codeLanguages.js';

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

// JSON as MaxPad reads a language's file (System.Text.Json, its comments skipped and trailing commas allowed): its
// comments, `//` to the end of a line and `/* */`, taken out, and a comma before a closing bracket, outside strings.
const TRAILING = /(?:\s|\/\/[^\n\r]*|\/\*[\s\S]*?\*\/)*[\]}]/y; // (what follows a trailing comma)
function looseJson(text) {
    let out = '', at = 0;
    while (at < text.length) {
        const c = text[at];
        if (c === '"') {
            let end = at + 1;
            while (end < text.length && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
            out += text.slice(at, end + 1);
            at = end + 1;
        } else if (c === '/' && text[at + 1] === '/') {
            while (at < text.length && text[at] !== '\n' && text[at] !== '\r') at++;
        } else if (c === '/' && text[at + 1] === '*') {
            const end = text.indexOf('*/', at + 2);
            at = end < 0 ? text.length : end + 2;
            out += ' ';
        } else if (c === ',' && (TRAILING.lastIndex = at + 1, TRAILING.test(text))) {
            at++; // (a trailing comma)
        } else {
            out += c;
            at++;
        }
    }
    return JSON.parse(out);
}

const isText = (value) => typeof value === 'string';
const isTexts = (value) => Array.isArray(value) && value.every(isText);

/**
 * A language in MaxPad's JSON form (MaxPad's `CodeLanguage.Parse`): the text of a file of its languages folder (its
 * comments and trailing commas allowed, as MaxPad reads them), or the object it is. What it gives is the language as
 * an object of its own (`name`, `aliases`, `ignoreCase`, `rules`, `spans`; anything else left out), its patterns made
 * sure of. Throws a TypeError for one that is no language, in MaxPad's words where it has them -- not JSON, no name, a
 * rule or a span without what it needs -- and a SyntaxError for a pattern that is no regular expression.
 */
export function parseCodeLanguage(json) {
    let value = json;
    if (isText(json)) {
        try {
            value = looseJson(json.replace(/^\uFEFF/, ''));
        } catch (error) {
            throw new TypeError(error.message);
        }
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('A language is an object.');
    if (!isText(value.name) || !value.name.trim()) throw new TypeError('A language needs a name.');
    if (value.aliases != null && !isTexts(value.aliases)) throw new TypeError('A language\'s aliases are a list of names.');
    if (value.rules != null && !Array.isArray(value.rules)) throw new TypeError('A language\'s rules are a list.');
    if (value.spans != null && !Array.isArray(value.spans)) throw new TypeError('A language\'s spans are a list.');
    const language = { name: value.name };
    if (value.aliases != null) language.aliases = [...value.aliases];
    if (value.ignoreCase === true) language.ignoreCase = true;
    if (value.rules != null) {
        language.rules = value.rules.map((rule) => {
            const words = rule?.words != null && isTexts(rule.words) && rule.words.length ? [...rule.words] : null;
            if (!isText(rule?.token) || !rule.token || ((!isText(rule.pattern) || !rule.pattern) && !words)) {
                throw new TypeError('Each rule needs a token, and a pattern or words.');
            }
            return { token: rule.token, ...(rule.pattern ? { pattern: rule.pattern } : {}), ...(words ? { words } : {}) };
        });
    }
    if (value.spans != null) {
        language.spans = value.spans.map((span) => {
            if (![span?.token, span?.begin, span?.end].every((part) => isText(part) && part)) {
                throw new TypeError('Each span needs a token, a beginning and an end.');
            }
            return { token: span.token, begin: span.begin, end: span.end };
        });
    }
    new CodeHighlighter(language); // (a pattern that is no regular expression: its SyntaxError)
    return language;
}

/**
 * The languages a document's blocks of code are highlighted in (MaxPad's `CodeLanguages`): `own`, a page's (each as
 * `parseCodeLanguage` takes it), then the built-in ones whose names none of them has, a language of the page's with
 * the name of a built-in one taking its place. A block is given the first that its name names, so a page's come first
 * by their aliases too. Throws, as `parseCodeLanguage`, for one that is no language.
 */
export class CodeLanguages {
    constructor(own = []) {
        const languages = [...own].map(parseCodeLanguage);
        const named = (a, b) => a.name.toLowerCase() === b.name.toLowerCase();
        this.own = languages;
        this.all = [...languages, ...BUILT_IN_LANGUAGES.filter((each) => !languages.some((mine) => named(mine, each)))];
        this._ready = new Map(); // (the page's languages made ready, each the first time a block names it)
    }

    /** The highlighter of the language a fence's info string names, or null for one that names none, or none known. */
    find(info) {
        const name = languageNameIn(info);
        if (!name) return null;
        const language = this.all.find((each) => isNamed(each, name));
        if (!language) return null;
        const ready = BUILT_IN_LANGUAGES.includes(language) ? builtIn : this._ready;
        if (!ready.has(language)) ready.set(language, new CodeHighlighter(language));
        return ready.get(language);
    }
}

const builtInOnly = new CodeLanguages();

/**
 * The highlighter of the language a fence's info string names (MaxPad's `CodeLanguages.Find`), in `languages` (a
 * `CodeLanguages`; the built-in ones where it is null), or null for a block that names none, or one not known.
 */
export function highlighterFor(info, languages = null) {
    return (languages ?? builtInOnly).find(info);
}

/**
 * The built-in languages, each `{ fileName, json, language }`, its file's name and text as MaxPad has them (`csharp.json`,
 * two spaces of indent, "\n" its line endings), in the order of their names (MaxPad's `CodeLanguages.BuiltIn`): to save
 * one as the start of a language of one's own.
 */
export function builtInLanguageFiles() {
    return BUILT_IN_LANGUAGES.map((language, index) => ({
        fileName: BUILT_IN_FILE_NAMES[index], json: JSON.stringify(language, null, 2) + '\n', language,
    })).sort((a, b) => (a.language.name.toLowerCase() < b.language.name.toLowerCase() ? -1 : 1));
}

/** A token's name as the stylesheet's class has it: letters, digits and hyphens, small (`mde-content-token-keyword`). */
export const tokenClassName = (token) => String(token).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
