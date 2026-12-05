// Text copied from a web page, Word or a mail program, pasted as Markdown: MaxPad's HtmlToMarkdown and the HTML writer of
// its EpubToMarkdown (MaxPad's 08ba889, its user's TO-DO "Paste Formatted Text as Markdown", answered 2026-12-03). The
// clipboard's HTML is read by the browser's own reader (DOMParser: as forgiving as a page is read, and inert: nothing in
// it is loaded or run), made plain where the programs that copy it say things their own way (`tidy`), and written as
// Markdown: headings, emphasis, links, lists, quotes, code, rules and tables, pictures on the web as pictures of their
// addresses. Its emphasis and its lists are written with the document's own marks (`markersOf`).

/** The marks MaxPad writes with, for a document that has none of its own yet. */
export const DEFAULT_MARKERS = Object.freeze({ emphasis: '*', strong: '*', bullet: '-', ordered: '.', flavor: 'maxmark' });

/**
 * The marks a document (a parsed one: `parseMarkdown`'s) writes its emphasis and its lists with, which Markdown gives a
 * choice of: of each kind, the first the document has (`*` or `_`, `-`, `*` or `+`, `.` or `)`); MaxPad's where it has
 * none (MaxPad's `MarkdownMarkers.Of`).
 */
export function markersOf(doc) {
    const found = { emphasis: null, strong: null, bullet: null, ordered: null };
    const all = () => found.emphasis && found.strong && found.bullet && found.ordered;
    const inlines = (nodes) => {
        for (const node of nodes ?? []) {
            if (all()) return;
            const ch = doc.source[node.start];
            if ((node.type === 'em' || node.type === 'strong') && (ch === '*' || ch === '_')) {
                if (node.type === 'em') found.emphasis ??= ch;
                else found.strong ??= ch;
            }
            inlines(node.children);
        }
    };
    const blocks = (block) => {
        for (const child of block.children ?? []) {
            if (all()) return;
            if (child.type === 'list') {
                if (child.ordered) found.ordered ??= child.delimiter;
                else found.bullet ??= child.bulletChar;
            }
            inlines(child.inlines);
            blocks(child);
        }
    };
    blocks(doc.root);
    return {
        emphasis: found.emphasis ?? DEFAULT_MARKERS.emphasis, strong: found.strong ?? DEFAULT_MARKERS.strong,
        bullet: found.bullet ?? DEFAULT_MARKERS.bullet, ordered: found.ordered ?? DEFAULT_MARKERS.ordered,
        flavor: doc.flavor ?? 'maxmark',
    };
}

/** The Markdown of a piece of HTML, its addresses relative to `baseAddress` (if given) made whole; '' for none. */
export function htmlToMarkdown(html, markers = DEFAULT_MARKERS, baseAddress = null) {
    const body = parse(html);
    tidy(body, baseAddress);
    return new Writer(markers).markdownOf(body);
}

/**
 * What a paste of the clipboard's HTML puts in: its Markdown, lines ended by "\n". Null when the HTML's elements say
 * nothing that plain text does not (no heading, emphasis, link, list, table, code, quote, rule or picture; a style alone
 * does not count): the clipboard's text is pasted as it is then, so that Markdown copied from a program that puts its
 * text on the clipboard as HTML as well, colored and in bold where its syntax is (VS Code), stays Markdown.
 */
export function markdownFromClipboard(html, markers = DEFAULT_MARKERS) {
    const fragment = htmlFragment(html);
    if (fragment === null) return null;
    const body = parse(fragment);
    if (![...body.querySelectorAll('*')].some(formats)) return null;
    tidy(body, sourceAddress(html));
    return new Writer(markers).markdownOf(body) || null;
}

/**
 * The HTML that was copied: what is between its StartFragment and EndFragment comments, which Windows' clipboard has
 * (and a browser gives a page so), or else all of it from its first tag. Null for none.
 */
