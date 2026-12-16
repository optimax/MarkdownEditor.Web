// WebMark's own working out (the example editor's: demo/webmark/text.js), which has no page in it: what a paragraph
// of the view shows, where a term is found in it, a change of case, the counts, and a file's bytes as text and back.
import { test, equal, ok } from './harness.js';
import { SOFT_BREAK } from '../src/index.js';
import {
    shownOf, stretchesOf, stretchesBetween, shownBefore, findIn, convertCase, countsOf, countsSaid, withLineEnding,
    decodeBytes,
    encodeText, parseDay, withTaskStart, taskStartOf, dayOf, csvRows, tableFileKind,
    extractName, fileNameOf, linkToFile, slidesOf, switchMatch, lineMatches, NavigationHistory, Stillness, markdownFileOf,
    backlinksOf, regexReplacement, findInDocuments, htmlPage, pageTitleOf, printedMarkdown,
} from '../demo/webmark/text.js';
import { parseShortcut, isShortcut, shortcutOf, ShortcutAssignments } from '../demo/webmark/shortcuts.js';
import { openDatabase, RecoveryStore } from '../demo/webmark/recovery.js';
import { stampOf, sameStamp, readFile, reopen } from '../demo/webmark/files.js';
import { withRecent, withoutRecent, missingText, reopenText, PlacesStore, RECENT_FILES } from '../demo/webmark/recent.js';

const paragraph = (...runs) => ({ runs: runs.map(([text, more]) => ({ text, ...more })) });
const hidden = { hidden: true };
const places = (pieces) => pieces.map((piece) => [piece.at, piece.start, piece.length]);

test('WebMark: what a paragraph shows is its text without the syntax', () => {
    const shown = shownOf(paragraph(['**', hidden], ['DOM', { bold: true }], ['**', hidden], [' is']));
    equal(shown.text, 'DOM is');
    equal(places(shown.pieces), [[0, 2, 3], [3, 7, 3]]);
    // (the syntax the caret's paragraph shows is syntax still)
    const atCaret = paragraph(['**', { styleId: 'syntax' }], ['DOM', { bold: true }], ['**', { styleId: 'strong+syntax' }]);
    equal(shownOf(atCaret).text, 'DOM');
    // (a hard break's line ending is a space of the text that is searched, and of no piece)
    const broken = shownOf(paragraph([`one${SOFT_BREAK}two`]));
    equal(broken.text, 'one two');
    equal(places(broken.pieces), [[0, 0, 3], [4, 4, 3]]);
    const brokenBySyntax = shownOf(paragraph(['one'], [`\\${SOFT_BREAK}`, hidden], ['two']));
    equal(brokenBySyntax.text, 'one two', 'the words either side of a hard break are two');
    equal(shownOf(paragraph(['inline', { styleId: 'code' }])).pieces[0].code, true);
});

test('WebMark: a match is the stretches of text it covers', () => {
    const shown = shownOf(paragraph(['**', hidden], ['DOM', {}], ['**', hidden], [' is here']));
    const [match] = findIn(shown.text, 'dom is');
    equal({ start: match.start, end: match.end }, { start: 0, end: 6 });
    equal(stretchesOf(shown, match.start, match.end).map((s) => [s.start, s.end]), [[2, 5], [7, 10]]);
    equal(stretchesBetween(shown, 3, 9).map((s) => [s.start, s.end, s.at]), [[3, 5, 1], [7, 9, 3]]);
    equal([0, 2, 4, 6, 8].map((index) => shownBefore(shown, index)), [0, 0, 2, 3, 4]);
});

test('Vim\'s ":s" in WebMark: the matches in each line of a paragraph, of the text as it is shown, the first or every ' +
    'one, an empty one too (MaxMark\'s SearchService.Substitute)', () => {
    // ("**foo** boo", a line break, "zoo": its shown text "foo boo zoo")
    const bold = paragraph(['**', hidden], ['foo', {}], ['**', hidden], [` boo${SOFT_BREAK}zoo`]);
    const of = (found) =>
        [found.lines, found.matches.map((m) => [m.index, m.stretches.map((s) => [s.start, s.end]), m.match[0]])];
    equal(of(lineMatches(bold, 0, Infinity, /o/gu, false)), [2, [[3, [[3, 4]], 'o'], [13, [[13, 14]], 'o']]],
        'the first in each line, past the syntax');
    equal(of(lineMatches(bold, 0, Infinity, /o+/gu, true)),
        [2, [[3, [[3, 5]], 'oo'], [9, [[9, 11]], 'oo'], [13, [[13, 15]], 'oo']]], 'every one');
    equal(of(lineMatches(bold, 0, Infinity, /f.*b/gu, false)), [1, [[2, [[2, 5], [7, 9]], 'foo b']]],
        'a match over syntax: its stretches either side');
    equal(of(lineMatches(bold, 0, Infinity, /^/gu, false)), [2, [[0, [], ''], [12, [], '']]],
        'an empty match at each line\'s start, before its syntax');
    equal(of(lineMatches(bold, 0, Infinity, /o$/gu, false)), [2, [[10, [[10, 11]], 'o'], [14, [[14, 15]], 'o']]],
        '"$": each line\'s end');
    equal(of(lineMatches(bold, 12, 15, /o/gu, true)), [1, [[13, [[13, 14]], 'o'], [14, [[14, 15]], 'o']]],
        'a line of its own');
    equal(of(lineMatches(bold, 3, 9, /o/gu, true)), [1, [[3, [[3, 4]], 'o'], [4, [[4, 5]], 'o']]],
        'only between the indexes given');
    equal(lineMatches(bold, 0, Infinity, /x/gu, true), { matches: [], lines: 0 }, 'none');
    equal(of(lineMatches(paragraph(['']), 0, Infinity, /^/gu, false)), [1, [[0, [], '']]], 'an empty line');
});

