// The projection: what the view shows of a source, and the map between them. A paragraph is written as its text with
// ⟦hidden⟧ syntax, as MaxPad.Projection's RevealTests write theirs.
import { test, equal, ok } from './harness.js';
import { parseMarkdown } from '../src/markdown/parser.js';
import { project, viewRunsOf } from '../src/markdown/projection.js';
import { htmlImage } from '../src/markdown/htmlImage.js';
import {
    CodeHighlighter, highlighterFor, languageNameIn, CodeLanguages, parseCodeLanguage, builtInLanguageFiles,
} from '../src/markdown/highlighting.js';
import { BUILT_IN_LANGUAGES } from '../src/markdown/codeLanguages.js';

const projected = (source, caret = null) => {
    const doc = parseMarkdown(source);
    const projection = project(doc);
    return projection.paragraphs.map((p) => {
        const { runs } = viewRunsOf(p, caret, doc);
        // (⟦hidden⟧, and ⟨concealed⟩: there, keeping its line's height, but drawn in no ink)
        const write = (run) => {
            if (run.hidden) return `⟦${run.text}⟧`;
            return run.styleId?.includes('concealed') ? `⟨${run.text}⟩` : run.text;
        };
        return runs.map(write).join('');
    });
};

const styles = (source) => project(parseMarkdown(source)).paragraphs.map((p) => p.styleId);

test('blank lines: the first separates, each further one is an empty paragraph', () => {
    equal(projected('a\n\nb'), ['a', 'b']);
    equal(projected('a\n\n\nb'), ['a', '', 'b']);
    equal(projected('a\n'), ['a']);
    equal(projected('a\n\n'), ['a', '']);
    equal(projected(''), ['']);
    equal(projected('\n\na'), ['', '', 'a']);
    equal(projected('> a\n>\n>'), ['⟦> ⟧a', '⟨>⟩']);
    equal(projected('-'), ['⟨-⟩']);
    equal(projected('##'), ['⟨##⟩'], 'an empty heading keeps its line');
    // (a picture alone has its line, the picture's: its syntax is hidden, not kept at its size, so that a long address
    // makes the paragraph no taller -- found with WebMark's tour, 2026-12-06)
    const long = `![a](data:image/svg+xml,${'x'.repeat(400)})`;
    equal(projected(long), [`⟦!⟧⟦${long.slice(1)}⟧`], 'a picture alone: hidden');
    equal(projected('<img src="y.png">'), ['⟦<⟧⟦img src="y.png">⟧'], 'an img element alone too');
    equal(projected('- ![a](p.png)'), ['⟦- ⟧⟦!⟧⟦[a](p.png)⟧'], 'and in an item');
});

test('an img element alone is a picture at its size, in a line of text or as a block of one line (MaxPad\'s cases)', () => {
    // (its user's "A Picture's Own Size", (b): <img src="chart.png" alt="Chart" width="320">)
    const parsed = (html) => {
        const picture = htmlImage(html);
        return picture && [picture.src, picture.alt, picture.title, picture.width, picture.height];
    };
    equal(parsed('<img src="a.png" alt="A &amp; B" title="tip" width="320">'), ['a.png', 'A & B', 'tip', 320, null]);
    equal(parsed('<IMG SRC=a.png WIDTH=320px HEIGHT=50 />'), ['a.png', null, null, 320, 50]);
    equal(parsed('  <img src=\'b c.png\' height="50%">\n'), ['b c.png', null, null, null, null], 'a percentage is none');
    for (const html of ['<img alt="no address">', '<img src="a.png"> and text', '<p><img src="a.png"></p>',
        '<image src="a.png">']) equal(parsed(html), null, html);
    const written = '<img src="a.png" width="9">';
    const { srcStart, srcEnd } = htmlImage(written);
    equal(written.slice(srcStart, srcEnd), '"a.png"', 'where its src is written');
    const pictures = (source) => {
        const doc = parseMarkdown(source);
        return project(doc).paragraphs.map((p) => [p.kind, p.styleId,
            viewRunsOf(p, null, doc).runs.filter((run) => run.image).map(({ image }) => [image.src, image.width, image.height])]);
    };
    equal(projected('a <img src="y.png" alt="why" width="100"> b'), ['a ⟦<⟧⟦img src="y.png" alt="why" width="100">⟧ b']);
    equal(pictures('a <img src="y.png" alt="why" width="100"> b'), [['paragraph', 'p', [['y.png', 100, null]]]]);
    equal(pictures('<img src="y.png"> '), [['paragraph', 'image', [['y.png', null, null]]]], 'alone: a picture paragraph');
    equal(pictures('Text.\n\n<img src="y.png" height="40">\n'),
        [['paragraph', 'p', []], ['paragraph', 'image', [['y.png', null, 40]]]], 'a block of one: a picture paragraph');
    equal(projected('Text.\n\n<img src="y.png" height="40">\n')[1], '⟦<⟧⟦img src="y.png" height="40">⟧');
    equal(pictures('<div>x</div>\n\n<img src="y.png">\ntwo lines\n').map(([kind, , images]) => [kind, images.length]),
        [['html', 0], ['html', 0], ['html', 0]], 'other HTML as it is written');
});

