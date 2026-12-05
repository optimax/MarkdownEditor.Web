// Sequences of characters made the symbol they stand for as they are typed (MaxPad's SymbolReplacements, its 1b42d42, its
// user's TO-DO "Symbol Replacements as You Type", after Beauty's): -> →, ... …, (c) ©, :) 🙂 and the others below. What is
// replaced is what was typed before a space, back to the space before it: the whole of it, or, for a sequence of no
// letters or digits, its end after a word ("Wait..." is "Wait…", "word--" is "word—"). So a sequence inside something
// else is left alone: x->y, a table's |--|, an HTML comment's -->.

/** The sequences, and the symbol each is made (MaxPad's). */
export const SYMBOLS = Object.freeze([
    ['->', '→'], ['<-', '←'], ['<->', '↔'], ['=>', '⇒'], ['<=>', '⇔'],
    ['<=', '≤'], ['>=', '≥'], ['!=', '≠'], ['~=', '≈'], ['+/-', '±'],
    ['--', '—'], ['...', '…'],
    ['(c)', '©'], ['(C)', '©'], ['(r)', '®'], ['(R)', '®'], ['(tm)', '™'], ['(TM)', '™'],
    ['<3', '❤️'], [':)', '🙂'], [':-)', '🙂'], [':(', '🙁'], [':-(', '🙁'],
    [';)', '😉'], [';-)', '😉'], [':D', '😄'], [':-D', '😄'], [':P', '😛'],
    [':-P', '😛'], [':o', '😮'], [':O', '😮'],
]);

const WHOLE = new Map(SYMBOLS);
const LONGEST_FIRST = [...SYMBOLS].sort((a, b) => b[0].length - a[0].length);
const isLetterOrDigit = (ch) => /[\p{L}\p{N}]/u.test(ch ?? '');

/**
 * What `typed` -- what was typed before a space, back to the space before it -- is with its sequence made its symbol;
 * null for nothing to replace.
 */
export function symbolOf(typed) {
    if (WHOLE.has(typed)) return WHOLE.get(typed);
    // (a sequence of no letters or digits, after a word: the longest that ends it)
    for (const [sequence, symbol] of LONGEST_FIRST) {
        if ([...sequence].some(isLetterOrDigit) || typed.length <= sequence.length || !typed.endsWith(sequence) ||
            !isLetterOrDigit(typed[typed.length - sequence.length - 1])) continue;
        return typed.slice(0, -sequence.length) + symbol;
    }
    return null;
}
