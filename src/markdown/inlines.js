// The inlines of a block's text, by CommonMark's algorithm (the delimiter stack for emphasis, the bracket stack for links),
// with Markdig's extras that MaxPad uses: ==highlight== (Markdig's "marked"), ++underline++ (Markdig's "inserted"),
// ~~strikethrough~~, ~subscript~ and ^superscript^. (==underline== until 2026-12-05, MaxPad's own reading of "marked"
// until its user's answer (b) of 2026-12-03 in its TO-DO, "`==text==`: Underline or Highlight": "as the others".) Every node is [start, end) of the text it was given, its syntax included:
//
//   text, entity (as text), code { contentStart, contentEnd }, escape (the backslash and its character), html,
//   autolink { contentStart, contentEnd, destination, bare (an address written out, with no angle brackets: its
//   content is all of it) }, softbreak (the line ending), hardbreak (the backslash or the
//   spaces before the line ending, and the line ending), em / strong / highlight / underline / strike / sub / sup {
//   delimiter,
//   children }, link / image { textStart, textEnd, destination, title, children }, and in MaxPad's flavor Obsidian's
//   wikilink { destination (its address, as written), contentStart, contentEnd (where its address is), textStart,
//   textEnd (its text after "|", where it gives one) }.

import { goesSomewhere, wikiAddress } from './wikiLinks.js';

const TAGNAME = '[A-Za-z][A-Za-z0-9-]*';
const ATTRIBUTENAME = '[a-zA-Z_:][a-zA-Z0-9:._-]*';
const ATTRIBUTEVALUE = '(?:[^"\'=<>`\\x00-\\x20]+|\'[^\']*\'|"[^"]*")';
const ATTRIBUTE = '(?:\\s+' + ATTRIBUTENAME + '(?:\\s*=\\s*' + ATTRIBUTEVALUE + ')?)';
export const OPENTAG = '<' + TAGNAME + ATTRIBUTE + '*\\s*/?>';
export const CLOSETAG = '</' + TAGNAME + '\\s*[>]';