test('==highlight== and ++underline++ are styled so, their marks hidden', () => {
    const doc = parseMarkdown('a ==h== ++u++ ==a ++b++==');
    const [p] = project(doc).paragraphs;
    const runs = viewRunsOf(p, null, doc).runs.filter((run) => !run.hidden && run.styleId).map((run) => [run.text, run.styleId]);
    equal(runs, [['h', 'highlight'], ['u', 'underline'], ['a ', 'highlight'], ['b', 'highlight+underline']]);
    equal(projected('a ==h== ++u++'), ['a ⟦==⟧h⟦==⟧ ⟦++⟧u⟦++⟧']);
});

test('syntax is hidden, and shown at the caret', () => {
    equal(projected('# Title'), ['⟦# ⟧Title']);
    equal(projected('a **b** c'), ['a ⟦**⟧b⟦**⟧ c']);
    equal(projected('a **b** c', 3), ['a **b** c']);
    equal(projected('a **b** c', 0), ['a ⟦**⟧b⟦**⟧ c']);
    equal(projected('[x](http://y)'), ['⟦[⟧x⟦](http://y)⟧']);
    // (a code span's padding is its syntax: hidden with its backticks, and shown with them at the caret)
    equal(projected('x `` `tick` `` y'), ['x ⟦`` ⟧`tick`⟦ ``⟧ y']);
    equal(projected('x `` `tick` `` y', 6), ['x `` `tick` `` y']);
    equal(projected('` a` `  `'), ['⟦`⟧ a⟦`⟧ ⟦`⟧  ⟦`⟧']);
    // (a code span, or an HTML tag, over a line ending: what the next line starts with stays hidden, as anywhere in the
    // paragraph, and the line ending in the code is a space)
    equal(projected('> ``a\n> b``'), ['⟦> ``⟧a ⟦> ⟧b⟦``⟧']);
    equal(projected('- x `a\n  b` y'), ['⟦- ⟧x ⟦`⟧a ⟦  ⟧b⟦`⟧ y']);
    equal(projected('`a\nb`'), ['⟦`⟧a b⟦`⟧']);
    const tag = projected('> x <b\n> id="a"> y').map((text) => text.replace(String.fromCharCode(0x2028), '↵'));
    equal(tag, ['⟦> ⟧x <b↵⟦> ⟧id="a"> y'], 'a break of the view where the tag\'s line ends');
    equal(projected('a\\*b'), ['a⟦\\⟧*b']);
    equal(projected('> a\n> b'), ['⟦> ⟧a ⟦> ⟧b']);
});

test('styles of paragraphs', () => {
    equal(styles('# a\n\np\n\n> q\n\n- b\n\n1. n\n\n- [ ] t'), ['h1', 'p', 'p.q1', 'bullet.l1', 'list.l1', 'check.l1']);
    equal(styles('```\nx\n```'), ['code-fence', 'code', 'code-fence-close']);
    equal(styles('---'), ['hr']);
    equal(styles('| a |\n|---|\n| b |'), ['table-header', 'table-cell']);
});

