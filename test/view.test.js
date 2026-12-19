// The view on its own, as TinyPad uses it: its own editing, the edits it tells its recorder of, and their replay.
import { test, equal, ok } from './harness.js';
import { VirtualTextView, GutterContent, keyChord, pos, plainParagraph } from '../src/index.js';

function makeView(paragraphs, styleProvider) {
    const stage = document.getElementById('stage');
    stage.replaceChildren();
    const edits = [];
    const view = new VirtualTextView(stage, { styleProvider, editRecorder: { recordEdit: (edit) => edits.push(edit) } });
    view.setParagraphs(paragraphs);
    return { view, edits };
}

const typeText = (view, text) => view._command('insertText', text);

test('typing, Enter and Backspace, each one edit', () => {
    const { view, edits } = makeView(['Hello', 'world']);
    view.setCaret(pos(0, 5));
    typeText(view, ',');
    view._command('enter');
    typeText(view, 'big');
    equal(view.getText(), 'Hello,\nbig\nworld');
    view._command('backspace');
    view.setCaret(pos(2, 0));
    view._command('backspace');
    equal(view.getText(), 'Hello,\nbiworld');
    equal(edits.length, 5, 'a comma, Enter, a word, Backspace, and the Backspace that joins');
    for (const edit of [...edits].reverse()) view.applyEdit(edit.inverse());
    equal(view.getText(), 'Hello\nworld');
    for (const edit of edits) view.applyEdit(edit);
    equal(view.getText(), 'Hello,\nbiworld');
});

test('Enter at the end of a heading goes on in its next style', () => {
    const styles = { getParagraphStyle: (id) => (id === 'h1' ? { fontSize: 28, nextStyleId: 'normal' } : {}) };
    const { view } = makeView([{ styleId: 'h1', runs: [{ text: 'Title' }] }], styles);
    view.setCaret(pos(0, 5));
    view._command('enter');
    equal([view.getParagraph(0).styleId, view.getParagraph(1).styleId], ['h1', 'normal']);
});

// (the user's "Heading Up/Down", 2026-12-17: in a heading whose lines stand closer than its letters are high, as the
// Markdown editor's 1.25 in Segoe UI, the letters of one line overlap those of the next, and the hit test took them for
// one line: Up and Down left the heading, End went to the end of the next line. A line height of 1 makes them overlap
// in any font.)
test('Up, Down and End in a wrapped heading whose lines stand closer than its letters are high', () => {
    const styles = { getParagraphStyle: (id) => (id === 'h1' ? { fontSize: 32, lineHeight: 1 } : {}) };
    const words = 'Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore ' +
        'et dolore magna aliqua ut enim ad minim veniam quis nostrud';
    const { view } = makeView([plainParagraph('Before'), { styleId: 'h1', runs: [{ text: words }] },
        plainParagraph('After')], styles);
    const top = () => Math.round(view.getCaretRect(view.caret).top);
    view.setCaret(pos(1, 3));
    const tops = [top()];
    for (let k = 0; k < 2; k++) {
        view._vertical(1, false);
        equal(view.caret.paragraph, 1, `Down ${k + 1}: still in the heading`);
        tops.push(top());
    }
    ok(tops[1] - tops[0] > 25 && tops[2] - tops[1] > 25, `Down: a line at a time (${tops.join(', ')})`);
    for (let k = 0; k < 2; k++) view._vertical(-1, false);
    equal(view.caret.paragraph, 1, 'Up twice: in the heading');
    equal(top(), tops[0], 'on its first line');
    view._move((p) => view._lineEdge(p, 1), false, 0, 'backward');
    equal(top(), tops[0], 'End: the end of the first line, not of the next');
    ok(view.caret.index < words.length / 2, `End: at ${view.caret.index}`);
    view._vertical(-1, false);
    equal(view.caret.paragraph, 0, 'Up from the first line: the paragraph above');
});

