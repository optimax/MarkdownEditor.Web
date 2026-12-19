import { test, equal, ok } from './harness.js';
import {
    parseMarkdown, flavorOf, flavorIn, withFlavor, flavorEdit, frontMatterOf, frontMatterEdit,
} from '../src/markdown/parser.js';
import { parseInlines } from '../src/markdown/inlines.js';

// The tree in short: each block as "type" or "type(detail)", containers with their children in brackets.
function shape(source) {
    const walk = (block) => {
        let name = block.type;
        if (block.type === 'heading') name += block.level + (block.setext ? 's' : '');
        if (block.type === 'list') name += block.ordered ? '(ol)' : '(ul)';
        if (block.type === 'code_block') name += block.fenced ? '(fenced)' : '(indented)';
        if (block.type === 'html_block') name += '(' + block.htmlType + ')';
        return block.children.length ? `${name}[${block.children.map(walk).join(',')}]` : name;
    };
    return parseMarkdown(source).root.children.map(walk).join(',');
}

// The inlines in short: "type:source" for each, children in brackets.
function inlines(text) {
    const walk = (node) => {
        const own = node.type + ':' + text.slice(node.start, node.end);
        return node.children && node.children.length ? `${own}[${node.children.map(walk).join(' | ')}]` : own;
    };
    return parseInlines(text).map(walk).join(' | ');
}

test('a front matter made to say a flavor: its line changed, added or taken out (MaxPad\'s FlavorTests, its aa59676)', () => {
    equal(withFlavor('title: X\n', 'gfm'), 'title: X\nmarkdown: gfm\n', 'added after its last line');
    equal(withFlavor('title: X\n\n', 'gfm'), 'title: X\nmarkdown: gfm\n', 'after its last line that is not empty');
    equal(withFlavor('', 'commonmark'), 'markdown: commonmark', 'an empty one: the line alone');
    equal(withFlavor('title: X\nmarkdown: gfm\nauthor: Y\n', 'commonmark'), 'title: X\nmarkdown: commonmark\nauthor: Y\n',
        'changed where it is');
    equal(withFlavor('title: X\nmarkdown: gfm\nauthor: Y\n', 'maxmark'), 'title: X\nauthor: Y\n', 'MaxPad\'s own: taken out');
    equal(withFlavor('title: X\n', 'maxmark'), 'title: X\n', 'and none to take out');
    // (the edit of the document: between the fences; a front matter made at the top, or taken out when left empty)
    const made = (source, flavor) => {
        const edit = flavorEdit(source, flavor);
        return edit && source.slice(0, edit.start) + edit.text + source.slice(edit.end);
    };
    equal(made('---\ntitle: X\n---\n\nText', 'gfm'), '---\ntitle: X\nmarkdown: gfm\n---\n\nText');
    equal(made('Text', 'commonmark'), '---\nmarkdown: commonmark\n---\n\nText', 'none: one at the top, a blank line after');
    equal(made('\nText', 'gfm'), '---\nmarkdown: gfm\n---\n\nText', 'no second blank line');
    equal(made('', 'gfm'), '---\nmarkdown: gfm\n---\n', 'an empty document');
    equal(made('---\nmarkdown: gfm\n---\n\n\nText', 'maxmark'), 'Text', 'left empty: taken out, with the blank lines');
    equal(made('---\ntitle: X\nmarkdown: gfm\n---\nText', 'maxmark'), '---\ntitle: X\n---\nText');
    equal([flavorEdit('---\nmarkdown: gfm\n---\nText', 'gfm'), flavorEdit('Text', 'maxmark')], [null, null],
        'what it says already: no edit');
    for (const flavor of ['gfm', 'commonmark', 'maxmark']) {
        equal(flavorOf(made('---\ntitle: X\n---\n\nText', flavor) ?? ''), flavor, `${flavor}: read back`);
    }
});