test('an empty item of a list has the style and the marker of the items beside it', () => {
    // (it was a level deeper, `list.l2` in a list of `list.l1`, until something was typed in it: drawn further in, and
    // a bullet with the next level's mark)
    equal(styles('1. a\n2. \n3. c'), ['list.l1', 'list.l1', 'list.l1']);
    equal(styles('1. a\n2.\n3. c'), ['list.l1', 'list.l1', 'list.l1']);
    equal(styles('- a\n- '), ['bullet.l1', 'bullet.l1']);
    equal(styles('- a\n  - b\n  - '), ['bullet.l1', 'bullet.l2', 'bullet.l2']);
    equal(styles('> 1. a\n> 2. '), ['list.q1.l1', 'list.q1.l1']);
    const markers = (source) => project(parseMarkdown(source)).paragraphs.map((p) => p.listMarker);
    equal(markers('1. a\n2. \n3. c'), ['1.', '2.', '3.']);
    const bullets = markers('- a\n- \n  - b\n  - ');
    equal([bullets[1] === bullets[0], bullets[3] === bullets[2], bullets[2] === bullets[0]], [true, true, false]);
});

test('an empty line between two items of a list is a plain empty paragraph, unless indented as the item\'s text', () => {
    // (text typed on it ends every list: MaxPad's ProjectBlankLinesIn, its "BUG: List Persists". It was the list's,
    // drawn further in, and went to the margin when something was typed in it: Enter twice in the middle of a list)
    equal(styles('1. a\n2. b\n\n\n3. c'), ['list.l1', 'list.l1', 'blank', 'list.l1']);
    equal(styles('- a\n\n\n\n- b'), ['bullet.l1', 'blank', 'blank', 'bullet.l1']);
    equal(styles('- a\n  - b\n\n\n  - c'), ['bullet.l1', 'bullet.l2', 'blank', 'bullet.l2']);
    equal(styles('- a\n  - b\n\n\n- c'), ['bullet.l1', 'bullet.l2', 'blank', 'bullet.l1']);
    equal(styles('1. a\n\n  \n2. b'), ['list.l1', 'blank', 'list.l1'], 'two spaces do not reach the text after "1. "');
    // (white space that reaches the text of the outermost item: a paragraph of the list still)
    equal(styles('1. a\n\n   \n2. b'), ['list.l1', 'list.l1', 'list.l1']);
    equal(styles('- a\n  - b\n\n  \n  - c'), ['bullet.l1', 'bullet.l2', 'bullet.l2', 'bullet.l2']);
    // (between two blocks of one item it is the item's; after a list it is plain, as ever)
    equal(styles('- a\n\n\n  b'), ['bullet.l1', 'bullet.l1', 'bullet.l1']);
    equal(styles('- a\n\n\nb'), ['bullet.l1', 'blank', 'p']);
});

test('every paragraph is its stretch of the source', () => {
    const source = '# T\n\n> q *e*\n> r\n\n- a\n  - b\n\n```js\nx\n```\n\n| a | b |\n|---|---|\n| 1 |\n\n---\n\n\ntext';
    const doc = parseMarkdown(source);
    const projection = project(doc);
    let last = -1;
    for (const p of projection.paragraphs) {
        equal(p.text.length, p.end - p.start, `the text of "${p.text}" is as long as its source`);
        ok(p.start > last || (p.start === last && p.length === 0), 'in the order of the source');
        last = p.start;
        for (let i = 0; i <= p.length; i++) {
            const view = projection.toView(p.start + i);
            const back = projection.toSource(view);
            equal(back, p.start + i, 'a position goes to the view and back');
        }
    }
});

test('list markers', () => {
    const doc = parseMarkdown('- a\n  - b\n\n3. c\n4. d');
    const markers = project(doc).paragraphs.map((p) => p.listMarker);
    equal(markers, ['•', '◦', '3.', '4.']);
    const first = project(doc).paragraphs[0];
    equal(viewRunsOf(first, 2, doc).listMarker, null, 'the caret on the item shows its own marker instead');
    equal(viewRunsOf(first, 2, doc).markerTextLength, 2);
});