// (the user's "BUG: Caret off The Top Edge", 2026-12-18: Up on the first line that shows went to the document's start,
// in a paragraph folded away -- WebMark's front matter, which its style hides -- where the caret was not drawn; out of
// a table, Up and Down went to a folded paragraph at its edge, and did not move)
test('Up on the first line that shows, under paragraphs folded away, and out of a table at their edge', () => {
    const styles = { getParagraphStyle: (id) => (id === 'fm' ? { hidden: true } : {}) };
    const fm = (text) => ({ styleId: 'fm', runs: [{ text }] });
    const table = { columns: 2 };
    const cell = (text, row, column) => ({ runs: [{ text }], cell: { table, row, column } });
    const { view } = makeView([fm('---'), fm('title: A'), fm('---'), plainParagraph('First'), plainParagraph('Second')],
        styles);
    view.foldHiddenParagraphs = true;
    ok(view.isFolded(0) && view.isFolded(2) && !view.isFolded(3), 'the front matter is folded away');
    view.setCaret(pos(4, 3));
    view._vertical(-1, false);
    equal(view.caret.paragraph, 3, 'Up: the line above');
    view._vertical(-1, false);
    equal(view.caret, pos(3, 0), 'Up on the first line that shows: its start, not the folded paragraph before it');
    ok(!!view.getCaretRect(view.caret), 'where the caret is drawn');
    view.setParagraphs([fm('---'), fm('title: A'), fm('---'), cell('a', 0, 0), cell('bc', 0, 1), fm('---')]);
    view.setCaret(pos(4, 1));
    view._vertical(-1, false);
    equal(view.caret, pos(3, 0), "Up from a table's first row, the folded paragraphs above it: the start of its first cell");
    view.setCaret(pos(3, 0));
    view._vertical(1, false);
    equal(view.caret, pos(4, 2), "Down from its last row, a folded paragraph below it: the end of its last cell");
});

// (a picture not loaded yet is 0 pixels high: the hit test, which takes for the line nearest a point the characters
// that overlap that nearest one by half the shorter, found none on a picture's line of its own, and failed; 2026-12-18)
test('a picture not loaded yet, 0 pixels high: Up and Down to its line and over it', () => {
    const image = { text: '![](p)', hidden: true, image: { src: 'pictures/not-loaded-yet.png' } };
    const { view } = makeView([plainParagraph('Above'), { runs: [{ ...image }] },
        { runs: [{ ...image }, { text: ' beside it' }] }, plainParagraph('Below')]);
    const images = [...view.content.querySelectorAll('.vtv-image')];
    ok(images.length === 2 && images.every((element) => element.getBoundingClientRect().height === 0),
        'not loaded yet: 0 pixels high');
    view.setCaret(pos(3, 2));
    for (const paragraph of [2, 1, 0]) {
        view._vertical(-1, false);
        equal(view.caret.paragraph, paragraph, `Up to paragraph ${paragraph}`);
    }
    for (const paragraph of [1, 2, 3]) {
        view._vertical(1, false);
        equal(view.caret.paragraph, paragraph, `Down to paragraph ${paragraph}`);
    }
});

test('character styles over a selection, one undo step', () => {
    const { view, edits } = makeView(['abcdef']);
    view.mapCharacterStyles(pos(0, 1), pos(0, 3), () => 'b');
    equal(view.getParagraph(0).runs.map((run) => [run.text, run.styleId ?? null]), [['a', null], ['bc', 'b'], ['def', null]]);
    view.setCaret(pos(0, 3));
    typeText(view, 'X');
    equal(view.getCharacterStyleIdAt(pos(0, 4)), 'b', 'typed text takes the format of the text before it');
    view.applyEdit(edits[1].inverse());
    view.applyEdit(edits[0].inverse());
    equal(view.getParagraph(0).runs.map((run) => run.styleId ?? null), [null]);
});

test('a host that does the edits itself', () => {
    const { view, edits } = makeView(['one', 'two']);
    view.addEventListener('editcommand', (event) => {
        event.preventDefault();
        if (event.detail.command === 'insertText') {
            view.replaceParagraphs(0, 1, [plainParagraph(event.detail.text.toUpperCase())]);
        }
    });
    view.setCaret(pos(1, 1));
    typeText(view, 'abc');
    equal(view.getText(), 'ABC\ntwo');
    equal(view.caret, pos(1, 1), 'the caret after the replaced paragraphs is where it was');
    equal(edits.length, 0, 'nothing is recorded for the host');
});