export function htmlFragment(clipboard) {
    if (!clipboard) return null;
    const lower = clipboard.toLowerCase();
    const start = '<!--startfragment-->', end = '<!--endfragment-->';
    const from = lower.indexOf(start);
    const to = from < 0 ? -1 : lower.indexOf(end, from);
    if (from >= 0 && to > from) return clipboard.slice(from + start.length, to);
    const tag = clipboard.indexOf('<');
    return tag < 0 ? null : clipboard.slice(tag);
}

// The page the clipboard's HTML was copied from, as Windows' header of it says (SourceURL), when it is on the web.
function sourceAddress(clipboard) {
    const tag = clipboard.indexOf('<');
    const match = /^\s*SourceURL:\s*(\S+)/im.exec(tag < 0 ? clipboard : clipboard.slice(0, tag));
    if (!match) return null;
    try {
        const page = new URL(match[1]);
        return page.protocol === 'http:' || page.protocol === 'https:' ? page.href : null;
    } catch {
        return null;
    }
}

function parse(html) {
    return new DOMParser().parseFromString(html, 'text/html').body;
}

const nameOf = (element) => element.localName.toLowerCase();
const headingLevel = (element) => (/^h[1-6]$/.test(nameOf(element)) ? +nameOf(element)[1] : 0);

const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'body', 'center', 'dd', 'details', 'div', 'dl', 'dt',
    'fieldset', 'figcaption', 'figure', 'footer', 'form', 'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre',
    'section', 'summary', 'table', 'ul', 'head', 'script', 'style']);

const isBlock = (element) => BLOCKS.has(nameOf(element)) || headingLevel(element) > 0;

// What Markdown would say that plain text does not.
function formats(element) {
    switch (nameOf(element)) {
        case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': case 'b': case 'strong': case 'i': case 'em':
        case 'u': case 'ins': case 's': case 'strike': case 'del': case 'mark': case 'ul': case 'ol': case 'dl':
        case 'table': case 'pre': case 'code': case 'kbd': case 'samp': case 'tt': case 'blockquote': case 'hr':
        case 'sup': case 'sub': case 'cite': case 'dfn': case 'var':
            return true;
        case 'a':
            return element.hasAttribute('href');
        case 'img':
            return element.hasAttribute('src');
        default:
            return false;
    }
}

// ---- What the programs that copy say their own way, said plainly ------------------------------------------------------

// The elements that are a run of text, which a block inside makes no more than a container of it. (Word's o:p.)
const INLINE = new Set(['a', 'abbr', 'b', 'big', 'cite', 'del', 'dfn', 'em', 'font', 'i', 'ins', 'label', 'mark', 'o:p',
    'q', 's', 'small', 'span', 'strike', 'strong', 'sub', 'sup', 'u', 'var']);

const elementsOf = (root) => [...root.querySelectorAll('*')];

/**
 * The HTML made plain (MaxPad's `Tidy`): addresses relative to `baseAddress` made whole, and a link that runs a script its
 * text; emphasis said with a style (Google Docs' font-weight:700 on a span) said with its element, and an element whose
 * style takes its emphasis off (Google Docs' <b style="font-weight:normal"> round all it copies) no emphasis; an element
 * of text that holds blocks only a container of them; Word's lists (paragraphs whose style says mso-list, their markers
 * written as text) lists, and a list right inside a list (Google Docs') in the item before it; bold in a heading, which a
 * heading is, left out; a paragraph of nothing but white space (Word's) left out.
 */