test('a document read in the flavor its front matter names (MaxPad\'s, markdown: gfm or commonmark)', () => {
    equal([flavorOf('---\nmarkdown: gfm\n---\nx'), flavorOf('---\ntitle: t\nmarkdown: "CommonMark"\n---\n'),
        flavorOf("---\nmarkdown: 'GFM'\n---"), flavorOf('---\nmarkdown: other\n---\nx'), flavorOf('markdown: gfm')],
        ['gfm', 'commonmark', 'gfm', 'maxmark', 'maxmark'], 'any case, bare or quoted; else MaxPad\'s own');
    equal([flavorOf('---\nmarkdown: gfm # for GitHub\n---\n'), flavorOf('---\nmarkdown: gfm2\n---\n'),
        flavorOf('---\n---\nmarkdown: gfm\n---\n'), flavorOf('---\nmarkdown: gfm\n'), flavorOf('---\n...\n---\nmarkdown: gfm')],
    ['gfm', 'maxmark', 'maxmark', 'maxmark', 'maxmark'],
    'a comment after it; a name it does not know; the front matter as the parser reads it: none after a rule, nor unclosed');
    const extras = '\n\n==h== ++u++ ~~s~~ ~b~ ^p^ *e*';
    const of = (flavor) => {
        const doc = parseMarkdown(`---\nmarkdown: ${flavor}\n---${extras}\n\n| a | b |\n| - | - |\n| 1 | 2 |`);
        const walk = (node) => node.type + (node.children?.length ? `[${node.children.map(walk).join(',')}]` : '');
        return [doc.flavor, doc.root.children.map((block) => block.type).join(','), doc.leaves[1].inlines.map(walk).join(',')];
    };
    equal(of('maxmark'), ['maxmark', 'front_matter,paragraph,table',
        'highlight[text],text,underline[text],text,strike[text],text,sub[text],text,sup[text],text,em[text]']);
    equal(of('gfm'), ['gfm', 'front_matter,paragraph,table', 'text,strike[text],text,em[text]'], 'GitHub\'s extensions');
    equal(of('commonmark'), ['commonmark', 'front_matter,paragraph,paragraph', 'text,em[text]'], 'none');
    equal([parseInlines('~a~ ~~b~~', null, 'gfm').map((node) => node.type)], [['text', 'strike']]);
});

test('paragraphs and headings', () => {
    equal(shape('a\nb\n\nc'), 'paragraph,paragraph');
    equal(shape('# A\ntext'), 'heading1,paragraph');
    equal(shape('A\n===\n\nB\n---'), 'heading1s,heading2s');
    equal(shape('###### six\n####### seven'), 'heading6,paragraph');
    equal(shape('#5 bolt'), 'paragraph');
});

test('thematic breaks and setext', () => {
    equal(shape('***\n- - -\n___'), 'thematic_break,thematic_break,thematic_break');
    equal(shape('a\n---'), 'heading2s');
    equal(shape('\n---'), 'thematic_break');
});

test('lists', () => {
    equal(shape('- a\n- b'), 'list(ul)[item[paragraph],item[paragraph]]');
    equal(shape('1. a\n2. b\n\n- c'), 'list(ol)[item[paragraph],item[paragraph]],list(ul)[item[paragraph]]');
    equal(shape('- a\n  - b\n- c'), 'list(ul)[item[paragraph,list(ul)[item[paragraph]]],item[paragraph]]');
    equal(shape('- a\n\n  b'), 'list(ul)[item[paragraph,paragraph]]');
    equal(shape('-\n- b'), 'list(ul)[item,item[paragraph]]');
    equal(shape('a\n2. b'), 'paragraph', 'only 1. interrupts a paragraph');
    equal(shape('a\n-'), 'heading2s', 'an empty item cannot interrupt a paragraph');
});

test('quotes and lazy lines', () => {
    equal(shape('> a\nb'), 'blockquote[paragraph]');
    equal(shape('> a\n>\n> b'), 'blockquote[paragraph,paragraph]');
    equal(shape('> # h\n> - x'), 'blockquote[heading1,list(ul)[item[paragraph]]]');
});

test('code', () => {
    equal(shape('```js\nlet a;\n```\ntext'), 'code_block(fenced),paragraph');
    equal(shape('    code\n\ntext'), 'code_block(indented),paragraph');
    const doc = parseMarkdown('```js\nlet a;\n\n```');
    const code = doc.root.children[0];
    equal(code.info, 'js');
    equal(code.lines.map((line) => line.line), [1, 2]);
    equal(code.fenceLines, [0, 3]);
    equal(shape('```\nnever closed\n# not a heading'), 'code_block(fenced)');
    equal(shape('> ```\n> a\n> ```'), 'blockquote[code_block(fenced)]');
});

