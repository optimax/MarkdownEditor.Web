---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## Insert > Image From File... in WebMark

From "Pictures Pasted or Dropped" (Claude, 2026-12-16; the user: "Add and process"). MaxMark's Insert > Image From File... picks a picture, copies it into the document's pictures' folder and puts it in, pointing at the copy; a document never saved is asked to be saved first (MaxMark's manual, "Pictures"). WebMark keeps pictures pasted or dropped so now: the same, from a file picked, through the editor's `savePicture`.

## A Document's Own Pictures Shown From Its Folder

From "Pictures Pasted or Dropped" (Claude, 2026-12-16; the user: "Add and process"). MaxMark shows the pictures a document points at on the disk, `notes.images/shot.png`. WebMark shows only those pasted or dropped while the document is open, as a page cannot load a file by its address; where it has the document's folder (picked for pictures, and remembered), it can read the others from it and show them.