test('WebMark\'s keyboard shortcuts: a key written as a menu shows it, and read back; which keys can be shortcuts; ' +
    'a key event\'s (MaxMark\'s ShortcutKey)', () => {
    for (const [text, written] of [
        ['Ctrl+Shift+S', 'Ctrl+Shift+S'], [' ctrl+shift+s ', 'Ctrl+Shift+S'], ['Shift+Ctrl+a', 'Ctrl+Shift+A'],
        ['Control+=', 'Ctrl+='], ['Ctrl+[', 'Ctrl+['], ['Ctrl+1', 'Ctrl+1'], ['f5', 'F5'], ['Shift+Delete', 'Shift+Delete'],
        ['Ctrl+Shift+Backspace', 'Ctrl+Shift+Backspace'], ['Ctrl+Insert', 'Ctrl+Insert'], ['Alt+Shift+D', 'Alt+Shift+D'],
        ['Ctrl+pagedown', 'Ctrl+PageDown'], ['Ctrl++', 'Ctrl++'], ['Ctrl+Escape', 'Ctrl+Esc'], ['Alt+ArrowLeft', 'Alt+Left'],
    ]) {
        equal(parseShortcut(text), written, text);
    }
    for (const text of ['', 'Ctrl+', 'Ctrl+A,B', 'Ctrl+65', 'Ctrl+Control', 'not a key', null]) {
        equal(parseShortcut(text), null, `"${text}" is no key`);
    }
    for (const key of ['Ctrl+A', 'Alt+A', 'Shift+F3', 'F11', 'Shift+Delete', 'Shift+Insert', 'Ctrl+Alt+F5', 'Ctrl+Home']) {
        ok(isShortcut(key), `${key} can be a shortcut`);
    }
    for (const key of ['A', 'Shift+A', 'Insert', 'Delete', 'Shift+Home', 'Alt+F4', 'Ctrl+Esc', 'Ctrl+Alt+L',
        'Ctrl+Alt+Shift+X']) {
        ok(!isShortcut(key), `${key} cannot (a key that types or moves, the system's, AltGr's)`);
    }
    const press = (key, code, more = {}) => shortcutOf({ key, code, ...more });
    equal([press('b', 'KeyB', { ctrlKey: true }), press('+', 'Equal', { ctrlKey: true, shiftKey: true }),
        press('_', 'Minus', { ctrlKey: true, shiftKey: true }), press('*', 'Digit8', { ctrlKey: true, shiftKey: true }),
        press('F5', 'F5'), press('Delete', 'Delete', { shiftKey: true }), press('ArrowLeft', 'ArrowLeft', { altKey: true })],
    ['Ctrl+B', 'Ctrl+Shift+=', 'Ctrl+Shift+-', 'Ctrl+Shift+8', 'F5', 'Shift+Delete', 'Alt+Left'],
    'a key event\'s: a punctuation key by its place, as without Shift');
    equal([press('a', 'KeyA'), press('Control', 'ControlLeft', { ctrlKey: true }),
        press('ł', 'KeyL', { ctrlKey: true, altKey: true })], [null, null, null],
    'none for a letter alone, a modifier alone, or what AltGr types');
});

