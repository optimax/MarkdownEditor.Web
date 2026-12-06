// Text copied from a web page, Word or a mail program, pasted as Markdown (MaxPad's HtmlToMarkdownTests, its user's TO-DO
// "Paste Formatted Text as Markdown", 2026-12-03): the clipboard's HTML, read as forgivingly as a browser reads it and made
// plain where the programs that copy it say things their own way, written with the document's own markers.
import { test, equal } from './harness.js';
import { htmlToMarkdown, markdownFromClipboard, markersOf, htmlFragment, DEFAULT_MARKERS } from '../src/markdown/html.js';
import { parseMarkdown } from '../src/markdown/parser.js';
import { readableText, readableHtml } from '../src/markdown/readable.js';

// The clipboard's HTML as Windows has it, a header and the page round the fragment copied (Chrome gives a page the page
// with its comments, and no header).
const clipboardHtml = (fragment, source = null) =>
    'Version:0.9\r\nStartHTML:00000097\r\nEndHTML:00000300\r\nStartFragment:00000133\r\nEndFragment:00000250\r\n' +
    (source === null ? '' : 'SourceURL:' + source + '\r\n') +
    '<html><body>\r\n<!--StartFragment-->' + fragment + '<!--EndFragment-->\r\n</body>\r\n</html>';

test('a web page keeps its headings, emphasis, links, lists, quotes, code and tables', () => {
    const html =
        '<h2>Title</h2><p>Some <strong>bold</strong> and <em>italic</em>, <u>under</u> and <mark>marked</mark> with ' +
        'a <a href="https://example.com/a">link</a>.</p><ul><li>one</li><li>two<ol><li>nested</li></ol></li></ul>' +
        '<blockquote><p>Quoted</p></blockquote><pre>code\n  more</pre>' +
        '<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>';
    equal(htmlToMarkdown(html), [
        '## Title',
        '',
        'Some **bold** and *italic*, ++under++ and ==marked== with a [link](<https://example.com/a>).',
        '',
        '- one',
        '- two',
        '  1. nested',
        '',
        '> Quoted',
        '',
        '```',
        'code',
        '  more',
        '```',
        '',
        '| A | B |',
        '| --- | --- |',
        '| 1 | 2 |',
    ].join('\n'));
});

test('HTML that is not well-formed is read as a browser reads it', () => {
    // (ends left out, names in capitals, attributes without quotes, Word's o:p)
    const html = '<P CLASS=MsoNormal>One <B>bold<o:p></o:p></B><p>Two &amp; three<UL><LI>a<LI>b</UL><p>Four</b></i>';
    equal(htmlToMarkdown(html), 'One **bold**\n\nTwo & three\n\n- a\n- b\n\nFour');
});

test('the clipboard\'s fragment, its addresses made whole from the page it was copied from; a script\'s link its text', () => {
    const clipboard = clipboardHtml(
        '<p>See <a href="other.html">the other page</a>, <img src="/pic.png" alt="a picture"> and ' +
        '<a href="javascript:alert(1)">a script</a>.</p>',
        'https://example.com/docs/page.html');
    equal(markdownFromClipboard(clipboard, DEFAULT_MARKERS),
        'See [the other page](<https://example.com/docs/other.html>), ![a picture](<https://example.com/pic.png>) ' +
        'and a script.');
    equal(htmlFragment(clipboardHtml('<p>x</p>')), '<p>x</p>');
    equal(htmlFragment(''), null);
    equal(htmlFragment('<meta charset="utf-8"><b>x</b>'), '<meta charset="utf-8"><b>x</b>', 'no comments: all of it');
});

test('Google Docs: its styles are its emphasis, and the bold round all it copies is not', () => {
    const html =
        '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1234">' +
        '<h1 dir="ltr"><span style="font-size:20pt;font-weight:700;">Heading</span></h1>' +
        '<p dir="ltr"><span style="font-weight:400;">Plain, </span><span style="font-weight:700;">bold</span>' +
        '<span style="font-weight:400;">, </span><span style="font-style:italic;">italic</span>' +
        '<span style="font-weight:400;">, </span><span style="text-decoration:line-through;">struck</span>' +
        '<span style="font-weight:400;"> and a </span><a href="https://example.com/">' +
        '<span style="text-decoration:underline;">link</span></a></p>' +
        '<ul><li aria-level="1"><p><span>one</span></p></li>' +
        '<ul><li aria-level="2"><p><span>inner</span></p></li></ul></ul></b><br class="Apple-interchange-newline">';
    equal(markdownFromClipboard(clipboardHtml(html), DEFAULT_MARKERS),
        '# Heading\n\nPlain, **bold**, *italic*, ~~struck~~ and a [link](<https://example.com/>)\n\n- one\n  - inner');
});