function tidy(body, baseAddress) {
    let page = null;
    try {
        if (baseAddress) page = new URL(baseAddress);
    } catch {
        page = null;
    }
    for (const element of elementsOf(body)) {
        const name = nameOf(element);
        if (name === 'a' || name === 'img') resolve(element, name === 'a' ? 'href' : 'src', page);
        const style = styleOf(element);
        if (((name === 'b' || name === 'strong') && isNotBold(style)) ||
            ((name === 'i' || name === 'em') && style['font-style'] === 'normal')) rename(element, 'span');
    }
    for (const element of elementsOf(body)) {
        if (INLINE.has(nameOf(element)) && elementsOf(element).some(isBlock)) unwrap(element);
    }
    wordLists(body);
    for (const list of elementsOf(body).filter(isList)) {
        const item = list.previousElementSibling;
        if (list.parentElement && isList(list.parentElement) && item && nameOf(item) === 'li') item.append(list);
    }
    for (const span of elementsOf(body).filter((e) => nameOf(e) === 'span' || nameOf(e) === 'font')) styled(span);
    for (const bold of elementsOf(body).filter((e) => nameOf(e) === 'b' || nameOf(e) === 'strong')) {
        if (ancestorsOf(bold).some((e) => headingLevel(e) > 0)) unwrap(bold);
    }
    for (const paragraph of elementsOf(body).filter((e) => nameOf(e) === 'p' || nameOf(e) === 'div')) {
        if (!paragraph.isConnected) continue;
        if (paragraph.textContent.trim() === '' && !paragraph.querySelector('img, hr, table, br')) paragraph.remove();
    }
}

const isList = (element) => nameOf(element) === 'ul' || nameOf(element) === 'ol';

function ancestorsOf(element) {
    const above = [];
    for (let up = element.parentElement; up; up = up.parentElement) above.push(up);
    return above;
}

// An address made whole, from the page it was copied from; one that runs a script taken off (a link then is its text).
function resolve(element, attribute, page) {
    let value = element.getAttribute(attribute);
    if (value === null) return;
    value = value.trim();
    if (value.startsWith('#') && !page) return; // (a place in the page, which has no address: the link is its text)
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) {
        if (/^(javascript|vbscript|data):/i.test(value) && attribute === 'href') element.removeAttribute(attribute);
        return;
    }
    if (page) {
        try {
            element.setAttribute(attribute, new URL(value, page).href);
        } catch {
            // (left as it is: the converter makes a link with no whole address its text)
        }
    }
}

// An element's style attribute, each property's value in lower case (font-weight: 700, text-decoration: underline).
function styleOf(element) {
    const properties = {};
    for (const declaration of (element.getAttribute('style') ?? '').split(';')) {
        const colon = declaration.indexOf(':');
        if (colon <= 0) continue;
        properties[declaration.slice(0, colon).trim().toLowerCase()] = declaration.slice(colon + 1).trim().toLowerCase();
    }
    return properties;
}

const isBold = (style) => {
    const weight = style['font-weight'];
    return weight === 'bold' || weight === 'bolder' || (/^\d+$/.test(weight ?? '') && +weight >= 600);
};

const isNotBold = (style) => {
    const weight = style['font-weight'];
    return weight === 'normal' || weight === 'lighter' || (/^\d+$/.test(weight ?? '') && +weight < 600);
};