test('in a list item, what the containers put at the start of a line, shown, hangs left of the text', () => {
    // (the item's text stays where it is with the caret on a line that goes on, as it does with the caret on the item's
    // own line, whose marker hangs: the user's "Indenting after a line break", 2026-12-12)
    const hung = (source, word) => {
        const doc = parseMarkdown(source);
        const caret = source.indexOf(word) + 1;
        const p = project(doc).paragraphs.find((q) => caret >= q.start && caret <= q.end);
        return viewRunsOf(p, caret, doc).runs.filter((run) => run.hang).map((run) => run.text);
    };
    equal(hung('1. one\\\n   two', 'two'), ['   '], 'after a hard break');
    equal(hung('1. one\\\n   two', 'one'), [], 'not the item\'s own marker, which hangs as markerTextLength, nor what ' +
        'is not shown');
    equal(hung('- one\n\n  two', 'two'), ['  '], 'the item\'s next paragraph');
    equal(hung('- one\n  two', 'two'), [], 'not after a line ending in the line, which is no line of the view');
    equal(hung('- a\n\n      code', 'code'), ['  '], 'the item\'s indentation, not the code\'s own');
    equal(hung('- a\n  ```\n  x\n  ```', 'x'), ['  '], 'a line of fenced code');
    equal(hung('- > one\\\n  > two', 'two'), ['  > '], 'a quote\'s marker in the item, as on its first line');
    equal(hung('> - one\\\n>   two', 'two'), ['>   ']);
    equal(hung('  1. a\n     - one\\\n       two', 'two'), ['       '], 'a nested item');
    equal(hung('> one\\\n> two', 'two'), [], 'in no item: a quote\'s marker does not hang');
    equal(hung('one\\\n   two', 'two'), [], 'nor the spaces a paragraph\'s line starts with');
    const doc = parseMarkdown('- one\\\n  two');
    equal(viewRunsOf(project(doc).paragraphs[0], 9, doc).runs.map((run) => run.text).join(''),
        project(doc).paragraphs[0].text, 'the runs say the paragraph\'s text');
});

test('in a list item, the white space a line starts with after a soft break stays hidden with the caret on the line', () => {
    // (shown, it opened a gap in the middle of the line: the user's answer (b) of 2026-12-12)
    const at = (source, word) => projected(source, source.indexOf(word) + 1);
    equal(at('- a\n\n  second\n  soft', 'soft')[1], '⟦  ⟧second ⟦  ⟧soft');
    equal(at('- a\n  b', 'b')[0], '⟦- ⟧a ⟦  ⟧b');
    equal(at('1. a\n      b', 'b')[0], '⟦1. ⟧a ⟦      ⟧b', 'spaces beyond the item\'s indentation too');
    equal(at('- `a\n  b`', 'b')[0], '⟦- ⟧`a ⟦  ⟧b`', 'in a code span that runs over the line ending');
    equal(at('- > a\n  > b', 'b')[0], '⟦- > ⟧a   > b', 'a quote\'s marker still shows');
    equal(at('> a\n> b', 'b')[0], '⟦> ⟧a > b', 'and so does a quote\'s in no item');
    equal(at('- a\\\n  b', 'b')[0], '⟦- ⟧a⟦\\⟧' + String.fromCharCode(0x2028) + '  b', 'after a line break it shows, and hangs');
});

test('a picture\'s alt is its description\'s plain text: no syntax, no escapes', () => {
    const alt = (source) => project(parseMarkdown(source)).paragraphs[0].runs.find((run) => run.image).image.alt;
    equal(alt('![a cat](x.png)'), 'a cat');
    equal(alt('![a \\] b](x)'), 'a ] b');
    equal(alt('![**bold** and `code`, *em*](x)'), 'bold and code, em');
    equal(alt('![a [link](u) and ![inner](i)](x)'), 'a link and inner');
    equal(alt('![one\ntwo](x)'), 'one two');
    equal(alt('![](x)'), '');
});