test('Word\'s list paragraphs are lists', () => {
    const item = (list, level, marker, text) =>
        `<p class=MsoListParagraph style='text-indent:-.25in;mso-list:${list} level${level} lfo1'>` +
        "<![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>" + marker +
        "<span style='font:7.0pt \"Times New Roman\"'>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>" + text +
        '<o:p></o:p></p>\r\n';
    const html =
        '<p class=MsoNormal><b>Bold</b> text<o:p></o:p></p>\r\n' +
        item('l0', 1, '·', 'First') + item('l0', 2, 'o', 'Inner') + item('l0', 1, '·', 'Second') +
        '<p class=MsoNormal><o:p>&nbsp;</o:p></p>\r\n' +
        item('l1', 1, '3.', 'Third') + item('l1', 1, '4.', 'Fourth');
    equal(markdownFromClipboard(clipboardHtml(html), DEFAULT_MARKERS),
        '**Bold** text\n\n- First\n  - Inner\n- Second\n\n3. Third\n4. Fourth');
});

test('HTML whose elements say nothing plain text does not is not pasted as Markdown (VS Code\'s)', () => {
    const vsCode =
        '<div style="color: #cccccc;font-family: Consolas, \'Courier New\', monospace;white-space: pre;">' +
        '<div><span style="color: #569cd6;font-weight: bold;"># Title</span></div>' +
        '<div><span style="color: #cccccc;">Some </span>' +
        '<span style="font-weight: bold;">**bold**</span></div></div>';
    equal(markdownFromClipboard(clipboardHtml(vsCode), DEFAULT_MARKERS), null);
    equal(markdownFromClipboard(clipboardHtml('<p>Just words.</p>'), DEFAULT_MARKERS), null);
    equal(markdownFromClipboard(null, DEFAULT_MARKERS), null);
});

test('the document\'s own markers write its emphasis and lists; an _ inside a word is a *', () => {
    const markers = { emphasis: '_', strong: '_', bullet: '+', ordered: ')' };
    const html = '<p><b>Bold</b>, <i>italic</i>, foo<i>bar</i> and <b>baz</b>qux</p><ul><li>one</li></ul><ol><li>first</li></ol>';
    equal(htmlToMarkdown(html, markers), '__Bold__, _italic_, foo*bar* and **baz**qux\n\n+ one\n\n1) first');
});

test('a document\'s markers are the first of each kind it has, or MaxPad\'s', () => {
    equal(markersOf(parseMarkdown('Some __strong__, _em_ and *other*.\n\n* item\n\n- other\n\n1) one\n')),
        { emphasis: '_', strong: '_', bullet: '*', ordered: ')', flavor: 'maxmark' });
    equal(markersOf(parseMarkdown('Plain.\n')), DEFAULT_MARKERS);
    equal({ ...DEFAULT_MARKERS }, { emphasis: '*', strong: '*', bullet: '-', ordered: '.', flavor: 'maxmark' });
    equal(markersOf(parseMarkdown('---\nmarkdown: gfm\n---\n\nPlain.\n')).flavor, 'gfm', 'and its flavor');
});

test('a flavor writes only its own marks: the others\' text as text, CommonMark\'s table as paragraphs', () => {
    // (MaxPad's a8d914b, "Markdown Flavor", part 2)
    const html = '<p><mark>m</mark> <u>u</u> <s>s</s> x<sup>2</sup> H<sub>2</sub>O</p>';
    const gfm = { ...DEFAULT_MARKERS, flavor: 'gfm' }, commonmark = { ...DEFAULT_MARKERS, flavor: 'commonmark' };
    equal(htmlToMarkdown(html, DEFAULT_MARKERS), '==m== ++u++ ~~s~~ x^2^ H~2~O', 'MaxPad\'s own: every mark');
    equal(htmlToMarkdown(html, gfm), 'm u ~~s~~ x2 H2O', 'GitHub\'s: strikethrough alone');
    equal(htmlToMarkdown(html, commonmark), 'm u s x2 H2O', 'CommonMark\'s: none');
    const table = '<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table>';
    equal(htmlToMarkdown(table, gfm), '| a | b |\n| --- | --- |\n| 1 | 2 |');
    equal(htmlToMarkdown(table, commonmark), 'a | b\n\n1 | 2', 'no tables: a paragraph a row');
});