// A span's style said with elements (bold, italic, underline, struck through, raised, lowered) round what it holds: each
// only where what is round it does not say it already, and no underline in a link, which is underlined anyway.
function styled(span) {
    const style = styleOf(span);
    if (!Object.keys(style).length) return;
    const above = ancestorsOf(span).map(nameOf);
    const within = (...names) => above.some((name) => names.includes(name));
    const decoration = style['text-decoration-line'] ?? style['text-decoration'] ?? '';
    const vertical = style['vertical-align'] ?? '';
    const names = [];
    if (isBold(style) && !within('b', 'strong', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6')) names.push('b');
    if ((style['font-style'] === 'italic' || style['font-style'] === 'oblique') && !within('i', 'em')) names.push('i');
    if (decoration.includes('underline') && !within('u', 'ins', 'a')) names.push('u');
    if (decoration.includes('line-through') && !within('s', 'strike', 'del')) names.push('s');
    if (vertical === 'super' && !within('sup')) names.push('sup');
    else if (vertical === 'sub' && !within('sub')) names.push('sub');
    if (!names.length || span.textContent.trim() === '') return;
    const content = [...span.childNodes];
    let inner = null;
    for (let i = names.length - 1; i >= 0; i--) {
        const element = span.ownerDocument.createElement(names[i]);
        element.append(...(inner ? [inner] : content));
        inner = element;
    }
    span.append(inner);
}

function rename(element, name) {
    const replacement = element.ownerDocument.createElement(name);
    for (const attribute of [...element.attributes]) replacement.setAttribute(attribute.name, attribute.value);
    replacement.append(...element.childNodes);
    element.replaceWith(replacement);
    return replacement;
}

// An element taken away, what it holds left in its place.
function unwrap(element) {
    if (element.parentNode) element.replaceWith(...element.childNodes);
}

// Word's lists: a paragraph of a list is a <p> whose style says "mso-list:l0 level2 lfo1", its marker ("·", "o", "1.",
// "a)") written in it in a span whose style says "mso-list:Ignore". Each run of them, side by side, made a list (<ul>, or
// <ol> where the marker is a number or a letter with a . or a ) after it), a deeper level a list in the item before it.
function wordLists(body) {
    const document = body.ownerDocument;
    for (const first of elementsOf(body).filter((e) => nameOf(e) === 'p' && wordLevel(e) > 0)) {
        if (!first.parentNode) continue; // (taken by a run before it)
        const before = previousElement(first);
        if (before && wordLevel(before) > 0) continue; // (not the first of its run)
        const run = [first];
        for (let next = nextElement(first); next && wordLevel(next) > 0; next = nextElement(next)) run.push(next);
        const root = [];
        const open = [];
        for (const paragraph of run) {
            const level = wordLevel(paragraph);
            const { ordered, number } = wordMarker(paragraph);
            // (a deeper list ends here, and so does one of this level of the other kind)
            while (open.length && (open[open.length - 1].level > level ||
                (open[open.length - 1].level === level && (nameOf(open[open.length - 1].list) === 'ol') !== ordered))) {
                open.pop();
            }
            if (!open.length || open[open.length - 1].level < level) {
                const list = document.createElement(ordered ? 'ol' : 'ul');
                if (ordered && number !== 1) list.setAttribute('start', String(number));
                if (!open.length) root.push(list);
                else {
                    const items = [...open[open.length - 1].list.children].filter((e) => nameOf(e) === 'li');
                    if (items.length) items[items.length - 1].append(list);
                    else {
                        const item = document.createElement('li');
                        item.append(list);
                        open[open.length - 1].list.append(item);
                    }
                }
                open.push({ level, list });
            }
            const item = document.createElement('li');
            item.append(...paragraph.childNodes);
            open[open.length - 1].list.append(item);
        }
        first.before(...root);
        for (const paragraph of run) paragraph.remove();
    }
}

// The level of a paragraph of Word's lists (1 for the outermost); 0 for any other element.
function wordLevel(element) {
    if (nameOf(element) !== 'p') return 0;
    const list = styleOf(element)['mso-list'];
    const level = list && /\blevel(\d+)\b/.exec(list);
    return level && +level[1] > 0 ? +level[1] : 0;
}

// Whether a paragraph of Word's lists is numbered, and its number (1 for a letter), from its marker, which is taken out.
function wordMarker(paragraph) {
    const markers = elementsOf(paragraph).filter((element) => styleOf(element)['mso-list'] === 'ignore');
    const marker = markers.map((element) => element.textContent).join('').replace(/ /g, ' ').trim();
    for (const element of markers) if (element.isConnected) element.remove();
    const numbered = /^\(?(\d+|[a-zA-Z]{1,4})[.)]$/.exec(marker);
    if (!numbered) return { ordered: false, number: 1 };
    return { ordered: true, number: /^\d+$/.test(numbered[1]) ? +numbered[1] : 1 };
}

const isSpace = (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim() === '';

function previousElement(element) {
    let node = element.previousSibling;
    while (node && isSpace(node)) node = node.previousSibling;
    return node && node.nodeType === Node.ELEMENT_NODE ? node : null;
}

function nextElement(element) {
    let node = element.nextSibling;
    while (node && isSpace(node)) node = node.nextSibling;
    return node && node.nodeType === Node.ELEMENT_NODE ? node : null;
}

// ---- Writing it ------------------------------------------------------------------------------------------------------

const WHITE_SPACE = /[ \t\r\n\f]+/g;
const isLetterOrDigit = (ch) => /[\p{L}\p{N}]/u.test(ch ?? '');
const oneLine = (text) => text.replaceAll('\\\n', ' ').replaceAll('\n', ' ');
const longestRun = (text, ch) => Math.max(0, ...(text.match(new RegExp(`\\${ch}+`, 'g')) ?? []).map((run) => run.length));
const isWeb = (address) => /^https?:\/\//i.test(address);
const destination = (address) => '<' + address.trim().replaceAll('<', '%3C').replaceAll('>', '%3E') + '>';

/** Text as Markdown's text: what would be syntax escaped (MaxPad's `SteamToMarkdown.Escape`). */
export function escapeMarkdown(text) {
    let escaped = '';
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        const doubled = (c === '=' || c === '~' || c === '+') && (text[i + 1] === c || text[i - 1] === c);
        if ('\\`*_[]<'.includes(c) || doubled) escaped += '\\';
        escaped += c;
    }
    return escaped;
}

// What would begin a block at the start of a line made plain there: a heading's #, a quote's >, a list's marker, the
// spaces that would make code (the paragraph's indentation, which Markdown does not keep). MaxPad's `AtLineStarts`.
function atLineStarts(markdown) {
    return markdown.split('\n').map((line) => {
        const trimmed = line.replace(/^ +/, '');
        const number = /^(\d{1,9})([.)])(\s|$)/.exec(trimmed);
        if (number) return number[1] + '\\' + trimmed.slice(number[1].length);
        return trimmed.length && '#>-+'.includes(trimmed[0]) ? '\\' + trimmed : trimmed;
    }).join('\n');
}

// A run of text as a paragraph's: white space one space, none at the start or the end of a line; a break at the very end
// breaks nothing, so its backslash goes (but not one that is escaped, a pair).
function finished(run) {
    const joined = run.replace(/ {2,}/g, ' ').split('\n').map((line) => line.replace(/^ +| +$/g, '')).join('\n')
        .replace(/^\n+|\n+$/g, '');
    const backslashes = joined.length - joined.replace(/\\+$/, '').length;
    return backslashes % 2 === 1 ? joined.slice(0, -1).replace(/ +$/, '') : joined;
}

// The HTML writer of MaxPad's EpubToMarkdown, for a page's (FromHtml): no book, its links to the web as links, its
// pictures on the web as pictures of their addresses; a link or a picture with no address of its own is its text.
class Writer {
    constructor(markers) {
        this.markers = { ...DEFAULT_MARKERS, ...markers };
    }

    markdownOf(body) {
        return this.blocks(body.childNodes).join('\n\n');
    }

    // The blocks of what a container holds: its text between blocks a paragraph of its own, each block as it is said.
    blocks(nodes) {
        const blocks = [];
        let text = [];
        const flush = () => {
            const paragraph = this.inlineOf(text);
            text = [];
            if (paragraph) blocks.push(atLineStarts(paragraph));
        };
        for (const node of [...nodes]) {
            if (node.nodeType === Node.ELEMENT_NODE && isBlock(node)) {
                flush();
                blocks.push(...this.block(node));
            } else text.push(node);
        }
        flush();
        return blocks;
    }

    block(element) {
        const level = headingLevel(element);
        if (level > 0) {
            const heading = oneLine(this.inlineOf(element.childNodes));
            return heading ? ['#'.repeat(level) + ' ' + heading] : [];
        }
        switch (nameOf(element)) {
            case 'head': case 'script': case 'style':
                return [];
            case 'hr':
                return ['---'];
            case 'pre': {
                const code = fence(element.textContent);
                return code ? [code] : [];
            }
            case 'blockquote': {
                const quoted = this.blocks(element.childNodes).join('\n\n');
                return quoted ? [quoted.split('\n').map((line) => (line ? '> ' + line : '>')).join('\n')] : [];
            }
            case 'ul': case 'ol': {
                const list = this.list(element, nameOf(element) === 'ol');
                return list ? [list] : [];
            }
            case 'table': {
                const table = this.table(element);
                return table ? [table] : [];
            }
            case 'dt': {
                const term = this.inlineOf(element.childNodes);
                const strong = this.markers.strong.repeat(2);
                return term ? [atLineStarts(strong + term + strong)] : [];
            }
            default:
                return this.blocks(element.childNodes);
        }
    }

    // A list: each item its marker, and what it holds under it, indented as far as the marker is wide; a list in an item
    // right after its text, as a word processor's sublist is.
    list(list, ordered) {
        const start = /^\d+$/.test(list.getAttribute('start') ?? '') ? +list.getAttribute('start') : 1;
        let number = ordered ? start : 1;
        const items = [];
        let loose = false;
        for (const item of [...list.children].filter((e) => nameOf(e) === 'li')) {
            const blocks = this.blocks(item.childNodes);
            let body = blocks.length ? blocks[0] : '';
            for (let i = 1; i < blocks.length; i++) {
                const sublist = /^([-*+] |\d+[.)] )/.test(blocks[i]);
                loose ||= !sublist;
                body += (sublist ? '\n' : '\n\n') + blocks[i];
            }
            const marker = ordered ? `${number++}${this.markers.ordered} ` : `${this.markers.bullet} `;
            const indent = ' '.repeat(marker.length);
            const lines = body.split('\n');
            items.push(marker + lines[0] + lines.slice(1).map((line) => '\n' + (line ? indent + line : '')).join(''));
        }
        return items.length ? items.join(loose ? '\n\n' : '\n') : null;
    }

    // A table, as a pipe table: its first row the header, each cell its text on one line.
    table(table) {
        const rows = [...table.querySelectorAll('tr')]
            .filter((row) => row.closest('table') === table)
            .map((row) => [...row.children].filter((cell) => nameOf(cell) === 'td' || nameOf(cell) === 'th')
                .map((cell) => oneLine(this.inlineOf(cell.childNodes)).replaceAll('|', '\\|')))
            .filter((row) => row.length > 0);
        if (!rows.length) return null;
        // (a flavor of no tables, CommonMark's: each row a paragraph of its cells -- MaxPad's, "Markdown Flavor", part 2)
        if (this.markers.flavor === 'commonmark') {
            return rows.map((row) => row.filter((cell) => cell).join(' | ')).filter((row) => row).join('\n\n');
        }
        const columns = Math.max(...rows.map((row) => row.length));
        const line = (row) => '| ' + Array.from({ length: columns }, (_, i) => row[i] ?? '').join(' | ') + ' |';
        return [line(rows[0]), '|' + ' --- |'.repeat(columns), ...rows.slice(1).map(line)].join('\n');
    }

    // What nodes say as a paragraph's text: Markdown's marks for what they are, a hard break for a <br>, white space each
    // one space, none at the start or the end of a line.
    inlineOf(nodes) {
        return finished(this.runOf(nodes));
    }

    // What nodes say as they run on in a paragraph's text: nothing taken off at their ends, where the space between them
    // and what is beside them may be (<span>Plain, </span><b>bold</b>).
    runOf(nodes) {
        const text = { value: '' };
        for (const node of [...nodes]) this.append(node, text);
        return text.value;
    }

    append(node, text) {
        if (node.nodeType === Node.TEXT_NODE) {
            text.value += escapeMarkdown(node.textContent.replace(WHITE_SPACE, ' '));
            return;
        }
        if (node.nodeType !== Node.ELEMENT_NODE) return;
        const name = nameOf(node);
        switch (name) {
            case 'br':
                text.value += '\\\n';
                return;
            case 'script': case 'style': case 'head':
                return;
            case 'img':
                text.value += this.pictureOf(node.getAttribute('src'), node.getAttribute('alt') ?? '');
                return;
            case 'image': // (an SVG's)
                text.value += this.pictureOf(node.getAttribute('href') ?? node.getAttribute('xlink:href'), '');
                return;
            case 'a':
                text.value += this.link(node);
                return;
            case 'code': case 'kbd': case 'samp': case 'tt':
                text.value += code(node.textContent);
                return;
            default:
                break;
        }
        const run = this.runOf(node.childNodes);
        const inner = finished(run);
        let mark = null;
        // (== highlight, ++ underline, ^ and ~ only in MaxPad's own flavor; ~~ in GitHub's too: elsewhere, the text)
        const maxMarks = this.markers.flavor === 'maxmark', gitHubs = maxMarks || this.markers.flavor === 'gfm';
        switch (name) {
            case 'strong': case 'b':
                mark = emphasisNextTo(this.markers.strong, text.value, node).repeat(2);
                break;
            case 'em': case 'i': case 'cite': case 'dfn': case 'var':
                mark = emphasisNextTo(this.markers.emphasis, text.value, node);
                break;
            case 'u': case 'ins':
                if (maxMarks) mark = '++';
                break;
            case 'mark':
                if (maxMarks) mark = '==';
                break;
            case 's': case 'strike': case 'del':
                if (gitHubs) mark = '~~';
                break;
            case 'sup':
                if (maxMarks && !inner.includes(' ')) mark = '^';
                break;
            case 'sub':
                if (maxMarks && !inner.includes(' ')) mark = '~';
                break;
            default:
                break;
        }
        if (mark !== null) text.value += wrapped(run, inner, mark);
        else if (isBlock(node)) text.value += ' ' + oneLine(inner) + ' '; // (a block inside a paragraph's text: its words)
        else text.value += run;
    }

    // A link to the web, as it is; any other, its text.
    link(element) {
        const inner = this.inlineOf(element.childNodes);
        const address = element.getAttribute('href')?.trim();
        if (!address || !inner) return inner;
        return /^[a-z][a-z0-9+.-]*:/i.test(address) ? `[${oneLine(inner)}](${destination(address)})` : inner;
    }

    pictureOf(source, alternative) {
        if (source && isWeb(source.trim())) {
            return `![${escapeMarkdown(oneLine(alternative.replace(WHITE_SPACE, ' ')))}](${destination(source)})`;
        }
        return escapeMarkdown(alternative);
    }
}