// (the user's "Enter at End of List", 2026-12-17: where an edit changed how many paragraphs there are, the view counted
// the tops of those from the edited one on from 0, and scrolled the caret's line, deep in a long document, to the top)
test('a paragraph added deep in a long document: the view stays where it was, the caret in sight', () => {
    const lines = Array.from({ length: 400 }, (_, i) => `Paragraph ${i} of a long document.`);
    const { view } = makeView(lines);
    const scroller = view.scroller;
    const inSight = () => {
        const rect = view.getCaretRect(view.caret), box = scroller.getBoundingClientRect();
        return !!rect && rect.top >= box.top - 1 && rect.top + rect.height <= box.bottom + 1;
    };
    const tops = () => {
        view._ensureTops();
        return view.paragraphs.every((_, i) => Math.abs(view.tops[i + 1] - view.tops[i] - view.heights[i]) < 0.01);
    };
    view.setCaret(pos(300, lines[300].length));
    const before = scroller.scrollTop;
    ok(before > 1000 && inSight(), 'scrolled down to the caret');
    view._command('enter');
    equal(view.caret, pos(301, 0));
    ok(Math.abs(scroller.scrollTop - before) < 100, `the view's own Enter: not scrolled away (${scroller.scrollTop})`);
    ok(inSight(), "the view's own Enter: the caret in sight");
    ok(tops(), "the view's own Enter: each paragraph's top is the one above it and its height");
    // (a host's edit, as the Markdown editor makes it: the paragraphs replaced and the caret put, in one batch)
    view.batch(() => {
        view.replaceParagraphs(302, 0, [plainParagraph('')]);
        view.setCaret(pos(302, 0));
    });
    ok(Math.abs(scroller.scrollTop - before) < 150, `a host's edit: not scrolled away (${scroller.scrollTop})`);
    ok(inSight(), "a host's edit: the caret in sight");
    ok(tops(), "a host's edit: each paragraph's top is the one above it and its height");
});

test('paragraph numbers in the gutter, a table\'s row being one', () => {
    const table = { columns: 2 };
    const cell = (text, row, column) => ({ runs: [{ text }], cell: { table, row, column } });
    const { view } = makeView([plainParagraph('a'), cell('h1', 0, 0), cell('h2', 0, 1), cell('c1', 1, 0), cell('c2', 1, 1),
        plainParagraph('b'), { runs: [{ text: '---', hidden: true }] }]);
    equal([0, 1, 2, 3, 4, 5, 6].map((i) => view.getParagraphNumber(i)), [1, 2, 2, 3, 3, 4, 5]);
    const left = view.content.getBoundingClientRect().left;
    const shown = () => [...view.gutter.querySelectorAll('.vtv-gutter-label')]
        .filter((label) => label.style.display !== 'none').map((label) => label.textContent);
    equal(shown(), [], 'no gutter by default');
    view.leftGutterContent = GutterContent.ParagraphNumbers;
    ok(view.content.getBoundingClientRect().left > left, 'the gutter takes room left of the text');
    equal(shown(), ['1', '2', '3', '4'], 'one number a row; none for a line with nothing to see');
    const first = view.gutter.querySelector('.vtv-gutter-label').getBoundingClientRect();
    const text = view.content.querySelector('.vtv-run').getBoundingClientRect();
    ok(first.bottom > text.top && first.top < text.bottom, 'a number is on its paragraph\'s first line');
    view.leftGutterContent = GutterContent.None;
    equal(shown(), []);
    equal(view.content.getBoundingClientRect().left, left, 'and its room is given back');
});

test('a run that hangs, at the start of a line, is drawn left of the text, in the room of the paragraph\'s indent', () => {
    const styles = { getParagraphStyle: (id) => (id === 'item' ? { padding: [0, 0, 0, 40] } : {}) };
    const BREAK = String.fromCharCode(0x2028);
    const { view } = makeView([{ styleId: 'item', runs: [{ text: 'one' + BREAK }, { text: '   ', hang: true },
        { text: 'two ' }, { text: '   ', hang: true }, { text: 'three' }] }], styles);
    const spans = [...view.content.querySelectorAll('.vtv-run')];
    const leftOf = (text) => spans.find((span) => span.textContent === text).getBoundingClientRect().left;
    ok(Math.abs(leftOf('two ') - leftOf('one')) < 0.5, 'the line after the break begins where the first does');
    const [after, inside] = spans.filter((span) => span.textContent === '   ');
    ok(parseFloat(after.style.marginLeft) < 0, 'the run after the break hangs');
    equal(inside.style.marginLeft, '', 'one inside a line does not');
    view.setParagraphs([{ styleId: null, runs: [{ text: '   ', hang: true }, { text: 'x' }] }]);
    equal(view.content.querySelector('.vtv-run').style.marginLeft, '', 'nor one with no room left of it');
});