test('WebMark\'s keyboard shortcuts: each command\'s keys, its defaults until it is given others, a key taken from ' +
    'the command that had it, Reset, what is kept, a copy, and a file of them (MaxMark\'s ShortcutAssignments)', () => {
    const commands = () => [
        { id: 'Bold', text: 'Format > Bold', defaults: ['Ctrl+B'] },
        { id: 'Italic', text: 'Format > Italic', defaults: ['Ctrl+I', 'Ctrl+K'] },
        { id: 'Plain', text: 'Format > Plain', defaults: [] },
    ];
    let keys = new ShortcutAssignments(commands(), { Plain: ['Ctrl+B', 'not a key', 'Shift+P'], Unknown: ['Ctrl+U'] });
    equal([keys.keysOf('Italic'), keys.keysOf('Plain'), keys.keysOf('Bold')], [['Ctrl+I', 'Ctrl+K'], ['Ctrl+B'], []],
        'the defaults, but a key the user gave another; what is no key left out');
    equal([keys.ownerOf('Ctrl+B')?.id, keys.ownerOf('Ctrl+U'), keys.isDefaultOfAny('Ctrl+B'), keys.isDefaultOfAny('Ctrl+U')],
        ['Plain', null, true, false], 'whose a key is');

    keys = new ShortcutAssignments(commands());
    equal([keys.overrides(), keys.hasChanges], [{}, false], 'nothing changed, nothing kept');
    equal([keys.assign('Plain', 'Ctrl+K'), keys.assign('Plain', 'K'), keys.assign('Nobody', 'Ctrl+J')], [true, false, false],
        'a key given; not one that is no shortcut, nor to no command');
    equal([keys.keysOf('Italic'), keys.keysOf('Plain')], [['Ctrl+I'], ['Ctrl+K']], 'taken from the command that had it');
    equal(keys.overrides(), { Italic: ['Ctrl+I'], Plain: ['Ctrl+K'] }, 'only what differs from the defaults kept');
    equal(commands().map((command) => keys.isChanged(command.id)), [false, true, true], 'which are changed');
    const copy = keys.clone();
    copy.clear('Bold');
    equal([keys.keysOf('Bold'), copy.keysOf('Bold')], [['Ctrl+B'], []], 'a copy changed without the original');
    keys.clear('Bold');
    equal(keys.overrides().Bold, [], 'no keys, kept as none');
    keys.reset('Italic');
    equal([keys.keysOf('Italic'), keys.keysOf('Plain')], [['Ctrl+I', 'Ctrl+K'], []], 'Reset takes its defaults back');
    keys.resetAll();
    equal([keys.overrides(), keys.keysOf('Bold'), keys.defaultKeysOf('Italic')], [{}, ['Ctrl+B'], ['Ctrl+I', 'Ctrl+K']],
        'Reset All');
    const heading = new ShortcutAssignments([{ id: 'Heading', text: 'Heading', defaults: ['H', 'Ctrl+H'] }]);
    equal(heading.isChanged('Heading'), false, 'a default that can be no key does not count');

    const mine = new ShortcutAssignments(commands(), { Plain: ['F9'], Bold: [] });
    const other = new ShortcutAssignments(commands(), { Italic: ['F4'] });
    equal(JSON.parse(mine.toJson()).keyboardShortcuts, 1, 'a file of keyboard shortcuts, as MaxMark writes one');
    equal(other.load(mine.toJson()), 3, 'loaded: the commands it names');
    equal([Object.keys(other.overrides()).sort(), other.keysOf('Plain'), other.keysOf('Bold'), other.keysOf('Italic')],
        [['Bold', 'Plain'], ['F9'], [], ['Ctrl+I', 'Ctrl+K']], 'each command\'s keys as the file has them');
    equal(other.load('{ "commands": { "Plain": ["F2", "nonsense"], "Unknown": ["F3"] } }'), 1, 'one it names');
    equal([Object.keys(other.overrides()), other.keysOf('Plain')], [['Plain'], ['F2']], 'the others their defaults');
    equal(other.load('{ "commands": { "Unknown": ["F3"] } }'), 0, 'another program\'s file');
    equal(other.keysOf('Plain'), ['F2'], 'changes nothing');
    let thrown = null;
    try {
        other.load('[]');
    } catch (error) {
        thrown = error.message;
    }
    equal(thrown, 'It is not a file of keyboard shortcuts.', 'text that is no such file');
});

test('a link to another Markdown file in WebMark: its name and its heading, and nothing for another address (MaxMark\'s ' +
    'LinkService.Follow, a Markdown file opened in a tab of its own)', () => {
    equal([markdownFileOf('notes.md'), markdownFileOf('notes.md#plan'), markdownFileOf('My%20Notes.MD#the%20plan'),
        markdownFileOf('Notes/Plan.markdown')],
    [{ name: 'notes.md', heading: null }, { name: 'notes.md', heading: 'plan' }, { name: 'My Notes.MD', heading: 'the plan' },
        { name: 'Notes/Plan.markdown', heading: null }], 'a Markdown file, its heading, its %20 a space, in a folder');
    equal(['https://example.com/a.md', '#plan', 'cat.png', 'mailto:a@b.md', 'notes.txt', '', null].map(markdownFileOf),
        [null, null, null, null, null, null, null], 'the web, a heading of this document, a picture, an e-mail, another file');
});