// The character an emphasis is written with: the one asked for, but a * where an _ would stand next to a letter or a
// digit, inside a word, where Markdown does not take _ for emphasis ("foo_bar_").
function emphasisNextTo(marker, before, element) {
    if (marker !== '_') return marker;
    const next = element.nextSibling;
    const after = next && (next.nodeType === Node.TEXT_NODE || next.nodeType === Node.ELEMENT_NODE) ? next.textContent : '';
    return isLetterOrDigit(before[before.length - 1]) || isLetterOrDigit(after[0]) ? '*' : marker;
}

// Text in a mark, the spaces at its ends left outside it (inside, Markdown would not take it for one). The run, as it is
// in the paragraph; the text, as a paragraph's.
function wrapped(run, text, mark) {
    const spaceBefore = run[0] === ' ', spaceAfter = run[run.length - 1] === ' ';
    if (!text) return spaceBefore || spaceAfter ? ' ' : '';
    return (spaceBefore ? ' ' : '') + mark + text + mark + (spaceAfter ? ' ' : '');
}

function code(text) {
    text = text.replace(WHITE_SPACE, ' ');
    if (!text.trim()) return text;
    const ticks = '`'.repeat(longestRun(text, '`') + 1);
    const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
    return ticks + pad + text + pad + ticks;
}

function fence(text) {
    text = text.replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
    if (!text.trim()) return null;
    const ticks = '`'.repeat(Math.max(3, longestRun(text, '`') + 1));
    return ticks + '\n' + text + '\n' + ticks;
}