test('html blocks', () => {
    equal(shape('<div>\n*a*\n</div>\n\ntext'), 'html_block(6),paragraph');
    equal(shape('<!-- c -->\ntext'), 'html_block(2),paragraph');
});

test('tables', () => {
    const doc = parseMarkdown('| a | b |\n|---|:-:|\n| 1 | 2 |\n3 | 4\n\nafter');
    const table = doc.root.children[0];
    equal(table.type, 'table');
    equal(table.alignments, [null, 'center']);
    equal(table.rows.length, 4);
    equal(table.rows[2].cells.map((cell) => doc.source.slice(cell.start, cell.end)), ['1', '2']);
    equal(table.rows[3].cells.map((cell) => doc.source.slice(cell.start, cell.end)), ['3', '4']);
    equal(doc.root.children[1].type, 'paragraph');
    equal(shape('a | b\n- | -'), 'table');
    equal(shape('a\n|-|-|'), 'paragraph', 'the header must have as many cells as the delimiter row');
    // (a code span that ends in a backslash: the backslash escapes nothing in it, and its backtick closes it, as
    // CommonMark and Markdig read it -- the user's "Support Tables", 2026-12-18; an escaped backtick opens none)
    const cells = (source, row) => {
        const leaf = parseMarkdown(source).root.children[0];
        return leaf.type !== 'table' ? leaf.type : leaf.rows[row].cells.map((cell) => source.slice(cell.start, cell.end));
    };
    const paths = '| Shared (`lib\\Shared\\`) | From (`lib\\Windows\\src\\`) | Notes |\n|---|---|---|\n' +
        '| `Core\\Component.cs` | `Core\\Component.cs` | `Link<T>` hub |';
    equal(cells(paths, 0), ['Shared (`lib\\Shared\\`)', 'From (`lib\\Windows\\src\\`)', 'Notes'], 'paths: the header');
    equal(cells(paths, 2), ['`Core\\Component.cs`', '`Core\\Component.cs`', '`Link<T>` hub'], 'paths: a row');
    equal(cells('| `a\\` | b |\n|---|---|\n| `\\` | `x\\` |', 2), ['`\\`', '`x\\`'], 'a code span of a backslash alone');
    equal(cells('| \\`a | b` |\n|---|---|', 0), ['\\`a', 'b`'], 'an escaped backtick: no code span');
    equal(cells('| `a|b` | c |\n|---|---|', 0), ['`a|b`', 'c'], 'a code span keeps its pipes, as Markdig\'s');
});

test('front matter and definitions', () => {
    equal(shape('---\ntitle: x\n---\n# h'), 'front_matter,heading1');
    equal(shape('[a]: /url\n\n[a]'), 'definitions,paragraph');
    equal(shape('[a]: /url\ntext'), 'definitions,paragraph');
    const doc = parseMarkdown('[Foo Bar]: /u "t"\n\n[foo bar]');
    equal(doc.definitions.get('FOO BAR'), { destination: '/u', title: 't' });
    equal(doc.leaves[1].inlines[0].type, 'link');
});

test('the marks of a line', () => {
    const doc = parseMarkdown('> - a\n>   b');
    equal(doc.lineMarks[0].map((m) => m.kind + ':' + doc.source.slice(m.start, m.end)), ['quote:> ', 'item:- ']);
    equal(doc.lineMarks[1].map((m) => m.kind + ':' + doc.source.slice(m.start, m.end)), ['quote:> ', 'indent:  ']);
});