test('style names in the gutter, outside the numbers', () => {
    const styles = { getParagraphStyle: (id) => (id === 'h1' ? { name: 'Heading 1', fontSize: 28 } : {}) };
    const { view } = makeView([{ styleId: 'h1', runs: [{ text: 'Title' }] }, { styleId: 'odd', runs: [{ text: 'x' }] },
        plainParagraph('y')], styles);
    const shown = (selector) => [...view.gutter.querySelectorAll(selector)]
        .filter((label) => label.style.display !== 'none');
    const left = view.content.getBoundingClientRect().left;
    view.leftGutterContent = GutterContent.StyleNames;
    equal(shown('.vtv-gutter-name').map((name) => name.textContent), ['Heading 1', 'odd'],
        'the style\'s name, else its ID; nothing for no style');
    equal(shown('.vtv-gutter-label'), [], 'no numbers');
    const namesOnly = view.content.getBoundingClientRect().left;
    ok(namesOnly > left, 'the names take room');
    view.leftGutterContent = GutterContent.StyleNames | GutterContent.ParagraphNumbers;
    ok(view.content.getBoundingClientRect().left > namesOnly, 'and the numbers more');
    const name = shown('.vtv-gutter-name')[0].getBoundingClientRect();
    const number = shown('.vtv-gutter-label')[0].getBoundingClientRect();
    ok(name.right < number.left, 'the names left of the numbers');
    ok(Math.abs(name.bottom - number.bottom) < 1, 'on the same line');
    view.paragraphLabels = (index) => (index === 0 ? 'Mine' : index === 1 ? '' : null);
    equal(shown('.vtv-gutter-name').map((label) => label.textContent), ['Mine'], 'the host\'s names first');
    view.paragraphLabels = (index) => (index === 0 ? 'A name much too long to fit in the column' : null);
    const long = shown('.vtv-gutter-name')[0];
    ok(long.scrollWidth > long.clientWidth, 'a long name is cut to its column');
    view.leftGutterContent = GutterContent.None;
    equal(view.content.getBoundingClientRect().left, left, 'and the room given back');
});

test('the outline: a heading folds what it heads, and the caret steps over it', () => {
    const styles = { getParagraphStyle: (id) => (/^h\d$/.test(id ?? '') ? { outlineLevel: +id[1], fontSize: 24 } : {}) };
    const h = (level, text) => ({ styleId: 'h' + level, runs: [{ text }] });
    const { view } = makeView([h(1, 'A'), plainParagraph('a1'), h(2, 'B'), plainParagraph('b1'), h(1, 'C'),
        plainParagraph('c1')], styles);
    view.leftGutterContent = GutterContent.Outline;
    const marks = () => [...view.gutter.querySelectorAll('.vtv-outline-mark')].filter((m) => m.style.display !== 'none');
    equal(marks().map((mark) => mark._index), [0, 2, 4], 'a mark beside each heading with something under it');
    equal([0, 1, 2, 3, 4].map((i) => view.isCollapsible(i)), [true, false, true, false, true]);
    marks()[0].click();
    ok(view.isCollapsed(0), 'a click on the mark collapses its heading');
    equal([1, 2, 3, 4].map((i) => view.isFolded(i)), [true, true, true, false], 'down to the next heading of its level');
    equal(view.content.children.length, 3, 'what is folded is not drawn');
    view.setCaret(pos(0, 1));
    view._move((p) => view._charMove(p, 1), false, 1);
    equal(view.caret, pos(4, 0), 'Right steps over the folded part');
    view._vertical(-1, false);
    equal(view.caret.paragraph, 0, 'and so does Up');
    view.replaceParagraphs(0, 1, [h(1, 'A')]);
    ok(view.isCollapsed(0), 'a heading replaced by its like stays collapsed');
    view.setCaret(pos(3, 0));
    ok(!view.isCollapsed(0) && !view.isFolded(3), 'a caret put into a folded part opens it');
    view.collapseAll();
    equal([0, 2, 4].map((i) => view.isCollapsed(i)), [true, true, true]);
    view.expandAll();
    equal(view.paragraphs.map((_, i) => view.isFolded(i)), [false, false, false, false, false, false]);
});

