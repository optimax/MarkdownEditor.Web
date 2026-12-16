// The editing rules, on the source alone: a document is written with ¦ for the caret and «...» for a selection (the
// anchor at «, the caret at »), as MaxPad.Editing.Tests write theirs.
import { test, equal, ok } from './harness.js';
import { MarkdownState } from '../src/markdown/state.js';
import * as commands from '../src/markdown/commands.js';
import { toggleInline, isInline } from '../src/markdown/formatting.js';
import * as textCommands from '../src/markdown/textCommands.js';
import * as tables from '../src/markdown/tables.js';
import { sequenceSpans, lineChanges, within, mergeTexts } from '../src/markdown/diff.js';
import { SourceBookmarks, keptBookmarks, placedBookmarks } from '../src/markdown/bookmarks.js';
import {
    setBlockType, blockTypeAt, setHeadingLevel, stepHeadingLevel, makeParagraph, insertTable, insertLink, insertImage,
    insertRule, insertCodeBlock, resizePicture, makeCallout, calloutKindAt, insertFootnote, resizeColumns,
    reducedLengths, sectionOf, stepSection, moveSection, deleteSection, sectionRange, sectionsMarkdown, moveSectionBefore,
} from '../src/markdown/blocks.js';

function parse(marked) {
    let source = '', anchor = null, caret = null;
    for (const ch of marked) {
        if (ch === '¦') anchor = caret = source.length;
        else if (ch === '«') anchor = source.length;
        else if (ch === '»') caret = source.length;
        else source += ch;
    }
    return { source, selection: { anchor, caret } };
}

function marked(result) {
    if (!result) return null;
    const { source, caret, anchor } = result;
    if (caret === null || caret === undefined) return source;
    if (anchor === caret || anchor === null || anchor === undefined) return source.slice(0, caret) + '¦' + source.slice(caret);
    const [a, b] = anchor < caret ? [anchor, caret] : [caret, anchor];
    return source.slice(0, a) + '«' + source.slice(a, b) + '»' + source.slice(b);
}

// A format toggled on a document written with its caret and selection marked.
function toggle(marked, format) {
    const { source, selection } = parse(marked);
    return toggleInline(new MarkdownState(source), selection, format);
}

function check(fn, before, after, ...args) {
    const { source, selection } = parse(before);
    equal(marked(fn(new MarkdownState(source), selection, ...args)), after, JSON.stringify(before));
}

test('Enter in paragraphs', () => {
    check(commands.enter, 'abc¦', 'abc\n\n¦');
    check(commands.enter, 'abc¦\n\nxyz', 'abc\n\n¦\nxyz');
    check(commands.enter, 'ab¦cd', 'ab\n\n¦cd');
    check(commands.enter, '¦abc', '\n¦abc');
    check(commands.enter, 'a\n\n# ¦T', 'a\n\n\n# ¦T');
    check(commands.enter, '# Ti¦tle', '# Ti\n\n¦tle');
    check(commands.enter, 'a\n\n¦\nb', 'a\n\n\n¦\nb');
    check(commands.enter, 'a«b»c', 'a\n\n¦c');
});

// MaxPad's own cases of Enter, as they are (MarkdownTools' MaxMark.Editing.Tests/EnterTests.cs, its InlineData of a
// document before and after; those of its line endings and of a fence typed are elsewhere here).
const ENTER_CASES = [
    ["abc¦\n", "abc\n\n¦"],
    ["ab¦cd", "ab\n\n¦cd"],
    ["¦abc", "\n¦abc"],
    ["abc¦\n\n\ndef", "abc\n\n¦\n\ndef"],
    ["ab\n¦cd", "ab\n\n¦cd"],
    ["first\n\nsecond¦", "first\n\nsecond\n\n¦"],
    ["# Title¦", "# Title\n\n¦"],
    ["# Ti¦tle", "# Ti\n\n¦tle"],
    ["# Title ##¦", "# Title ##\n\n¦"],
    ["¦**bold** x", "\n¦**bold** x"],
    ["---¦", "---\n\n¦"],
    ["intro\n\n---¦\n\noutro", "intro\n\n---\n\n¦\noutro"],
    ["¦", "\n¦"],
    ["\n¦", "\n\n¦"],
    ["- item¦", "- item\n- ¦"],
    ["* item¦", "* item\n* ¦"],
    ["+ item¦", "+ item\n+ ¦"],
    ["1. one¦", "1. one\n2. ¦"],
    ["9. nine¦", "9. nine\n10. ¦"],
    ["1) one¦", "1) one\n2) ¦"],
    ["- [ ] task¦", "- [ ] task\n- [ ] ¦"],
    ["- [x] done¦", "- [x] done\n- [ ] ¦"],
    ["- a\n  - b¦", "- a\n  - b\n  - ¦"],
    ["- a¦\n- b", "- a\n- ¦\n- b"],
    ["- **bold¦**", "- **bold**\n- ¦"],
    ["1. a\n¦2. b", "1. a\n2. \n¦2. b"],
    ["1. one¦\n2. two", "1. one\n2. ¦\n2. two"],
    ["- a\n\n- b¦", "- a\n\n- b\n- ¦"],
    ["- ¦", "¦"],
    ["1. a\n2. ¦", "1. a\n\n¦"],
    ["- a\n- ¦\n\nafter", "- a\n\n¦\nafter"],
    ["- ¦\nafter", "¦\nafter"],
    ["intro\n\n- a\n- ¦\n\nafter", "intro\n\n- a\n\n¦\nafter"],
    ["intro\n\n- a\n- ¦", "intro\n\n- a\n\n¦"],
    ["- a\n- b\n- ¦", "- a\n- b\n\n¦"],
    ["- a\n  - b\n  - ¦", "- a\n  - b\n\n¦"],
    ["> > qu¦ote", "> > qu\n> >\n> > ¦ote"],
    ["> > a¦\n> > b", "> > a\n> >\n> > ¦b"],
    ["> > deep¦", "> > deep\n> >\n> >¦"],
    ["> ¦text", ">\n> ¦text"],
    ["> > ¦deep", "> >\n> > ¦deep"],
    ["```\ncode¦\n```", "```\ncode\n¦\n```"],
    ["```\nco¦de\n```", "```\nco\n¦de\n```"],
    ["```¦\ncode\n```", "```\n¦\ncode\n```"],
    ["    indented¦", "    indented\n    ¦"],
    ["---\ntitle: x¦\n---\n\nBody", "---\ntitle: x\n¦\n---\n\nBody"],
    ["---\ntitle: x\n---¦\n\nBody", "---\ntitle: x\n---\n\n¦\nBody"],
    ["---\ntitle: x\n---¦", "---\ntitle: x\n---\n\n¦"],
    ["```¦", "```\n¦\n```"],
    ["````¦", "````\n¦\n````"],
    ["text\n\n```¦", "text\n\n```\n¦\n```"],
    ["> ```¦", "> ```\n> ¦\n> ```"],
    ["- ````¦", "- ````\n  ¦\n  ````"],
    ["> > ```¦", "> > ```\n> > ¦\n> > ```"],
    ["1. ```¦", "1. ```\n   ¦\n   ```"],
    ["- a\n  ```¦", "- a\n  ```\n  ¦\n  ```"],
    ["text\n\n```¦\n\nmore", "text\n\n```\n¦\n```\n\nmore"],
    ["```¦\ncode", "```\n¦\n```\ncode"],
    ["- ```¦\n  code", "- ```\n  ¦\n  ```\n  code"],
    ["> ```¦\n>\n> more", "> ```\n> ¦\n> ```\n>\n> more"],
    ["```¦cs", "```\n¦cs"],
    ["| a | b |\n|---|---|\n| c | d |\n| e¦ | f |", "| a | b |\n|---|---|\n| c | d |\n| e | f |\n| ¦ |  |"],
    ["| a | x |\n|---|---|\n| b¦ | y |\n\nafter", "| a | x |\n|---|---|\n| b | y |\n| ¦ |  |\n\nafter"],
    ["| a | b |\n|---|---|\n| c | d¦ |", "| a | b |\n|---|---|\n| c | d |\n\n¦"],
    ["| a | b |\n|---|---|\n| c | d |\n| ¦ |  |", "| a | b |\n|---|---|\n| c | d |\n\n¦"],
    ["| a | b |\n|---|---|\n| c | d |\n||¦|", "| a | b |\n|---|---|\n| c | d |\n\n¦"],
];

test('Enter: MaxPad\'s cases (its EnterTests), as they are', () => {
    for (const [before, after] of ENTER_CASES) check(commands.enter, before, after);
});

test('Enter at the end of a callout\'s title: an empty paragraph, and what is typed in it set apart from the text', () => {
    // (MaxPad's CalloutEditingTests, its 3ac9bc3: its Enter writes the blank line after the paragraph at once)
    check(commands.enter, '> [!tip] Save often¦\n> text', '> [!tip] Save often\n>\n>¦\n> text');
    const { source, selection } = parse('> [!tip] Save often\n>\n>¦\n> text');
    equal(commands.insertText(new MarkdownState(source), selection, 'q').source, '> [!tip] Save often\n>\n>q\n>\n> text');
});

test('Enter in lists', () => {
    check(commands.enter, '- a¦', '- a\n- ¦');
    check(commands.enter, '1. a¦', '1. a\n2. ¦');
    check(commands.enter, '- [x] a¦', '- [x] a\n- [ ] ¦');
    check(commands.enter, '- a\n- ¦', '- a\n\n¦');
    check(commands.enter, '- ¦\n- b', '¦\n- b');
    check(commands.enter, '- a¦b', '- a\n- ¦b');
});

test('Enter in quotes', () => {
    check(commands.enter, '> a¦', '> a\n>\n>¦');
    check(commands.enter, '> a¦b', '> a\n>\n> ¦b');
    // (Enter on that empty paragraph leaves the quote, the `>` lines the first Enter made going with it, as MaxPad's
    // ExitQuote; in the middle of a quote, the quote is split there)
    check(commands.enter, '> a\n>\n>¦', '> a\n\n¦');
    check(commands.enter, '> a\n>\n>¦\n\nafter', '> a\n\n¦\nafter');
    check(commands.enter, '> one\n>\n>¦\n> two', '> one\n>\n\n¦\n> two');
});

test('Shift+Enter on a fence or a line of code breaks the line (MaxPad\'s SoftBreakTests)', () => {
    check(commands.softBreak, '```\nco¦de\n```', '```\nco\n¦de\n```');
    check(commands.softBreak, '```\n  co¦de\n```', '```\n  co\n  ¦de\n```');
    check(commands.softBreak, '- ```¦\n  code', '- ```\n  ¦\n  code');
    check(commands.softBreak, '<div>¦</div>', '<div>\n¦</div>');
    check(commands.softBreak, '```js¦', '```js\n¦'); // (a fence nothing closes is not closed: it was, as by Enter)
});

test('Enter in code and tables', () => {
    check(commands.enter, '```\nab¦\n```', '```\nab\n¦\n```');
    check(commands.enter, '```\n  ab¦\n```', '```\n  ab\n  ¦\n```');
    check(commands.enter, '```js¦', '```js\n¦\n```');
    check(commands.enter, '| a | b |\n|---|---|\n| 1¦ | 2 |', '| a | b |\n|---|---|\n| 1 | 2 |\n| ¦ |  |');
});

test('Enter on an opening fence: the block made at the end of one that nothing closes, or that was just typed; ' +
    'elsewhere the line broken at the caret (MaxPad\'s EnterTests)', () => {
    const cases = [
        ['```¦', '```\n¦\n```'],
        ['```cs¦', '```cs\n¦\n```'],
        ['~~~~¦', '~~~~\n¦\n~~~~'],
        ['text\n\n```¦', 'text\n\n```\n¦\n```'],
        ['> ```¦', '> ```\n> ¦\n> ```'],
        ['- ```¦', '- ```\n  ¦\n  ```'],
        ['1. ```¦', '1. ```\n   ¦\n   ```'],
        ['- a\n  ```¦', '- a\n  ```\n  ¦\n  ```'],
        ['text\n\n```¦\n\nmore', 'text\n\n```\n¦\n```\n\nmore'],
        ['```¦\ncode', '```\n¦\n```\ncode'],
        // (a block's own fence: a line of code; in the middle of the fence, the line broken there, as in any code)
        ['```¦\ncode\n```', '```\n¦\ncode\n```'],
        ['``¦`', '``\n¦`'],
        ['```¦cs', '```\n¦cs'],
    ];
    for (const [before, after] of cases) check(commands.enter, before, after);
    // (a fence just typed above a block of code, which that block's fence closes: its own block all the same)
    check((state, selection) => commands.enter(state, selection, { fenceTyped: true }),
        'intro\n\n```¦\n\nlater\n\n```js\ncode\n```', 'intro\n\n```\n¦\n```\n\nlater\n\n```js\ncode\n```');
    check(commands.enter, 'intro\n\n```¦\n\nlater\n\n```js\ncode\n```', 'intro\n\n```\n¦\n\nlater\n\n```js\ncode\n```');
});

test('Enter in a table: a row under the caret\'s, but in the last cell of the last row, or in a blank last row, out of ' +
    'the table (MaxPad\'s EnterInCell, its EnterTests)', () => {
    const cases = [
        // (a row under the caret's: the header's under the delimiter row)
        ['| a | b |\n|---|---|\n| c¦ | d |', '| a | b |\n|---|---|\n| c | d |\n| ¦ |  |'],
        ['| a¦ | b |\n|---|---|\n| c | d |', '| a | b |\n|---|---|\n| ¦ |  |\n| c | d |'],
        ['| a | b |\n|---|---|\n| c | d |\n| e¦ | f |', '| a | b |\n|---|---|\n| c | d |\n| e | f |\n| ¦ |  |'],
        ['| a | x |\n|---|---|\n| b¦ | y |\n\nafter', '| a | x |\n|---|---|\n| b | y |\n| ¦ |  |\n\nafter'],
        ['| a¦ | x |\n|---|---|', '| a | x |\n|---|---|\n| ¦ |  |'],
        ['| a | b |\n|---|---|\n| c | d¦ |\n| e | f |', '| a | b |\n|---|---|\n| c | d |\n| ¦ |  |\n| e | f |'],
        // (the last cell of the last row: out of the table, the row kept)
        ['| a | b |\n|---|---|\n| c | d¦ |', '| a | b |\n|---|---|\n| c | d |\n\n¦'],
        ['| a | b |\n|---|---|\n| c | ¦d |', '| a | b |\n|---|---|\n| c | d |\n\n¦'],
        ['| a |\n|---|\n| b¦ |', '| a |\n|---|\n| b |\n\n¦'],
        ['| a | b¦ |\n|---|---|', '| a | b |\n|---|---|\n\n¦'],
        ['> | a | b |\n> |---|---|\n> | c | d¦ |', '> | a | b |\n> |---|---|\n> | c | d |\n>\n> ¦'],
        ['| a | b |\n|---|---|\n| c | d¦ |\n\nafter', '| a | b |\n|---|---|\n| c | d |\n\n¦\nafter'],
        // (a blank last row: it goes, and the table is left)
        ['| a | b |\n|---|---|\n| c | d |\n| ¦ |  |', '| a | b |\n|---|---|\n| c | d |\n\n¦'],
        ['| a | b |\n|---|---|\n| c | d |\n||¦|', '| a | b |\n|---|---|\n| c | d |\n\n¦'],
    ];
    for (const [before, after] of cases) check(commands.enter, before, after);
});