test('Backlinks in WebMark: the other documents\' links to one, Markdown and Obsidian\'s, and where they name it ' +
    'without a link, outside links and code (MaxMark\'s View > Backlinks)', () => {
    const docs = [
        { id: 1, name: 'Notes.md',
            source: 'See [the plan](Project%20Plan.md#goals).\n\nAnd [[Project Plan|it]], ![[project plan]].' },
        { id: 2, name: 'Other.md',
            source: 'The project plan is late.\n\n`Project Plan` in code, [x](https://a/Project%20Plan.md).' },
        { id: 3, name: 'Project Plan.md', source: '[[Project Plan]]' },
    ];
    const { linked, unlinked } = backlinksOf('Project Plan.md', docs);
    equal(linked.map((m) => [m.id, m.text]).sort(),
        [[1, '![[project plan]]'], [1, '[[Project Plan|it]]'], [1, '[the plan](Project%20Plan.md#goals)']],
        'a Markdown link to its file, an Obsidian link and an embed; not the document itself');
    equal(unlinked.map((m) => [m.id, m.text, m.line]), [[2, 'project plan', 'The project plan is late.']],
        'its name as a whole word, any capitals; not in code, nor in a link, nor the web\'s');
    equal(backlinksOf('', docs), { linked: [], unlinked: [] }, 'no name');
});

test('Go Back and Go Forward in WebMark: the places left, back and forward, a jump after going back forgetting what was ' +
    'ahead, the oldest let go (MaxMark\'s NavigationHistory)', () => {
    const steps = new NavigationHistory(3);
    equal([steps.canGoBack, steps.canGoForward, steps.back('x'), steps.forward('x')], [false, false, null, null], 'none');
    steps.visit('a');
    steps.visit('b');
    equal([steps.back('c'), steps.back('b'), steps.canGoBack, steps.canGoForward], ['b', 'a', false, true],
        'back, the place the user was at kept to go forward to');
    equal([steps.forward('a'), steps.forward('b'), steps.canGoForward], ['b', 'c', false], 'forward');
    equal(steps.back('c'), 'b');
    steps.visit('d');
    equal([steps.canGoForward, steps.back('e'), steps.back('d')], [false, 'd', 'a'],
        'a jump after going back forgets what was ahead');
    const few = new NavigationHistory(2);
    for (const place of [1, 2, 3]) few.visit(place);
    equal([few.back(4), few.back(3), few.back(2)], [3, 2, null], 'the oldest let go');
});

test('WebMark: finding a term, with Match case and Whole word', () => {
    equal(findIn('Cat cat concat', 'cat').map((m) => m.start), [0, 4, 11]);
    equal(findIn('Cat cat concat', 'cat', { matchCase: true }).map((m) => m.start), [4, 11]);
    equal(findIn('Cat cat concat', 'cat', { wholeWord: true }).map((m) => m.start), [0, 4]);
    equal(findIn('re_cat cat9', 'cat', { wholeWord: true }), [], 'a digit and _ are of a word');
    equal(findIn('a.b a+b (x) x-y', '.').map((m) => m.start), [1], 'the term is text, not a pattern');
    equal(findIn('a.b a+b (x) x-y', '(x)').map((m) => m.start), [8]);
    equal(findIn('a.b a+b (x) x-y', '-').map((m) => m.start), [13]);
    equal(findIn('abc', ''), []);
    equal(findIn('ŁÓDŹ łódź', 'łódź').length, 2);
    equal(findIn('aaa', 'aa').length, 1, 'no match over another');
});

test('WebMark: the case of letters', () => {
    equal(convertCase('upper', 'hello World'), 'HELLO WORLD');
    equal(convertCase('lower', 'Hello World'), 'hello world');
    equal(convertCase('title', 'hello wORLD, it\'s o\'clock'), 'Hello World, It\'s O\'clock');
    equal(convertCase('title', 'old news', 'b'), 'old News', 'the rest of a word begun before the text');
    equal(convertCase('reverse', 'Hello World 1'), 'hELLO wORLD 1');
    equal(convertCase('title', 'one\ntwo'), 'One\nTwo', 'a line ending stays');
    equal(convertCase('upper', 'żółć\nß'), 'ŻÓŁĆ\nSS');
});

test('WebMark: a task hidden until a day, written as Obsidian\'s Tasks plugin writes one (MaxMark\'s)', () => {
    const today = new Date(2026, 11, 5); // (a Saturday)
    equal([parseDay('2026-12-10', today), parseDay('today', today), parseDay('tomorrow', today)],
        ['2026-12-10', '2026-12-05', '2026-12-06']);
    equal([parseDay('friday', today), parseDay('Next Saturday', today), parseDay('in 3 days', today)],
        ['2026-12-11', '2026-12-12', '2026-12-08']);
    equal([parseDay('', today), parseDay('  ', today), parseDay('soon', today), parseDay('2026-02-30', today)],
        ['', '', null, null], 'none takes the day off; what is no day is null');
    equal(withTaskStart('- [ ] Call the bank', '2026-12-10'), '- [ ] Call the bank \u{1F6EB} 2026-12-10');
    equal(withTaskStart('- [ ] Call the bank \u{1F6EB} 2026-12-10', '2026-12-24'), '- [ ] Call the bank \u{1F6EB} 2026-12-24');
    equal(withTaskStart('- [ ] Call the bank \u{1F6EB} 2026-12-10', ''), '- [ ] Call the bank');
    equal([taskStartOf('Call the bank \u{1F6EB} 2026-12-10'), taskStartOf('Call the bank')], ['2026-12-10', null]);
    equal(dayOf(new Date(2026, 0, 2)), '2026-01-02');
});