test('a host\'s fold: a paragraph that heads the next ones folds them, starts folded where the host says, and a ' +
    'click on its mark or its icon turns it', () => {
    // (MaxPad's HostPartFoldTests, its 68e57a0: a callout's title)
    const head = (text, foldsNext, startsCollapsed) => ({ runs: [{ text }], listMarker: '*', foldsNext, startsCollapsed });
    const { view } = makeView([head('A', 2, true), plainParagraph('a1'), plainParagraph('a2'), plainParagraph('b'),
        head('C', 1, false), plainParagraph('c1')]);
    equal([0, 1, 4].map((i) => view.isCollapsible(i)), [true, false, true], 'a paragraph with something to fold');
    equal(view.paragraphs.map((_, i) => view.isFolded(i)), [false, true, true, false, false, false], 'A starts folded');
    view.leftGutterContent = GutterContent.Outline;
    equal(view.gutter.querySelectorAll('.vtv-outline-mark:not([style*="none"])').length, 2, 'the outline\'s mark too');
    const fold = (i) => view._boxOf(i)._fold;
    ok(fold(0).classList.contains('vtv-closed') && !fold(4).classList.contains('vtv-closed'), 'its mark after its text');
    const press = (target) => target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
    view.setCaret(pos(3, 1));
    press(fold(0));
    equal([view.isCollapsed(0), view.isFolded(1), view.caret], [false, false, pos(3, 1)], 'its mark opens it, the caret stays');
    press(view._boxOf(4).querySelector('.vtv-marker'));
    equal([view.isCollapsed(4), view.isFolded(5)], [true, true], 'its icon (its marker) folds it');
    view.replaceParagraphs(4, 1, [head('C!', 1, false)]);
    ok(view.isCollapsed(4), 'replaced by one in its place, it stays folded');
    view.expandAll();
    view.collapseAll();
    equal([view.isCollapsed(0), view.isCollapsed(4)], [true, true], 'Collapse All folds it too');
});

test('positions, text and selection', () => {
    const { view } = makeView(['ab', 'cde']);
    view.select(pos(0, 1), pos(1, 2));
    equal(view.selectedText, 'b\ncd');
    view.selectAll();
    equal(view.selection, { start: pos(0, 0), end: pos(1, 3) });
    view.setCaret(pos(9, 9));
    equal(view.caret, pos(1, 3), 'clamped to the document');
});

test('with the paragraph marks shown, the caret is before an empty paragraph\'s mark, and a selection takes the mark', () => {
    const { view } = makeView(['ab', '', 'c']);
    view.showFormattingMarks = true;
    const mark = (i) => view._boxOf(i)._eol.getClientRects()[0];
    const near = (a, b) => Math.abs(a - b) < 0.5;
    const caretLeft = (p) => view._caretRect(p).left + view._pageRect().left;
    ok(mark(1).width > 0, 'the mark is drawn');
    ok(near(caretLeft(pos(1, 0)), mark(1).left), 'in the empty paragraph, left of its mark');
    ok(near(caretLeft(pos(1, 0)), caretLeft(pos(2, 0))), 'where a line\'s text begins');
    ok(near(caretLeft(pos(0, 2)), mark(0).left), 'at the end of a paragraph with text, left of its mark too');
    const rects = view._rectsOfRanges([{ start: pos(0, 0), end: pos(2, 0) }], true);
    ok(rects.some((rect) => near(rect.left, mark(0).left) && rect.right >= mark(0).right - 0.5),
        'a selection past the end of a paragraph is drawn over its mark');
    ok(rects.some((rect) => near(rect.left, mark(1).left) && rect.right >= mark(1).right - 0.5),
        'and over an empty paragraph\'s');
});