test('Shift+Enter', () => {
    check(commands.softBreak, 'ab¦cd', 'ab\\\n¦cd');
    check(commands.softBreak, '- ab¦cd', '- ab\\\n  ¦cd');
    check(commands.softBreak, '# a¦b', null);
    // (at the end of a paragraph the break waits: MaxPad's PendingBreak, its 5dbea0a)
    const waits = (text) => {
        const { source, selection } = parse(text);
        return commands.waitingBreak(new MarkdownState(source), selection);
    };
    equal([waits('Some text¦'), waits('Some **text¦**'), waits('Some *te¦xt*'), waits('ab¦cd'), waits('# Head¦')],
        [{ at: 9, continuation: '' }, { at: 13, continuation: '' }, null, null, null],
        'at the end, before the syntax that closes it, at its end; inside the text, a heading: none');
    equal([waits('> - item¦'), waits('- a\n  b¦'), waits('a¦ \n'), waits('«ab»')],
        [{ at: 8, continuation: '>   ' }, { at: 7, continuation: '  ' }, { at: 2, continuation: '' }, null],
        'a quote\'s marker and an item\'s indentation; white space after it; a selection: none');
});

test('Backspace', () => {
    check(commands.backspace, 'ab¦', 'a¦');
    check(commands.backspace, 'a\n\n¦b', 'a¦b');
    check(commands.backspace, '- a\n- ¦b', '- a\n\n¦b');
    check(commands.backspace, '- ¦a', '¦a');
    check(commands.backspace, 'a\n\n¦\n\nb', 'a¦\n\n\nb');
    check(commands.backspace, 'a\n\n#¦\n\nb', 'a\n\n¦\nb');
    check(commands.backspace, '> ¦a', '¦a');
    check(commands.backspace, '```\na\n¦b\n```', '```\na¦b\n```');
    check(commands.backspace, 'a\n\nx¦\n\nb', 'a\n\n¦\nb');
    check(commands.backspace, 'a «bc» d', 'a ¦ d');
    check(commands.backspace, 'a **«bold»** d', 'a ¦ d');
});

test('Backspace at the start of a list\'s first item takes its marker and nothing else; after another item, or first ' +
    'in an item, a blank line goes before it (MaxPad\'s TryRemoveListMarker, the user\'s answer (a) of 2026-12-15)', () => {
    check(commands.backspace, 'text\n- ¦item', 'text\n¦item');
    check(commands.backspace, '> text\n> - ¦item', '> text\n> ¦item');
    check(commands.backspace, 'text\n\n- ¦a\n- b', 'text\n\n¦a\n- b');
    check(commands.backspace, '- a\n- ¦b', '- a\n\n¦b');
    check(commands.backspace, '- a\n  - ¦b', '- a\n\n  ¦b');
});

test('lines of code, HTML and front matter joined by Delete and Backspace; elsewhere Backspace only moves the caret ' +
    '(MaxPad\'s CanJoin and BackspaceAtStart, its DeleteTests)', () => {
    const del = [
        ['```\nab¦\ncd\n```', '```\nab¦cd\n```'],
        ['<div>¦\nb</div>', '<div>¦b</div>'],
        ['---\ntitle: a¦\nb: c\n---', '---\ntitle: a¦b: c\n---'],
        ['> ```\n> ab¦\n>   cd\n> ```', '> ```\n> ab¦  cd\n> ```'], // (the code's own indentation is kept)
        ['    a¦\n    b', '    a¦b'],
        ['```¦\nab\n```', null], // (a fence is joined to nothing)
        ['```\nab¦\n```', null],
        ['- a\n- b¦\n\n```\nc\n```', null],
    ];
    for (const [before, after] of del) check(commands.deleteForward, before, after);
    const back = [
        ['<div>\n¦b</div>', '<div>¦b</div>'],
        ['```\na\n¦b\n```', '```\na¦b\n```'],
        ['> ```\n> ab\n> ¦cd\n> ```', '> ```\n> ab¦cd\n> ```'],
        ['---\ntitle: a\n¦b: c\n---', '---\ntitle: a¦b: c\n---'],
        // (the caret only goes to the end of the paragraph before: a fence, the first line of code, a rule)
        ['```\nab\n¦```', '```\nab¦\n```'],
        ['```\n¦a\n```', '```¦\na\n```'],
        ['a\n\n¦---', 'a¦\n\n---'],
        ['a\n\n\n¦```\nx\n```', 'a\n\n¦```\nx\n```'], // (an empty paragraph before it goes)
    ];
    for (const [before, after] of back) check(commands.backspace, before, after);
});

test('Backspace in an empty item on the line of the item it is in takes only its own marker (MaxPad\'s ' +
    'TryRemoveEmptyItem)', () => {
    check(commands.backspace, '- - ¦', '- ¦');
    check(commands.backspace, '1. - ¦', '1. ¦');
    check(commands.backspace, '> - - ¦', '> - ¦');
    check(commands.backspace, '- a\n- - ¦', '- a\n- ¦');
    check(commands.backspace, '- a\n- ¦', '- a\n\n¦'); // (an empty item of its own: its marker off, as before)
});

test('paragraphs of different quote depths are not joined, and a rule is not taken: Backspace only moves the caret ' +
    '(MaxPad\'s CanJoin)', () => {
    check(commands.backspace, '> a\n\n¦b', '> a¦\n\nb');
    check(commands.backspace, 'a\n\n---\n\n¦b', 'a\n\n---¦\n\nb');
    check(commands.deleteForward, 'a¦\n> b', null);
    check(commands.deleteForward, '> a¦\n\nb', null);
    check(commands.deleteForward, '> a¦\n>\n> b', '> a¦b'); // (as deep: joined)
    check(commands.backspace, '# T\n\n¦b', '# T¦b');
});

test('Backspace after the spaces in front of a paragraph\'s text takes one, Ctrl+Backspace all (MaxPad\'s ' +
    'IndentationBefore, its DeleteTests)', () => {
    const cases = [
        ['a\n\n ¦b', 'a\n\n¦b'],
        ['a\n\n   ¦b', 'a\n\n  ¦b'],
        ['a\n\n  ¦ b', 'a\n\n ¦ b'],
        ['a\n\n  ¦# h', 'a\n\n ¦# h'],
        ['a\n\n  # ¦h', 'a¦h'], // (after the hashes: at the start of the heading's text)
        ['a\n\n#  ¦h', 'a¦h'],
        ['> a\n>\n>   ¦b', '> a\n>\n>  ¦b'], // (a quote's marker keeps its space)
        ['> a\n>\n>  ¦b', '> a\n>\n> ¦b'],
        ['- a\n\n   ¦b', '- a¦b'], // (in a list item the white space is the item's)
    ];
    for (const [before, after] of cases) check(commands.backspace, before, after);
    check((state, selection) => commands.backspace(state, selection, true), 'a\n\n   ¦b', 'a\n\n¦b');
});

test('Backspace and Delete at a line ending inside a paragraph take it whole, with what the next line starts with', () => {
    // (Backspace at the start of a line after the first: one press joins the lines, in a quote and an item too, where
    // what the line starts with is hidden)
    check(commands.backspace, 'a\n¦b', 'a¦b');
    check(commands.backspace, '> a\n> ¦b', '> a¦b');
    check(commands.backspace, '> a\n>¦ b', '> a¦b'); // (the caret in what the line starts with)
    check(commands.backspace, '> a\n¦b', '> a¦b');
    check(commands.backspace, '- a\n  ¦b', '- a¦b');
    check(commands.backspace, '- a\n\n  b\n  ¦c', '- a\n\n  b¦c');
    check(commands.backspace, 'A\n¦B\n===', 'A¦B\n===');
    const word = (command) => (state, selection) => command(state, selection, true);
    check(word(commands.backspace), '> a\n> ¦b', '> a¦b');
    // (a hard break goes with its backslash or its spaces, as MaxPad's)
    check(commands.backspace, 'a\\\n¦b', 'a¦b');
    check(commands.backspace, 'a  \n¦b', 'a¦b');
    // (Delete at the end of the line above: the same)
    check(commands.deleteForward, 'a¦\nb', 'a¦b');
    check(commands.deleteForward, '> a¦\n> b', '> a¦b');
    check(commands.deleteForward, '- a¦\n  b', '- a¦b');
    check(commands.deleteForward, 'a¦\\\nb', 'a¦b');
    check(commands.deleteForward, 'a¦  \nb', 'a¦b');
    check(commands.deleteForward, 'a ¦\nb', 'a ¦b'); // (a space before the caret stays)
    check(word(commands.deleteForward), '> a¦\n> b', '> a¦b');
    // (in a line, as before)
    check(commands.backspace, '> a\n> b¦c', '> a\n> ¦c');
    check(commands.deleteForward, 'a¦b\nc', 'a¦\nc');
});

test('Backspace at the start of a quote\'s paragraph: its marker off, and still a paragraph of its own', () => {
    check(commands.backspace, '> ¦b', '¦b');
    check(commands.backspace, 'a\n\n> ¦b', 'a\n\n¦b');
    check(commands.backspace, '> > ¦b', '> ¦b');
    // (right under a line of text it would be more of that paragraph: a blank line goes before it)
    check(commands.backspace, 'a\n> ¦b', 'a\n\n¦b');
    check(commands.backspace, 'a\n>¦b', 'a\n\n¦b');
    check(commands.backspace, 'a\n> ¦b\n> c', 'a\n\n¦b\nc');
    check(commands.backspace, '- a\n> ¦b', '- a\n\n¦b');
    check(commands.backspace, '> a\n> > ¦b', '> a\n>\n> ¦b'); // (in the quote that is left: the blank line is that quote's)
    check(commands.backspace, '- x\n\n  a\n  > ¦b', '- x\n\n  a\n\n  ¦b');
    // (where it is its own paragraph without one, none is put in)
    check(commands.backspace, '# h\n> ¦b', '# h\n¦b');
    check(commands.backspace, 'a\n> > ¦b', 'a\n> ¦b');
    check(commands.backspace, '> a\n>\n> ¦b', '> a\n>\n¦b');
    check(commands.backspace, '```\nx\n```\n> ¦b', '```\nx\n```\n¦b');
});

test('Delete', () => {
    check(commands.deleteForward, 'a¦b', 'a¦');
    check(commands.deleteForward, 'a¦\n\nb', 'a¦b');
    check(commands.deleteForward, 'a¦\n\n\n\nb', 'a¦\n\n\nb');
    check(commands.deleteForward, '> a¦\n> b', '> a¦b');
});

test('a caret with nothing but syntax before or after it is at the start or the end of the text (MaxPad\'s ' +
    'OnlySyntaxBefore and OnlySyntaxAfter)', () => {
    // (a click at the end of "Some bold" puts the caret before the closing delimiter: Enter made "Some **bold", "**")
    check(commands.enter, 'Some **bold¦**\n\nNext line', 'Some **bold**\n\n¦\nNext line');
    check(commands.enter, 'Some **bold¦**', 'Some **bold**\n\n¦');
    check(commands.enter, '# **Title¦**', '# **Title**\n\n¦');
    check(commands.enter, 'Some *bold¦*  ', 'Some *bold*  \n\n¦');
    check(commands.enter, '**¦bold** text', '\n**¦bold** text');
    check(commands.enter, '- **bold¦**\n- two', '- **bold**\n- ¦\n- two');
    // (Delete joins the next paragraph, Backspace joins the paragraph before; they took a "*")
    check(commands.deleteForward, 'one **two¦**\n\nthree', 'one **two¦**three');
    check(commands.backspace, 'one\n\n**¦two**', 'one¦**two**');
    check(commands.backspace, '- a\n- **¦b**', '- a\n\n¦**b**');
    check(commands.backspace, '**¦two**', null);
    // (text before the caret on the line above, or after it on the line below, is text: as MaxPad's)
    check(commands.deleteForward, 'one **two¦**\nthree', 'one **two¦*\nthree');
    check(commands.backspace, 'one\n**¦two**', 'one\n*¦two**');
});

test('Enter in front of an item\'s text: a new empty item before it, the caret and a task\'s check staying with the ' +
    'text (MaxPad\'s EnterInListItem)', () => {
    // (Home puts the caret before the marker: Enter made "- - item", an item in an item)
    check(commands.enter, '¦- item\n- two', '- \n¦- item\n- two');
    check(commands.enter, '- ¦item', '- \n- ¦item');
    check(commands.enter, '1. a\n¦2. b', '1. a\n2. \n¦2. b');
    check(commands.enter, '> - ¦item', '> - \n> - ¦item');
    check(commands.enter, '- a\n  - ¦b', '- a\n  - \n  - ¦b');
    // (the check went to the empty item)
    check(commands.enter, '- [x] ¦done', '- [ ] \n- [x] ¦done');
});

test('Delete on an empty paragraph takes its line out, and what follows comes up as it is (MaxPad\'s)', () => {
    check(commands.deleteForward, 'a\n\n¦\n# b', 'a\n\n# ¦b'); // (the heading keeps its hashes)
    check(commands.deleteForward, 'a\n\n¦\n- b', 'a\n\n- ¦b'); // (the item its marker)
    check(commands.deleteForward, 'a\n\n¦\nb', 'a\n\n¦b');
    check(commands.deleteForward, 'a\n\n¦\n\nb', 'a\n\n¦\nb');
    check(commands.deleteForward, '¦\n# b', '# ¦b');
    check(commands.deleteForward, '> a\n>\n>¦\n> b', '> a\n>\n> ¦b');
    check(commands.deleteForward, '- a\n\n¦\n- b', '- a\n\n- ¦b');
    check(commands.deleteForward, 'a\n\n¦\n```\nx\n```', 'a\n\n¦```\nx\n```'); // (before code, a table, a rule too)
    check(commands.deleteForward, 'a\n\n¦\n| a |\n| - |', 'a\n\n| ¦a |\n| - |');
    check(commands.deleteForward, 'a\n\n¦\n---', 'a\n\n¦---');
    // (the empty last line of the text goes, and the caret goes up to the end of the paragraph before it)
    check(commands.deleteForward, 'a\n\n¦', 'a¦\n');
    check(commands.deleteForward, '¦', null);
    // (at the end of a paragraph of text the next still joins it, its marker going)
    check(commands.deleteForward, 'a¦\n\n# b', 'a¦b');
});

test('Enter and Shift+Enter at a line ending inside a paragraph: the break takes the line ending\'s place', () => {
    // (two paragraphs, as Enter in the middle of a line gives: no empty paragraph between them)
    check(commands.enter, 'first line¦\nsecond line', 'first line\n\n¦second line');
    check(commands.enter, 'first line\n¦second line', 'first line\n\n¦second line');
    check(commands.enter, 'first line ¦ \n  second line', 'first line\n\n¦second line');
    check(commands.enter, 'a\nb¦\nc', 'a\nb\n\n¦c');
    check(commands.enter, '> a¦\n> b', '> a\n>\n> ¦b');
    check(commands.enter, '> a\n> ¦b', '> a\n>\n> ¦b');
    check(commands.enter, '> a¦\nb', '> a\n>\n> ¦b'); // (a line with no marker of the quote's)
    check(commands.enter, '- a¦\n  b', '- a\n- ¦b');
    check(commands.enter, '- a\n  ¦b', '- a\n- ¦b');
    check(commands.enter, '- a\n\n  b¦\n  c', '- a\n\n  b\n\n  ¦c');
    check(commands.enter, 'A¦\nB\n===', 'A\n===\n\n¦B');
    // (a hard break there goes with its backslash or its spaces: the paragraphs' break is in its place)
    check(commands.enter, 'a¦\\\nb', 'a\n\n¦b');
    check(commands.enter, 'a\\\n¦b', 'a\n\n¦b');
    check(commands.enter, 'a¦  \nb', 'a\n\n¦b');
    // (Shift+Enter: the line ending made a hard break; one that is a hard break already gets another beside it)
    check(commands.softBreak, 'first line¦\nsecond line', 'first line\\\n¦second line');
    check(commands.softBreak, 'first line\n¦second line', 'first line\\\n¦second line');
    check(commands.softBreak, '> a¦\n> b', '> a\\\n> ¦b');
    check(commands.softBreak, 'a\\\n¦b', 'a\\\n\\\n¦b');
});