test('WebMark: a CSV\'s or a TSV\'s rows, as a document of one table (MaxMark\'s)', () => {
    equal(csvRows('Name,Age\r\nAnn,30\r\n'), [['Name', 'Age'], ['Ann', '30']]);
    equal(csvRows('"Smith, J",40\n"a ""quoted"" one","line\nbreak"\n'),
        [['Smith, J', '40'], ['a "quoted" one', 'line break']], 'quotes keep commas, doubled quotes and line breaks');
    equal(csvRows('a;b;c\n1;2,5;3'), [['a', 'b', 'c'], ['1', '2,5', '3']], 'semicolons, where the first line has more');
    equal(csvRows('a\tb\n1\t2', true), [['a', 'b'], ['1', '2']], 'a TSV');
    equal(csvRows('﻿a,b\n\n1,2\n'), [['a', 'b'], ['1', '2']], 'a byte order mark and an empty line left out');
    equal([tableFileKind('data.csv'), tableFileKind('Data.TSV'), tableFileKind('notes.md')], ['csv', 'tsv', null]);
});

test('WebMark: the counts and the line endings', () => {
    equal(countsOf('one two - three\nfour'), { characters: 20, words: 4 });
    equal(countsOf(''), { characters: 0, words: 0 });
    // (the status bar's, MaxMark's: the document's words, and the selection's words and characters)
    equal(countsSaid(1234, null), '1,234 words');
    equal(countsSaid(1, null), '1 word');
    equal(countsSaid(1234, { words: 56, characters: 310 }), '56 of 1,234 words (310 characters)');
    equal(countsSaid(1234, { words: 1, characters: 1 }), '1 of 1,234 words (1 character)');
    equal(withLineEnding('a\r\nb\nc\rd', '\r\n'), 'a\r\nb\r\nc\r\nd');
    equal(withLineEnding('a\r\nb\nc\rd', '\n'), 'a\nb\nc\nd');
    equal(withLineEnding('a\r\n\r\nb', '\r'), 'a\r\rb');
});

test('WebMark: a file\'s bytes as text and back, in its own encoding', () => {
    const text = 'Zażółć gęślą\r\njaźń 😀';
    for (const encoding of ['UTF-8', 'UTF-8 BOM', 'UTF-16 LE', 'UTF-16 BE']) {
        equal(decodeBytes(encodeText(text, encoding)), { text, encoding }, encoding);
    }
    equal([...encodeText('a', 'UTF-8')], [0x61]);
    equal([...encodeText('a', 'UTF-8 BOM')], [0xEF, 0xBB, 0xBF, 0x61]);
    equal([...encodeText('a', 'UTF-16 LE')], [0xFF, 0xFE, 0x61, 0]);
    equal([...encodeText('a', 'UTF-16 BE')], [0xFE, 0xFF, 0, 0x61]);
    // (bytes that are no UTF-8: each a character of Windows-1252, and such a file is saved as UTF-8)
    equal(decodeBytes(new Uint8Array([0x63, 0x61, 0x66, 0xE9])), { text: 'café', encoding: 'Windows-1252' });
    equal([...encodeText('é', 'Windows-1252')], [0xC3, 0xA9]);
    equal(decodeBytes(new Uint8Array([])), { text: '', encoding: 'UTF-8' });
});

test('Extract to New Document: the name offered and the link left, as MaxMark\'s (its 1088a28)', () => {
    equal(extractName('Some text\n\n## Project *Plan*\n\nMore'), 'Project Plan', 'its first heading\'s text');
    equal(extractName('- the **first** line\nmore'), 'the first line', 'else its first line\'s');
    equal([extractName('   \n'), fileNameOf('a/b: c?. ')], ['Untitled', 'ab c'], 'a name a file can have');
    equal(linkToFile('Project Plan.md'), '[Project Plan](Project%20Plan.md)');
    equal(linkToFile('Notes (draft).md'), '[Notes (draft)](Notes%20%28draft%29.md)');
});