// The paragraph's end is a character of a selection, as a word processor's ¶ is (MaxPad's ParagraphEndSelectionTests;
// the user's "BUG: Deleting a Paragraph", 2026-12-19: Shift+End stopped before the end, and Delete left the paragraph's
// lines, empty).
test('Shift+End on a paragraph\'s last line takes its end, so that Delete takes the whole paragraph; the caret is ' +
    'drawn after the end until it moves', () => {
    const shiftEnd = (view) => view.input.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'End', code: 'End', shiftKey: true, cancelable: true }));
    const { view } = makeView(['first', 'second', 'third']);
    view.setCaret(pos(1, 0));
    shiftEnd(view);
    equal(view.selection, { start: pos(1, 0), end: pos(2, 0) }, 'to the next paragraph\'s start');
    const drawn = view._caretDrawnAt(), end = view._caretRect(pos(1, 6));
    ok(drawn.top === end.top && drawn.left > end.left, 'the caret drawn on the paragraph\'s line, after its end');
    view._command('delete');
    equal(view.getText(), 'first\nthird', 'Delete takes the whole paragraph');

    view.setParagraphs(['first', 'second', 'third']);
    view.setCaret(pos(1, 0));
    shiftEnd(view);
    view._move((p) => view._charMove(p, 1), true, 1);
    view._move((p) => view._charMove(p, -1), true, -1);
    equal(view.caret, pos(2, 0), 'Shift+Right and Shift+Left: back where Shift+End put the caret');
    equal(view._caretDrawnAt(), view._caretRect(pos(2, 0)), 'drawn there now, as it moved');

    view.setCaret(pos(0, 0));
    view.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', code: 'End', cancelable: true }));
    equal(view.caret, pos(0, 5), 'End alone stops before the end, as ever');
    view.setCaret(pos(2, 0));
    shiftEnd(view);
    equal(view.caret, pos(2, 5), 'Shift+End in the last paragraph: its end');

    const words = Array(60).fill('wrapping words').join(' ');
    view.setParagraphs(['one', words, 'last']);
    view.setCaret(pos(1, 0));
    shiftEnd(view);
    ok(view.caret.paragraph === 1 && view.caret.index < words.length, 'on a wrapped line not the last: its end');

    const lineBreak = String.fromCharCode(0x2028);
    view.setParagraphs(['one' + lineBreak + 'two', 'next']);
    view.setCaret(pos(0, 0));
    shiftEnd(view);
    equal(view.caret, pos(0, 3), 'a line that ends on a line break: before it');

    view.setParagraphs([{ runs: [{ text: 'a ' }, { text: '**', hidden: true }, { text: 'b' }, { text: '**', hidden: true }] },
        'next']);
    view.setCaret(pos(0, 0));
    shiftEnd(view);
    equal(view.caret, pos(1, 0), 'hidden text after the end of what shows is the end too');

    const table = { columns: 2 };
    const cell = (text, column) => ({ runs: [{ text }], cell: { table, row: 0, column } });
    view.setParagraphs(['before', cell('a', 0), cell('b', 1), 'after']);
    view.setCaret(pos(0, 0));
    shiftEnd(view);
    equal(view.caret, pos(0, 6), 'not into a table\'s cell');
    view.setCaret(pos(2, 0));
    shiftEnd(view);
    equal(view.caret, pos(2, 1), 'nor out of one');
});

// (the user's answer (a), 2026-12-19, to "Delete After a Triple Click": a triple click takes the paragraph's end as
// Shift+End does, Delete and Cut take the whole paragraph, and what is typed over it keeps it, as in Word)
test('a triple click selects the paragraph and its end: Delete takes it whole, what is typed over it keeps it', () => {
    const tripleClick = (view, position) => {
        const r = view.getCaretRect(position), x = r.left + 1, y = r.top + r.height / 2;
        view.scroller.dispatchEvent(new MouseEvent('mousedown',
            { clientX: x, clientY: y, button: 0, detail: 3, bubbles: true, cancelable: true }));
        window.dispatchEvent(new MouseEvent('mouseup', { clientX: x, clientY: y, button: 0, bubbles: true }));
    };
    const { view } = makeView(['first', 'second', 'third']);
    tripleClick(view, pos(1, 2));
    equal(view.selection, { start: pos(1, 0), end: pos(2, 0) }, 'the paragraph and its end');
    equal(view._caretDrawnAt().top, view._caretRect(pos(1, 6)).top, 'the caret drawn on its line, after its end');
    view._command('delete');
    equal(view.getText(), 'first\nthird', 'Delete takes the whole paragraph');

    view.setParagraphs(['first', 'second', 'third']);
    tripleClick(view, pos(1, 2));
    typeText(view, 'new');
    equal(view.getText(), 'first\nnew\nthird', 'typed over: its text replaced, the paragraph kept');

    tripleClick(view, pos(2, 2));
    equal(view.selection, { start: pos(2, 0), end: pos(2, 5) }, 'in the last paragraph: its text alone');

    view.setParagraphs(['first', 'second', 'third']);
    tripleClick(view, pos(1, 2));
    view._move((p) => view._charMove(p, -1), true, -1);
    view._move((p) => view._charMove(p, 1), true, 1);
    equal(view.selection, { start: pos(1, 0), end: pos(2, 0) }, 'Shift+Left and Shift+Right: the same range again');
    typeText(view, 'x');
    equal(view.getText(), 'first\nxthird', 'but a selection the keys made: typed over as it is, as after Shift+End');
});