test('a setext heading\'s underline and an ATX heading\'s closing #s stay with the heading', () => {
    // (Delete at the end of the heading's text, or in what follows it, joins the next paragraph into the text)
    check(commands.deleteForward, 'Title¦\n===\n\nbody', 'Title¦body\n===');
    check(commands.deleteForward, '# Title¦ #\n\nbody', '# Title¦body #');
    check(commands.deleteForward, '# Title #¦\n\nbody', '# Title¦body #');
    check(commands.deleteForward, 'Title¦\n===\n\nb\nc', 'Title¦b\nc\n===');
    check(commands.deleteForward, '# Title¦ #\n\nb\nc', '# Title¦b #\nc'); // (an ATX heading is one line)
    check(commands.deleteForward, 'Title¦\n===\n\n\nbody', 'Title¦\n===\n\nbody'); // (an empty paragraph goes)
    check(commands.deleteForward, 'A¦\n===\n\nB\n---', 'A¦B\n==='); // (the next heading's own underline goes)
    check(commands.deleteForward, 'Titl¦e\n===', 'Titl¦\n===');
    const word = (state, selection) => commands.deleteForward(state, selection, true);
    check(word, 'Tit¦le\n===\n\nbody', 'Tit¦\n===\n\nbody');
    // (Backspace at the start of the paragraph after it: the same join)
    check(commands.backspace, 'Title\n===\n\n¦body', 'Title¦body\n===');
    check(commands.backspace, '# Title #\n\n¦b', '# Title¦b #');
    // (a heading joined to the paragraph before it, or made a paragraph, loses what it writes after its text too)
    check(commands.backspace, 'a\n\n¦Title\n===', 'a¦Title');
    check(commands.backspace, 'a\n\n# ¦Title #', 'a¦Title');
    check(commands.backspace, '# ¦Title #\n\nb', '¦Title\n\nb');
    // (Enter at the end of the text, or after it: a paragraph after the heading; in the text: the rest is that paragraph)
    check(commands.enter, 'Title¦\n===\n\nbody', 'Title\n===\n\n¦\nbody');
    check(commands.enter, 'Title\n===¦\n\nbody', 'Title\n===\n\n¦\nbody');
    check(commands.enter, '# Title¦ #\n\nbody', '# Title #\n\n¦\nbody');
    check(commands.enter, 'Ti¦tle\n===', 'Ti\n===\n\n¦tle');
    check(commands.enter, '# Ti¦tle #', '# Ti #\n\n¦tle');
    check(commands.enter, '> Ti¦tle\n> ===', '> Ti\n> ===\n>\n> ¦tle');
    check(commands.enter, 'A\nB¦C\n===', 'A\nB\n===\n\n¦C');
});

test('Tab', () => {
    check(commands.tab, '- a\n- ¦b', '- a\n  - ¦b');
    check((state, selection) => commands.tab(state, selection, true), '- a\n  - ¦b', '- a\n- ¦b');
    check(commands.tab, '# ¦T', '## ¦T');
    check(commands.tab, 'a¦b', 'a\t¦b');
    check(commands.tab, '¦- a', null);
});

test('Tab and Shift+Tab at the start of a setext heading: an ATX heading one level deeper or shallower (MaxPad\'s ' +
    'LevelTests)', () => {
    const shiftTab = (state, selection) => commands.tab(state, selection, true);
    check(commands.tab, '¦Title\n=====', '## ¦Title');
    check(commands.tab, '¦Title\n=====\n\nbody', '## ¦Title\n\nbody');
    check(shiftTab, '¦Title\n-----', '# ¦Title');
    check(shiftTab, '> ¦Title\n> ---', '> # ¦Title');
    check(shiftTab, '¦Title\n=====', null); // (Heading 1 is as far as it goes)
    check(commands.tab, '¦Two\nlines\n===', null); // (one of several lines is left to the paragraph types)
    check(commands.tab, 'Ti¦tle\n===', 'Ti\t¦tle\n===');
});

test('Tab on a numbered item: a nested list numbered 1, or the nested list there gone on', () => {
    const back = (state, selection) => commands.tab(state, selection, true);
    check(commands.tab, '1. a\n2. ¦b', '1. a\n   1. ¦b');
    check(commands.tab, '1) a\n2) ¦b', '1) a\n   1) ¦b');
    check(commands.tab, '9. a\n10. ¦b', '9. a\n   1. ¦b');
    check(commands.tab, '1. a\n2. ¦b\n   c', '1. a\n   1. ¦b\n      c');
    check(commands.tab, '1. a\n   1. x\n2. ¦b', '1. a\n   1. x\n   2. ¦b');
    // (the number after the last of the list it joins, MaxPad's: it kept its own)
    check(commands.tab, '1. a\n   1. x\n   2. y\n2. ¦b', '1. a\n   1. x\n   2. y\n   3. ¦b');
    check(commands.tab, '1. a\n   - x\n2. ¦b', '1. a\n   - x\n   1. ¦b');
    check(commands.tab, '1. a\n2. ¦b\n3. c', '1. a\n   1. ¦b\n3. c');
    check(back, '1. a\n   1. ¦b', '1. a\n2. ¦b');
});

test('Tab on an empty item under the text of the item above: a blank line before it, which what is typed into it ' +
    'takes out (MaxPad\'s IsEmptyUnderText and TypeIntoNestedEmptyItem)', () => {
    const cases = [
        ['- a\n- ¦', '- a\n\n  - ¦', '- a\n  - x¦'],
        ['> - a\n> - ¦', '> - a\n>\n>   - ¦', '> - a\n>   - x¦'],
        ['1. a\n2. ¦', '1. a\n\n   1. ¦', '1. a\n   1. x¦'],
    ];
    for (const [before, tabbed, typed] of cases) {
        const { source, selection } = parse(before);
        const tab = commands.tab(new MarkdownState(source), selection);
        equal(marked(tab), tabbed, before);
        const at = { anchor: tab.caret, caret: tab.caret };
        equal(marked(commands.typeIntoNestedEmptyItem(new MarkdownState(tab.source), at, 'x', tab.nested)), typed, before);
        equal(marked(commands.tab(new MarkdownState(tab.source), at, true, tab.nested)), before, 'Shift+Tab right after');
    }
    // (a blank line there already, an item with text, an item above that ends with a list: nothing put in)
    check(commands.tab, '- a\n\n- ¦', '- a\n\n  - ¦');
    check(commands.tab, '- a\n- ¦b', '- a\n  - ¦b');
    check(commands.tab, '- a\n  - b\n- ¦', '- a\n  - b\n  - ¦');
});

test('typing on an empty paragraph keeps the blank line after it', () => {
    check((state, selection) => commands.insertText(state, selection, 'x'), 'a\n\n¦\nb', 'a\n\nx¦\n\nb');
    const typePipe = (state, selection) => commands.insertText(state, selection, 'x|y');
    check(typePipe, '| a |\n|---|\n| ¦ |', '| a |\n|---|\n| x\\|y¦ |');
});

test('pipes typed or pasted into a table cell are text, and the cell\'s own pipes stay the cell\'s', () => {
    const typed = (text) => (state, selection) => commands.insertText(state, selection, text);
    check(typed('a||b'), '| x¦ | y |\n| --- | --- |', '| xa\\|\\|b¦ | y |\n| --- | --- |');
    check(typed('a\\|b'), '| ¦ |\n| --- |', '| a\\|b¦ |\n| --- |'); // (escaped already)
    check(typed('a\\\\|b'), '| ¦ |\n| --- |', '| a\\\\\\|b¦ |\n| --- |'); // (a backslash, then a pipe)
    check(typed('|'), '| x\\¦ |\n| --- |', '| x\\|¦ |\n| --- |'); // (the source's backslash escapes it)
    check(typed('\\'), '|x¦|y|\n|-|-|', '|x\\¦ |y|\n|-|-|'); // (a space keeps the cell's pipe after it)
    check(typed('x'), '| a\\¦|b |\n| - |', '| a\\x¦\\|b |\n| - |'); // (between an escaped pipe and its backslash)
    check(typed('y'), '| a\\x¦\\|b |\n| - |', '| a\\xy¦\\|b |\n| - |');
    const { source, selection } = parse('| x¦ | y |\n| --- | --- |');
    const pasted = new MarkdownState(commands.insertText(new MarkdownState(source), selection, 'a||b|').source);
    equal(pasted.doc.leaves[0].rows[0].cells.length, 2, 'the row\'s cells');
});

test('a table cell\'s pipes stay what they were when text is taken out of it', () => {
    const cells = (marked) => new MarkdownState(parse(marked).source).doc.leaves[0].rows?.[0].cells.length ?? 0;
    const checkCells = (fn, before, after, count) => {
        check(fn, before, after);
        if (after) equal(cells(after), count, `${JSON.stringify(after)}: the row's cells`);
    };
    // (the cell shows "x\": the backslash left would escape the cell's own pipe, so a space goes before it)
    checkCells(commands.backspace, '|x\\\\¦|y|\n|-|-|', '|x\\¦ |y|\n|-|-|', 2);
    checkCells(commands.deleteForward, '|x\\¦\\|y|\n|-|-|', '|x\\¦ |y|\n|-|-|', 2);
    checkCells(commands.backspace, '|x«\\»\\|y|\n|-|-|', '|x¦\\ |y|\n|-|-|', 2);
    checkCells(commands.backspace, '|x\\\\\\\\¦|y|\n|-|-|', '|x\\\\\\¦ |y|\n|-|-|', 2);
    // (the backslash of an escaped pipe of the text: a cell has no bare pipe in its text, so nothing is done)
    check(commands.backspace, '| a\\¦|b | c |\n| - | - |', null);
    check(commands.deleteForward, '| a¦\\|b | c |\n| - | - |', null);
    // (what is taken out changes no pipe: as anywhere; an escaped character's backslash stays, as in a paragraph)
    checkCells(commands.backspace, '| ab¦ | c |\n| - | - |', '| a¦ | c |\n| - | - |', 2);
    checkCells(commands.backspace, '| a\\|¦b | c |\n| - | - |', '| a\\¦b | c |\n| - | - |', 2);
});

test('text typed in a cell its row does not have makes the cell, with the pipes the row lacks', () => {
    // (the caret is in a cell the view shows at the row's end; `cell` says which, as the view's caret does)
    const typeIn = (source, column, text) => {
        const state = new MarkdownState(source);
        const cell = state.paragraphs.find((p) => p.cell?.missing && p.cell.column === column);
        return marked(commands.insertText(state, { anchor: cell.start, caret: cell.start }, text, cell));
    };
    equal(typeIn('| a | b |\n| - | - |\n| c', 1, 'x'), '| a | b |\n| - | - |\n| c | x¦ |');
    equal(typeIn('| a | b |\n| - | - |\n| c |', 1, 'x'), '| a | b |\n| - | - |\n| c | x¦ |');
    equal(typeIn('| a | b |\n| - | - |\nc', 1, 'x'), '| a | b |\n| - | - |\nc | x¦ |');
    equal(typeIn('| a | b | e |\n| - | - | - |\n| c', 2, 'x'), '| a | b | e |\n| - | - | - |\n| c |  | x¦ |');
    equal(typeIn('| a | b | e |\n| - | - | - |\n| c | d  ', 2, 'x|y'), '| a | b | e |\n| - | - | - |\n| c | d | x\\|y¦ |');
    equal(typeIn('> | a | b |\n> | - | - |\n> | c\n\nz', 1, 'x'), '> | a | b |\n> | - | - |\n> | c | x¦ |\n\nz');
    equal(typeIn('| a | b |\n| - | - |\n| c\\|', 1, 'x'), '| a | b |\n| - | - |\n| c\\| | x¦ |');
    // (the place alone, the row's end: the end of its last cell's text, where no pipe closes it -- what is typed there
    // stays in that cell -- and the first cell the row lacks, where one does)
    const typed = (state, selection) => commands.insertText(state, selection, 'x');
    check(typed, '| a | b |\n| - | - |\n| c¦', '| a | b |\n| - | - |\n| cx¦');
    check(typed, '| a | b |\n| - | - |\n| c |¦', '| a | b |\n| - | - |\n| c | x¦ |');
    const cellAt = (source) => new MarkdownState(source).paragraphAt(source.length).cell;
    equal([cellAt('| a | b |\n| - | - |\n| c').column, cellAt('| a | b |\n| - | - |\n| c').missing], [0, false]);
    equal([cellAt('| a | b |\n| - | - |\n| c |').column, cellAt('| a | b |\n| - | - |\n| c |').missing], [1, true]);
    check(commands.backspace, '| a | b |\n| - | - |\n| c¦', '| a | b |\n| - | - |\n| ¦');
});

test('a selection across the cells of a table is not typed over, cut or deleted (MaxPad\'s SpansCells)', () => {
    const typed = (state, selection) => commands.insertText(state, selection, 'x');
    const table = '| «a | b» |\n| --- | --- |\n| c | d |';
    for (const command of [commands.deleteSelection, commands.deleteForward, commands.backspace, commands.enter,
        commands.softBreak, typed]) {
        check(command, table, null); // (from a cell into the next)
        check(command, '| a | «b |\n| --- | --- |\n| c» | d |', null); // (over the delimiter row)
        check(command, 'te«xt\n\n| a» | b |\n| --- | --- |', null); // (from before the table into it)
        check(command, '| a | b |\n| --- | --- |\n| c | «d |\n\nte»xt', null); // (out of the table)
    }
    // (inside one cell, as before; a selection with the whole table in it takes it whole)
    check(commands.deleteSelection, '| «a» | b |\n| --- | --- |', '| ¦ | b |\n| --- | --- |');
    check(typed, '| «a» | b |\n| --- | --- |', '| x¦ | b |\n| --- | --- |');
    check(commands.deleteSelection, 'te«xt\n\n| a | b |\n| --- | --- |\n\nmo»re', 'te¦re');
    check(typed, 'te«xt\n\n| a | b |\n| --- | --- |\n\nmo»re', 'tex¦re');
});

test('a rule, a table or a block of code goes after the whole of the caret\'s block, not into it', () => {
    check(insertRule, 'a¦\n\nb', 'a\n\n---\n¦\n\nb');
    check(insertRule, 'a¦\nb\n\nc', 'a\nb\n\n---\n¦\n\nc');
    // (a line of code, of HTML or of front matter and a table's row are paragraphs of the view, not blocks)
    check(insertRule, '```\no¦ne\ntwo\nthree\n```', '```\none\ntwo\nthree\n```\n\n---\n¦');
    check(insertRule, '``¦`\none\n```\n\nafter', '```\none\n```\n\n---\n¦\n\nafter');
    check(insertRule, 'a\n\n    c¦1\n    c2\n\nb', 'a\n\n    c1\n    c2\n\n---\n¦\n\nb');
    check(insertRule, '| a | b |\n| - | - |\n| ¦1 | 2 |\n| 3 | 4 |', '| a | b |\n| - | - |\n| 1 | 2 |\n| 3 | 4 |\n\n---\n¦');
    check(insertRule, '| ¦a | b |\n| - | - |\n| 1 | 2 |\n\nx', '| a | b |\n| - | - |\n| 1 | 2 |\n\n---\n¦\n\nx');
    check(insertRule, '<div>\n¦one\n</div>\n\nx', '<div>\none\n</div>\n\n---\n¦\n\nx');
    check(insertRule, '---\nti¦tle: x\n---\n\nx', '---\ntitle: x\n---\n\n---\n¦\n\nx');
    check(insertRule, '> ```\n> o¦ne\n> two\n> ```', '> ```\n> one\n> two\n> ```\n>\n> ---\n> ¦');
    check(insertRule, '- a\n\n  ```\n  o¦ne\n  two\n  ```\n- b', '- a\n\n  ```\n  one\n  two\n  ```\n\n  ---\n  ¦\n\n- b');
    check(insertCodeBlock, '| ¦a | b |\n| - | - |\n| 1 | 2 |', '| a | b |\n| - | - |\n| 1 | 2 |\n\n```\n¦\n```');
    const table = (state, selection) => insertTable(state, selection, 2, 1);
    check(table, '```\no¦ne\ntwo\n```', '```\none\ntwo\n```\n\n| «Column 1» | Column 2 |\n| --- | --- |\n|  |  |');
});