test('slides: the top level between its rules, no front matter, comments or definitions, no empty one (MaxMark\'s 222a27f)', () => {
    const source = '---\ntitle: t\n---\n# One\n\ntext\n\n---\n\n- a\n\n  ---\n\n  b\n\n***\n\n___\n\n%%\nnote\n%%\n\nTwo\n\n[x]: /u';
    equal(slidesOf(source).map(({ start, end }) => source.slice(start, end)),
        ['# One\n\ntext', '- a\n\n  ---\n\n  b', 'Two']);
});

test('the quick switcher: the letters typed in their order, anywhere, the best first (MaxMark\'s 9bda3c0)', () => {
    equal(switchMatch('Beta Notes', 'bn')?.at, [0, 5]);
    equal(switchMatch('Beta Notes', 'nb'), null, 'in their order');
    ok(switchMatch('Notes', 'no').score < switchMatch('Beta Notes', 'no').score, 'early and together first');
});

test('recovery: the copies of a page that did not close properly offered, never those of one still open (MaxMark\'s ' +
    'RecoveryService)', async () => {
    const name = 'webmark-test-' + crypto.randomUUID();
    const db = await openDatabase(name);
    ok(db, 'the database opened');
    const kept = new Map(); // (the sessions ended: a storage of the test's own, not the page's)
    const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
    const here = new RecoveryStore(db, 'here', storage), other = new RecoveryStore(db, 'other', storage);
    try {
        ok(await here.hold() && await other.hold(), 'each page holds its lock');
        ok(await other.write({ id: '1', name: 'notes.md', text: 'Changed.', handle: null }), 'a copy written');
        equal((await here.interrupted()).length, 0, 'not while the other page is open');
        other.release(); // (the other page ended without closing properly)
        await navigator.locks.request('webmark-session-other', () => {}); // (once its lock is let go)
        const found = await here.interrupted();
        equal(found.map((copy) => [copy.id, copy.name, copy.text, copy.session]),
            [['1', 'notes.md', 'Changed.', 'other']]);
        ok(typeof found[0].savedAt === 'number', 'with the time it was written');
        await here.delete('1');
        equal((await here.interrupted()).length, 0, 'deleted: recovered, or let go');
        await here.write({ id: '2', name: 'mine.md', text: 'Mine.' });
        const third = new RecoveryStore(db, 'third', storage);
        equal((await third.interrupted()).length, 0, 'not while this page is open');
        await here.endSession();
        here.release();
        await navigator.locks.request('webmark-session-here', () => {});
        equal((await third.interrupted()).length, 0, 'none once the page closed properly');
        const gone = new RecoveryStore(db, 'gone', storage); // (a page closed properly, its copies not taken away)
        await gone.write({ id: '3', name: 'left.md', text: 'Left.' });
        kept.set('webmark-recovery-ended', JSON.stringify(['gone']));
        equal((await third.interrupted()).length, 0, 'not those of a page that closed properly');
        await third.delete('none'); // (after the deletion the look began)
        equal(await new Promise((resolve) => {
            const request = db.transaction('recovery').objectStore('recovery').count();
            request.onsuccess = () => resolve(request.result);
        }), 0, 'and they are taken away');
    } finally {
        here.release();
        other.release();
        db.close();
        indexedDB.deleteDatabase(name);
    }
});

test('recent files: each put first, once, by its file and not its name, fifteen at most, the newest first (MaxMark\'s ' +
    'RecentFiles)', async () => {
    const file = (name, id) => ({ name, handle: { name, id } });
    const same = async (a, b) => a.id === b.id;
    const [a, b, c] = [file('a.md', 1), file('b.md', 2), file('a.md', 3)];
    let list = await withRecent([], a, same);
    list = await withRecent(list, b, same);
    equal(list.map((entry) => entry.handle.id), [2, 1], 'the newest first');
    list = await withRecent(list, file('a.md', 1), same);
    equal(list.map((entry) => entry.handle.id), [1, 2], 'one opened again put first, once');
    list = await withRecent(list, c, same);
    equal(list.map((entry) => entry.handle.id), [3, 1, 2], 'two files of one name both kept');
    equal((await withoutRecent(list, { id: 1 }, same)).map((entry) => entry.handle.id), [3, 2], 'one taken off');
    let many = [];
    for (let id = 1; id <= 20; id++) many = await withRecent(many, file(`${id}.md`, id), same);
    equal(RECENT_FILES, 15);
    equal([many.length, many[0].handle.id, many[14].handle.id], [15, 20, 6], 'the oldest dropped');
    equal((await withRecent(many, a, same, 0)).length, 1, 'one kept at least');
    equal(missingText(['a.md']), 'a.md no longer exists, and is taken off the list.');
    equal(missingText(['a.md', 'b.md']), 'These files no longer exist, and are taken off the list:\n\na.md\nb.md');
    equal(reopenText(['plan.md']), 'Reopen plan.md, the document of your last visit');
    equal(reopenText(['a.md', 'b.md', 'c.md']), 'Reopen the 3 documents of your last visit');
});

