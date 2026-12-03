---
Title: TO-DO
---

# TO-DO MarkdownEditor.Web

> **IMPORTANT**: Follow the instructions found in [`TO-DO-INSTRUCTIONS.md`](TO-DO-INSTRUCTIONS.md).
>
---

## [QUESTION] Tab Tooltip

The tooltip does not give the full path of the file being edited. These are local files, so the path is essential.

**The situation.** WebMark is a page in a browser, and a browser never tells a page where a file is. When you open `C:\Work\Notes\plan.md`, the page is given the file's name, `plan.md`, its contents, and the right to save it, and nothing of `C:\Work\Notes`. That is so for the Open dialog, for a file dropped on the page, and in every browser; it is deliberate, so that a page cannot learn the layout of your disk. MaxMark and MarkPad are programs, and are given the path. So the tooltip cannot show the full path as things are: nothing was changed, and the tooltip still shows the name. (Looked up 2026-12-02: the File System Access API gives a name, and a path only relative to a folder the user has picked.)

**Q: What should the tooltip show, given that the full path is not to be had?**

- **A folder opened once, and paths from it:** a new File > Open Folder asks you for a folder once. A file in that folder then shows its path from the folder on, in the tab's tooltip, the status bar and Properties: `Notes\plan.md` under `Work`. The page knows the folder's name, not where the folder itself is, so `C:\` is never shown. Chrome and Edge only; a file from outside the folder shows its name.
- **You say where it is:** Properties gets a Location line that you type or paste once for a file, and the tooltip shows it with the name. It works in every browser, but it is as right as what was typed, and is forgotten when the tab is closed.
- **As it is, and saying why:** the tooltip shows the name and a line saying that a browser does not tell a page a file's folder.

**Recommended: a folder opened once.** It is the most a page can truly know, and it needs no typing. A full path would need WebMark to be a program of its own in place of a page (a desktop shell round it), which is a different project: say if that is what is wanted. Until this is answered the tooltip stays as it is.

# END-OF-TO-DO

