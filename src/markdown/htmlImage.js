// An HTML img element alone, as a picture with a size of its own is written (MaxPad's HtmlImage, its user's TO-DO "A
// Picture's Own Size", answered (b) on 2026-12-03: <img src="chart.png" alt="Chart" width="320">, which GitHub, VS Code,
// Typora and Obsidian draw at that width).

import { decodeReferences } from './inlines.js';

const ELEMENT = /^\s*<img((?:\s+[^\s"'=<>/`]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*\/?>\s*$/i;
const ATTRIBUTE = /([^\s"'=<>/`]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const PIXELS = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/i;

/**
 * The picture an HTML text is: one img element with a src, and nothing else but white space; null for any other. Its
 * attributes in any case, quoted with either quote or not, their character references made their characters:
 * `{ src, alt, title, width, height }`, the width and the height in pixels ("320", "320px"), null for one not given or
 * given in another unit (a percentage). `srcStart` and `srcEnd` say where the src's value is written in the text, its
 * quotes included.
 */
export function htmlImage(html) {
    const element = ELEMENT.exec(html);
    if (!element) return null;
    const attributes = new Map();
    const offset = element.index + element[0].indexOf('<img') + 4;
    ATTRIBUTE.lastIndex = 0;
    for (let match; (match = ATTRIBUTE.exec(element[1]));) {
        const name = match[1].toLowerCase();
        if (attributes.has(name)) continue;
        const raw = match[3] ?? match[4] ?? match[5];
        const written = match[2] === undefined ? null
            : { start: offset + match.index + match[0].lastIndexOf(match[2]), length: match[2].length };
        attributes.set(name, { value: raw === undefined ? '' : decodeReferences(raw), written });
    }
    const src = attributes.get('src');
    if (!src || !src.value.trim() || !src.written) return null;
    const optional = (name) => attributes.get(name)?.value || null;
    return {
        src: src.value.trim(), alt: optional('alt'), title: optional('title'),
        width: pixels(attributes.get('width')?.value), height: pixels(attributes.get('height')?.value),
        srcStart: src.written.start, srcEnd: src.written.start + src.written.length,
    };
}

// A length in pixels; null for none, or another unit.
function pixels(length) {
    const number = length === undefined ? null : PIXELS.exec(length);
    if (!number) return null;
    const value = parseFloat(number[1]);
    return value >= 1 && Number.isFinite(value) ? value : null;
}