test('a picture: its description\'s brackets and backslashes escaped, its address written as a link\'s', () => {
    const image = (address, description) => (state, selection) => insertImage(state, selection, address, description);
    check(image('pic.png', 'a cat'), 'x¦', 'x![a cat](pic.png)¦');
    check(image('my pic<1>.png', 'a ] b'), 'x¦', 'x![a \\] b](<my pic%3C1%3E.png>)¦');
    check(image('p.png', 'C:\\'), '¦', '![C:\\\\](p.png)¦');
    const written = insertImage(new MarkdownState('x'), { anchor: 1, caret: 1 }, 'my pic<1>.png', '[a] ] b');
    const inlines = new MarkdownState(written.source).doc.leaves[0].inlines;
    equal(inlines.map((node) => node.type), ['text', 'image']);
    equal(inlines[1].destination, 'my pic%3C1%3E.png');
});

test('copying takes the syntax of what it takes whole', () => {
    const copy = (text) => {
        const { source, selection } = parse(text);
        return commands.copiedText(new MarkdownState(source), selection);
    };
    equal(copy('a **«bold»** c'), '**bold**');
    equal(copy('# «Title»'), 'Title'); // (the heading's text, not its end: only what is selected)
    equal(copy('# «Title\n»'), '# Title\n'); // (its text and its end: the heading's line)
    equal(copy('a **b«ol»d** c'), 'ol');
});

test('a selection from the start of a heading\'s or an item\'s text takes only what it selects', () => {
    // (MaxPad's rule, its user's "Only take as much text as is actually selected", its df06bf5 of 2026-12-03; this
    // editor's user's answer (a), 2026-12-05: the marker goes only with the whole text and its end, the next test)
    check(commands.deleteForward, '# «Title »here', '# ¦here');
    check(commands.backspace, '- «one »two', '- ¦two');
    check(commands.deleteSelection, 'a\n\n## «Ti»tle', 'a\n\n## ¦tle');
    check(commands.enter, '# «Title »here', '\n# ¦here');
    const copy = (text) => {
        const { source, selection } = parse(text);
        return commands.copiedText(new MarkdownState(source), selection);
    };
    equal(copy('# «Title »here'), 'Title ');
    equal(copy('- a\n- «b »c'), 'b ');
    check(commands.deleteSelection, '- a\n- «b »c', '- a\n- ¦c');
    check(commands.deleteSelection, '- a\n- [ ] «b »c', '- a\n- [ ] ¦c');
    check(commands.deleteSelection, '> a\n> - «b »c', '> a\n> - ¦c');
    check(commands.deleteSelection, 'x\n- «a\n- b »c', 'x\n- ¦c'); // (over two items, into the second's text)
    check(commands.deleteSelection, '- «a\n- b»', '- ¦'); // (all of both texts, but not the end)
    check(commands.deleteSelection, '> «q\n> »r', '> ¦r'); // (two lines of one paragraph)
    check(commands.deleteSelection, 'a\n#«# Ti»tle', 'a\n#¦tle'); // (from inside the hashes: as it is)
    check(commands.enter, '- a\n- «b »c', '- a\n- \n- ¦c');
    check(commands.deleteForward, '# T«itle »here', '# T¦here');
    const typed = (state, selection) => commands.insertText(state, selection, 'x');
    check(typed, '# «Title »here', '# x¦here');
});

test('text left by a selection that took its paragraph\'s marker is set apart from a paragraph on the line above', () => {
    // (left right under a line of a paragraph, the text would be more of that paragraph, a lazy continuation line: a
    // line ending goes before it. A selection from the very start of its line takes the marker, as it takes any text)
    const erase = commands.deleteSelection; // (Cut's, too)
    for (const command of [erase, commands.deleteForward, commands.backspace]) {
        check(command, '- a\n«- b »c', '- a\n\n¦c');
        check(command, 'a\n«# T»x', 'a\n\n¦x');
    }
    check(erase, '- a\n«- [ ] b »c', '- a\n\n¦c'); // (a task's box with it)
    check(erase, '- a\n  «- b »c', '- a\n  ¦c'); // (not from the start of the line: as it is)
    check(erase, 'a\n«# Ti»tle', 'a\n\n¦tle');
    check(erase, 'x\n«- a\n- »b', 'x\n\n¦b'); // (and into the next item, past its marker: what is left of that one)
    // (a selection of the marker alone, shown at the caret: the user, 2026-12-02, asked whether the text it leaves
    // should be set apart as Backspace at the start of the item's text sets it, "Yes")
    check(erase, '- a\n«- »b c', '- a\n\n¦b c');
    check(erase, 'a\n«# »T', 'a\n\n¦T');
    check(erase, '- a\n«- [ ] »b', '- a\n\n¦b'); // (a task's marker with its box)
    check(erase, '- a\n  «- »b', '- a\n  ¦b'); // (not from the start of the line: plain editing of the syntax)
    check(erase, '- a\n«-» b', '- a\n¦ b'); // (nor a part of the marker)
    check(erase, '- a\n«- »[ ] b', '- a\n¦[ ] b');
    check(erase, '- a\n«- »', '- a\n¦'); // (no text is left)
    check(erase, '# A\n«- »b', '# A\n¦b'); // (nothing would continue a heading)
    check(erase, '«- »b', '¦b');
    check(erase, 'x\n«- a\n- b »c', 'x\n\n¦c'); // (over two items: what is left of the second)
    // (nothing is put in where nothing would continue: after a heading, a blank line, code, a table, at the start)
    check(erase, '# A\n«# B »c', '# A\n¦c');
    check(erase, '- a\n\n«- b »c', '- a\n\n¦c');
    check(erase, '> a\n>\n«- b »c', '> a\n>\n¦c');
    check(erase, '```\nx\n```\n«- b »c', '```\nx\n```\n¦c');
    check(erase, '| a |\n|---|\n«- b »c', '| a |\n|---|\n¦c');
    check(erase, '| a |\n|---|\n| x |\n«- b »c', '| a |\n|---|\n| x |\n¦c');
    check(erase, '«> q »r', '¦r');
    check(erase, '«- [ ] a »b', '¦b');
    // (nor where no text is left on the line, or the selection is from inside the text)
    check(erase, '- a\n«- b»', '- a\n¦');
    check(erase, 'a\n# T«it»le', 'a\n# T¦le');
    // (Enter and Shift+Enter over the selection delete it as Delete does, then make their break)
    check(commands.enter, '- a\n«- b »c', '- a\n\n\n¦c');
    check(commands.softBreak, '- a\n«- b »c', '- a\n\n\\\n¦c');
    // (text typed over it takes the selection's place only; Copy takes what is selected, the marker with it)
    check((state, selection) => commands.insertText(state, selection, 'x'), '- a\n«- b »c', '- a\nx¦c');
    const { source, selection } = parse('- a\n«- b »c');
    equal(commands.copiedText(new MarkdownState(source), selection), '- b ');
});

test('a selection from the start of a paragraph\'s text to the start of a later one\'s leaves that one its marker', () => {
    // (the lines before the later paragraph go whole and it stays what it was, the caret at the start of its text:
    // the user, 2026-12-02, "Yes, keep it", and of what MaxPad does not do there, "Do what MaxMark and MarkPad are
    // doing". MaxPad's cases: DeleteTests, ASelectionOfAWholeParagraph_GoesWithWhatIsInFrontOfIt. Shift+Down from the
    // start of an item's text ends there)
    const erase = commands.deleteSelection; // (Cut's, too)
    for (const command of [erase, commands.deleteForward, commands.backspace]) {
        check(command, '- «a\n- »b', '- ¦b');
        check(command, '1. «one\n2. »two\n3. three', '2. ¦two\n3. three');
    }
    check(erase, '- a\n- «b\n- »c', '- a\n- ¦c');
    check(erase, '- «a\n- b\n- »c', '- ¦c'); // (over an item between them)
    check(erase, '- «a\n\n- »b', '- ¦b'); // (the blank line between them goes with the first)
    check(erase, '- [ ] «a\n- [ ] »b', '- [ ] ¦b'); // (a task: the caret after its box)
    check(erase, '# «A\n\n# »B', '# ¦B');
    check(erase, '> «q\n>\n> »r', '> ¦r');
    check(erase, '- «a\n  - »b', '  - ¦b'); // (an item of a list in the first: its line as it is written)
    check(erase, '- «a\n- »', '- ¦'); // (an empty item)
    check(erase, '# «a\n\n    »code', '    ¦code'); // (a line of code keeps its indentation)
    check(erase, '- «a\n-» b', '- ¦b'); // (the end inside the later one's marker, shown at the caret)
    check(erase, '- «a\n»- b', '- ¦b'); // (the end at the start of the later one's line: the caret at its text too)
    check(erase, 'x\n- «a\n- »b', 'x\n- ¦b'); // (under a line of a paragraph: nothing is put in, the marker being there)
    // (not from the start of the text, nor the end of it alone: what is left joins the later one's text, as ever)
    check(erase, '- a«b\n- »c', '- a¦c');
    check(erase, '- a«\n- »b', '- a¦b');
    // (to a paragraph with nothing in front of it, and to the end of the later one's text: as ever)
    check(erase, '# «A\n\n»text', '¦text');
    check(erase, '- «a\n\n»text', '¦text');
    check(erase, '- «a\n- b»', '- ¦'); // (into the later one's text: as it is, the first one's marker staying)
    check(erase, '«text\n\n| »a | b |\n| --- | --- |', null); // (into a table's cell: not deleted, as ever)
    // (from the very start of the first one's line, of a paragraph with nothing in front of its text, or of an empty
    // paragraph, the selection is deleted as it is, with the later one's marker: MaxPad's and MarkPad's `Deletion`)
    check(erase, '«- a\n- »b', '¦b');
    check(erase, '«- a\n»- b', '¦- b'); // (to the start of the later one's line: the caret where the selection began)
    check(erase, 'x\n«- a\n»- b', 'x\n¦- b');
    check(erase, '«a\n\n- »b', '¦b');
    check(erase, '«A\n\n»# text', '¦# text');
    check(erase, 'a\n\n«\n- »b', 'a\n\n¦b');
    // (as in MaxPad, what comes up is not looked at: an item numbered 2 right under a paragraph is more of that
    // paragraph, and an item's second paragraph keeps its indentation, which is code when it is four spaces)
    check(erase, 'x\n1. «a\n2. »b', 'x\n2. ¦b');
    check(erase, '- «a\n\n  »b', '  ¦b');
    check(erase, '10. «a\n\n    »b', '    ¦b');
    // (Copy takes the same lines, and nothing of the later paragraph; Enter deletes them first)
    const copy = (text) => {
        const { source, selection } = parse(text);
        return commands.copiedText(new MarkdownState(source), selection);
    };
    equal(copy('- «a\n- »b'), '- a\n');
    equal(copy('1. «one\n2. »two\n3. three'), '1. one\n');
    equal(copy('- a«b\n- »c'), 'b\n- ');
    // (text typed over the selection takes the selection's place only, as ever)
    check((state, selection) => commands.insertText(state, selection, 'x'), '- «a\n- »b', '- x¦b');
});

test('inline formats on a selection', () => {
    const bold = (state, selection) => toggleInline(state, selection, 'strong');
    check(bold, 'a «b» c', 'a **«b»** c');
    check(bold, '«a b»', '**«a b»**');
    check(bold, '**a «b» c**', '**a** «b» **c**');
    check(bold, '*a «b* c»', '*a **«b*** **c»**');
    check(bold, '«a **b** c»', '**«a b c»**');
    check((state, selection) => toggleInline(state, selection, 'code'), 'a «b`c» d', 'a ``«b`c»`` d');
    check((state, selection) => toggleInline(state, selection, 'em'), '«a» b', '*«a»* b');
});

test('inline formats at a caret', () => {
    const bold = (state, selection) => toggleInline(state, selection, 'strong');
    check(bold, 'ab¦c', '**ab¦c**');
    check(bold, 'abc¦', '**abc¦**');
    check(bold, '**a¦b**', 'a¦b');
    check(bold, 'a ¦', 'a **¦**');
    // (Ctrl+U writes ++underline++, and Ctrl+Shift+H ==highlight==: MaxPad's since 2026-12-03, ==underline== before)
    const underline = (state, selection) => toggleInline(state, selection, 'underline');
    const highlight = (state, selection) => toggleInline(state, selection, 'highlight');
    check(underline, 'a «b» c', 'a ++«b»++ c');
    check(highlight, 'a «b» c', 'a ==«b»== c');
    check(underline, 'a ++«b»++ c', 'a «b» c');
    check(highlight, 'a ==b¦== c', 'a b¦ c');
    check(highlight, 'a ++«b»++ c', 'a ++==«b»==++ c');
    const { source, selection } = parse('x **a¦b** y');
    equal(isInline(new MarkdownState(source), selection, 'strong'), true);
    equal(isInline(new MarkdownState(source), selection, 'em'), false);
});