test('what would be syntax is escaped, and so is what would begin a block', () => {
    equal(htmlToMarkdown('<p>a*b_c [d] &lt;e> 1 + 1 == 2, C++</p><p>- not an item</p><p>1. not one either</p>' +
        '<p># nor a heading</p>'),
        'a\\*b\\_c \\[d\\] \\<e> 1 + 1 \\=\\= 2, C\\+\\+\n\n\\- not an item\n\n1\\. not one either\n\n\\# nor a heading');
    equal(htmlToMarkdown('<p>a<br>b<br></p><p><code>x`y</code></p>'), 'a\\\nb\n\n``x`y``');
    equal(htmlToMarkdown('<script>alert(1)</script><style>p{}</style><p>kept</p>'), 'kept');
});

// A copy that reads right (MaxPad's 7426d9d, its DocumentExport.ReadableTextOf and ClipboardHtmlOf): what Copy puts on the
// clipboard beside the Markdown, the text as it reads and the same as HTML.
const COPIED = [
    '---', 'title: x', '---', '# Title', '',
    'Some **bold**, `code` and a [link](https://example.com).', 'Next line\\', 'broken', '',
    '- one', '- two', '  1. nested', '', '- [x] done', '', '> Quoted', '',
    '```js', 'let a;', '```', '',
    '| A | B |', '| :-- | --: |', '| 1 | 2 |', '',
    '![pic](p.png)', '', '---', '', 'End',
].join('\n');

test('a copy\'s text as it reads: a paragraph a line, items after their bullets, cells between tabs, no front matter', () => {
    equal(readableText(COPIED).split('\n'), [
        'Title', 'Some bold, code and a link. Next line', 'broken', '• one', '• two', '1. nested', 'done',
        'Quoted', 'let a;', 'A\tB', '1\t2', '', '', 'End',
    ]);
    equal(readableText('3) three\n4) four'), '3. three\n4. four', 'a number as MaxPad writes it');
    equal(readableText('a ==b== ~c~'), 'a b c', 'MaxPad\'s marks');
    equal(readableText('a ==b== ~c~', 'commonmark'), 'a ==b== ~c~', 'not in CommonMark, whose document says so');
});

test('a copy\'s HTML: headings, lists, quotes, code, tables, pictures and rules as their elements, for mail and Word', () => {
    const cell = (tag, align, text) => `<${tag} style="border: 1px solid #999; padding: 2px 6px; text-align: ${align}">` +
        `${text}</${tag}>`;
    equal(readableHtml(COPIED), '<h1>Title</h1>' +
        '<p>Some <strong>bold</strong>, <code>code</code> and a <a href="https://example.com">link</a>. Next line<br>' +
        'broken</p><ul><li>one</li><li>two<ol><li>nested</li></ol></li>' +
        '<li style="list-style-type: none"><input type="checkbox" disabled checked> done</li></ul>' +
        '<blockquote style="border-left: 3px solid #ccc; margin-left: 0; padding-left: 12px"><p>Quoted</p></blockquote>' +
        '<pre><code>let a;</code></pre>' +
        '<table style="border-collapse: collapse"><tr>' + cell('th', 'left', 'A') + cell('th', 'right', 'B') + '</tr>' +
        '<tr>' + cell('td', 'left', '1') + cell('td', 'right', '2') + '</tr></table>' +
        '<p><img src="p.png" alt="pic" style="max-width: 100%"></p><hr><p>End</p>');
    equal(readableHtml('5. five\n\n   more\n6. six'), '<ol start="5"><li><p>five</p><p>more</p></li><li>six</li></ol>',
        'a list that starts at 5; an item of two paragraphs');
    equal(readableHtml('a ==b== ++c++ ~~d~~ ~e~ ^f^ *g* <br> & "q"'),
        '<p>a <mark>b</mark> <u>c</u> <s>d</s> <sub>e</sub> <sup>f</sup> <em>g</em> &lt;br&gt; &amp; &quot;q&quot;</p>',
        'formats as their elements; HTML written in the text is text, as the view shows it');
    equal(readableHtml('![p](p.png) [l](doc.md "T")', { base: 'https://example.com/docs/' }),
        '<p><img src="https://example.com/docs/p.png" alt="p" style="max-width: 100%"> ' +
        '<a href="https://example.com/docs/doc.md" title="T">l</a></p>', 'relative addresses read from the base');
    equal(htmlToMarkdown(readableHtml('## Title\n\nSome **bold** and a [link](https://example.com).\n\n- one\n- two')),
        '## Title\n\nSome **bold** and a [link](<https://example.com>).\n\n- one\n- two', 'and read back as Markdown');
});