test('emphasis', () => {
    equal(inlines('*a* **b**'), 'em:*a*[text:a] | text:  | strong:**b**[text:b]');
    equal(inlines('***a***'), 'em:***a***[strong:**a**[text:a]]');
    equal(inlines('*a **b** c*'), 'em:*a **b** c*[text:a  | strong:**b**[text:b] | text: c]');
    equal(inlines('a*b*c'), 'text:a | em:*b*[text:b] | text:c');
    equal(inlines('a_b_c'), 'text:a_b_c');
    equal(inlines('* a *'), 'text:* a *');
    equal(inlines('==h== ~~s~~ ~b~ ^p^'),
        'highlight:==h==[text:h] | text:  | strike:~~s~~[text:s] | text:  | sub:~b~[text:b] | text:  | sup:^p^[text:p]');
    equal(inlines('a = b'), 'text:a = b');
    // (==highlight== and ++underline++, as Markdig's "marked" and "inserted", Obsidian and Typora read them: MaxPad's
    // since its user's answer (b) of 2026-12-03, "as the others"; ==underline== before)
    equal(inlines('++u++ and ==h=='), 'underline:++u++[text:u] | text: and  | highlight:==h==[text:h]');
    equal(inlines('==a ++b++ c=='), 'highlight:==a ++b++ c==[text:a  | underline:++b++[text:b] | text: c]');
    equal(inlines('a + b, a++b++c'), 'text:a + b, a | underline:++b++[text:b] | text:c');
    equal(inlines('C++ and C++'), 'text:C++ and C++');
    equal(inlines('+a+'), 'text:+a+');
});

test('emphasis: openers that no closer meets are not searched again (a paragraph of them parses in a time linear)', () => {
    // (a closer that found no opener sets the bottom of the search for its kind; the rule of three keeps kinds apart)
    equal(inlines('*a_ *b_ c*'), 'text:*a_  | em:*b_ c*[text:b_ c]');
    equal(inlines('**a* b*'), 'em:**a* b*[em:*a*[text:a] | text: b]');
    equal(inlines('*a** b*'), 'em:*a*[text:a] | text:* b*');
    equal(inlines('_a* _b_'), 'text:_a*  | em:_b_[text:b]');
    equal(inlines('==a= ==b=='), 'text:==a=  | highlight:==b==[text:b]');
    equal(inlines('++a+ ++b++'), 'text:++a+  | underline:++b++[text:b]');
    const text = '**a* _b__ ~c~~ '.repeat(32000); // (480 KB in one paragraph: 4.4 s when each closer searched them all)
    const start = performance.now();
    parseInlines(text);
    const time = performance.now() - start;
    ok(time < 2000, `${Math.round(time)} ms`);
});

test('code, escapes, breaks', () => {
    equal(inlines('`a*b*` \\*'), 'code:`a*b*` | text:  | escape:\\*');
    equal(inlines('``a`b``'), 'code:``a`b``');
    equal(inlines('`a'), 'text:`a');
    equal(inlines('a  \nb\\\nc\nd'), 'text:a | hardbreak:  \n | text:b | hardbreak:\\\n | text:c | softbreak:\n | text:d');
});

test('a code span\'s content is without the space at each of its ends, as CommonMark reads it', () => {
    const content = (text) => {
        const node = parseInlines(text).find((each) => each.type === 'code');
        return text.slice(node.contentStart, node.contentEnd);
    };
    equal(content('`` `tick` ``'), '`tick`', 'the padding that lets a span begin and end with a backtick');
    equal(content('` a `'), 'a');
    equal(content('`  a  `'), ' a ', 'one space of each end');
    equal(content('` a`'), ' a', 'not at one end only');
    equal(content('`  `'), '  ', 'nor of a span that is all spaces');
    equal(content('``\ncode\n``'), 'code', 'a line ending is a space');
    equal(content('`a b`'), 'a b');
});

test('links and images', () => {
    equal(inlines('[a *b*](http://x "t") ![i](p.png)'),
        'link:[a *b*](http://x "t")[text:a  | em:*b*[text:b]] | text:  | image:![i](p.png)[text:i]');
    const [link] = parseInlines('[a](<b c> \'t\')');
    equal([link.destination, link.title], ['b c', 't']);
    equal(inlines('[a](b'), 'text:[a](b');
    equal(inlines('<http://x.y> <a@b.cd> <span>'), 'autolink:<http://x.y> | text:  | autolink:<a@b.cd> | text:  | html:<span>');
    equal(inlines('[a [b](c)](d)'), 'text:[a  | link:[b](c)[text:b] | text:](d)');
});