// MaxPad's own cases, as they are (MarkdownTools' MaxMark.Editing.Tests/InlineFormattingTests.cs, its InlineData): the
// formats on a selection, with other constructs in it, a code span's backticks, taken off, at a caret, nothing to do,
// what is on, and toggled twice.
const INLINE_TOGGLES = [
    ["a «foo» b", "strong", "a **«foo»** b"],
    ["a «foo» b", "em", "a *«foo»* b"],
    ["a «foo» b", "underline", "a ++«foo»++ b"],
    ["a «foo» b", "highlight", "a ==«foo»== b"],
    ["a «foo» b", "strike", "a ~~«foo»~~ b"],
    ["a «foo» b", "code", "a `«foo»` b"],
    ["H«2»O", "sub", "H~«2»~O"],
    ["x«2» b", "sup", "x^«2»^ b"],
    ["a« foo »b", "strong", "a **«foo»** b"],
    ["«one two»", "strong", "**«one two»**"],
    ["# «Title»", "strong", "# **«Title»**"],
    ["- «item»", "em", "- *«item»*"],
    ["> «a\n> b»", "strong", "> **«a\n> b»**"],
    ["«a\r\nb»", "strong", "**«a\r\nb»**"],
    ["| «a» | b |\n|---|---|\n| c | d |", "strong", "| **«a»** | b |\n|---|---|\n| c | d |"],
    ["| «a | b» |\n|---|---|\n| c | d |", "strong", "| **«a** | **b»** |\n|---|---|\n| c | d |"],
    ["| a | b |\n|---|---|\n| «c | d |\n| e» | f |", "em", "| a | b |\n|---|---|\n| *«c* | *d* |\n| *e»* | f |"],
    ["«one\n\ntwo»", "strong", "**«one**\n\n**two»**"],
    ["«a\n\n```\ncode\n```\n\nb»", "strong", "**«a**\n\n```\ncode\n```\n\n**b»**"],
    ["a \\«*b» c", "strong", "a **«\\*b»** c"],
    ["a \\\\«*b» c", "strong", "a \\\\**«*b»** c"],
    ["«![alt](p.png)»", "strong", "**«![alt](p.png)»**"],
    ["a ![al«t](p.p»ng) b", "strong", "a **![al«t](p.p»ng)** b"],
    ["a «<http://auto>» b", "strong", "a **«<http://auto>»** b"],
    ["a htt«p://au»to.com b", "strong", "a **htt«p://au»to.com** b"],
    ["a [li«nk](http://x)» b", "strong", "a [li**«nk»**](http://x) b"],
    ["«a **b** c»", "em", "*«a **b** c»*"],
    ["«a *b* c»", "strong", "**«a *b* c»**"],
    ["[«foo» bar](http://x)", "strong", "[**«foo»** bar](http://x)"],
    ["*«foo» bar*", "strong", "***«foo»** bar*"],
    ["«a **b** c»", "strong", "**«a b c»**"],
    ["«a `b` c»", "code", "`«a b c»`"],
    ["**foo «bar** baz»", "strong", "**foo «bar** **baz»**"],
    ["a «b [c» d](http://x)", "strong", "a **«b** [**c»** d](http://x)"],
    ["*a «b* c»", "strong", "*a **«b*** **c»**"],
    ["«a`b»", "code", "``«a`b»``"],
    ["«a``b»", "code", "`«a``b»`"],
    ["«`a»", "code", "`` «`a» ``"],
    ["«a``b`c»", "code", "```«a``b`c»```"],
    ["a **«foo»** b", "strong", "a «foo» b"],
    ["a «**foo**» b", "strong", "a «foo» b"],
    ["a *«foo»* b", "em", "a «foo» b"],
    ["a ++«foo»++ b", "underline", "a «foo» b"],
    ["a ==«foo»== b", "highlight", "a «foo» b"],
    ["a ~~«foo»~~ b", "strike", "a «foo» b"],
    ["H~«2»~O", "sub", "H«2»O"],
    ["x^«2»^ b", "sup", "x«2» b"],
    ["a `«foo»` b", "code", "a «foo» b"],
    ["a __«foo»__ b", "strong", "a «foo» b"],
    ["a **foo «bar»** b", "strong", "a **foo** «bar» b"],
    ["a **«foo» bar** b", "strong", "a «foo» **bar** b"],
    ["a **foo «bar» baz** b", "strong", "a **foo** «bar» **baz** b"],
    ["_a «b» c_", "em", "_a_ «b» _c_"],
    ["a **foo« bar »baz** b", "strong", "a **foo** «bar» **baz** b"],
    ["***«x»***", "strong", "*«x»*"],
    ["***«x»***", "em", "**«x»**"],
    ["**_«x»_**", "strong", "_«x»_"],
    ["**a *«b» c* d**", "strong", "**a** *«b» c* **d**"],
    ["**a __«b»__ c**", "strong", "**a** «b» **c**"],
    ["«**a __b__ c**»", "strong", "«a b c»"],
    ["a `foo «bar»` b", "code", "a foo «bar» b"],
    ["«**a** **b**»", "strong", "«a b»"],
    ["**«a**\n\n**b»**", "strong", "«a\n\nb»"],
    ["a **fo¦o** b", "strong", "a fo¦o b"],
    ["a **foo**¦ b", "strong", "a foo¦ b"],
    ["a **foo*¦* b", "strong", "a foo¦ b"],
    ["a *¦*foo** b", "strong", "a ¦foo b"],
    ["a **¦foo** b", "strong", "a ¦foo b"],
    ["a *fo¦o* b", "em", "a fo¦o b"],
    ["a `co¦de` b", "code", "a co¦de b"],
    ["a **b *i¦* c** d", "em", "a **b i¦ c** d"],
    ["a **b *i¦* c** d", "strong", "a b *i¦* c d"],
    ["a fo¦o b", "strong", "a **fo¦o** b"],
    ["a foo¦ b", "strong", "a **foo¦** b"],
    ["a ¦foo b", "strong", "a **¦foo** b"],
    ["a fo¦o b", "code", "a `fo¦o` b"],
    ["a snake_ca¦se b", "strong", "a **snake_ca¦se** b"],
    ["don'¦t stop", "strong", "**don'¦t** stop"],
    ["'fo¦o'", "strong", "'**fo¦o**'"],
    ["a *fo¦o* b", "strong", "a ***fo¦o*** b"],
    ["# Ti¦tle", "em", "# *Ti¦tle*"],
    ["a ¦ b", "strong", "a **¦** b"],
    ["a _¦ b", "strong", "a _**¦** b"],
    ["foo ¦", "em", "foo *¦*"],
    ["foo  ¦", "em", "foo  *¦*"],
    ["**foo** ¦", "em", "**foo** *¦*"],
    ["**a**  ¦ **b**", "strong", "**a**  **¦** **b**"],
    ["> foo ¦", "strong", "> foo **¦**"],
    ["- item ¦", "code", "- item `¦`"],
    ["a ¦ b", "code", "a `¦` b"],
    ["a ¦ b", "strike", "a ~~¦~~ b"],
    ["a,¦ b", "underline", "a,++¦++ b"],
    ["a,¦ b", "highlight", "a,==¦== b"],
];
const INLINE_NOTHING = [
    "a« »b", "«```\ncode\n```»", "«---»", "«<div>x</div>»", "«»", "¦", "# ¦", "- ¦", "> ¦", "a\n\n¦\n\nb",
    "a `co¦de` b", "[t](ht¦tp://x)", "&am¦p; x", "a \\¦* b", "```\nco¦de\n```",
];
const INLINE_ON = [
    ["a **«foo»** b", "strong", true],
    ["a **«foo»** b", "em", false],
    ["a **fo¦o** b", "strong", true],
    ["a **foo**¦ b", "strong", true],
    ["a fo¦o b", "strong", false],
    ["**«a** b»", "strong", false],
    ["«**a** **b**»", "strong", true],
    ["«a»", "strong", false],
    ["«a **b»**", "strong", false],
    ["`«a»`", "code", true],
    ["`«a»`", "strong", false],
    ["***«x»***", "strong", true],
    ["***«x»***", "em", true],
    ["__«x»__", "strong", true],
    ["_«x»_", "em", true],
    ["++«x»++", "underline", true],
    ["==«x»==", "highlight", true],
    ["==«x»==", "underline", false],
    ["~~«x»~~", "strike", true],
    ["~«x»~", "strike", false],
    ["~«x»~", "sub", true],
    ["~~«x»~~", "sub", false],
    ["^«x»^", "sup", true],
    ["«  »", "strong", false],
];
const INLINE_TWICE = [
    "a «foo» b", "a «foo bar» b", "# «Title»", "> «quoted»", "- «item one»", "[«link» text](http://x)", "a «b» *c* d",
    "«one»\n\ntwo",
];

test('inline formats: MaxPad\'s cases (its InlineFormattingTests), as they are', () => {
    for (const [before, format, after] of INLINE_TOGGLES) {
        check((state, selection) => toggleInline(state, selection, format), before, after);
    }
    for (const before of INLINE_NOTHING) check((state, selection) => toggleInline(state, selection, 'strong'), before, null);
    equal(marked(toggle('**foo**¦', 'em')), null, 'no pair right after a construct, whose delimiters it would run into');
    equal(marked(toggle('`code`¦', 'strong')), null);
    equal(marked(toggle('¦(foo)', 'strike')), null, 'no strikethrough pair at a line\'s start, where tildes open a fence');
    equal(marked(toggle('> ¦(foo)', 'strike')), null);
    equal(marked(toggle('¦(foo)', 'strong')), '**¦**(foo)');
    for (const [before, format, on] of INLINE_ON) {
        const { source, selection } = parse(before);
        equal(isInline(new MarkdownState(source), selection, format), on, `${JSON.stringify(before)} ${format}`);
    }
    for (const before of INLINE_TWICE) {
        for (const format of ['strong', 'em', 'underline', 'highlight', 'strike', 'code', 'sub', 'sup']) {
            const once = marked(toggle(before, format));
            ok(once !== null && once !== before, `${JSON.stringify(before)} ${format}: changed`);
            equal(marked(toggle(once, format)), before, `${JSON.stringify(before)} ${format}: twice`);
        }
    }
});