test('callouts: the title after its kind\'s icon, the marker syntax of its line; the box from the first paragraph to the ' +
    'last', () => {
    // (MaxPad's projection CalloutTests, its 3ac9bc3)
    const shown = (p, doc, caret = null) => viewRunsOf(p, caret, doc).runs.filter((run) => !run.hidden)
        .map((run) => run.text).join('');
    const icon = String.fromCharCode(0x2003);
    const doc = parseMarkdown('> [!tip] Save often\n> text\n>\n> more\n\nafter');
    const paragraphs = project(doc).paragraphs;
    equal(paragraphs.map((p) => p.styleId), ['callout.q1.ctip^', 'p.q1.ctip', 'p.q1.ctip_', 'p']);
    equal([paragraphs[0].listMarker, shown(paragraphs[0], doc)], [icon, 'Save often'], 'the icon\'s room, the title');
    equal([viewRunsOf(paragraphs[0], 12, doc).listMarker, shown(paragraphs[0], doc, 12)], [icon, '> [!tip] Save often'],
        'the caret on its line: the marker shown, the icon kept');
    const untitled = parseMarkdown('> [!NOTE]\n> x');
    equal(shown(project(untitled).paragraphs[0], untitled), 'Note', 'no title: the kind\'s name, as Obsidian writes it');
    equal(project(parseMarkdown('> [!faq]\n> x')).paragraphs[1].styleId, 'p.q1.cquestion_', 'another name of a kind');
    equal(project(parseMarkdown('> [!mine]')).paragraphs[0].styleId, 'callout.q1.cnote^_', 'a kind not known: a note');
    equal(project(parseMarkdown('- > [!tip] T\n  > x')).paragraphs.map((p) => p.styleId),
        ['callout.q1.l1.ctip^', 'bullet.q1.l1.ctip_'], 'in a list item (its text the item\'s, as in a quote)');
});

test('a callout written "-" or "+" folds: its title heads its other paragraphs, and one written "-" starts folded', () => {
    // (MaxPad's projection CalloutTests.AFoldableCallout_HeadsItsText, its 68e57a0)
    const source = '> [!faq]- Q\n> a\n>\n> b\n>\n> > [!tip] inner\n> > c\n\n> [!tip]+ T\n> x\n\n> [!note] N\n> y';
    equal(project(parseMarkdown(source)).paragraphs.map((p) => [p.foldsNext ?? null, p.startsCollapsed ?? null]), [
        [4, true], [null, null], [null, null], [null, null], [null, null], [1, false], [null, null], [null, null],
        [null, null],
    ], 'the inner callout\'s paragraphs among the outer one\'s; one with no fold mark folds not');
});

test('footnotes: a note after its number, its marker syntax; a reference its number, raised, saying the note', () => {
    // (MaxPad's projection FootnoteTests, its d18836f)
    const doc = parseMarkdown('Text[^n].\n\n[^n]: The note.\n\n    More.\n\n[^u]: Uncited.');
    const paragraphs = project(doc).paragraphs;
    equal(paragraphs.map((p) => [p.styleId, p.listMarker]),
        [['p', null], ['footnote', '1'], ['footnote', null], ['footnote', null]]);
    const shown = (p) => viewRunsOf(p, null, doc).runs.filter((run) => !run.hidden).map((run) => run.text).join('');
    equal(paragraphs.map(shown), ['Text.', 'The note.', 'More.', 'Uncited.'], 'the syntax hidden');
    const note = paragraphs[0].runs.find((run) => run.note)?.note;
    equal([note?.number, note?.text], [1, 'The note.\nMore.'], 'the reference: its number, and its note\'s text');
});

