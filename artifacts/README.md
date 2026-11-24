Lists the Markdown files agents write in the Artifacts tab of the right panel, with a reader that renders math and buttons to copy each file. It also renders math in chat: messages, message bubbles and final answers.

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
  rendered page as HTML (with the file as plain text beside it) for Docs or email, with each equation as its `$…$` or
  `$$…$$` LaTeX.
- **Copying math:** anywhere on the page (messages, bubbles, final answers, the reader), copying a selection that
  holds math puts each equation on the clipboard as LaTeX, `$…$` inline and `$$…$$` for display, in both the plain
  text and the HTML, instead of garbled MathML. A selection that starts or ends inside an equation takes all of it.
  Hovering an equation shows a small copy button that copies just its LaTeX, without delimiters. A message with math
  gets a Σ button in its hover row that copies the message with its math as plain `$…$` (no backticks) and its
  ` ```math ` blocks as `$$` blocks, for Notion, Obsidian or Overleaf; the core copy button keeps the code spans.
- **Math:** `$…$`, `$$…$$`, `\(…\)` and `\[…\]` render with [Temml](https://temml.org) (vendored as `temml.mjs`,
  MIT, see `temml.LICENSE`) as MathML, so no fonts are loaded. `math.ts` turns math into marked code spans and `math`
  fences before the Markdown parser sees it, so `\%` and `_` survive; a code span someone wrote as `` `$x$` `` stays
  code. Like Pandoc, a `$` followed by a space never opens math, but "$5 and $10" in one paragraph still reads as math.
- **Math in chat:** core Markdown has no hook for plain `$…$` text, so in messages math goes in code: an inline code
  span holding `$…$` (`` `$\sigma_x$` ``) renders as inline math, one holding `$$…$$` as display math, and a ` ```math `
  fence as display math. Prices ("$5 and $10") and plain `$…$` text stay as written, and so do code spans that are not
  exactly one `$…$` (`` `$HOME` ``, `` `echo $PATH` ``, `` `$a$ and $b$` ``). To show TeX source, put it in a
  ` ```latex ` fence. In the reader, a `` `$x$` `` span the file's author wrote still stays code.
- **Large files:** over 300 KB the reader shows the text unformatted; over 2 MB it does not open.
- Front matter (a `---` block at the top) shows as a small table. Images with relative paths do not load.

Actions: `read` (`{ path }` of an indexed file → its text, size and modified time, or `missing`), `mark`
(`{ path, pinned?, dismissed? }` → null) and `add` (`{ path }` of a `.md` file, relative to the conversation's folder
→ its indexed path).