test('front matter: its YAML between the fences, and the edit that makes it what a page wants (MaxPad\'s ' +
    'FrontMatterSourceTests, its user\'s of 2026-09-22)', () => {
    equal(frontMatterOf('---\ntitle: x\n---\n\nBody'), 'title: x');
    equal(frontMatterOf('---\ntitle: x\nauthor: y\n---\n'), 'title: x\nauthor: y');
    equal(frontMatterOf('---\n\n---\n'), '', 'one empty line');
    equal([frontMatterOf('Body'), frontMatterOf('---\n---\nBody')], [null, null], 'none; nothing between, a rule');
    const made = (source, yaml) => {
        const edit = frontMatterEdit(source, yaml);
        return edit ? source.slice(0, edit.start) + edit.text + source.slice(edit.end) : null;
    };
    equal(made('---\ntitle: x\n---\n\nBody', 'title: y\r\nauthor: me\r\n'), '---\ntitle: y\nauthor: me\n---\n\nBody',
        'changed between its fences, in the document\'s line endings');
    equal(made('---\ntitle: x\n---\n\nBody', ''), 'Body', 'emptied: taken out, and the blank line after it');
    equal(made('---\ntitle: x\n---\n\nBody', '  \n '), 'Body', 'only white space: the same');
    equal(made('Body', 'title: x'), '---\ntitle: x\n---\n\nBody', 'none: put at the top, a blank line after it');
    equal(made('\nBody', 'title: x'), '---\ntitle: x\n---\n\nBody', 'the text\'s own blank line the one between');
    equal(made('', 'title: x'), '---\ntitle: x\n---\n');
    equal([made('Body', ''), made('Body', null), made('---\ntitle: x\n---\nBody', 'title: x\n')], [null, null, null],
        'none, and none wanted; what it says already: no edit');
    equal([flavorIn('title: x\nmarkdown: gfm'), flavorIn('markdown: "CommonMark" # c'), flavorIn('title: x')],
        ['gfm', 'commonmark', 'maxmark'], 'the flavor its YAML says');
});

test('an address written out is a link, as Markdig\'s autolinks extension reads it (MarkPad\'s MatchBareAutolink; ' +
    'the user\'s answer (a) of 2026-12-15), but in CommonMark', () => {
    const all = (nodes) => nodes.flatMap((node) => [node, ...all(node.children ?? [])]);
    const links = (text, flavor) => all(parseInlines(text, null, flavor)).filter((node) => node.type === 'autolink')
        .map((node) => [text.slice(node.start, node.end), node.destination, node.contentStart === node.start]);
    equal(links('See http://example.com for more.'), [['http://example.com', 'http://example.com', true]]);
    equal(links('https://a.b/c?d=1#e, then'), [['https://a.b/c?d=1#e', 'https://a.b/c?d=1#e', true]]);
    equal(links('www.example.com.'), [['www.example.com', 'http://www.example.com', true]], 'www., its full stop left');
    equal(links('ftp://x.y mailto:a@b.cd tel:+123'), [['ftp://x.y', 'ftp://x.y', true],
        ['mailto:a@b.cd', 'mailto:a@b.cd', true], ['tel:+123', 'tel:+123', true]]);
    equal(links('HTTP://x.y hTTP://x.y'), [['hTTP://x.y', 'hTTP://x.y', true]], 'its first letter small');
    equal(links('(see http://x.y/a_(b))'), [['http://x.y/a_(b)', 'http://x.y/a_(b)', true]], 'parentheses balanced');
    equal(links('http://x.y/(a'), [], 'a parenthesis left open');
    equal(links('*http://x.y*'), [['http://x.y', 'http://x.y', true]], 'in emphasis');
    equal(links('**http://x.y**.'), [['http://x.y', 'http://x.y', true]], 'the emphasis ending it not of it');
    equal(links('http://x.y&amp;z http://x.y<b>'), [['http://x.y', 'http://x.y', true], ['http://x.y', 'http://x.y', true]]);
    // (none: after a letter, inside a link's text, after an <a>, no domain, an underscore in its last two segments,
    // nothing after the scheme, no one the mail is to, a bare e-mail address)
    for (const text of ['xhttp://x.y', '[http://x.y](z)', '<a href="q">http://x.y</a>', 'http://x', 'http://a.b_c',
        'http://a_b.c', 'http://', 'mailto:@b.cd', 'a@b.cd', 'www.x', 'tel:']) {
        equal(links(text), [], text);
    }
    equal(links('http://a_b.c.d'), [['http://a_b.c.d', 'http://a_b.c.d', true]], 'an underscore before the last two');
    equal(links('See http://example.com', 'gfm').length, 1, 'GitHub\'s');
    equal(links('See http://example.com', 'commonmark'), [], 'CommonMark\'s none');
    equal(inlines('a http://x.y b'), 'text:a  | autolink:http://x.y | text: b');
});