test('comments: their text in the comment look, their delimiters syntax; a block of them a paragraph a line', () => {
    // (MaxPad's projection CommentTests, its 2016c20)
    const doc = parseMarkdown('a %%b%% and <!-- c --> d\n\n%%\nx\n%%\n\n<!--\ny\n-->');
    const paragraphs = project(doc).paragraphs;
    equal(paragraphs.map((p) => p.styleId), ['p', 'comment', 'comment', 'comment', 'comment', 'comment', 'comment']);
    const runs = viewRunsOf(paragraphs[0], null, doc).runs.filter((run) => !run.hidden);
    equal(runs.map((run) => [run.text, run.styleId]), [['a ', null], ['b', 'comment'], [' and ', null], [' c ', 'comment'],
        [' d', null]]);
    const shown = (p) => viewRunsOf(p, null, doc).runs.filter((run) => !run.hidden).map((run) => run.text).join('');
    equal(paragraphs.slice(1).map(shown), ['', 'x', '', '', 'y', ''], 'the delimiters\' lines all syntax');
});

test('lists folded: an item with something under it heads the rest of it, its mark shown while folded or pointed at', () => {
    // (MaxPad's FoldItem, its 2002e12)
    const doc = parseMarkdown('- one\n  - two\n  - three\n\n  more of one\n\n- four\n- five\n  > quoted\n\nafter');
    const paragraphs = project(doc).paragraphs;
    equal(paragraphs.map((p) => [p.runs.filter((run) => run.owner === null).map((run) => run.text).join(''),
        p.foldsNext ?? 0, p.foldMark ?? null]), [
        ['one', 3, 'hover'], ['two', 0, 'hover'], ['three', 0, 'hover'], ['more of one', 0, null], ['four', 0, 'hover'],
        ['five', 1, 'hover'], ['quoted', 0, null], ['after', 0, null],
    ], 'one folds two, three and its paragraph; five its quote; four nothing');
});

test('Obsidian\'s pictures: "![[picture.png|300]]" a picture at its size, in MaxPad\'s flavor (its 48ad6f7)', () => {
    const picture = (source) => project(parseMarkdown(source)).paragraphs[0].runs.find((run) => run.image)?.image ?? null;
    equal([picture('![[pics/a b.png|300]]')?.src, picture('![[pics/a b.png|300]]')?.width], ['pics/a b.png', 300]);
    equal([picture('![[c.jpg|120x80]]')?.width, picture('![[c.jpg|120x80]]')?.height], [120, 80]);
    equal(picture('![[d.webp]]')?.width, null, 'at its own size');
    equal(picture('![[Some note]]'), null, 'a note, no picture');
    equal(picture('---\nmarkdown: gfm\n---\n![[e.png]]'), null, 'not in GitHub\'s flavor');
});

test('Obsidian\'s links: "[[Note#Heading|text]]" its text, else its note and its headings, " > " between them, the ' +
    'rest syntax, in MaxPad\'s flavor (its 13c3af3)', () => {
    const shown = (source, caret = null) => {
        const doc = parseMarkdown(source);
        const p = project(doc).paragraphs.at(-1);
        return viewRunsOf(p, caret, doc).runs.map((run) => (run.before?.text ?? '') +
            (run.hidden ? `⟦${run.text}⟧` : run.text)).join('');
    };
    equal(shown('[[Notes]]'), '⟦[[⟧Notes⟦]]⟧');
    equal(shown('[[Notes|my notes]]'), '⟦[[Notes|⟧my notes⟦]]⟧');
    equal(shown('[[Notes#Plan]]'), '⟦[[⟧Notes > ⟦#⟧Plan⟦]]⟧', 'the " > " the view\'s own, before the "#"');
    equal(shown('[[Notes#^summary]]'), '⟦[[⟧Notes > ⟦#⟧^summary⟦]]⟧');
    equal(shown('[[#Plan]]'), '⟦[[#⟧Plan⟦]]⟧', 'a heading of this document, alone');
    equal(shown('[[Notes#Plan|  ]]'), '⟦[[⟧Notes > ⟦#⟧Plan⟦|  ]]⟧', 'a text of white space: none');
    equal(shown('a [[Notes#Plan]] b', 4), 'a [[Notes > #Plan]] b', 'the caret in it: its syntax');
    equal(shown('| [[N\\|t]] |\n| - |'), '⟦[[N\\|⟧t⟦]]⟧', 'in a table\'s cell, its bar "\\|"');
    for (const text of ['[[ ]]', '[[a\nb]]', '[[a[b]]', '[[a]', '`[[c]]`']) {
        ok(!project(parseMarkdown(text)).paragraphs.some((p) => p.runs.some((run) => run.link)), `no link: ${text}`);
    }
    equal(shown('---\nmarkdown: gfm\n---\n[[Notes]]'), '[[Notes]]', 'not in GitHub\'s flavor');
    const linkOf = (source) => project(parseMarkdown(source)).paragraphs[0].runs.find((run) => run.link)?.link;
    equal(linkOf('[[My Notes.md#The Plan!]]'), { target: 'My%20Notes.md#the-plan', title: null,
        wiki: { note: 'My Notes.md', heading: 'The Plan!', block: null }, headings: ['The Plan!'] },
        'its address a Markdown link\'s to the file (the user\'s answer (a)), Obsidian\'s names beside it');
    equal([linkOf('[[Notes#Part#Section]]').target, linkOf('[[Notes#^sum]]').target, linkOf('[[#^sum]]').target,
        linkOf('[[Notes|n]]').target], ['Notes.md#section', 'Notes.md#^sum', '#^sum', 'Notes.md']);
    const picture = project(parseMarkdown('![see [[Notes#Plan]]](p.png)')).paragraphs[0].runs.find((run) => run.image);
    equal(picture.image.alt, 'see Notes > Plan', 'a picture\'s description: what it shows');
});