const reEscapable = /^[!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-]/;
const rePunctuation = /^[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~\p{P}\p{S}]/u;
const reWhitespace = /^\s/u;
const reText = /^[^\n`[\]\\!<&*_~^=+%]+/;
const reAutolink = /^<[A-Za-z][A-Za-z0-9.+-]{1,31}:[^<>\x00-\x20]*>/;
const DOMAIN_LABEL = '[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?';
const reEmailAutolink = new RegExp("^<[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@" + DOMAIN_LABEL + '(?:\\.' + DOMAIN_LABEL + ')*>');
const reHtmlTag = new RegExp('^(?:' + OPENTAG + '|' + CLOSETAG + '|<!-->|<!--->|<!--[\\s\\S]*?-->|[<][?][\\s\\S]*?[?][>]|' +
    '<![A-Za-z]+[^>]*>|<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)', 'i');
const reEntity = /^&(?:#[xX][a-f0-9]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});/i;
const reFootnoteReference = /\[\^([^\]\s]+)\]/y;
// (Obsidian's picture: "![[file]]", or "![[file|300]]" at a width, "![[file|300x200]]" at a size)
const reObsidianPicture = /!\[\[([^\]|\n]+)(?:\|([^\]\n]*))?\]\]/y;
const rePictureFile = /\.(png|jpe?g|gif|svg|webp|bmp|avif)$/i;

/** A label as two labels that match compare: case folded, its white space made single spaces. */
export function normalizeLabel(label) {
    return label.trim().replace(/[ \t\r\n]+/g, ' ').toLowerCase().toUpperCase();
}

// The named character references that are read in a link's address and its title. HTML has over two thousand names, and
// the parser has no table of them: these are the ones an address or a title is written with, and any other name stays as
// it is written (as every reference does in the text, where the view shows the source).
const NAMED_REFERENCES = new Map([
    ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', String.fromCharCode(0xA0)],
]);
const reEscapeOrReference =
    /\\([!"#$%&'()*+,./:;<=>?@[\\\]^_`{|}~-])|&(#[xX][a-fA-F0-9]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/g;

/** A character reference's character ("#38", "#x26", "amp"), or null for a name that is not read. */
function referenceOf(reference) {
    if (reference[0] !== '#') return NAMED_REFERENCES.get(reference) ?? null;
    const hex = reference[1] === 'x' || reference[1] === 'X';
    const code = parseInt(reference.slice(hex ? 2 : 1), hex ? 16 : 10);
    // (no character: U+FFFD, as CommonMark has it)
    const valid = code > 0 && code <= 0x10FFFF && !(code >= 0xD800 && code <= 0xDFFF);
    return String.fromCodePoint(valid ? code : 0xFFFD);
}

/** Text with its character references made their characters, as an HTML attribute's value is read ("&amp;" is "&"). */
export const decodeReferences = (text) => text.replace(/&(#[xX][a-fA-F0-9]{1,6}|#[0-9]{1,7}|[A-Za-z][A-Za-z0-9]{1,31});/g,
    (match, reference) => referenceOf(reference) ?? match);

/**
 * A link's address or its title as it is read (commonmark.js's unescapeString): its backslash escapes taken away, and its
 * character references made their characters -- "&amp;" in an address is "&". An escaped ampersand starts no reference.
 */
const unescape = (text) => text.replace(reEscapeOrReference,
    (match, escaped, reference) => (escaped !== undefined ? escaped : referenceOf(reference) ?? match));

/** A link's destination at `i` (`<...>`, or text with balanced parentheses): `{ destination, end }`, or null. */
export function parseLinkDestination(text, i) {
    if (text[i] === '<') {
        for (let j = i + 1; j < text.length; j++) {
            const ch = text[j];
            if (ch === '\\' && reEscapable.test(text[j + 1] ?? '')) j++;
            else if (ch === '>') return { destination: unescape(text.slice(i + 1, j)), end: j + 1 };
            else if (ch === '<' || ch === '\n') return null;
        }
        return null;
    }
    let j = i, depth = 0;
    while (j < text.length) {
        const ch = text[j];
        if (ch === '\\' && reEscapable.test(text[j + 1] ?? '')) {
            j += 2;
            continue;
        }
        if (ch === '(') {
            if (++depth > 32) return null;
        } else if (ch === ')') {
            if (depth === 0) break;
            depth--;
        } else if (/[\s\x00-\x1f]/.test(ch)) {
            break;
        }
        j++;
    }
    if (depth !== 0 || (j === i && text[j] !== ')')) return null;
    return { destination: unescape(text.slice(i, j)), end: j };
}

/** A link's title at `i` ("...", '...' or (...)): `{ title, end }`, or null. */
export function parseLinkTitle(text, i) {
    const open = text[i];
    const close = open === '(' ? ')' : open;
    if (open !== '"' && open !== "'" && open !== '(') return null;
    for (let j = i + 1; j < text.length; j++) {
        const ch = text[j];
        if (ch === '\\' && reEscapable.test(text[j + 1] ?? '')) j++;
        else if (ch === close) return { title: unescape(text.slice(i + 1, j)), end: j + 1 };
        else if (open === '(' && ch === '(') return null;
    }
    return null;
}

// The length of a link label at `i` ("[...]", up to 999 characters, no unescaped bracket inside), or 0.
function parseLinkLabel(text, i) {
    if (text[i] !== '[') return 0;
    for (let j = i + 1; j < text.length && j - i <= 1000; j++) {
        const ch = text[j];
        if (ch === '\\' && reEscapable.test(text[j + 1] ?? '')) j++;
        else if (ch === '[') return 0;
        else if (ch === ']') return j - i + 1;
    }
    return 0;
}

class Node {
    constructor(type, start, end) {
        this.type = type;
        this.start = start;
        this.end = end;
        this.parent = null;
        this.prev = null;
        this.next = null;
        this.firstChild = null;
        this.lastChild = null;
    }

    appendChild(child) {
        child.unlink();
        child.parent = this;
        if (this.lastChild) {
            this.lastChild.next = child;
            child.prev = this.lastChild;
        } else {
            this.firstChild = child;
        }
        this.lastChild = child;
    }

    insertAfter(sibling) {
        sibling.unlink();
        sibling.next = this.next;
        if (sibling.next) sibling.next.prev = sibling;
        sibling.prev = this;
        this.next = sibling;
        sibling.parent = this.parent;
        if (this.parent && this.parent.lastChild === this) this.parent.lastChild = sibling;
    }

    unlink() {
        if (this.prev) this.prev.next = this.next;
        else if (this.parent) this.parent.firstChild = this.next;
        if (this.next) this.next.prev = this.prev;
        else if (this.parent) this.parent.lastChild = this.prev;
        this.parent = this.prev = this.next = null;
    }
}

/**
 * The inlines of `text`, link reference definitions from `definitions` (a Map of normalized labels), with the extras of
 * `flavor` (`flavorOf`): MaxPad's own, 'maxmark', all of them; GitHub's, 'gfm', ~~strikethrough~~ alone (a single ~
 * is text); 'commonmark' none.
 */
export function parseInlines(text, definitions, flavor = 'maxmark', footnotes = null) {
    return new InlineParser(text, definitions ?? new Map(), flavor, footnotes).parse();
}

// The delimiters of each flavor beyond CommonMark's * and _.
const EXTRAS = { maxmark: '~^=+', gfm: '~', commonmark: '' };

class InlineParser {
    constructor(text, definitions, flavor = 'maxmark', footnotes = null) {
        this.text = text;
        this.definitions = definitions;
        this.footnotes = footnotes; // (the document's notes, by their labels: a reference to one is a footnote's)
        this.extras = EXTRAS[flavor] ?? EXTRAS.maxmark;
        this.strikeOnly = flavor === 'gfm'; // (GitHub's tilde: two of them, strikethrough; one, text)
        this.comments = flavor === 'maxmark'; // (Obsidian's "%%...%%", MaxPad's flavor's)
        // (an address written out a link, as Markdig's autolinks extension reads it: MaxPad's flavor's and GitHub's, not
        // CommonMark's, which takes no extension; the user's answer (a) of 2026-12-15)
        this.bare = flavor !== 'commonmark';
    }

    parse() {
        this.pos = 0;
        this.root = new Node('root', 0, this.text.length);
        this.delimiters = null;
        this.brackets = null;
        while (this.pos < this.text.length) this.parseInline();
        this.processEmphasis(null);
        return finish(this.root);
    }

    add(type, start, end) {
        const node = new Node(type, start, end);
        this.root.appendChild(node);
        return node;
    }

    text_(start, end) {
        return this.add('text', start, end);
    }

    parseInline() {
        const text = this.text, start = this.pos, ch = text[start];
        switch (ch) {
            case '\n':
                this.parseNewline();
                return;
            case '\\':
                if (text[start + 1] === '\n') {
                    this.add('hardbreak', start, start + 2);
                    this.pos += 2;
                } else if (reEscapable.test(text[start + 1] ?? '')) {
                    this.add('escape', start, start + 2);
                    this.pos += 2;
                } else {
                    this.text_(start, ++this.pos);
                }
                return;
            case '`':
                this.parseBackticks();
                return;
            case '*': case '_':
                this.parseDelimiters(ch);
                return;
            case '~': case '^': case '=': case '+':
                if (this.extras.includes(ch)) this.parseDelimiters(ch);
                else this.text_(start, ++this.pos); // (not this flavor's: text)
                return;
            case '[': {
                // (a reference to a note the document has, "[^label]": MaxPad's flavor's, as Markdig reads one)
                reFootnoteReference.lastIndex = start;
                const note = this.footnotes?.size ? reFootnoteReference.exec(text) : null;
                if (note && this.footnotes.has(normalizeLabel(note[1]))) {
                    this.add('footnote_ref', start, start + note[0].length).label = normalizeLabel(note[1]);
                    this.pos += note[0].length;
                    return;
                }
                if (this.comments && text[start + 1] === '[' && this.parseWikiLink()) return;
                this.addBracket(this.text_(start, ++this.pos), false);
                return;
            }
            case '!':
                // (Obsidian's picture, "![[picture.png|300]]", in MaxPad's flavor: its 48ad6f7)
                if (this.comments && text[start + 1] === '[' && text[start + 2] === '[') {
                    reObsidianPicture.lastIndex = start;
                    const picture = reObsidianPicture.exec(text);
                    if (picture && rePictureFile.test(picture[1].trim())) {
                        const node = this.add('image', start, start + picture[0].length);
                        node.destination = picture[1].trim();
                        node.title = null;
                        const size = /^(\d+)(?:x(\d+))?$/.exec((picture[2] ?? '').trim());
                        if (size) [node.width, node.height] = [+size[1], size[2] ? +size[2] : null];
                        this.pos += picture[0].length;
                        return;
                    }
                }
                if (text[start + 1] === '[') {
                    this.pos += 2;
                    this.addBracket(this.text_(start, this.pos), true);
                } else {
                    this.text_(start, ++this.pos);
                }
                return;
            case ']':
                this.parseCloseBracket();
                return;
            case '%': {
                // (a comment, Obsidian's "%%...%%", across lines too: MaxPad's 2016c20)
                const close = this.comments && text[start + 1] === '%' && text[start - 1] !== '%'
                    ? text.indexOf('%%', start + 2) : -1;
                if (close >= 0) {
                    Object.assign(this.add('comment', start, close + 2), { contentStart: start + 2, contentEnd: close });
                    this.pos = close + 2;
                } else {
                    this.text_(start, ++this.pos);
                }
                return;
            }
            case '<':
                this.parseAngle();
                return;
            case '&': {
                const match = text.slice(start).match(reEntity);
                this.pos += match ? match[0].length : 1;
                this.text_(start, this.pos);
                return;
            }
            default: {
                if (this.bare && this.parseBareAutolink()) return;
                const match = text.slice(start).match(reText);
                let length = match ? match[0].length : 1;
                if (this.bare) length = bareStart(text, start, length);
                this.pos += length;
                this.text_(start, this.pos);
            }
        }
    }

    // Obsidian's link at "[[", in MaxPad's flavor (its WikiLinkInlineParser, 13c3af3): up to the first "]]" on its line,
    // with no "[[" before it; its text after the first "|" ("\|" in a table's cell, as Obsidian writes it there), none
    // where that is only white space; its address no "[" or "]", and naming a note, a heading or a block. False for none.
    parseWikiLink() {
        const text = this.text, start = this.pos;
        let close = -1;
        for (let i = start + 2; i < text.length; i++) {
            const ch = text[i];
            if (ch === '\n' || ch === '\r' || (ch === '[' && text[i + 1] === '[')) return false;
            if (ch === ']' && text[i + 1] === ']') {
                close = i;
                break;
            }
        }
        if (close < 0) return false;
        const bar = text.slice(start + 2, close).indexOf('|');
        const barAt = bar < 0 ? -1 : start + 2 + bar;
        const addressEnd = barAt < 0 ? close : barAt > start + 2 && text[barAt - 1] === '\\' ? barAt - 1 : barAt;
        const address = text.slice(start + 2, addressEnd);
        if (/[[\]]/.test(address) || !goesSomewhere(wikiAddress(address))) return false;
        const node = this.add('wikilink', start, close + 2);
        Object.assign(node, { destination: address, contentStart: start + 2, contentEnd: addressEnd });
        if (barAt >= 0 && text.slice(barAt + 1, close).trim()) Object.assign(node, { textStart: barAt + 1, textEnd: close });
        this.pos = close + 2;
        return true;
    }

    // A line ending: a hard break when two spaces or more end the line (they are the break's), else a soft one.
    parseNewline() {
        const at = this.pos;
        let spaces = 0;
        while (at - spaces - 1 >= 0 && this.text[at - spaces - 1] === ' ') spaces++;
        const last = this.root.lastChild;
        if (spaces >= 2 && last && last.type === 'text' && last.end === at && last.end - last.start >= spaces) {
            last.end -= spaces;
            if (last.end === last.start) last.unlink();
            this.add('hardbreak', at - spaces, at + 1);
        } else {
            this.add('softbreak', at, at + 1);
        }
        this.pos++;
    }

    parseBackticks() {
        const text = this.text, start = this.pos;
        let n = 0;
        while (text[start + n] === '`') n++;
        const afterOpen = start + n;
        for (let i = afterOpen; i < text.length; i++) {
            if (text[i] !== '`') continue;
            let run = 0;
            while (text[i + run] === '`') run++;
            if (run === n) {
                const node = this.add('code', start, i + run);
                node.contentStart = afterOpen;
                node.contentEnd = i;
                // (CommonMark: one space at each end of the content -- a line ending is one -- is no part of it, unless
                // the content is all spaces: the padding that lets a span begin or end with a backtick, "`` `a` ``".
                // It is syntax of the span, as its backticks are)
                const padding = (at) => text[at] === ' ' || text[at] === '\n';
                if (i - afterOpen >= 2 && padding(afterOpen) && padding(i - 1) && /[^ \n]/.test(text.slice(afterOpen, i))) {
                    node.contentStart++;
                    node.contentEnd--;
                }
                this.pos = i + run;
                return;
            }
            i += run - 1;
        }
        this.pos = afterOpen;
        this.text_(start, afterOpen);
    }

    // An address written out (Markdig's AutoLinkParser, as MarkPad's MatchBareAutolink ports it): "http://", "https://",
    // "ftp://", "mailto:", "tel:" or "www.", after white space, the start of the text or one of "*_~(", not inside a
    // bracket that may yet be a link's nor after an HTML <a> that is open, up to white space, a "<", a character
    // reference, a parenthesis that closes none, or punctuation at its end; a closing emphasis character at its end is
    // not of it. What follows its scheme is a domain (`validDomain`), but a telephone number's. False for none.
    parseBareAutolink() {
        const text = this.text, start = this.pos, c = text[start];
        const previous = text[start - 1];
        if (previous !== undefined && !/[ \t\n\v\f\r]/.test(previous) && !'*_~('.includes(previous)) return false;
        let domain = barePrefix(text, start);
        if (domain < 0) return false;
        const pending = this.bareContext();
        if (pending === null) return false;
        let end = bareEnd(text, start);
        if (end < 0) return false;
        while (end > start && pending.includes(text[end - 1])) end--;
        const link = text.slice(start, end), lower = link.toLowerCase();
        if (lower === 'http://' || lower === 'https://' || lower === 'ftp://' || lower === 'tel') return false;
        if (c === 'm') {
            const at = link.indexOf('@');
            if (at === -1 || at === 7) return false; // (no one the mail is to)
            domain = at + 1;
        }
        if (c !== 't' && !validDomain(link, domain)) return false;
        const node = this.add('autolink', start, end);
        node.contentStart = start;
        node.contentEnd = end;
        node.destination = c === 'w' ? 'http://' + link : link;
        node.bare = true;
        this.pos = end;
        return true;
    }

    // Where an address may be written out (Markdig's IsAutoLinkValidInCurrentContext): null inside an HTML <a> that is
    // open, or inside a bracket that may yet be a link's; otherwise the characters of the emphasis that is open, which
    // end the address where they end it.
    bareContext() {
        for (let node = this.root.lastChild; node; node = node.prev) {
            if (node.type !== 'html') continue;
            const html = this.text.slice(node.start, node.end).toLowerCase();
            if (html.startsWith('</a')) break;
            if (html.startsWith('<a')) return null;
        }
        for (let bracket = this.brackets; bracket; bracket = bracket.previous) if (bracket.active) return null;
        let pending = '';
        for (let delimiter = this.delimiters; delimiter; delimiter = delimiter.previous) {
            if (delimiter.canOpen && !pending.includes(delimiter.ch)) pending += delimiter.ch;
        }
        return pending;
    }

    parseAngle() {
        const rest = this.text.slice(this.pos);
        const start = this.pos;
        let match;
        if ((match = rest.match(reAutolink)) || (match = rest.match(reEmailAutolink))) {
            const node = this.add('autolink', start, start + match[0].length);
            node.contentStart = start + 1;
            node.contentEnd = node.end - 1;
            const address = match[0].slice(1, -1);
            node.destination = rest.match(reAutolink) ? address : 'mailto:' + address;
            this.pos = node.end;
        } else if ((match = rest.match(reHtmlTag))) {
            this.add('html', start, start + match[0].length);
            this.pos += match[0].length;
        } else {
            this.text_(start, ++this.pos);
        }
    }

    // ---- Emphasis ------------------------------------------------------------------------------------------------

    parseDelimiters(ch) {
        const text = this.text, start = this.pos;
        let n = 0;
        while (text[start + n] === ch) n++;
        this.pos += n;
        if ((ch === '=' || ch === '+' || (ch === '~' && this.strikeOnly)) && n < 2) {
            this.text_(start, this.pos); // (one "=" or "+" is text, and one "~" in GitHub's flavor)
            return;
        }
        const before = start === 0 ? '\n' : text[start - 1];
        const after = start + n < text.length ? text[start + n] : '\n';
        const afterSpace = reWhitespace.test(after), afterPunctuation = rePunctuation.test(after);
        const beforeSpace = reWhitespace.test(before), beforePunctuation = rePunctuation.test(before);
        const leftFlanking = !afterSpace && (!afterPunctuation || beforeSpace || beforePunctuation);
        const rightFlanking = !beforeSpace && (!beforePunctuation || afterSpace || afterPunctuation);
        let canOpen, canClose;
        if (ch === '_') {
            canOpen = leftFlanking && (!rightFlanking || beforePunctuation);
            canClose = rightFlanking && (!leftFlanking || afterPunctuation);
        } else {
            canOpen = leftFlanking;
            canClose = rightFlanking;
        }
        const node = this.add('delim', start, this.pos);
        const delimiter = {
            ch, count: n, original: n, node, canOpen, canClose, previous: this.delimiters, next: null,
        };
        if (this.delimiters) this.delimiters.next = delimiter;
        this.delimiters = delimiter;
    }

    removeDelimiter(delimiter) {
        if (delimiter.previous) delimiter.previous.next = delimiter.next;
        if (delimiter.next) delimiter.next.previous = delimiter.previous;
        else this.delimiters = delimiter.previous;
    }

    processEmphasis(stackBottom) {
        let closer = this.delimiters;
        while (closer && closer.previous !== stackBottom) closer = closer.previous;
        // (commonmark.js's openers bottom: for each kind of closer, the delimiter below which no opener was found for
        // one of that kind, so that no search is made twice -- else a paragraph of openers and closers that never meet
        // is searched in a time that grows with its square)
        const bottoms = new Map();
        while (closer) {
            if (!closer.canClose) {
                closer = closer.next;
                continue;
            }
            const kind = bottomKind(closer);
            const bottom = kind !== null && bottoms.has(kind) ? bottoms.get(kind) : stackBottom;
            let opener = closer.previous, found = false;
            while (opener && opener !== stackBottom && opener !== bottom) {
                if (opener.ch === closer.ch && opener.canOpen && matches(opener, closer)) {
                    found = true;
                    break;
                }
                opener = opener.previous;
            }
            const oldCloser = closer;
            if (found) {
                const use = usedOf(opener, closer);
                const emphasisStart = opener.node.end - use, emphasisEnd = closer.node.start + use;
                opener.count -= use;
                closer.count -= use;
                opener.node.end = emphasisStart;
                closer.node.start = emphasisEnd;
                const emphasis = new Node(typeOf(closer.ch, use), emphasisStart, emphasisEnd);
                emphasis.delimiter = use;
                let node = opener.node.next;
                while (node && node !== closer.node) {
                    const next = node.next;
                    emphasis.appendChild(node);
                    node = next;
                }
                opener.node.insertAfter(emphasis);
                if (opener.next !== closer) {
                    opener.next = closer;
                    closer.previous = opener;
                }
                if (opener.count === 0) {
                    opener.node.unlink();
                    this.removeDelimiter(opener);
                }
                if (closer.count === 0) {
                    closer.node.unlink();
                    const next = closer.next;
                    this.removeDelimiter(closer);
                    closer = next;
                }
            } else {
                if (kind !== null) bottoms.set(kind, oldCloser.previous);
                closer = closer.next;
                if (!oldCloser.canOpen) this.removeDelimiter(oldCloser);
            }
        }
        while (this.delimiters && this.delimiters !== stackBottom) this.removeDelimiter(this.delimiters);
    }

    // ---- Links ---------------------------------------------------------------------------------------------------

    addBracket(node, image) {
        if (this.brackets) this.brackets.bracketAfter = true;
        this.brackets = { node, image, active: true, previous: this.brackets, previousDelimiter: this.delimiters };
    }

    parseCloseBracket() {
        const text = this.text, startpos = this.pos;
        this.pos++;
        const opener = this.brackets;
        if (!opener) {
            this.text_(startpos, this.pos);
            return;
        }
        if (!opener.active) {
            this.text_(startpos, this.pos);
            this.brackets = opener.previous;
            return;
        }
        const savepos = this.pos;
        let matched = false, destination = null, title = null;
        if (text[this.pos] === '(') {
            let i = skipSpace(text, this.pos + 1);
            const parsed = parseLinkDestination(text, i);
            if (parsed) {
                i = parsed.end;
                const beforeTitle = i;
                i = skipSpace(text, i);
                if (i > beforeTitle) {
                    const titled = parseLinkTitle(text, i);
                    if (titled) {
                        title = titled.title;
                        i = skipSpace(text, titled.end);
                    }
                }
                if (text[i] === ')') {
                    destination = parsed.destination;
                    this.pos = i + 1;
                    matched = true;
                }
            }
        }
        if (!matched) {
            const beforeLabel = this.pos;
            const n = parseLinkLabel(text, beforeLabel);
            let label = null;
            if (n > 2) label = text.slice(beforeLabel + 1, beforeLabel + n - 1);
            else if (!opener.bracketAfter) label = text.slice(opener.node.end, startpos);
            if (label !== null) {
                const definition = this.definitions.get(normalizeLabel(label));
                if (definition) {
                    destination = definition.destination;
                    title = definition.title;
                    matched = true;
                    this.pos = n > 0 ? beforeLabel + n : savepos;
                }
            }
            if (!matched) this.pos = savepos;
        }
        if (!matched) {
            this.brackets = opener.previous;
            this.pos = startpos + 1;
            this.text_(startpos, this.pos);
            return;
        }
        const link = new Node(opener.image ? 'image' : 'link', opener.node.start, this.pos);
        link.textStart = opener.node.end;
        link.textEnd = startpos;
        link.destination = destination;
        link.title = title;
        let node = opener.node.next;
        while (node) {
            const next = node.next;
            link.appendChild(node);
            node = next;
        }
        this.root.appendChild(link);
        this.processEmphasis(opener.previousDelimiter);
        this.brackets = opener.previous;
        opener.node.unlink();
        if (!opener.image) {
            for (let earlier = this.brackets; earlier; earlier = earlier.previous) {
                if (!earlier.image) earlier.active = false; // (no link in a link)
            }
        }
    }
}

// Whether `opener` and `closer` make emphasis: the rule of three for * and _, two of each for == and ++ (and ~~ when
// either has one only makes ~subscript~).
function matches(opener, closer) {
    if (closer.ch === '*' || closer.ch === '_') {
        const odd = (closer.canOpen || opener.canClose) && closer.original % 3 !== 0 &&
            (opener.original + closer.original) % 3 === 0;
        return !odd;
    }
    if (closer.ch === '=' || closer.ch === '+') return opener.count >= 2 && closer.count >= 2;
    return true;
}

// The kind of a closer for the openers' bottom: closers of one kind are matched by the same openers, so that where none
// was found for one, none is for another. * and _ by the rule of three (whether the closer can open, and its length
// modulo 3); ~ and ^ by their character; == and ++ only while they have two left to use (an opener with fewer than two
// never has more again), null else: no bottom.
function bottomKind(closer) {
    switch (closer.ch) {
        case '*':
        case '_':
            return closer.ch + (closer.canOpen ? 3 : 0) + (closer.original % 3);
        case '=':
        case '+':
            return closer.count >= 2 ? closer.ch : null;
        default:
            return closer.ch;
    }
}

function usedOf(opener, closer) {
    switch (closer.ch) {
        case '^': return 1;
        case '=': case '+': return 2;
        default: return opener.count >= 2 && closer.count >= 2 ? 2 : 1;
    }
}

function typeOf(ch, used) {
    switch (ch) {
        case '~': return used === 2 ? 'strike' : 'sub';
        case '^': return 'sup';
        case '=': return 'highlight';
        case '+': return 'underline';
        default: return used === 2 ? 'strong' : 'em';
    }
}

// How long a run of text is before an address written out may start in it, after white space or a "(" (the text before
// "*", "_" and "~" ends at them anyway): `length` where none may.
function bareStart(text, start, length) {
    const run = text.slice(start, start + length);
    reBareCandidate.lastIndex = 0;
    for (let match; (match = reBareCandidate.exec(run));) {
        if (barePrefix(text, start + match.index + 1) >= 0) return match.index + 1;
        reBareCandidate.lastIndex = match.index + 1;
    }
    return length;
}
const reBareCandidate = /[ \t\v\f(][hfmtw]/g;

// Where the domain starts after the scheme an address written out starts with at `i` (Markdig's: its first letter
// small, the rest in any case): -1 for none; 0 for "mailto:", whose domain is after its "@".
function barePrefix(text, i) {
    const has = (prefix) => text.substr(i + 1, prefix.length - 1).toLowerCase() === prefix.slice(1);
    switch (text[i]) {
        case 'h': return has('http://') ? 7 : has('https://') ? 8 : -1;
        case 'f': return has('ftp://') ? 6 : -1;
        case 'm': return has('mailto:') ? 0 : -1;
        case 't': return has('tel:') ? 4 : -1;
        case 'w': return has('www.') ? 4 : -1;
        default: return -1;
    }
}

// The end of an address written out from `start` (Markdig's TryParseUrl, for an autolink): before white space, a
// control character or a "<", a character reference, a ")" that closes no "(" before it, or one of "?!.,:*_~" with
// nothing of the address after it; -1 where a "(" is left open.
function bareEnd(text, start) {
    let i = start, open = 0;
    for (; i < text.length; i++) {
        const c = text[i];
        if (c === '(') open++;
        if (c === ')' && --open < 0) break;
        if (c === ' ' || c === '\t' || c === '<' || /[\x00-\x1f\x7f-\x9f]/.test(c)) break;
        if (c === '&' && reEntity.test(text.slice(i, i + 40))) break;
        const next = text[i + 1];
        if ('?!.,:*_~'.includes(c) &&
            (next === undefined || next === ' ' || next === '\t' || next === '<' || /[\x00-\x1f\x7f-\x9f]/.test(next))) break;
    }
    return open > 0 ? -1 : i;
}

// Whether what follows an address's scheme is a domain (Markdig's IsValidDomain): letters, digits, hyphens and
// underscores in segments between periods, two segments at least, none empty, and no underscore in the last two; it
// ends at a "/", "?", "#" or ":". ASCII's punctuation and white space, and Unicode's spaces and punctuation, are not of
// it (its symbols are).
function validDomain(link, from) {
    let segments = 1, filled = false, underscore = -1;
    for (let i = from; i < link.length; i++) {
        const c = link[i];
        if (c === '.') {
            if (!filled) return false;
            segments++;
            filled = false;
            continue;
        }
        if (!/[A-Za-z0-9]/.test(c)) {
            if (c === '/' || c === '?' || c === '#' || c === ':') break;
            if (c === '_') underscore = segments;
            else if (c !== '-' && reNotOfDomain.test(c)) return false;
        }
        filled = true;
    }
    return segments !== 1 && filled && segments - underscore >= 2;
}
const reNotOfDomain = /[\x00-\x20!-\/:-@[-`{-~\p{Zs}\p{Pc}\p{Pd}\p{Ps}\p{Pe}\p{Pi}\p{Pf}\p{Po}]/u;

function skipSpace(text, i) {
    while (text[i] === ' ' || text[i] === '\t') i++;
    if (text[i] === '\n') {
        i++;
        while (text[i] === ' ' || text[i] === '\t') i++;
    }
    return i;
}

// The tree as plain objects: a delimiter or a bracket that made nothing is text, and neighbouring texts are one.
function finish(container) {
    const out = [];
    for (let node = container.firstChild; node; node = node.next) {
        if (node.end <= node.start && node.type !== 'link' && node.type !== 'image') continue;
        const type = node.type === 'delim' ? 'text' : node.type;
        const last = out[out.length - 1];
        if (type === 'text' && last && last.type === 'text' && last.end === node.start) {
            last.end = node.end;
            continue;
        }
        const plain = { type, start: node.start, end: node.end };
        for (const key of ['contentStart', 'contentEnd', 'textStart', 'textEnd', 'destination', 'title', 'delimiter',
            'label', 'width', 'height']) {
            if (node[key] !== undefined) plain[key] = node[key];
        }
        if (node.firstChild || type === 'link' || type === 'image' || isEmphasis(type)) plain.children = finish(node);
        out.push(plain);
    }
    return out;
}

export const isEmphasis = (type) => type === 'em' || type === 'strong' || type === 'highlight' || type === 'underline' ||
    type === 'strike' || type === 'sub' || type === 'sup';
