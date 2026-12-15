// Auto-correct (MaxPad's AutoCorrections, OptimaxTools.Documents/AutoCorrections.cs, its user's of 2026-10-01: "Fixes
// common typing errors... Triggered once the user has typed a word and followed by a space, or Enter, or tab, or
// punctuation"): common typing errors put right as they are typed, "teh" made "the", in the writer's capitals. What a
// word is and what ends one are here; the controller does the rest (`_autoCorrection`).

/** The corrections an editor starts with: very common typing errors, each with what it should be (MaxPad's). */
export const DEFAULT_CORRECTIONS = Object.freeze([
    ['teh', 'the'], ['hte', 'the'], ['adn', 'and'], ['taht', 'that'], ['thier', 'their'], ['wich', 'which'],
    ['becuase', 'because'], ['untill', 'until'], ['recieve', 'receive'], ['beleive', 'believe'],
    ['seperate', 'separate'], ['occured', 'occurred'], ['definately', 'definitely'], ['accomodate', 'accommodate'],
    ['acheive', 'achieve'], ['goverment', 'government'], ['enviroment', 'environment'], ['neccessary', 'necessary'],
    ['occassion', 'occasion'], ['tommorow', 'tomorrow'], ['truely', 'truly'], ['wierd', 'weird'], ['alot', 'a lot'],
    ['dont', "don't"], ['doesnt', "doesn't"], ['didnt', "didn't"], ['isnt', "isn't"], ['wasnt', "wasn't"],
]);

const isApostrophe = (ch) => ch === "'" || ch === '’';

/** A letter, a digit, or an apostrophe: what a word is made of. */
export const isWordCharacter = (ch) => ch !== undefined && (/[\p{L}\p{N}]/u.test(ch) || isApostrophe(ch));

/** Whether a character typed after a word ends it: white space, or punctuation but an apostrophe. */
export const endsAWord = (ch) => ch !== undefined && (/\s/u.test(ch) || (/\p{P}/u.test(ch) && !isApostrophe(ch)));

// A typo is one word: letters (and an apostrophe, or a digit, inside it), nothing else.
const isTypo = (text) => /^\p{L}[\p{L}\p{N}'’]*$/u.test(text);

/**
 * The corrections of `pairs` (`[typo, correction]`), as a map of each typo in lower case to what it becomes; a typo that
 * is no word, or has no correction, is left out.
 */
export function correctionsOf(pairs) {
    const map = new Map();
    for (const [typo, correction] of pairs ?? []) {
        const word = String(typo ?? '').trim(), replacement = String(correction ?? '').trim();
        if (isTypo(word) && replacement) map.set(word.toLowerCase(), replacement);
    }
    return map;
}

/**
 * What `word` becomes, in its capitals: "teh" the correction as it is written, "Teh" with a capital first letter, "TEH"
 * all in capitals; null if it is no typo of `corrections`, or already what it should be.
 */
export function correctionOf(corrections, word) {
    const correction = word ? corrections.get(word.toLowerCase()) : undefined;
    if (!correction) return null;
    const letters = [...word].filter((ch) => /\p{L}/u.test(ch));
    const upper = word.length > 1 && letters.every((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase());
    const first = word[0];
    const corrected = upper ? correction.toUpperCase()
        : first !== first.toLowerCase() ? correction[0].toUpperCase() + correction.slice(1) : correction;
    return corrected === word ? null : corrected;
}