test('highlighted code: a fenced block in the colors of its language, a line at a time, a span carried from line to ' +
    'line (MaxPad\'s CodeHighlighter and its languages)', () => {
    equal([languageNameIn(' cs'), languageNameIn('python extra'), languageNameIn('{.json}'), languageNameIn('')],
        ['cs', 'python', 'json', ''], 'the first word of the info string, braces and a dot taken off');
    ok(highlighterFor('CS') && highlighterFor('csharp') === highlighterFor('C#'), 'by its name or an alias, in any case');
    equal([highlighterFor('nope'), highlighterFor('')], [null, null], 'none for a language not known, or none named');
    for (const language of BUILT_IN_LANGUAGES) {
        const highlighter = new CodeHighlighter(language);
        ok(Array.isArray(highlighter.line('a = "b" // c 12', { open: -1 })), `${language.name}: its patterns compile`);
    }
    const cs = highlighterFor('cs');
    const text = (line, tokens) => tokens.map(({ start, length, token }) => [line.substr(start, length), token]);
    const line = 'var s = "a"; // note';
    const tokens = text(line, cs.line(line, { open: -1 }));
    ok(tokens.some(([t, k]) => t === '"a"' && k === 'string') && tokens.some(([t, k]) => t === '// note' && k === 'comment'),
        'a string and a comment');
    const state = { open: -1 };
    equal(text('x /* a', cs.line('x /* a', state)), [['/* a', 'comment']], 'a block comment begun');
    ok(state.open >= 0, 'and left open');
    equal(text('b */ y', cs.line('b */ y', state))[0], ['b */', 'comment'], 'carried to the next line, to its end');
    equal(state.open, -1, 'and closed');
    const parse = (source) => {
        const doc = parseMarkdown(source);
        return { doc, paragraphs: project(doc).paragraphs };
    };
    const js = parse('```js\nlet a = 1; // b\n```');
    ok(js.paragraphs[1].runs.some((run) => run.token === 'keyword' && run.text === 'let'), 'a run of a token');
    ok(viewRunsOf(js.paragraphs[1], null, js.doc).runs.some((run) => run.styleId === 'token-keyword'), 'its style');
    ok(!parse('    let a = 1;').paragraphs[0].runs.some((run) => run.token), 'not a block indented');
    ok(!parse('```\nlet a = 1;\n```').paragraphs[1].runs.some((run) => run.token), 'nor one that names no language');
});