test('character references in a link\'s address and its title are read as their characters', () => {
    const link = (text) => {
        const [node] = parseInlines(text);
        return [node.destination, node.title];
    };
    equal(link('[a](http://x.test/?a=1&amp;b=2)'), ['http://x.test/?a=1&b=2', null]);
    equal(link('[a](<x&amp;y> "p &quot;q&quot; &lt;r&gt; &apos;s&apos;")'), ['x&y', 'p "q" <r> \'s\'']);
    equal(link('![i](p&#38;q.png "&#x41;&#66;&nbsp;c")'), ['p&q.png', 'AB' + String.fromCharCode(0xA0) + 'c']);
    equal(link('[a](x&#0;y&#xD800;z)'), ['x' + String.fromCharCode(0xFFFD) + 'y' + String.fromCharCode(0xFFFD) + 'z', null]);
    // (an escaped ampersand starts no reference; a name the parser has no character for stays as it is written)
    equal(link('[a](x\\&amp;y "t\\&lt;")'), ['x&amp;y', 't&lt;']);
    equal(link('[a](x&copy;y&b=2&c)'), ['x&copy;y&b=2&c', null]);
    // (a definition's address and title too; an autolink's address is as it is written)
    const doc = parseMarkdown('[a]\n\n[a]: http://x.test/?a=1&amp;b=2 "t &amp; u"');
    const [reference] = doc.leaves[0].inlines;
    equal([reference.destination, reference.title], ['http://x.test/?a=1&b=2', 't & u']);
    equal(parseInlines('<http://x.test/?a=1&amp;b=2>')[0].destination, 'http://x.test/?a=1&amp;b=2');
});

test('inline offsets are offsets in the source', () => {
    const doc = parseMarkdown('> **bold** and\n> *more*');
    const [strong, , , em] = doc.leaves[0].inlines;
    equal(doc.source.slice(strong.start, strong.end), '**bold**');
    equal(doc.source.slice(em.start, em.end), '*more*');
    ok(doc.leaves[0].inlines.some((node) => node.type === 'softbreak' && doc.source[node.start] === '\n'));
});

test('callouts: Obsidian\'s form on the first line of any quote, GitHub\'s in its flavor, none in CommonMark\'s', () => {
    // (MaxPad's Callouts.cs, its 3ac9bc3; its CalloutTests)
    const find = (block) => (block.type === 'blockquote' && block.callout ? block
        : block.children.map(find).find(Boolean) ?? null);
    const callout = (source) => find(parseMarkdown(source).root);
    const source = '> [!tip]- Save often  \n> text';
    const tip = callout(source);
    equal([tip.callout.kind, tip.callout.fold, tip.children.map((block) => block.type)],
        ['tip', '-', ['callout_title', 'paragraph']], 'its kind, its fold mark, its title a block of its own');
    const title = tip.callout.title;
    equal([source.slice(title.kindStart, title.kindEnd), source.slice(title.contentStart, title.contentEnd)],
        ['tip', 'Save often'], 'the kind\'s name, and the title without the white space after it');
    equal(title.inlines.map((node) => source.slice(node.start, node.end)).join(''), 'Save often');
    ok(callout('- > [!faq] Q\n  > a'), 'in a list item\'s quote');
    ok(callout('> > [!note]'), 'in a quote in a quote');
    equal(callout('> text\n> [!tip] no'), null, 'only on the line a quote begins on');
    equal(callout('[!tip] not quoted'), null);
    const gfm = (body) => callout('---\nmarkdown: gfm\n---\n' + body);
    ok(gfm('> [!NOTE]\n> text'), 'GitHub\'s');
    equal(gfm('> [!note] Title'), null, 'GitHub\'s: nothing after the marker');
    equal(gfm('> [!faq]'), null, 'its own kinds alone');
    equal(gfm('> [!NOTE]-'), null, 'never folded');
    equal(gfm('- > [!NOTE]'), null, 'in a quote of the document\'s own');
    equal(callout('---\nmarkdown: commonmark\n---\n> [!NOTE]'), null, 'CommonMark: none');
});

