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

// (a file of keyboard shortcuts: Tools > Keyboard Shortcuts' Save As and Load)
const SHORTCUT_TYPES = [{ description: 'Keyboard shortcuts', accept: { 'application/json': ['.json'] } }];
// (a web page written by Export As: MaxMark's)
const PAGE_TYPES = [{ description: 'Web page', accept: { 'text/html': ['.html', '.htm'] } }];
// (a picture: Insert > Image From File..., of MaxMark's kinds)
const PICTURE_TYPES = [{
    description: 'Pictures',
    accept: { 'image/*': ['.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tif', '.tiff', '.webp', '.svg'] },
}];
// (a language of code: Styles > Code Languages' Add Language File and Save Built-In Language, MaxMark's JSON files)
const LANGUAGE_TYPES = [{ description: 'Code language', accept: { 'application/json': ['.json'] } }];
const KINDS = {
    documents: { open: OPEN_TYPES, save: TYPES, multiple: true,
        accept: '.md,.markdown,.mdown,.mkd,.txt,.csv,.tsv,text/markdown,text/plain,text/csv' },
    shortcuts: { open: SHORTCUT_TYPES, save: SHORTCUT_TYPES, multiple: false, accept: '.json,application/json' },
    page: { open: PAGE_TYPES, save: PAGE_TYPES, multiple: false, accept: '.html,.htm,text/html' },
    language: { open: LANGUAGE_TYPES, save: LANGUAGE_TYPES, multiple: true, accept: '.json,application/json' },
    picture: { open: PICTURE_TYPES, save: PICTURE_TYPES, multiple: false, accept: 'image/*,.tif,.tiff,.svg' },
};

/** Whether a file is saved back into itself here (else Save downloads it). */
export const savesInPlace = typeof window.showOpenFilePicker === 'function' &&
    typeof window.showSaveFilePicker === 'function';

/** Whether a folder can be picked here, and written in (the pictures beside a document). */
export const writesFolders = savesInPlace && typeof window.showDirectoryPicker === 'function';

const cancelled = (error) => error?.name === 'AbortError';

async function bytesOf(file) {
    return new Uint8Array(await file.arrayBuffer());
}

// What tells a file as it is now from the same file changed (a page is never told that a file changed: it looks):
// when it was last written, and how long it is.
const stampOfFile = (file) => ({ lastModified: file.lastModified, size: file.size });

/**
 * Asks for files to open: `[{ name, bytes, handle, stamp }]` (`handle` null where a file cannot be saved back; `stamp`
 * the file's as it was read, see `stampOf`), none if cancelled. `kind`: 'documents' (Markdown, text and tables,
 * several), 'shortcuts' (a file of keyboard shortcuts), 'language' (languages of code, several), or 'picture'.
 */
export async function pickFiles(kind = 'documents') {
    const { open, multiple, accept } = KINDS[kind];
    if (savesInPlace) {
        let handles;
        try {
            handles = await window.showOpenFilePicker({ multiple, types: open });
        } catch (error) {
            if (cancelled(error)) return [];
            throw error;
        }
        return Promise.all(handles.map(async (handle) => {
            const file = await handle.getFile();
            return { name: handle.name, bytes: await bytesOf(file), handle, stamp: stampOfFile(file) };
        }));
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = multiple;
    input.accept = accept;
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
        return file ? { name: file.name, bytes: await bytesOf(file), handle: handle ?? null, stamp: stampOfFile(file) }
            : null;
    })).then((list) => list.filter(Boolean));
}

/**
 * Whether the page may write a file without the browser asking first (it asks only at a click or a key): a file saved
 * by the page since it was opened, or one the user has let it write.
 */
export async function mayWrite(handle) {
    if (typeof handle?.queryPermission !== 'function') return !!handle;
    try {
        return (await handle.queryPermission({ mode: 'readwrite' })) === 'granted';
    } catch {
        return false;
    }
}

/**
 * A file of a handle kept from before (File > Open Recent, the documents of the last visit), as `pickFiles` gives it:
 * where the browser has not let the page read it yet, it is asked first when `ask` is true (which it does only at a
 * click or a key); null where it does not let it, or the file cannot be read, and `{ gone: true }` where the file has
 * been deleted or moved.
 */
export async function reopen(handle, ask = true) {
    try {
        let state = await handle.queryPermission({ mode: 'read' });
        if (state !== 'granted' && ask) state = await handle.requestPermission({ mode: 'read' });
        if (state !== 'granted') return null;
        const file = await handle.getFile();
        return { name: handle.name, bytes: await bytesOf(file), handle, stamp: stampOfFile(file) };
    } catch (error) {
        return error?.name === 'NotFoundError' ? { gone: true } : null;
    }
}

