// Text copied from a web page, Word or a mail program, pasted as Markdown (MaxPad's HtmlToMarkdownTests, its user's TO-DO
// "Paste Formatted Text as Markdown", 2026-12-03): the clipboard's HTML, read as forgivingly as a browser reads it and made
// plain where the programs that copy it say things their own way, written with the document's own markers.
import { test, equal } from './harness.js';
import { htmlToMarkdown, markdownFromClipboard, markersOf, htmlFragment, DEFAULT_MARKERS } from '../src/markdown/html.js';
import { parseMarkdown } from '../src/markdown/parser.js';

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