test('footnotes: a note "[^label]: " and its indented lines, a reference to one, numbered by first reference', () => {
    // (MaxPad's FootnoteTests, its d18836f; as Markdig reads them, in MaxPad's flavor)
    const source = 'A[^b] and[^a], again[^b] and [^none].\n\n[^a]: First.\n\n    More of a.\n\nnot indented\n\n[^b]: B.\n\n' +
        '[^c]: Uncited.';
    const doc = parseMarkdown(source);
    equal(doc.root.children.map((block) => block.type), ['paragraph', 'footnote', 'paragraph', 'footnote', 'footnote']);
    equal([...doc.footnotes.entries()].map(([label, note]) => [label, note.number]), [['A', 2], ['B', 1], ['C', 0]],
        'numbered in the order of their first references; one none cites, none');
    equal(doc.root.children[1].children.map((block) => block.type), ['paragraph', 'paragraph'], 'its indented paragraph');
    const refs = doc.leaves[0].inlines.filter((node) => node.type === 'footnote_ref');
    equal(refs.map((node) => [source.slice(node.start, node.end), node.number]), [['[^b]', 1], ['[^a]', 2], ['[^b]', 1]],
        'a reference to a note there is none of is text');
    equal(parseMarkdown('---\nmarkdown: gfm\n---\nA[^a]\n\n[^a]: x').root.children.some((b) => b.type === 'footnote'),
        false, 'not in GitHub\'s flavor');
    // (after a list, at the top level, a note too: the list's line is no item's, and the note ends the list, as Markdig
    // reads it)
    const types = (text) => parseMarkdown(text).root.children.map((block) => block.type);
    equal(types('A[^n]\n\n- a\n- b\n\n[^n]: The note.'), ['paragraph', 'list', 'footnote'], 'after a list');
    equal(types('A[^n]\n\n1. a\n\n\n[^n]: The note.'), ['paragraph', 'list', 'footnote'], 'after a numbered one');
    equal([...parseMarkdown('A[^n]\n\n- a\n\n[^n]: The note.').footnotes.keys()], ['N'], 'the document\'s note');
    equal(types('A[^n]\n\n- a\n\n  [^n]: x'), ['paragraph', 'list'], 'in an item: none (the top level\'s alone)');
});

test('comments: Obsidian\'s "%%...%%" in the text and as lines of their own, in MaxPad\'s flavor; HTML\'s in every one', () => {
    // (MaxPad's CommentTests, its 2016c20)
    const source = 'a %%b\nc%% d 50%\n\n%%\nblock\n\nstill\n%% after\n\ntext';
    const doc = parseMarkdown(source);
    equal(doc.root.children.map((block) => [block.type, block.firstLine, block.lastLine]),
        [['paragraph', 0, 1], ['comment_block', 3, 7], ['paragraph', 9, 9]], 'a block to the line that closes it');
    const comment = doc.leaves[0].inlines.find((node) => node.type === 'comment');
    equal(source.slice(comment.contentStart, comment.contentEnd), 'b\nc', 'across a line');
    equal(parseMarkdown('para\n%%\nx').root.children.map((block) => block.type), ['paragraph', 'comment_block'],
        'it ends a paragraph');
    equal(parseMarkdown('%%\nopen to the end').root.children[0].lastLine, 1, 'or to the end');
    const gfm = parseMarkdown('---\nmarkdown: gfm\n---\na %%b%%\n\n%%\nc');
    equal([gfm.leaves.some((leaf) => leaf.type === 'comment_block'),
        gfm.leaves.some((leaf) => (leaf.inlines ?? []).some((node) => node.type === 'comment'))], [false, false],
        'not in GitHub\'s flavor');
});
