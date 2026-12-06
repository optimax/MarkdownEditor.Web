// WebMark's files (the example editor's): picking, reading and writing them, apart from the page that shows them. Where the
// browser has the File System Access API (Chrome and Edge, 2026), a file opened is saved back into itself, and Save As
// asks where; where it has none (Firefox, Safari), a file is picked with a file input, and saving downloads it.

const TYPES = [{
    description: 'Markdown and text',
    accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.mkd'], 'text/plain': ['.txt'] },
}];
// (what is opened: a CSV and a TSV too, each a document of one table -- MaxMark's a239087; what is saved is Markdown)
const OPEN_TYPES = [{
    description: 'Markdown, text and tables',
    accept: { ...TYPES[0].accept, 'text/csv': ['.csv'], 'text/tab-separated-values': ['.tsv'] },
}];

/** Whether a file is saved back into itself here (else Save downloads it). */
export const savesInPlace = typeof window.showOpenFilePicker === 'function' &&
    typeof window.showSaveFilePicker === 'function';

const cancelled = (error) => error?.name === 'AbortError';

async function bytesOf(file) {
    return new Uint8Array(await file.arrayBuffer());
}

/**
 * Asks for files to open: `[{ name, bytes, handle }]` (`handle` null where a file cannot be saved back), none if
 * cancelled.
 */
export async function pickFiles() {
    if (savesInPlace) {
        let handles;
        try {
            handles = await window.showOpenFilePicker({ multiple: true, types: OPEN_TYPES });
        } catch (error) {
            if (cancelled(error)) return [];
            throw error;
        }
        return Promise.all(handles.map(
            async (handle) => ({ name: handle.name, bytes: await bytesOf(await handle.getFile()), handle })));
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.md,.markdown,.mdown,.mkd,.txt,.csv,.tsv,text/markdown,text/plain,text/csv';
    const picked = await new Promise((resolve) => {
        input.addEventListener('change', () => resolve([...input.files]));
        input.addEventListener('cancel', () => resolve([]));
        input.click();
    });
    return Promise.all(picked.map(async (file) => ({ name: file.name, bytes: await bytesOf(file), handle: null })));
}

/** The files of a drop: as `pickFiles` gives them (with their handles where the browser gives those). */
export async function filesOfDrop(dataTransfer) {
    const out = [];
    for (const item of [...(dataTransfer?.items ?? [])]) {
        if (item.kind !== 'file') continue;
        const file = item.getAsFile();
        // (the handle is asked for at once: the items are gone when the drop's handler returns)
        const asked = typeof item.getAsFileSystemHandle === 'function'
            ? item.getAsFileSystemHandle().catch(() => null) : null;
        out.push({ file, asked });
    }
    return Promise.all(out.map(async ({ file, asked }) => {
        const handle = await asked;
        if (handle && handle.kind !== 'file') return null;
        return file ? { name: file.name, bytes: await bytesOf(file), handle: handle ?? null } : null;
    })).then((list) => list.filter(Boolean));
}

/** The bytes of an open file as they are on the disk now. */
export async function readHandle(handle) {
    return bytesOf(await handle.getFile());
}

/** Whether two handles are of one file. */
export async function sameFile(a, b) {
    if (!a || !b) return false;
    try {
        return await a.isSameEntry(b);
    } catch {
        return false;
    }
}

/**
 * Asks where to save a file named `name`: its handle, or null if cancelled (or where there is nowhere to ask). `near`, a
 * file's handle, opens the dialog in that file's folder.
 */
export async function pickSave(name, near = null) {
    if (!savesInPlace) return null;
    try {
        return await window.showSaveFilePicker({ suggestedName: name, types: TYPES, ...(near ? { startIn: near } : {}) });
    } catch (error) {
        if (cancelled(error)) return null;
        throw error;
    }
}

/** Writes `bytes` into the file of `handle` (the browser asks the user, the first time, whether the page may). */
export async function write(handle, bytes) {
    const writable = await handle.createWritable();
    try {
        await writable.write(bytes);
    } catch (error) {
        await writable.abort().catch(() => {}); // (the file stays as it was: nothing half written is kept)
        throw error;
    }
    await writable.close();
}

/** Gives `bytes` to the user as a file named `name`, where a file cannot be written in place. */
export function download(name, bytes) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([bytes], { type: 'text/markdown' }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