/** The bytes of an open file as they are on the disk now. */
export async function readHandle(handle) {
    return bytesOf(await handle.getFile());
}

/** An open file as it is on the disk now: `{ bytes, stamp }`. */
export async function readFile(handle) {
    const file = await handle.getFile();
    return { bytes: await bytesOf(file), stamp: stampOfFile(file) };
}

/**
 * An open file's stamp as it is now, to tell whether another program changed it: `{ lastModified, size }`,
 * `{ gone: true }` where it has been deleted or moved, or null where it cannot be looked at now (the browser no longer
 * lets the page read it, or it is busy).
 */
export async function stampOf(handle) {
    try {
        return stampOfFile(await handle.getFile());
    } catch (error) {
        return error?.name === 'NotFoundError' ? { gone: true } : null;
    }
}

/** Whether two stamps are of a file as it was: the same time and length, or gone both. */
export const sameStamp = (a, b) => !!a && !!b && (a.gone || b.gone ? !!a.gone && !!b.gone
    : a.lastModified === b.lastModified && a.size === b.size);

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
 * file's handle, opens the dialog in that file's folder. `kind`: as `pickFiles` has it.
 */
export async function pickSave(name, near = null, kind = 'documents') {
    if (!savesInPlace) return null;
    try {
        return await window.showSaveFilePicker({
            suggestedName: name, types: KINDS[kind].save, ...(near ? { startIn: near } : {}),
        });
    } catch (error) {
        if (cancelled(error)) return null;
        throw error;
    }
}

/**
 * Asks for a folder the page may write in (or read, with `mode` 'read'): its handle, or null if cancelled (or where
 * there is none to ask for). `near`, a file's handle, opens the dialog in that file's folder.
 */
export async function pickFolder(near = null, mode = 'readwrite') {
    if (!writesFolders) return null;
    try {
        return await window.showDirectoryPicker({ mode, ...(near ? { startIn: near } : {}) });
    } catch (error) {
        if (cancelled(error)) return null;
        throw error;
    }
}

/**
 * Whether the page may write in a folder picked before (one kept from an earlier visit asks the browser, which asks the
 * user, only at a click or a key).
 */
export async function mayWriteFolder(folder) {
    return mayUseFolder(folder, 'readwrite', true);
}

/**
 * Whether the page may use a folder picked before, to read it (`mode` 'read') or write in it ('readwrite'); where the
 * browser has not let it yet, asked first when `ask` is true (which the browser does only at a click or a key).
 */
export async function mayUseFolder(folder, mode = 'read', ask = false) {
    try {
        if ((await folder.queryPermission({ mode })) === 'granted') return true;
        return ask && (await folder.requestPermission({ mode })) === 'granted';
    } catch {
        return false;
    }
}

/** The file at `path` (its names, folder by folder) under `folder`, as it is now, or null where there is none. */
export async function fileIn(folder, path) {
    try {
        let at = folder;
        for (const name of path.slice(0, -1)) at = await at.getDirectoryHandle(name);
        return await (await at.getFileHandle(path[path.length - 1])).getFile();
    } catch {
        return null;
    }
}

/**
 * The folder under `folder` that holds the file of `handle`, as deep as it is, or null where it is not under it.
 */
export async function folderHolding(folder, handle) {
    try {
        const path = await folder.resolve(handle);
        if (!path) return null;
        let at = folder;
        for (const part of path.slice(0, -1)) at = await at.getDirectoryHandle(part);
        return at;
    } catch {
        return null;
    }
}

/**
 * A new file in `folder` (made there, empty): `name` and `extension` where nothing is in the way, else `name-2`,
 * `name-3`... (MaxMark's `FreeName`).
 */
export async function newFileIn(folder, name, extension) {
    for (let copy = 1; ; copy++) {
        const fileName = (copy === 1 ? name : `${name}-${copy}`) + extension;
        try {
            await folder.getFileHandle(fileName);
        } catch (error) {
            if (error?.name !== 'NotFoundError') throw error;
            return folder.getFileHandle(fileName, { create: true });
        }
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

/** Gives `bytes` to the user as a file named `name` (of the MIME type `type`), where a file cannot be written in place. */
export function download(name, bytes, type = 'text/markdown') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([bytes], { type }));
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