test('a file kept from before read again: where the browser lets the page, asked first only when the page may ask, ' +
    'gone where it was deleted or moved (WebMark\'s Open Recent)', async () => {
    let state = 'granted', answer = 'granted', error = null, asked = 0;
    const handle = {
        name: 'plan.md',
        queryPermission: async ({ mode }) => (mode === 'read' ? state : 'denied'),
        requestPermission: async () => {
            asked++;
            if (answer === 'throw') throw new DOMException('No click', 'SecurityError');
            return answer;
        },
        getFile: async () => {
            if (error) throw new DOMException('Not there', error);
            return new File(['# Plan'], 'plan.md', { lastModified: 5 });
        },
    };
    const read = await reopen(handle, false);
    equal([read.name, new TextDecoder().decode(read.bytes), read.handle === handle, read.stamp],
        ['plan.md', '# Plan', true, { lastModified: 5, size: 6 }], 'let: read, not asked');
    state = 'prompt';
    equal([await reopen(handle, false), asked], [null, 0], 'not let, and not to ask: left');
    equal((await reopen(handle, true))?.name, 'plan.md', 'asked, and let');
    answer = 'denied';
    equal([await reopen(handle, true), asked], [null, 2], 'asked, and refused');
    answer = 'throw';
    equal(await reopen(handle, true), null, 'asked where the browser takes no asking (no click)');
    [state, error] = ['granted', 'NotFoundError'];
    equal(await reopen(handle, false), { gone: true }, 'deleted or moved');
    error = 'NotReadableError';
    equal(await reopen(handle, false), null, 'not to be read now');
});

test('the places kept in WebMark\'s database: the recent files and the last visit\'s documents, real handles of files ' +
    'too, a database of the version before given its places (PlacesStore)', async () => {
    const name = 'webmark-test-' + crypto.randomUUID();
    await new Promise((resolve) => { // (a database as the version before made it: copies, no places)
        const request = indexedDB.open(name, 1);
        request.onupgradeneeded = () => request.result.createObjectStore('recovery', { keyPath: 'id' });
        request.onsuccess = () => {
            request.result.close();
            resolve();
        };
    });
    const db = await openDatabase(name);
    let folder = null;
    try {
        ok(db && [...db.objectStoreNames].includes('places') && [...db.objectStoreNames].includes('recovery'),
            'the places put in, the copies kept');
        const places = new PlacesStore(db);
        equal(await places.read('recent', []), [], 'none at first');
        const last = { documents: [{ name: 'a.md', handle: null, place: { anchor: 3, caret: 5, scrollTop: 40 } }], front: 0 };
        ok(await places.write('last', last), 'written');
        equal(await places.read('last'), last, 'and read again');
        ok(!(await places.write('recent', [{ name: 'x', handle: { open: () => {} } }])), 'what cannot be kept: not written');
        if (navigator.storage?.getDirectory) {
            // (a real handle, of a file of the page's own storage, kept and known again)
            folder = await navigator.storage.getDirectory();
            const handle = await folder.getFileHandle(name + '.md', { create: true });
            ok(await places.write('recent', [{ name: handle.name, handle }]), 'a real handle written');
            const [kept] = await places.read('recent', []);
            ok(kept.handle !== handle && await kept.handle.isSameEntry(handle), 'read again, the same file');
            equal((await reopen(kept.handle, false))?.name, name + '.md', 'and read');
        }
    } finally {
        await folder?.removeEntry(name + '.md').catch(() => {});
        db?.close();
        indexedDB.deleteDatabase(name);
    }
});

test('AutoSave: the document in front saved once still for the delay, the wait begun again by a change or another ' +
    'tab (MaxMark\'s AutoSaveService.Tick)', () => {
    const still = new Stillness(10000), a = {}, b = {};
    equal(still.tick(a, 1, 0), false, 'first seen');
    equal(still.tick(a, 1, 9999), false, 'not yet');
    equal(still.tick(a, 1, 10000), true, 'still for ten seconds');
    equal(still.tick(a, 2, 11000), false, 'changed: the wait begins again');
    equal(still.tick(a, 2, 20999), false);
    equal(still.tick(b, 7, 21000), false, 'another tab in front');
    equal(still.tick(b, 7, 31000), true);
});

