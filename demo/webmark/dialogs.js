// WebMark's dialogs (the example editor's), each a <dialog> shown over the page and answered with a promise: a
// message, a choice between buttons, a question with a box to answer in, and a small form. Escape cancels one (its
// answer is null), and Enter chooses its first button.

function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

/** Whether a dialog is open (the keys are its own then). */
export const dialogOpen = () => document.querySelector('dialog[open]') !== null;

/**
 * Shows a dialog: `title`, `content` (a text, its paragraphs parted by a blank line, or an element) and `buttons`
 * (`[{ label, value }]`, the first the one Enter chooses). Gives the chosen button's value, or null when the dialog
 * was cancelled (Escape). `focus` is the element to put the keyboard in, else the first button.
 */
export function showDialog({ title, content, buttons, focus = null, wide = false }) {
    return new Promise((resolve) => {
        const dialog = el('dialog', wide ? 'dialog wide' : 'dialog');
        const form = el('form');
        form.method = 'dialog';
        const body = el('div', 'dialog-body');
        if (typeof content === 'string') {
            for (const paragraph of content.split(/\n\n+/)) body.append(el('p', null, paragraph));
        } else if (content) {
            body.append(content);
        }
        const row = el('div', 'dialog-buttons');
        for (const { label, value } of buttons) {
            const button = el('button', null, label);
            button.type = 'submit';
            button.value = value;
            row.append(button);
        }
        form.append(el('h2', null, title), body, row);
        dialog.append(form);
        dialog.addEventListener('close', () => {
            dialog.remove();
            resolve(dialog.returnValue || null);
        });
        document.body.append(dialog);
        dialog.showModal();
        (focus ?? row.querySelector('button'))?.focus();
        if (focus && typeof focus.select === 'function') focus.select();
    });
}

/** A message, with an OK button. */
export function tell(title, message) {
    return showDialog({ title, content: message, buttons: [{ label: 'OK', value: 'ok' }] });
}

/** A question answered with one of `buttons` (`[{ label, value }]`): the value chosen, or null. */
export function choose(title, message, buttons) {
    return showDialog({ title, content: message, buttons });
}

/** Asks for a line of text, `value` in the box to start with: what was typed, or null when cancelled. */
export async function ask(question, value = '', title = 'WebMark') {
    const label = el('label', 'dialog-field');
    const input = el('input');
    input.type = 'text';
    input.value = value ?? '';
    input.spellcheck = false;
    label.append(el('span', null, question), input);
    const answer = await showDialog({
        title, content: label, focus: input,
        buttons: [{ label: 'OK', value: 'ok' }, { label: 'Cancel', value: '' }],
    });
    return answer === 'ok' ? input.value : null;
}

/**
 * Asks for several values: `fields` are `[{ name, label, value, type ('number' or 'text'), min, max }]`. Gives
 * `{ name: value }` (a number field's a number, within its limits), or null when cancelled.
 */
export async function askFor(title, fields, okLabel = 'OK') {
    const box = el('div', 'dialog-fields');
    const inputs = fields.map((field) => {
        const label = el('label', 'dialog-field');
        const input = el('input');
        input.type = field.type ?? 'text';
        input.value = field.value ?? '';
        if (field.min !== undefined) input.min = field.min;
        if (field.max !== undefined) input.max = field.max;
        label.append(el('span', null, field.label), input);
        box.append(label);
        return input;
    });
    const answer = await showDialog({
        title, content: box, focus: inputs[0],
        buttons: [{ label: okLabel, value: 'ok' }, { label: 'Cancel', value: '' }],
    });
    if (answer !== 'ok') return null;
    const values = {};
    fields.forEach((field, index) => {
        const typed = inputs[index].value;
        if (field.type !== 'number') {
            values[field.name] = typed;
            return;
        }
        const number = Math.round(Number(typed));
        const low = field.min ?? -Infinity, high = field.max ?? Infinity;
        values[field.name] = Number.isFinite(number) ? Math.max(low, Math.min(high, number)) : field.value;
    });
    return values;
}

/** A table of rows of cells (texts), with a row of headings: for a dialog's content. */
export function tableOf(headings, rows) {
    const table = el('table', 'dialog-table');
    const head = el('tr');
    for (const heading of headings) head.append(el('th', null, heading));
    table.append(head);
    for (const row of rows) {
        const line = el('tr');
        for (const cell of row) line.append(el('td', null, cell));
        table.append(line);
    }
    return table;
}