test('a copy\'s HTML: a callout a box of its color with its title, as the view draws it', () => {
    // (MaxPad's a49e6d3: printing, PDF and the exports, and a copy that reads right)
    equal(readableHtml('> [!tip] Save often\n> AutoSave.\n\n> [!NOTE]\n> x'),
        '<div style="border-left: 3px solid rgb(0, 191, 188); background-color: #e6f9f8; padding: 6px 12px; margin: 8px 0">' +
        '<p style="margin: 0 0 4px; font-weight: bold; color: rgb(0, 191, 188)">Save often</p><p>AutoSave.</p></div>' +
        '<div style="border-left: 3px solid rgb(8, 109, 221); background-color: #e6f0fc; padding: 6px 12px; margin: 8px 0">' +
        '<p style="margin: 0 0 4px; font-weight: bold; color: rgb(8, 109, 221)">Note</p><p>x</p></div>');
    equal(readableText('> [!tip] Save often\n> AutoSave.'), 'Save often\nAutoSave.', 'as it reads: its title and its text');
});

test('a copy leaves comments out: the writer\'s own, as printing and the exports do (MaxPad\'s 2016c20)', () => {
    const source = 'a %%b%% c <!-- d --> e\n\n%%\nhidden\n%%\n\nend';
    equal(readableText(source), 'a  c  e\nend');
    equal(readableHtml(source), '<p>a  c  e</p><p>end</p>');
});

test('a copy\'s footnotes: the references their numbers, the notes at the end in their order (MaxPad\'s 8d0b9e4)', () => {
    const source = 'A[^b] and B[^a].\n\n[^a]: Note a.\n\n    More of a.\n\n[^b]: Note b.\n\n[^u]: Uncited.\n\nEnd.';
    equal(readableText(source), 'A1 and B2.\nUncited.\nEnd.\n\n1. Note b.\n2. Note a.\nMore of a.');
    equal(readableHtml(source), '<p>A<sup>1</sup> and B<sup>2</sup>.</p><p>Uncited.</p><p>End.</p><hr><ol>' +
        '<li value="1"><p>Note b.</p></li><li value="2"><p>Note a.</p><p>More of a.</p></li></ol>');
});

test('a copy\'s Obsidian links: what they show, a link to the note\'s file (MaxPad\'s 13c3af3 and dd39c30)', () => {
    equal(readableText('See [[Notes#Plan]] and [[#Plan|the plan]].'), 'See Notes > Plan and the plan.');
    equal(readableHtml('See [[Notes#Plan]].'), '<p>See <a href="Notes.md#plan">Notes &gt; Plan</a>.</p>');
    equal(readableHtml('[[#Plan|the plan]] [[Notes|n]] [[Notes#^sum]] [[#^sum]] [[#!!]]'),
        '<p><a href="#plan">the plan</a> <a href="Notes.md">n</a> <a href="Notes.md">Notes &gt; ^sum</a> ^sum !!</p>',
        'a heading of this document by its slug; a block its note\'s file alone; this document\'s block, and a ' +
        'heading with no slug, their text alone');
    equal(readableHtml('[[My Notes#Plan]]', { base: 'https://example.com/docs/' }),
        '<p><a href="https://example.com/docs/My%20Notes.md#plan">My Notes &gt; Plan</a></p>', 'read from the base');
    equal(readableHtml('a ![[p.png|300]]'), '<p>a <img src="p.png" alt="" width="300" style="max-width: 100%"></p>',
        'an Obsidian picture at its size');
});
