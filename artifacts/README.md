Lists the Markdown files agents write in the Artifacts tab of the right panel, with a reader that renders math and buttons to copy each file.

- **What shows up:** every `.md` file an agent of this project wrote or edited with `write` or `edit`, wherever it
  lives (most notes go outside the project folder), newest first. Ultimate's own files are left out: anything under a
  `.ultimate/` folder, the Ultimate clone, `node_modules` and temp folders. A file written in a branch's worktree is
  listed under its path in the project, and read from the worktree while that still exists. Files written before this
  extension existed were added once from the history (`backfilled` in the index).
- **Where it is kept:** the root conversation's `artifacts.index` document, so the list is per project and updates
  live. An `afterTool` hook records each successful write or edit of a `.md` file.
- **Opening a file:** a row, the "open ›" link on a write or edit card of a `.md` file, a `.md` path in a code span,
  or a Markdown link to a local `.md` file. Opening one by hand adds it to the list even if it was left out above,
  such as a file made with `bash`. The file is read again when an agent writes it and when the window regains focus.
- **Pin and dismiss:** a pinned file stays on top. A dismissed file is hidden until an agent writes it again.
- **Copy:** "Markdown" copies the file as written, `$…$` math included, for Notion or Obsidian. "Rich text" copies the
  rendered page as HTML (with the file as plain text beside it) for Docs or email, where math may come out as plain text.
- **Math:** `$…$`, `$$…$$`, `\(…\)` and `\[…\]` render with [Temml](https://temml.org) (vendored as `temml.mjs`,
  MIT, see `temml.LICENSE`) as MathML, so no fonts are loaded. `math.ts` turns math into marked code spans and `math`
  fences before the Markdown parser sees it, so `\%` and `_` survive; a code span someone wrote as `` `$x$` `` stays
  code. A ` ```math ` fence renders as math in messages too. Like Pandoc, a `$` followed by a space never opens math,
  but "$5 and $10" in one paragraph still reads as math.
- **Large files:** over 300 KB the reader shows the text unformatted; over 2 MB it does not open.
- Front matter (a `---` block at the top) shows as a small table. Images with relative paths do not load.

Actions: `read` (`{ path }` of an indexed file → its text, size and modified time, or `missing`), `mark`
(`{ path, pinned?, dismissed? }` → null) and `add` (`{ path }` of a `.md` file, relative to the conversation's folder
→ its indexed path).