// (what is folded away after the paragraph is stepped over, as Shift+Right steps over it)
test('Shift+End past a paragraph\'s end steps over the paragraphs folded away after it', () => {
    const styles = { getParagraphStyle: (id) => (id === 'fm' ? { hidden: true } : {}) };
    const { view } = makeView(['first', { styleId: 'fm', runs: [{ text: 'hidden' }] }, 'third'], styles);
    view.foldHiddenParagraphs = true;
    view.setCaret(pos(0, 0));
    view.input.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', code: 'End', shiftKey: true, cancelable: true }));
    equal(view.caret, pos(2, 0), 'to the start of the next paragraph that shows');
    const drawn = view._caretDrawnAt();
    ok(drawn.top === view._caretRect(pos(0, 5)).top, 'the caret drawn on the first paragraph\'s line');
});

test('screen reader mode: the text area holds the text round the caret as shown, its selection the view\'s', () => {
    const lineBreak = String.fromCharCode(0x2028);
    const { view } = makeView([
        'first',
        { runs: [{ text: '**', hidden: true }, { text: 'bold' }, { text: '**', hidden: true }, { text: ' end' }] },
        { runs: [{ text: 'a' + lineBreak + 'b' }] },
    ]);
    view.setCaret(pos(1, 4));
    equal(view.input.value, '', 'off: nothing');
    view.screenReader = true;
    const range = () => [view.input.selectionStart, view.input.selectionEnd, view.input.selectionDirection];
    equal(view.input.value, 'first\nbold end\na\nb', 'the paragraphs as shown, syntax left out');
    equal(range(), [8, 8, 'forward'], 'the caret');
    view.select(pos(2, 3), pos(1, 1));
    equal(range(), [6, 18, 'backward'], 'the selection, a position in hidden syntax where it would be');
    view.screenReader = false;
    equal(view.input.value, ' ', 'off again: a selected character for Copy');
    const many = makeView(Array.from({ length: 20 }, (_, i) => 'p' + i)).view;
    many.screenReader = true;
    many.setCaret(pos(10, 1));
    equal(many.input.value, 'p5\np6\np7\np8\np9\np10\np11\np12\np13\np14\np15', 'five paragraphs either side');
    equal([many.input.selectionStart, many.input.selectionEnd], [16, 16], 'the caret in p10');
});

test('copy(), cut() and paste(): a clipboard that refuses is told, and a refused cut takes nothing out', async () => {
    const { view } = makeView(['Hello world']);
    let told = 0, unhandled = 0, written = null;
    const count = () => unhandled++;
    window.addEventListener('unhandledrejection', count);
    view.addEventListener('clipboardunavailable', () => told++);
    view.clipboard = { writeText: async (text) => (written = text), readText: async () => 'pasted' };
    view.select(pos(0, 6), pos(0, 11));
    equal([await view.copy(), written], [true, 'world'], 'copied');
    equal([await view.cut(), view.getText()], [true, 'Hello '], 'cut');
    await view.paste();
    equal(view.getText(), 'Hello pasted', 'pasted');
    const refuse = () => Promise.reject(new Error('Not allowed.'));
    view.clipboard = { writeText: refuse, readText: refuse };
    view.select(pos(0, 0), pos(0, 5));
    equal(await view.copy(), false, 'a refused copy');
    equal([await view.cut(), view.getText()], [false, 'Hello pasted'], 'a refused cut takes nothing out');
    view.setCaret(pos(0, 12));
    await view.paste();
    equal(view.getText(), 'Hello pasted', 'a refused paste pastes nothing');
    await new Promise((resolve) => setTimeout(resolve, 0));
    window.removeEventListener('unhandledrejection', count);
    equal([told, unhandled], [3, 0], 'each told, none left unhandled');
});

test('a right-click puts the text area under the pointer, for the browser\'s Cut, Copy and Paste', async () => {
    const { view } = makeView(['Hello world', 'second']);
    document.getElementById('stage').scrollIntoView();
    view.focus();
    const rect = view.getCaretRect(pos(0, 8));
    const x = rect.left + 1, y = rect.top + rect.height / 2;
    const rightClick = () => {
        const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 };
        view.scroller.dispatchEvent(new MouseEvent('mousedown', init));
        view.scroller.dispatchEvent(new MouseEvent('contextmenu', init));
    };
    view.select(pos(0, 0), pos(0, 5));
    rightClick();
    equal([view.caret, view.selection], [pos(0, 8), null], 'outside the selection: the caret put there');
    equal(document.elementFromPoint(x, y) === view.input, true, 'the text area under the pointer');
    equal(view.input.value, '', 'nothing to cut or copy');
    view.select(pos(0, 6), pos(0, 11));
    rightClick();
    equal(view.selection, { start: pos(0, 6), end: pos(0, 11) }, 'inside the selection: kept');
    equal([view.input.value, view.input.selectionStart, view.input.selectionEnd], [' ', 0, 1], 'Cut and Copy offered');
    const data = new DataTransfer();
    view.input.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }));
    equal(data.getData('text/plain'), 'world', 'the menu\'s Copy');
    equal(document.activeElement === view.input, true, 'the focus kept');
    await new Promise((resolve) => setTimeout(resolve, 150));
    equal(document.elementFromPoint(x, y) === view.input, false, 'back at the caret');
});