test('languages of one\'s own: MaxPad\'s JSON form, its comments and trailing commas, what is no language said in ' +
    'MaxPad\'s words, the page\'s first and one of a built-in\'s name in its place (MaxPad\'s CodeLanguage and ' +
    'CodeLanguages)', () => {
    const toy = `{
  // MaxPad's manual's example, "Your own languages"
  "name": "Toy",
  "aliases": ["toy", "ty",],
  "ignoreCase": false,
  "spans": [ { "token": "comment", "begin": "/\\\\*", "end": "\\\\*/" } ],
  "rules": [
    { "token": "comment", "pattern": "//.*" },
    { "token": "string", "pattern": "\\"[^\\"]*\\"" }, /* a string, "with quotes" */
    { "token": "keyword", "words": ["if", "else", "return"] },
    { "token": "number", "pattern": "\\\\b\\\\d+\\\\b", "colour": "red" },
  ],
  "author": "someone",
}`;
    const language = parseCodeLanguage(toy);
    equal(language, {
        name: 'Toy', aliases: ['toy', 'ty'],
        rules: [{ token: 'comment', pattern: '//.*' }, { token: 'string', pattern: '"[^"]*"' },
            { token: 'keyword', words: ['if', 'else', 'return'] }, { token: 'number', pattern: '\\b\\d+\\b' }],
        spans: [{ token: 'comment', begin: '/\\*', end: '\\*/' }],
    }, 'read, comments and trailing commas passed over, what is not of a language left out');
    const thrown = (value) => {
        try {
            parseCodeLanguage(value);
            return null;
        } catch (error) {
            return [error.name, error.message];
        }
    };
    equal(thrown('{ "aliases": ["x"] }'), ['TypeError', 'A language needs a name.']);
    equal(thrown({ name: 'X', rules: [{ token: 'keyword' }] }),
        ['TypeError', 'Each rule needs a token, and a pattern or words.']);
    equal(thrown({ name: 'X', spans: [{ token: 'comment', begin: '/\\*' }] }),
        ['TypeError', 'Each span needs a token, a beginning and an end.']);
    equal(thrown('{ "name": "X", ')?.[0], 'TypeError', 'not JSON');
    equal(thrown({ name: 'X', rules: [{ token: 'keyword', pattern: '(' }] })?.[0], 'SyntaxError',
        'a pattern that is no regular expression');
    const languages = new CodeLanguages([toy, { name: 'c#', rules: [{ token: 'keyword', words: ['frob'] }] }]);
    const tokens = (info, line) => languages.find(info).line(line, { open: -1 }).map(({ start, length, token }) =>
        [line.substr(start, length), token]);
    equal(tokens('ty', 'if x return 12 // done'),
        [['if', 'keyword'], ['return', 'keyword'], ['12', 'number'], ['// done', 'comment']], 'the page\'s, by an alias');
    equal(tokens('C#', 'class frob'), [['frob', 'keyword']], 'one of a built-in\'s name (any case) in its place');
    equal(languages.find('cs'), null, 'the built-in one gone, its aliases with it');
    ok(languages.find('python') === highlighterFor('python'), 'the other built-in ones as they are');
    equal([languages.find('nope'), languages.find('')], [null, null]);
    const parse = (source) => {
        const doc = parseMarkdown(source);
        return project(doc, { languages }).paragraphs;
    };
    ok(parse('```toy\nreturn 1\n```')[1].runs.some((run) => run.token === 'keyword' && run.text === 'return'),
        'a block in the page\'s language');
    ok(!project(parseMarkdown('```toy\nreturn 1\n```')).paragraphs[1].runs.some((run) => run.token),
        'not without it');
    const files = builtInLanguageFiles();
    equal(files.length, 15);
    equal(files.slice(0, 3).map((file) => [file.fileName, file.language.name]),
        [['csharp.json', 'C#'], ['c.json', 'C++'], ['css.json', 'CSS']], 'in the order of their names, with their files');
    ok(files.every((file) => JSON.stringify(parseCodeLanguage(file.json)) ===
        JSON.stringify(parseCodeLanguage(file.language))),
        'each file\'s text read back the language it is');
    ok(files.find((file) => file.fileName === 'csharp.json').json.startsWith('{\n  "name": "C#",\n  "aliases": [\n'),
        'written as MaxPad\'s files are');
});