test('inline formats: whatever the source and the selection, only delimiters come and go (MaxPad\'s random test)', () => {
    const pieces = [
        'foo', 'bar baz', '**bold**', '*it*', '_it_', '__b__', '==u==', '~~s~~', '`code`', '``a`b``', '[link](http://x)',
        '[**b** t](http://y)', '***bi***', '**a *b* c**', '![pic](p.png)', '<http://auto>', '\\*', '&amp;', 'a,', '(x)', ' ',
        '  ', '\n', '\n\n', '\n> ', '\n- ', '\n# ', '\n```\ncode\n```\n', '| a | b |\n|---|---|\n| c | d |\n', '\r\n', '\\\n',
        '  \n', '~~~~', '****', '\t',
    ];
    const bare = (text) => text.replace(/[*_=+~^`\s]/g, '');
    let seed = 1;
    const random = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    let plans = 0;
    for (let round = 0; round < 300; round++) {
        let source = '';
        for (let k = 1 + random(9); k > 0; k--) source += pieces[random(pieces.length)];
        const state = new MarkdownState(source);
        for (const format of ['strong', 'em', 'underline', 'highlight', 'strike', 'code', 'sub', 'sup']) {
            for (let attempt = 0; attempt < 4; attempt++) {
                const a = random(source.length + 1), b = attempt < 2 ? a : random(source.length + 1);
                const after = toggleInline(state, { anchor: a, caret: b }, format);
                if (!after) continue;
                plans++;
                const what = `${JSON.stringify(source)} ${format} ${a}..${b}`;
                equal(bare(after.source), bare(source), what);
                ok(after.caret >= 0 && after.anchor >= 0 && Math.max(after.caret, after.anchor) <= after.source.length, what);
            }
        }
    }
    ok(plans > 1000, `only ${plans} plans were made`);
});

test('paragraph types', () => {
    check((state, selection) => setBlockType(state, selection, 'h2'), 'ab¦c', '## ab¦c');
    check((state, selection) => setBlockType(state, selection, 'h2'), '## ab¦c', 'ab¦c');
    check((state, selection) => setBlockType(state, selection, 'bullet'), '«a\n\nb»', '- «a\n\n- b»');
    check((state, selection) => setBlockType(state, selection, 'quote'), 'a¦', '> a¦');
    check((state, selection) => setBlockType(state, selection, 'quote'), '> a¦', 'a¦');
    check((state, selection) => setBlockType(state, selection, 'paragraph'), '- a\n- b¦', '- a\n\nb¦');
    check((state, selection) => setBlockType(state, selection, 'code'), 'a¦', '```¦\na\n```');
    check(insertTable, 'a¦', 'a\n\n| «Column 1» | Column 2 | Column 3 |\n| --- | --- | --- |\n|  |  |  |\n|  |  |  |');
});

test('an item with no text yet is an item to the paragraph types', () => {
    // (it was a paragraph to them: its own list's command wrote its marker again, "2. " as "1. ", or did nothing)
    const type = (source, at) => blockTypeAt(new MarkdownState(source), at);
    equal([type('1. a\n2. \n3. c', 8), type('- a\n- ', 6), type('- a\n-', 5)], ['number', 'bullet', 'bullet']);
    equal(type('1. a\n\n   - ', 11), 'bullet', 'an empty item of a list in an item: its own list\'s kind');
    equal(type('> - a\n> - ', 10), 'bullet');
    const set = (to) => (state, selection) => setBlockType(state, selection, to);
    // (its own list's command takes it out of the list, as Enter on it does: an empty paragraph where it was)
    check(set('number'), '1. a\n2. ¦\n3. c', '1. a\n\n¦\n3. c');
    check(set('bullet'), '- a\n- ¦', '- a\n\n¦');
    check(set('paragraph'), '- a\n- ¦', '- a\n\n¦');
    // (another list's command changes its kind, and a heading's makes it an empty heading, out of the list)
    check(set('bullet'), '1. a\n2. ¦\n3. c', '1. a\n- ¦\n3. c');
    check(set('number'), '- a\n- ¦', '- a\n1. ¦');
    check(set('task'), '- a\n- ¦', '- a\n- [ ] ¦');
    check(set('h2'), '- a\n- ¦', '- a\n\n## ¦');
});

test('rows of cells between tabs pasted: a table outside a table, its cells filled inside one (MaxPad\'s)', () => {
    equal(commands.rowsOf('Name\tAge\r\nAnn\t30\n'), [['Name', 'Age'], ['Ann', '30']], 'a spreadsheet\'s rows');
    equal(commands.rowsOf('a\tb'), [['a', 'b']], 'one line of two cells is rows too');
    equal(commands.rowsOf('no tabs\nhere'), null);
    equal(commands.rowsOf('a\tb\nno tab'), null, 'every line has a tab');
    const rows = [['Name', 'Age'], ['Bob', '4|2']];
    const table = '| Name | Age |\n| --- | --- |\n| Bob | 4\\|2 |';
    equal(commands.pipeTable(rows), table, 'the first row its header, a pipe in a cell escaped');
    const outside = (state, selection) => commands.pasteRowsAsTable(state, selection, rows);
    check(outside, 'Text¦', 'Text\n\n' + table + '¦');
    check(outside, '¦', table + '¦');
    check(outside, 'Before\n\n¦\n\nAfter', 'Before\n\n' + table + '¦\n\nAfter');
    check(outside, 'a «x» b', 'a \n\n' + table + '¦\n\n b', 'over a selection');
    check(outside, '> q¦', null, 'in a quote: as text');
    check(outside, '```\nx¦\n```', null, 'in code: as text');
    check(outside, '---\nmarkdown: commonmark\n---\n\nText¦', null, 'in CommonMark, which has no tables: as text');
    const fill = (text) => (state, selection) => commands.fillCells(state, state.paragraphAt(selection.caret),
        commands.rowsOf(text));
    check(fill('x\ty\nz\tw\nu\tv'), '| a | b |\n| --- | --- |\n| ¦1 | 2 |',
        '| a | b |\n| --- | --- |\n| x¦ | y |\n| z | w |\n| u | v |', 'from the caret\'s cell, rows added');
    check(fill('x\ty\tz'), '| a | b | c |\n| --- | --- | --- |\n| 1 | ¦2 | 3 |',
        '| a | b | c |\n| --- | --- | --- |\n| 1 | x¦ | y |', 'the cells past the last column left out');
    check(fill('x\ty'), '| a | b |\n| --- | --- |\n| ¦1 |', '| a | b |\n| --- | --- |\n| x¦ | y |', 'a cell the row lacks made');
});

test('an empty paragraph made a heading, an item, a task or a quote has its marker written on its line', () => {
    // (MaxPad's `WriteOnBlank`: the caret on an empty paragraph, and the selection reaching nothing else)
    const level = (n) => (state, selection) => setHeadingLevel(state, selection, n);
    const set = (to) => (state, selection) => setBlockType(state, selection, to);
    check(level(2), 'a\n\n¦', 'a\n\n## ¦');
    check(level(2), '¦', '## ¦');
    check(level(2), 'a\n\n¦\n\nb', 'a\n\n## ¦\n\nb');
    check(level(2), 'a\n\n¦\nb', 'a\n\n## ¦\n\nb', 'a line ending where the line under it has text');
    check(level(0), 'a\n\n¦', null);
    check((state, selection) => stepHeadingLevel(state, selection, 1), 'a\n\n¦', 'a\n\n# ¦');
    check(set('bullet'), 'a\n\n¦', 'a\n\n- ¦');
    check(set('task'), 'a\n\n¦', 'a\n\n- [ ] ¦');
    check(set('quote'), 'a\n\n¦', 'a\n\n> ¦');
    check(set('h3'), 'a\n\n¦', 'a\n\n### ¦');
    check(set('number'), '1. one\n2. two\n\n¦', '1. one\n2. two\n\n3. ¦', 'the numbering of the list above carried on');
    check(set('number'), 'a\n\n¦', 'a\n\n1. ¦');
    check(level(1), '> a\n>\n>¦', '> a\n>\n> # ¦', 'in a quote');
    check(set('paragraph'), 'a\n\n¦', null);
});

test('a table\'s columns resized: each cell of its delimiter row its share, three dashes at least, in lowest terms, ' +
    'its colons and spacing as they were (MaxPad\'s ResizeColumns_GivesEachCellItsShare)', () => {
    const resized = (source, widths, selection = { anchor: 0, caret: 0 }) => {
        const state = new MarkdownState(source);
        return resizeColumns(state, state.paragraphs.findIndex((p) => p.cell), widths, selection);
    };
    const cases = [
        ['| a | b |\n| --- | --- |', [2, 1], '| a | b |\n| ------ | --- |'],
        ['| a | b |\n| --- | --- |', [1, 2], '| a | b |\n| --- | ------ |'],
        ['| a | b |\n| :-: | --: |', [1, 3], '| a | b |\n| :---: | --------------: |'],
        ['|a|b|\n|---|---|', [1, 99], '|a|b|\n|---|' + '-'.repeat(59) + '|'],
        ['| a | b |\n| --- | --- |', [23, 37], `| a | b |\n| ${'-'.repeat(23)} | ${'-'.repeat(37)} |`], // (no lower)
        ['> a | b\n> -- | ---\n> 1 | 2', [1, 2], '> a | b\n> --- | ------\n> 1 | 2'], // (in a quote, no outer pipes)
    ];
    for (const [source, widths, expected] of cases) equal(resized(source, widths)?.source, expected, source);
    equal(resized('| a | b |\n| --- | --- |', [1]), null, 'not one for each column');
    equal(resized('| a | b |\n| --- | --- |', [5, 5]), null, 'as it is: nothing');
    const moved = resized('| a | b |\n| --- | --- |\n| 1 | 2 |', [2, 1], { anchor: 2, caret: 25 });
    equal([moved.anchor, moved.caret], [2, 28], 'the caret after the row moved with it');
    equal([reducedLengths([20, 40], [3, 3]), reducedLengths([15, 45], [5, 4])], [[3, 6], [5, 15]]);
});

test('a picture given a width, as a drag of its handles gives it: written as an img element (MaxPad\'s cases)', () => {
    // (its user's "A Picture's Own Size", (b): a Markdown picture an img of its address, text and title; an img its width
    // changed and its height taken away)
    const resized = (before, width = 120) => {
        const offset = before.indexOf('¦');
        const source = before.replace('¦', '');
        return resizePicture(new MarkdownState(source), offset, width)?.source ?? null;
    };
    equal(resized('a ¦![x y](p.png "T") b'), 'a <img src="p.png" alt="x y" title="T" width="120"> b');
    equal(resized('¦<img src="p.png" width="10" height="40">'), '<img src="p.png" width="120">');
    equal(resized('¦<img src="p.png" />'), '<img src="p.png" width="120" />');
    equal(resized('a ¦<img src=p.png HEIGHT=5 alt=x> b', 64.4), 'a <img src=p.png alt=x width="64"> b');
    equal(resized('¦![a "b" & <c>](my%20cat.png)'), '<img src="my%20cat.png" alt="a &quot;b&quot; &amp; &lt;c&gt;" width="120">');
    equal(resized('> ¦![](p.png)'), '> <img src="p.png" alt="" width="120">', 'in a quote');
    equal(resized('| ¦![](p.png) |\n| - |'), '| <img src="p.png" alt="" width="120"> |\n| - |', 'in a cell');
    equal(resized('¦<img src="p.png" width="120">'), null, 'the same width: nothing');
    equal(resized('a ¦b'), null, 'no picture there');
    equal(resized('¦![](p.png)', 0), null, 'no width');
});

test('links: the selection made one, or the address of the one the caret is in changed (MaxPad\'s Ctrl+K)', () => {
    const link = (address, title) => (state, selection) => insertLink(state, selection, address, title);
    check(link('https://x.org'), 'see «docs»', 'see [docs](https://x.org)¦');
    check(link('https://x.org'), 'see ¦', 'see [https://x.org](https://x.org)¦');
    check(link('my file.pdf'), 'a «b»', 'a [b](<my file.pdf>)¦');
    check(link(''), 'a «b»', null);
    check(link('https://new.org'), 'see [do¦cs](https://old.org) here', 'see [«docs»](https://new.org) here');
    check(link('https://new.org'), 'see [«docs»](https://old.org)', 'see [«docs»](https://new.org)');
    check(link('v'), '[a **b**¦](u "T")', '[«a **b**»](v "T")');
    check(link('v', 'New'), '[a¦](u "T")', '[«a»](v "New")');
    check(link('https://b.org'), '<https://a¦.org>', '[«https://a.org»](https://b.org)');
    check(link('https://b.org'), '[te¦xt][r]\n\n[r]: https://a.org', '[«text»](https://b.org)\n\n[r]: https://a.org');
    check(link('v'), '| [a¦](u) |\n| --- |', '| [«a»](v) |\n| --- |');
    check(link(''), 'x [do¦cs](u) y', 'x «docs» y');
    // (an ampersand that would be read as the start of a character reference is written "&amp;": what is given as the
    // address and the title is what is read back)
    check(link('x?a=1&b=2&copy;3', 'T &amp; U'), 'a «b»', 'a [b](x?a=1&b=2&amp;copy;3 "T &amp;amp; U")¦');
    const written = insertLink(new MarkdownState('b'), { anchor: 0, caret: 1 }, 'x?a=1&b=2&copy;3', 'T &amp; U');
    const [node] = new MarkdownState(written.source).doc.leaves[0].inlines;
    equal([node.destination, node.title], ['x?a=1&b=2&copy;3', 'T &amp; U']);
    check(link('http://x.test/?a=1&b=3'), '[a¦](http://x.test/?a=1&amp;b=2)', '[«a»](http://x.test/?a=1&b=3)');
    // (an Obsidian link, whose address is itself: another makes it a link of the text it shows, none that text --
    // MaxPad's SetLink, its 13c3af3)
    check(link('[[Notes#Plan]]'), 'see [[No¦tes#Plan]]', null);
    check(link('https://x.org'), 'see [[No¦tes#Plan]]', 'see [«Notes > Plan»](https://x.org)');
    check(link(''), 'see [[No¦tes|my *notes*]]', 'see «my \\*notes\\*»');
});

test('heading levels, as MaxPad\'s Ctrl+0 to Ctrl+6, Ctrl+= and Ctrl+-', () => {
    const level = (n) => (state, selection) => setHeadingLevel(state, selection, n);
    const step = (by) => (state, selection) => stepHeadingLevel(state, selection, by);
    check(level(2), 'ab¦c', '## ab¦c');
    check(level(2), '## ab¦c', null); // (not a toggle: a Heading 2 stays one)
    check(level(1), '### ab¦c', '# ab¦c');
    check(level(0), '### ab¦c', 'ab¦c');
    check(level(1), '«a\n\n## b»', '# «a\n\n# b»');
    check(step(1), 'ab¦c', '# ab¦c');
    check(step(1), '# ab¦c', '## ab¦c');
    check(step(1), '###### a¦', null);
    check(step(-1), '# ab¦c', 'ab¦c');
    check(step(-1), '## ab¦c', '# ab¦c');
    check(step(-1), 'ab¦c', null);
    // (a heading is one line: the paragraph's lines joined by spaces, and a hard break's backslash or spaces gone, which
    // would be text there; a backslash that is text stays, and so does the hard break of a paragraph made a quote)
    check(level(1), '¦a\nb', '# ¦a b');
    check(level(1), '¦a\\\nb', '# ¦a b');
    check(level(1), '¦a  \nb\\\nc', '# ¦a b c');
    check(level(2), '¦*a\\\nb* c', '## ¦*a b* c');
    check(level(1), '¦a\\\\\nb\\', '# ¦a\\\\ b\\');
    check(level(1), '¦`a\\\nb`', '# ¦`a\\ b`');
    check(level(1), '¦a\\\nb\n===', null);
    check(level(2), '¦a\\\nb\n===', '## ¦a b');
    const quote = (state, selection) => setBlockType(state, selection, 'quote');
    check(quote, '¦a\\\nb', '> ¦a\\\n> b');
});

test('a list item made a heading or a quote comes out of its list, a quote in an item is a bullet, and Ctrl+0 makes ' +
    'an ordinary paragraph at once, as MaxPad\'s', () => {
    // (MaxPad's 7f1f072, its user's "BUGS: Headings and quotes in list items"; its ParagraphServiceTests'
    // AListItem_MadeAHeading_ComesOutOfItsList, ToggleQuote_OnAListItem_TakesItOutOfItsList, AQuoteInAListItem_IsABullet,
    // MakeParagraph_OnWhatBeginsAListItemOrIsInAQuote_MakesAParagraphOfIt_AtOnce and their neighbors)
    const level = (n) => (state, selection) => setHeadingLevel(state, selection, n);
    const step = (by) => (state, selection) => stepHeadingLevel(state, selection, by);
    const quote = (state, selection) => setBlockType(state, selection, 'quote');
    check(level(2), '- ¦item', '## ¦item');
    check(level(1), '- one\n- ¦item\n- three', '- one\n\n# ¦item\n\n- three');
    check(level(1), '1. one\n2. ¦item', '1. one\n\n# ¦item');
    check(level(3), '- [ ] ¦item', '### ¦item');
    check(level(1), '> - ¦item', '> # ¦item', 'in a quote it stays in the quote');
    check(level(1), '- > ¦item', '> # ¦item');
    check(level(2), '- # ¦item', '## ¦item');
    check(step(1), '- one\n- ¦item', '- one\n\n# ¦item');
    check(level(1), '- one\n- t¦wo\n- ', '- one\n\n# t¦wo\n\n- ', 'the empty item under it stays one');
    check(level(0), '- one\n- # t¦wo', '- one\n- t¦wo', 'a heading made a paragraph stays the item\'s');
    check(step(-1), '- one\n- # t¦wo', '- one\n- t¦wo');
    check(quote, '- ¦two', '> ¦two');
    check(quote, '- one\n- ¦two\n- three', '- one\n\n> ¦two\n\n- three');
    check(quote, '1. ¦two', '> ¦two');
    check(quote, '- > ¦two', '> ¦two', 'a quote in an item, or an item in a quote: a quote once its marker has gone');
    check(quote, '> - ¦two', '> ¦two');
    equal([blockTypeAt(new MarkdownState('- > two'), 5), blockTypeAt(new MarkdownState('> - two'), 5),
        blockTypeAt(new MarkdownState('> two'), 3)], ['bullet', 'bullet', 'quote'], 'a quote in an item is a bullet');
    // (Ctrl+0: whatever makes it no ordinary paragraph taken off at once, set apart; pressed again, nothing more)
    for (const [before, after] of [
        ['- one\n- ## t¦wo\n- three', '- one\n\nt¦wo\n\n- three'],
        ['- one\n- ```\n  t¦wo\n  ```\n- three', '- one\n\nt¦wo\n\n- three'],
        ['- # t¦wo', 't¦wo'], ['> - t¦wo', 't¦wo'], ['- > t¦wo', 't¦wo'], ['> # t¦wo', 't¦wo'],
        ['> - one\n> - t¦wo\n> - three', '> - one\n\nt¦wo\n\n> - three'],
        ['text\n## t¦wo\nmore', 'text\n\nt¦wo\n\nmore'],
        ['text\n> t¦wo\nmore', 'text\n\nt¦wo\nmore'],
        ['text\n```\nt¦wo\n```\nmore', 'text\n\nt¦wo\n\nmore'],
        ['> text\n> ## t¦wo\n> more', '> text\n\nt¦wo\n\n> more'],
        ['text\n\n## t¦wo\n\nmore', 'text\n\nt¦wo\n\nmore'],
    ]) {
        check(makeParagraph, before, after);
        check(makeParagraph, after, null);
    }
});

test('callouts made, their kind changed, and taken off by Ctrl+0 and Quote, as MaxPad\'s', () => {
    // (MaxPad's ParagraphServiceTests, the callout ones, its 1c37607)
    const callout = (kind, github = false) => (state, selection) => makeCallout(state, selection, kind, github);
    const quote = (state, selection) => setBlockType(state, selection, 'quote');
    const type = (source, at) => blockTypeAt(new MarkdownState(source), source.indexOf(at));
    check(callout('tip'), 'o¦ne\n', '> [!tip]\n> o¦ne\n');
    check(callout('note'), '- one\n- t¦wo', '- one\n\n> [!note]\n> t¦wo', 'a list item out of its list first');
    check(callout('warning'), '> one\n> t¦wo', '> [!warning]\n> one\n> t¦wo', 'a quote as it is');
    check(callout('bug'), 'a\n\n¦b', 'a\n\n> [!bug]\n> ¦b');
    check(callout('warning', true), 'o¦ne\n\n\n\ntwo', '> [!WARNING]\n> o¦ne\n\n\n\ntwo', 'GitHub\'s form');
    check(callout('tip', true), 'one\n\n¦\n\ntwo', 'one\n\n> [!TIP] ¦\n\ntwo', 'an empty paragraph the marker\'s line');
    equal([type('> [!tip]\n> one', 'one'), calloutKindAt(new MarkdownState('> [!tip]\n> one'), 10)], ['callout', 'tip']);
    // (in a callout, another kind: written as it was, in capitals or not; its title, fold mark and text stay)
    check(callout('tip'), '> [!NOTE] Title\n> Bo¦dy', '> [!TIP] Title\n> Bo¦dy');
    check(callout('danger'), '> [!note]\n> Bo¦dy', '> [!danger]\n> Bo¦dy');
    check(callout('example'), '> [!faq]- Folded\n> Bo¦dy', '> [!example]- Folded\n> Bo¦dy');
    check(callout('tip'), '> [!important]\n> Bo¦dy', null, 'a tip already, by its other name');
    // (Ctrl+0 on its title: the marker gone, the title a paragraph; a title that was none goes with its line)
    check(makeParagraph, '> [!tip] Ti¦tle\n> Body', 'Ti¦tle\n\n> Body');
    check(makeParagraph, '> [!NO¦TE]\n> Body', '¦> Body');
    check(makeParagraph, '> [!tip] Ti¦tle', 'Ti¦tle');
    check(quote, '«> [!tip] Title\n> Body»', '«Title\n\nBody»', 'Quote on a whole callout: ordinary paragraphs');
    // (what the type is in and round a callout: a quote in it a quote, a callout in a list item the item's)
    equal([type('> [!tip] T\n> > inner', 'inner'), type('- > [!tip] T', 'T'), type('> [!tip] T\n> - item', 'item'),
        type('> [!tip] T\n> text', 'text')], ['quote', 'bullet', 'bullet', 'callout']);
    check((state, selection) => setBlockType(state, selection, 'callout'), 'o¦ne\n', '> [!note]\n> o¦ne\n',
        'the type Callout: a note');
    check((state, selection) => setBlockType(state, selection, 'callout'), '> [!tip]\n> o¦ne\n', null, 'not in one');
});

test('Insert > Footnote: a reference at the caret, its note at the end, the caret in it, as MaxPad\'s', () => {
    // (MaxPad's ParagraphServiceTests.InsertFootnote_PutsAReferenceAtTheCaret_AndItsNoteAtTheEnd, its d001a3e)
    check(insertFootnote, 'Some text¦.\n', 'Some text[^1].\n\n[^1]: ¦');
    check(insertFootnote, 'A[^1] and B¦.\n\n[^1]: One.\n', 'A[^1] and B[^2].\n\n[^1]: One.\n[^2]: ¦');
    check(insertFootnote, 'A[^x] and B¦.\n\n[^x]: X.', 'A[^x] and B[^2].\n\n[^x]: X.\n[^2]: ¦');
    check(insertFootnote, 'A[^2].\n\n[^2]: Two.\n\nMore¦.\n', 'A[^2].\n\n[^2]: Two.\n\nMore[^3].\n\n[^3]: ¦');
    check(insertFootnote, '«ab»c', 'ab[^1]c\n\n[^1]: ¦', 'after a selection');
    check(insertFootnote, '```\nco¦de\n```\n', null, 'not in code');
});

test('Ctrl+0, MaxPad\'s Paragraph: any type made a paragraph, an item set apart, an empty item one empty paragraph', () => {
    // (each type taken off by its own command: a heading's level, a list's, a quote's level, a block of code's fences)
    check(makeParagraph, '## ab¦c', 'ab¦c');
    check(makeParagraph, '> ## ab¦c', 'ab¦c');
    check(makeParagraph, '> > a¦b', '> a¦b');
    check(makeParagraph, '```\na¦b\n```', 'a¦b');
    check(makeParagraph, 'ab¦c', null);
    check(makeParagraph, '| a¦ |\n| - |', null);
    // (an item's text set apart from a line of text right above it and right below it, which it would run into: the
    // paragraph's lazy continuation, an item numbered 3 after a paragraph, an empty item as its setext underline)
    check(makeParagraph, '- o¦ne\n- two\n- three', 'o¦ne\n\n- two\n- three');
    check(makeParagraph, '- one\n- t¦wo\n- three', '- one\n\nt¦wo\n\n- three');
    check(makeParagraph, '- one\n- two\n- thr¦ee', '- one\n- two\n\nthr¦ee');
    check(makeParagraph, '1. one\n2. tw¦o\n3. three', '1. one\n\ntw¦o\n\n3. three');
    check(makeParagraph, '- one\n- tw¦o\n- ', '- one\n\ntw¦o\n\n- ');
    check(makeParagraph, '«- one\n- two»', '«one\n\ntwo»');
    // MaxPad's cases ("BUG: Alt+0 on a Bullet Item", 2026-12-02): an empty item is one empty paragraph where it was, as
    // Enter on it leaves the list. Its line, emptied, is a blank line: a blank line goes above it where neither line next
    // to it is blank, and where both are, its line goes. The caret is in the empty paragraph.
    const cases = [
        ['- one\n- ¦\n- three', '- one\n\n\n- three'],
        ['- one\n- ¦', '- one\n\n'],
        ['- one\n- ¦\n', '- one\n\n'],
        ['- one\n\n- ¦\n\n- three', '- one\n\n\n- three'],
        ['- one\n- ¦\n\nafter', '- one\n\n\nafter'],
        ['- one\n- ¦\n\n\nafter', '- one\n\n\n\nafter'],
        ['- ¦\n\nafter', '\nafter'],
        ['- ¦\n- b', '\n- b'],
        ['- ¦', ''],
        ['1. one\n2. ¦\n3. three', '1. one\n\n\n3. three'],
        ['- [ ] one\n- [ ] ¦\n- [ ] three', '- [ ] one\n\n\n- [ ] three'],
        ['> - one\n> - ¦\n> - three', '> - one\n>\n>\n> - three'],
        ['«- one\n- \n- three»', 'one\n\n\nthree'],
        ['«- one\n- \n- \n- four»', 'one\n\n\n\nfour'],
        ['«- one\n\n- \n\n- three»', 'one\n\n\nthree'],
    ];
    for (const [before, after] of cases) {
        const { source, selection } = parse(before);
        const state = new MarkdownState(source);
        const made = makeParagraph(state, selection);
        const next = new MarkdownState(made.source);
        equal(made.source, after, JSON.stringify(before));
        equal(next.paragraphs.length, state.paragraphs.length, 'as many paragraphs: ' + JSON.stringify(before));
        equal(next.paragraphIndexAt(made.caret), state.paragraphIndexAt(selection.caret),
            'the caret in the paragraph that was the item');
    }
    equal(new MarkdownState('- one\n\n\n- three').paragraphAt(7).kind, 'blank');
});

test('the outline\'s section commands: Promote and Demote a section, Move Up and Down under the same heading, Delete; ' +
    'not a top-level heading promoted, a section with a Heading 6 demoted, nor a heading in a quote moved (MaxPad\'s ' +
    'ParagraphService.Outline)', () => {
    const doc = '# A\n\nIntro.\n\n## B\n\nb text.\n\n### B1\n\nb1.\n\n## C\n\nc text.\n';
    const state = new MarkdownState(doc);
    const at = (s, text) =>
        s.paragraphs.findIndex((p) => p.kind === 'heading' && s.source.slice(p.start, p.end).includes(text));
    const none = { anchor: 0, caret: 0 };
    const [b, b1, c] = [at(state, 'B'), at(state, 'B1'), at(state, 'C')];
    equal(sectionOf(state, b), [b, c], 'a section: down to the next heading of its level');
    equal(sectionRange(state, b), [doc.indexOf('## B'), doc.indexOf('## C')], 'its lines in the source');
    equal(stepSection(state, none, b, 1)?.source, doc.replace('## B', '### B').replace('### B1', '#### B1'),
        'Demote: the heading and every heading of its section');
    equal(stepSection(state, none, b, -1)?.source, doc.replace('## B', '# B').replace('### B1', '## B1'), 'Promote');
    equal(stepSection(state, none, at(state, 'A'), -1), null, 'a top-level heading is not promoted');
    const six = new MarkdownState('## X\n\n###### Y\n');
    equal(stepSection(six, none, 0, 1), null, 'a section with a Heading 6 is not demoted');
    const moved = '# A\n\nIntro.\n\n## C\n\nc text.\n\n## B\n\nb text.\n\n### B1\n\nb1.\n';
    const caret = doc.indexOf('c text.') + 2;
    const up = moveSection(state, { anchor: caret, caret }, c, -1);
    equal([up?.source, up?.caret], [moved, moved.indexOf('c text.') + 2],
        'Move Up: before the section above, the caret with its text');
    equal(moveSection(state, none, b, 1)?.source, moved, 'Move Down: after the section below');
    equal([moveSection(state, none, b, -1), moveSection(state, none, c, 1), moveSection(state, none, b1, -1)],
        [null, null, null], 'none of its level that way under the same heading');
    const quoted = new MarkdownState('> # Q\n\n# R\n\nr.\n');
    equal([moveSection(quoted, none, at(quoted, 'R'), -1), moveSection(quoted, none, at(quoted, 'Q'), 1)], [null, null],
        'not past, nor of, a heading in a quote');
    const gone = deleteSection(state, { anchor: doc.indexOf('b1.'), caret: doc.indexOf('b1.') }, b);
    equal([gone?.source, gone?.caret], ['# A\n\nIntro.\n\n## C\n\nc text.\n', doc.indexOf('## B')],
        'Delete Section; a caret in it goes to what followed it');
    // (several, MaxPad's outline's headings picked: apart from one another or not)
    const three = new MarkdownState('## X\n\nx.\n\n## Y\n\ny.\n\n## Z\n\nz.\n');
    const [x, y, z] = [at(three, 'X'), at(three, 'Y'), at(three, 'Z')];
    equal(stepSection(three, none, [x, z], 1)?.source, '### X\n\nx.\n\n## Y\n\ny.\n\n### Z\n\nz.\n', 'several demoted');
    equal(stepSection(state, none, [b, b1], 1)?.source, doc.replace('## B', '### B').replace('### B1', '#### B1'),
        'a heading picked inside another\'s section: one level, once');
    equal(sectionsMarkdown(three, [x, z]), '## X\n\nx.\n\n## Z\n\nz.\n', 'Copy Sections: apart, one after another');
    equal(deleteSection(three, none, [x, z])?.source, '## Y\n\ny.\n', 'Delete Sections apart: what is between stays');
    equal(sectionsMarkdown(quoted, [at(quoted, 'Q')]), null, 'not of a heading in a quote');
    equal([moveSectionBefore(three, none, z, x)?.source, moveSectionBefore(three, none, x, three.paragraphs.length)?.source],
        ['## Z\n\nz.\n\n## X\n\nx.\n\n## Y\n\ny.\n', '## Y\n\ny.\n\n## Z\n\nz.\n\n## X\n\nx.\n'],
        'a heading dragged: before another, or to the end');
    equal(moveSectionBefore(state, none, b, b1), null, 'not into itself');
});

test('the Text menu, part 1: Join Paragraphs, Wrap at Column, Delete and Insert Empty Paragraphs, Convert Soft Line ' +
    'Breaks to Paragraph Breaks (MaxPad\'s MarkdownViewController.Breaks.cs and Blank.cs)', () => {
    const run = (name, source, anchor = 0, caret = anchor, ...args) =>
        textCommands[name](new MarkdownState(source), { anchor, caret }, ...args)?.source ?? null;
    equal(run('joinParagraphs', 'One.\n\nTwo.\n\nThree.'), 'One. Two.\n\nThree.', 'Join: the caret\'s and the next');
    equal(run('joinParagraphs', 'One.\n\nTwo.\n\nThree.', 0, 17), 'One. Two. Three.', 'those the selection touches');
    equal([run('joinParagraphs', '- a\n- b'), run('joinParagraphs', '# H\n\nText.')], ['- a b', '# H Text.'],
        'an item\'s marker and a heading\'s hashes go');
    equal(run('joinParagraphs', 'Text.\n\n```\ncode\n```'), null, 'not code');
    equal(run('joinParagraphs', 'Text.\n\n> Quoted.'), null, 'not a paragraph and a quote\'s');
    equal(run('wrapAtColumn', 'one two three four', 0, 0, 9), 'one two\n\nthree\n\nfour', 'Wrap at Column: at spaces');
    equal(run('wrapAtColumn', 'one **two three** four', 0, 0, 9), 'one\n\n**two three**\n\nfour', 'not inside emphasis');
    equal(run('wrapAtColumn', 'short', 0, 0, 9), null, 'nothing to wrap');
    equal(run('deleteEmptyParagraphs', 'A\n\n\n\nB'), 'A\n\nB', 'Delete Empty Paragraphs');
    equal(run('insertEmptyParagraphs', 'A\n\nB'), 'A\n\n\nB', 'Insert Empty Paragraphs');
    equal(run('insertEmptyParagraphs', '- a\n- b'), null, 'not inside a list');
    equal(run('convertSoftLineBreaks', 'one\ntwo\nthree'), 'one\n\ntwo\n\nthree', 'Convert Soft Line Breaks');
    equal(run('convertSoftLineBreaks', 'a  \nb\\\nc'), 'a\n\nb\n\nc', 'a hard break\'s spaces and backslash go');
    equal(run('convertSoftLineBreaks', '> a\n> b'), '> a\n>\n> b', 'in a quote, the quote\'s blank line');
    equal(run('convertSoftLineBreaks', '# Heading\n\nText'), null, 'none to change');
});

test('the Text menu, part 2: Remove Redundant White Space and the Blank Operations, on each line, the Markdown\'s own ' +
    'syntax and code spans left as they are (MaxPad\'s BlankOperations.cs)', () => {
    const run = (name, source, ...args) =>
        textCommands[name](new MarkdownState(source), { anchor: 0, caret: 0 }, ...args)?.source ?? null;
    equal(run('blankOperation', 'one \ntwo\t\n\nthree ', 'trimTrailing'), 'one\ntwo\n\nthree', 'Trim Trailing Space');
    equal(run('blankOperation', 'one  \ntwo', 'trimTrailing'), null, 'a hard break\'s spaces are its syntax: kept');
    equal(run('blankOperation', 'a  b   c\n\n- x  y', 'redundant'), 'a b c\n\n- x y',
        'Remove Redundant White Space, an item\'s marker kept');
    equal(run('blankOperation', 'a `x  y`  b', 'redundant'), 'a `x  y` b', 'not inside a code span');
    equal(run('blankOperation', 'a\t\tb', 'redundant'), 'a\tb', 'the first of a run kept');
    equal(run('blankOperation', '```\nx  y \n```', 'redundant'), null, 'not in code');
    equal(run('blankOperation', '```\nx  y \n```', 'trimTrailing'), '```\nx  y\n```', 'but Trim Trailing Space is, in code');
    equal(run('blankOperation', 'a\tb', 'tabsToSpaces'), 'a   b', 'TAB to Space: to the next stop');
    equal(run('blankOperation', 'ab  cd', 'spacesToTabs'), 'ab\tcd', 'Space to TAB: a run of spaces reaching a stop');
    equal(run('blankOperation', 'plain', 'trimBoth'), null, 'nothing to change');
    equal(run('eolToSpace', 'one\ntwo  \nthree\n\nfour'), 'one two three four', 'EOL to Space: the lines and the paragraphs');
    equal(run('eolToSpace', '> a\n> b'), '> a b', 'a quote\'s markers go with its line ending');
    equal(run('eolToSpace', 'one  \n  two', true), 'one two', 'Trim Both and EOL to Space');
});

test('the Text menu, part 3: Remove Duplicate Paragraphs, Reverse Paragraph Order, Sort, Add and Remove Prefix and ' +
    'Suffix, each paragraph moved with its own Markdown (MaxPad\'s Order.cs and Affixes.cs)', () => {
    const run = (name, source, ...args) =>
        textCommands[name](new MarkdownState(source), { anchor: 0, caret: 0 }, ...args)?.source ?? null;
    equal(run('removeDuplicateParagraphs', 'A\n\nB\n\nA\n\nb'), 'A\n\nB\n\nb', 'Remove Duplicate Paragraphs');
    equal(run('removeDuplicateParagraphs', 'A\n\n# A'), null, 'a heading is no paragraph\'s duplicate');
    equal(run('reverseParagraphOrder', 'one\n\ntwo\n\nthree'), 'three\n\ntwo\n\none', 'Reverse Paragraph Order');
    equal(run('reverseParagraphOrder', '1. one\n2. two\n3. three'), '1. three\n2. two\n3. one',
        'a numbered item takes the number of the place it goes to');
    equal(run('reverseParagraphOrder', '- a\n- b\n\ntext'), 'text\n- b\n\n- a', 'what is between them stays where it is');
    equal(run('reverseParagraphOrder', 'text\n- a'), '- a\n\ntext', 'a blank line where it would read otherwise');
    equal(run('reverseParagraphOrder', 'only'), null, 'nothing to reverse');
    equal(run('sortParagraphs', 'pear\n\nApple\n\nbanana', false, 'en'), 'Apple\n\nbanana\n\npear', 'Sort Ascending');
    equal(run('sortParagraphs', 'pear\n\nApple\n\nbanana', true, 'en'), 'pear\n\nbanana\n\nApple', 'Sort Descending');
    equal(run('sortParagraphs', 'b\n\n```\ncode\n```\n\na', false, 'en'), 'a\n\n```\ncode\n```\n\nb', 'code stays');
    equal(run('affix', '- item\n\ntext', 'x '), '- x item\n\ntext', 'Add Prefix: after the marker, the caret\'s only');
    equal(run('affix', '## Head', '!', true), '## Head!', 'Add Suffix');
    equal(run('affix', '- x item', 'x ', false, false), '- item', 'Remove Prefix');
    equal(run('affix', '- item', '- ', false, false), 'item', 'Remove Prefix: one that made an item');
    equal(run('affix', 'text', 'y', true, false), null, 'Remove Suffix: none to take');
    const all = textCommands.affix(new MarkdownState('a\n\nb'), { anchor: 0, caret: 4 }, '> ');
    equal(all.source, '> a\n\n> b', 'each paragraph the selection touches');
});

test('the Table menu, part 3: a whole table selected replaced, and a column\'s cells emptied (MaxPad\'s ' +
    'ReplaceSelectedTable and EmptyCells)', () => {
    const source = 'Before.\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nAfter.';
    const state = new MarkdownState(source);
    const first = state.paragraphs.find((p) => p.cell), cells = state.paragraphs.filter((p) => p.cell);
    const last = cells[cells.length - 1];
    const whole = { anchor: first.start, caret: last.end };
    const table = tables.selectedTable(state, whole);
    equal(source.slice(table.start, table.end), '| a | b |\n| --- | --- |\n| 1 | 2 |', 'the whole table, its lines');
    equal(tables.selectedTable(state, { anchor: first.start, caret: last.start }), null, 'not a selection short of it');
    equal(tables.replaceSelectedTable(state, whole, 'x').source, 'Before.\n\nx\n\nAfter.', 'typed over');
    equal(tables.replaceSelectedTable(state, whole, '').source, 'Before.\n\n\nAfter.', 'taken away: one empty paragraph');
    const column = cells.filter((p) => p.cell.column === 1).map((p) => state.paragraphs.indexOf(p));
    equal(tables.emptyCells(state, whole, column).source, 'Before.\n\n| a |  |\n| --- | --- |\n| 1 |  |\n\nAfter.',
        'a column\'s cells emptied, their pipes staying');
});

test('the Table menu, part 2: text made a table, and a table text, the one undoing the other (MaxPad\'s ' +
    'ConvertTextToTable and ConvertTableToText)', () => {
    const all = (source) => ({ anchor: 0, caret: source.length });
    const at = (source, text) => ({ anchor: source.indexOf(text), caret: source.indexOf(text) });
    const toTable = (source, selection, columns) =>
        tables.convertTextToTable(new MarkdownState(source), selection, columns)?.source ?? null;
    const toText = (source, text) => tables.convertTableToText(new MarkdownState(source), at(source, text))?.source ?? null;
    const three = 'One\n\nTwo\n\nThree';
    const table = toTable(three, all(three), 2);
    equal(table, '| One | Two |\n| --- | --- |\n| Three |  |', 'row by row, the last filled with empty cells');
    equal(toText(table, 'Three'), three, 'and back: an empty cell makes no paragraph');
    equal(toTable('# Head\n\nText a|b', all('# Head\n\nText a|b'), 1), '| Head |\n| --- |\n| Text a\\|b |',
        'a heading\'s words, a pipe escaped');
    equal(toText('| Head |\n| --- |\n| Text a\\|b |', 'Head'), 'Head\n\nText a|b', 'a pipe unescaped');
    equal(toTable('One\ntwo\\\nthree', at('One', 'O'), 1), '| One two three |\n| --- |', 'its lines joined, the break gone');
    equal(toTable('- item', at('- item', 'i'), 1), null, 'not in a list');
    const gaps = 'Before.\n\nX\n\nY\n\nAfter.';
    equal(toTable(gaps, { anchor: gaps.indexOf('X'), caret: gaps.indexOf('Y') + 1 }, 2),
        'Before.\n\n| X | Y |\n| --- | --- |\n\nAfter.', 'the gaps there already');
    equal(toTable(gaps, { anchor: gaps.indexOf('X'), caret: gaps.indexOf('Y') }, 1),
        'Before.\n\n| X |\n| --- |\n\nY\n\nAfter.', 'not a paragraph the selection ends at the start of');
    equal(toTable('A\nB', { anchor: 0, caret: 0 }, 1), '| A B |\n| --- |', 'the caret\'s paragraph');
    equal(toText('> | a |\n> | --- |', 'a'), null, 'not a table in a quote');
    equal(toText('Before.\n\n| x | y |\n| --- | --- |\n| 1 |  |\n\nAfter.', '1'), 'Before.\n\nx\n\ny\n\n1\n\nAfter.',
        'each cell a paragraph');
});

test('the Table menu, part 1: rows and columns put in and taken out, a column aligned, the table deleted ' +
    '(MaxPad\'s TableService)', () => {
    const table = '| a | b |\n| --- | --- |\n| 1 | 2 |';
    const at = (source, text) => ({ anchor: source.indexOf(text), caret: source.indexOf(text) });
    const run = (name, source, where, ...args) =>
        tables[name](new MarkdownState(source), typeof where === 'string' ? at(source, where) : where, ...args)?.source
            ?? null;
    equal(run('insertRow', table, '1'), table + '\n|  |  |', 'a row below the caret\'s');
    equal(run('insertRow', table, '1', true), '| a | b |\n| --- | --- |\n|  |  |\n| 1 | 2 |', 'above it');
    equal(run('insertRow', table, 'a', true), null, 'nothing above the header');
    equal(run('insertRow', table, 'a'), '| a | b |\n| --- | --- |\n|  |  |\n| 1 | 2 |',
        'below the header: after the delimiter');
    const placed = tables.insertRow(new MarkdownState(table), at(table, '1'));
    equal(placed.caret, table.length + 3, 'the caret in the new row\'s first cell');
    equal(run('insertRow', '> | a |\n> | --- |\n> | 1 |', '1'), '> | a |\n> | --- |\n> | 1 |\n> |  |',
        'in a quote: its marker');
    equal(run('insertColumn', table, 'a', true), '| a || b |\n| --- | --- | --- |\n| 1 || 2 |',
        'a column right of the caret\'s');
    equal(run('insertColumn', table, 'a'), '|| a | b |\n| --- | --- | --- |\n|| 1 | 2 |', 'left of it');
    equal(run('deleteColumn', table, 'b'), '| a |\n| --- |\n| 1 |', 'the caret\'s column taken out');
    equal(run('deleteColumn', '| a |\n| --- |', 'a'), null, 'never the last');
    const centered = run('alignColumn', table, 'a', 'center');
    equal(centered, '| a | b |\n| :-: | --- |\n| 1 | 2 |', 'centered, as long as it was');
    equal(run('alignColumn', centered, 'a', ''), table, 'by style: no colons');
    equal(run('alignColumn', table, 'b', 'right'), '| a | b |\n| --- | --: |\n| 1 | 2 |', 'right');
    equal(run('deleteRows', table, '1'), '| a | b |\n| --- | --- |', 'the caret\'s row');
    equal(run('deleteRows', table, 'a'), null, 'never the header');
    equal(run('deleteRows', table + '\n| 3 | 4 |', { anchor: 2, caret: table.indexOf('1') }),
        '| a | b |\n| --- | --- |\n| 3 | 4 |', 'from the header into the body: the body\'s rows');
    equal(run('deleteTable', 'Before.\n\n| a |\n| --- |\n\nAfter.', 'a'), 'Before.\n\nAfter.',
        'the table and the gap after it');
    equal(run('deleteTable', 'Before.\n\n| a |\n| --- |', 'a'), 'Before.', 'as the last thing: the gap before it');
    equal(run('deleteTable', 'Text.', 'T'), null, 'outside a table');
    equal(tables.tableInfo(new MarkdownState(centered), at(centered, '2')),
        { row: 1, column: 1, rows: 2, columns: 2, alignment: '' }, 'what the menu asks');
});

test('front matter is no block of code: a type of its own, and Code Block does nothing in it', () => {
    // (it was "Code Block" in WebMark's type box, and Ctrl+Shift+C put a code fence inside it -- 2026-12-06; MaxPad's and
    // MarkPad's type is "unknown" for it)
    const source = '---\ntitle: x\n---\n\n# H\n\n```\ncode\n```';
    const state = new MarkdownState(source);
    equal([0, 6, 15].map((at) => blockTypeAt(state, at)), ['front-matter', 'front-matter', 'front-matter'],
        'its fences and its lines');
    equal(blockTypeAt(state, source.indexOf('code')), 'code', 'a block of code is still one');
    const set = (to) => (state, selection) => setBlockType(state, selection, to);
    check(set('code'), '---\ntit¦le: x\n---\n\nText', null);
    check(set('code'), '---\n«title: x\n---\n\nTe»xt', null); // (nor a selection from it)
    check(set('bullet'), '---\ntit¦le: x\n---', null);
});

test('Compare\'s differences: line by line, a changed line paired with the one most like it, word by word inside it ' +
    '(MaxPad\'s SequenceDiff and TextDiff, Myers\' algorithm)', () => {
    const spans = sequenceSpans(['a', 'b', 'c'], ['a', 'x', 'c']);
    equal(spans.map((s) => [s.kind, s.oldStart, s.oldCount, s.newStart, s.newCount]),
        [['same', 0, 1, 0, 1], ['changed', 1, 1, 1, 1], ['same', 2, 1, 2, 1]], 'the stretches');
    equal(sequenceSpans([], ['a']).map((s) => s.kind), ['added']);
    equal(sequenceSpans(['a'], []).map((s) => s.kind), ['removed']);
    const old = ['One line.', 'The quick brown fox.', 'Gone.'], next = ['One line.', 'The quick red fox.', 'New one.'];
    const changes = lineChanges(old, next).map((c) => [c.kind, c.oldIndex, c.newIndex]);
    equal(changes, [['same', 0, 0], ['changed', 1, 1], ['removed', 2, -1], ['added', -1, 2]],
        'a line changed, one removed and one added: not alike enough to pair');
    const inside = within('The quick brown fox.', 'The quick red fox.');
    equal([inside.removed, inside.added], [[{ start: 10, length: 5 }], [{ start: 10, length: 3 }]], 'the words that differ');
    ok(inside.similarity > 0.4 && inside.similarity < 1, 'alike, not the same');
    equal(within('same', 'same').similarity, 1);
    const many = Array.from({ length: 300 }, (_, k) => `line ${k}`);
    const edited = many.filter((_, k) => k % 7).concat(['end']);
    const kinds = lineChanges(many, edited);
    equal(kinds.filter((c) => c.kind === 'same').length, edited.length - 1, 'a long text: every line it kept found');
});

test('Merge: two versions of a text made from one, what either took out gone and what either put in there, both kept ' +
    'where both changed the same words (MaxPad\'s TextMerge)', () => {
    const original = 'One.\nTwo.\nThree.\n';
    equal(mergeTexts(original, 'One!\nTwo.\nThree.\n', 'One.\nTwo.\nThree?\n'), 'One!\nTwo.\nThree?\n', 'different lines');
    equal(mergeTexts(original, 'One.\nTwo.\nThree.\n', 'One.\nThree.\n'), 'One.\nThree.\n', 'one version\'s alone');
    equal(mergeTexts('A red fox.\n', 'A big red fox.\n', 'A red fox ran.\n'), 'A big red fox ran.\n',
        'the same line, word by word');
    equal(mergeTexts('A fox.\n', 'A cat.\n', 'A dog.\n'), 'A cat dog.\n', 'the same words: both kept, the first\'s first');
    equal(mergeTexts(original, 'One.\nTwo, more.\nThree.\n', 'One.\nTwo, more.\nThree.\n'), 'One.\nTwo, more.\nThree.\n',
        'the same change, once');
});

test('Bookmarks: names their own whatever their case, in the order of their places, which move with the text as it is ' +
    'edited (MaxPad\'s SourceBookmarks)', () => {
    const With = (...items) => {
        const bookmarks = new SourceBookmarks();
        for (const [name, offset] of items) ok(bookmarks.add(name, offset), `${name} made`);
        return bookmarks;
    };
    const of = (bookmarks) => bookmarks.items.map((item) => [item.name, item.offset]);
    let bookmarks = With(['late', 20], ['early', 5]);
    let changed = 0;
    bookmarks.addEventListener('change', () => changed++);
    equal(of(bookmarks), [['early', 5], ['late', 20]], 'in the order of their places');
    ok(!bookmarks.add('EARLY', 9), 'a name taken, whatever its case');
    ok(bookmarks.has('Late'));
    ok(!bookmarks.rename('early', 'LATE'), 'not renamed to another\'s');
    ok(bookmarks.rename('early', 'Early'), 'renamed to its own in other letters');
    ok(!bookmarks.remove('none'));
    ok(bookmarks.remove('LATE'));
    equal(of(bookmarks), [['Early', 5]]);
    equal([bookmarks.clear(), bookmarks.clear()], [1, 0], 'cleared: how many there were');
    equal(changed, 3, 'a change for each that changed them');

    // (one moved keeps its name and takes its place in the order: MaxPad's "Bookmark Move")
    bookmarks = With(['a', 5], ['b', 20]);
    changed = 0;
    bookmarks.addEventListener('change', () => changed++);
    ok(bookmarks.move('A', 30) && !bookmarks.move('none', 1));
    equal([of(bookmarks), changed], [[['b', 20], ['a', 30]], 1], 'moved');

    // (a place before what changed stays, and one where text is only put in; one after it moves by what it took and
    // gave; one inside what was taken goes to where it starts)
    bookmarks = With(['before', 2], ['at', 10], ['inside', 12], ['after', 20]);
    bookmarks.edited({ start: 10, removed: '', inserted: 'abc' });
    equal(of(bookmarks), [['before', 2], ['at', 10], ['inside', 15], ['after', 23]], 'text put in');
    bookmarks.edited({ start: 13, removed: 'xxxxx', inserted: 'y' });
    equal(of(bookmarks), [['before', 2], ['at', 10], ['inside', 13], ['after', 19]], 'text replaced');

    // (a whole source replaced by one mostly the same, the raw view's text taken back: only what really changed counts)
    const before = '# Title\n\nFirst.\n\nSecond.\n', after = '# Title\n\nFirst, longer.\n\nSecond.\n';
    bookmarks = With(['title', 2], ['second', before.indexOf('Second')]);
    bookmarks.edited({ start: 0, removed: before, inserted: after });
    equal(of(bookmarks), [['title', 2], ['second', after.indexOf('Second')]], 'the whole source replaced');
    let refused = null;
    try {
        bookmarks.add(' ', 0);
    } catch (error) {
        refused = error.message;
    }
    equal(refused, 'A bookmark needs a name.', 'no name, no bookmark');
});

test('Bookmarks kept with the words of their lines, and found again by them in a text changed before them, the ' +
    'nearest line of two alike (MaxPad\'s BookmarkStream)', () => {
    const text = '# One\r\n\r\nFirst paragraph.\r\n\r\n## Two\r\n\r\nSecond paragraph.\r\n';
    const at = (name, where, what, after = 0) => ({ name, offset: where.indexOf(what) + after });
    const bookmarks = [at('one', text, '# One'), at('second', text, 'Second paragraph.', 7)];
    const json = keptBookmarks(text, bookmarks);
    equal(JSON.parse(json).bookmarks[1], { name: 'second', offset: bookmarks[1].offset, line: 'Second paragraph.',
        column: 7 }, 'each with its line and its column');
    equal(placedBookmarks(json, text), bookmarks, 'the same text: where they were');
    const edited = 'Inserted.\n\n' + text.replace(/\r\n/g, '\n'); // (by another program: its line endings too)
    equal(placedBookmarks(json, edited), [at('one', edited, '# One'), at('second', edited, 'Second paragraph.', 7)],
        'found by their lines');
    equal(placedBookmarks(json, 'Short text.\n'), [{ name: 'one', offset: 0 }, { name: 'second', offset: 12 }],
        'a line no longer there: where it was, in the text');
    equal(placedBookmarks('not json', text), []);
    equal(placedBookmarks('{"version":1,"bookmarks":[{"name":" ","offset":0}]}', text), [], 'no name');
    equal(placedBookmarks('{"version":1,"bookmarks":[null,{"name":"one","offset":0}]}', text),
        [{ name: 'one', offset: 0 }], 'one that is not there passed over');
    const same = 'Same.\n\nOther.\n\nSame.\n', kept = keptBookmarks(same, [{ name: 'late', offset: 15 }]);
    equal(placedBookmarks(kept, same)[0].offset, 15, 'of two lines alike, its own');
    equal(placedBookmarks(kept, '\n\n' + same)[0].offset, 17, 'and the nearest where it was');
});