test('a file changed by another program: told by its time and length, gone where it was deleted or moved, nothing ' +
    'where it cannot be looked at (MaxMark\'s ExternalChanges)', async () => {
    let text = 'One.', time = 1000, error = null;
    const handle = {
        name: 'one.md',
        getFile: async () => {
            if (error) throw new DOMException('Not there', error);
            return new File([text], 'one.md', { lastModified: time });
        },
    };
    const read = await readFile(handle);
    equal([new TextDecoder().decode(read.bytes), read.stamp], ['One.', { lastModified: 1000, size: 4 }]);
    ok(sameStamp(await stampOf(handle), read.stamp), 'as it was read');
    time = 2000;
    ok(!sameStamp(await stampOf(handle), read.stamp), 'written again, the same length');
    [time, text] = [1000, 'Two..'];
    ok(!sameStamp(await stampOf(handle), read.stamp), 'another length, the same time');
    error = 'NotFoundError';
    equal(await stampOf(handle), { gone: true }, 'deleted or moved');
    ok(sameStamp({ gone: true }, { gone: true }) && !sameStamp({ gone: true }, read.stamp), 'gone, and gone still');
    error = 'NotAllowedError';
    equal(await stampOf(handle), null, 'not to be read now');
    ok(!sameStamp(null, read.stamp), 'nothing known');
});

test('Find\'s regular expressions: a pattern found within a paragraph, Match case and Whole word as ever, one that is none ' +
    'thrown; the replacement\'s groups as MaxMark\'s ($1, ${name}, $&, $$)', () => {
    const found = (text, term, options) =>
        findIn(text, term, { regex: true, ...options }).map((m) => text.slice(m.start, m.end));
    equal(found('a 12 b 345', '\\d+'), ['12', '345'], 'numbers');
    equal(found('color colour', 'colou?r'), ['color', 'colour'], 'both spellings');
    equal(found('Cat cat', 'cat', { matchCase: true }), ['cat'], 'Match case');
    equal(found('cats cat', 'cat', { wholeWord: true }), ['cat'], 'Whole word');
    equal(found('# a #', '^#'), ['#'], '^ the start of the paragraph');
    equal(found('abc', 'x*'), [], 'a match of nothing passed over');
    equal(findIn('a.b', '.', {}).length, 1, 'without it, the characters themselves');
    let error = null;
    try {
        findIn('x', '(', { regex: true });
    } catch (thrown) {
        error = thrown;
    }
    ok(error instanceof SyntaxError, 'a pattern that is none');
    const match = findIn('jane@example', '(\\w+)@(?<host>\\w+)', { regex: true })[0].match;
    equal(regexReplacement('$2: $1', match), 'example: jane', 'groups by number');
    equal(regexReplacement('${host} ($&) $$5 $9', match), 'example (jane@example) $5 $9', 'by name, the whole, a dollar');
    equal(regexReplacement('$10', match), 'jane0', 'the most digits that name a group');
});

test('Find in Files: every document\'s Markdown searched line by line, each match with its line and where the line begins ' +
    '(MaxMark\'s, here over the open tabs)', () => {
    const documents = [{ name: 'a.md', text: '# Title\r\n\r\nA **cat** and a cat.' }, { name: 'b.md', text: 'No dogs.' },
        { name: 'c.md', text: 'cat\ncatalog' }];
    const found = findInDocuments(documents, 'cat', {});
    equal(found.map((each) => [each.index, each.name, each.matches.length]), [[0, 'a.md', 2], [2, 'c.md', 2]],
        'the documents with a match, and how many');
    const first = found[0].matches[0];
    equal([first.line, first.text, first.start, first.end, first.offset], [2, 'A **cat** and a cat.', 4, 7, 9],
        'its line, as the raw view shows it, and where it begins, its line endings "\\n"');
    equal(findInDocuments(documents, 'cat', { wholeWord: true })[1].matches.length, 1, 'Whole word');
    equal(findInDocuments(documents, 'c.t', { regex: true }, 3).reduce((sum, each) => sum + each.matches.length, 0), 3,
        'a regular expression, and no more than the limit');
    let error = null;
    try {
        findInDocuments(documents, '[', { regex: true });
    } catch (thrown) {
        error = thrown;
    }
    ok(error instanceof SyntaxError, 'a pattern that is none, before anything is searched');
});

test('Export As a web page: the document\'s HTML in one page, its look in it, its title the front matter\'s or its first ' +
    'heading\'s (MaxMark\'s); the raw view printed as text', () => {
    equal(pageTitleOf('---\ntitle: "My notes"\n---\n\n# Heading', 'Heading', 'notes.md'), 'My notes', 'the front matter\'s');
    equal(pageTitleOf('# Heading\n\nText', 'Heading', 'notes.md'), 'Heading', 'else the first heading\'s');
    equal(pageTitleOf('Text', undefined, 'notes.md'), 'notes', 'else its name');
    const page = htmlPage('<h1>A &amp; B</h1>', 'A & <B>');
    ok(page.startsWith('<!DOCTYPE html>') && page.includes('<title>A &amp; &lt;B&gt;</title>'), 'its title, escaped');
    ok(page.includes('<style>') && page.includes('<article>\n<h1>A &amp; B</h1>\n</article>'), 'its look and its body');
    equal(printedMarkdown('**a** <b>'), '<pre>**a** &lt;b&gt;</pre>', 'the Markdown as text');
});