test('a letter\'s chord is the letter the key types, whatever its place', () => {
    const chord = (init) => keyChord(new KeyboardEvent('keydown', init));
    equal(chord({ key: 'z', code: 'KeyZ', ctrlKey: true }), 'Ctrl+Z');
    equal(chord({ key: 'z', code: 'KeyY', ctrlKey: true }), 'Ctrl+Z', 'QWERTZ: its Z is where a US keyboard has Y');
    equal(chord({ key: 'y', code: 'KeyZ', ctrlKey: true }), 'Ctrl+Y', 'QWERTZ: and its Y where that has Z');
    equal(chord({ key: 'a', code: 'KeyQ', ctrlKey: true }), 'Ctrl+A', 'AZERTY');
    equal(chord({ key: 'Z', code: 'KeyW', ctrlKey: true, shiftKey: true }), 'Ctrl+Shift+Z', 'AZERTY, with Shift');
    equal(chord({ key: 'm', code: 'Semicolon', ctrlKey: true }), 'Ctrl+M', 'AZERTY: its M is on no letter\'s key');
    equal(chord({ key: ',', code: 'KeyW', ctrlKey: true }), 'Ctrl+,', 'Dvorak: a letter\'s key that types a comma');
    equal(chord({ key: 'я', code: 'KeyZ', ctrlKey: true }), 'Ctrl+Z', 'a Cyrillic layout: by the key\'s place');
    equal(chord({ key: 'ς', code: 'KeyW', ctrlKey: true }), 'Ctrl+W', 'a Greek layout: by the key\'s place');
    equal(chord({ key: '∫', code: 'KeyB', altKey: true }), 'Alt+B', 'a Mac\'s Option and a letter');
    equal(chord({ key: 'Dead', code: 'KeyN', altKey: true }), 'Alt+N', 'a dead key');
    equal(chord({ key: '&', code: 'Digit1', ctrlKey: true }), 'Ctrl+1', 'AZERTY: a digit by its key\'s place');
    equal(chord({ key: ' ', code: 'Space', ctrlKey: true }), 'Ctrl+Space');
    equal(chord({ key: 'Enter', code: 'Enter', shiftKey: true }), 'Shift+Enter');
});

test('a character typed with AltGr is no chord of a keymap', () => {
    const chord = (init) => keyChord(new KeyboardEvent('keydown', init));
    const altGr = { ctrlKey: true, altKey: true }; // (how Windows gives AltGr to a page)
    equal(chord({ key: 'l', code: 'KeyL', ...altGr }), 'Ctrl+Alt+L');
    equal(chord({ key: '3', code: 'Digit3', ...altGr }), 'Ctrl+Alt+3');
    equal(chord({ key: 'ł', code: 'KeyL', ...altGr }), 'ł', 'Polish AltGr+L');
    equal(chord({ key: '@', code: 'KeyQ', ...altGr }), '@', 'German AltGr+Q');
    equal(chord({ key: '@', code: 'Digit0', ...altGr }), '@', 'French AltGr+0');
    equal(chord({ key: 'Dead', code: 'Digit2', ...altGr }), 'Dead', 'a dead key');
    equal(chord({ key: 'д', code: 'KeyL', ...altGr }), 'Ctrl+Alt+L', 'a Cyrillic layout: the letter is the key\'s own');
    equal(chord({ key: 'ґ', code: 'KeyU', ...altGr, modifierAltGraph: true }), 'ґ',
        'Ukrainian AltGr and its letter, where the browser says that AltGr is down');
    equal(chord({ key: '[', code: 'BracketLeft', ...altGr }), 'Ctrl+Alt+[', 'a key a host may bind');
    equal(chord({ key: 'Enter', code: 'Enter', ...altGr }), 'Ctrl+Alt+Enter');
    equal(chord({ key: 'ł', code: 'KeyL', ctrlKey: true }), 'Ctrl+L', 'Ctrl alone is no AltGr');
});
