Select part of an agent's reply, or of a file in the Artifacts reader, and press "Ask about this" to quote it in the composer and type your question.

- **Where it works:** any selection inside one conversation's transcript (messages, final answers, cards), in
  @ultimate's chat, a branch, or an open thread, and inside the Artifacts reader (`artifacts`), full page or in the
  side panel. A small bar appears above the selection once you let go of the mouse (below it on touch screens, or
  when there is no room above).
- **Ask about this** (`⌥A`) adds the selection to the end of that conversation's composer draft as a Markdown quote
  (`> …`), followed by a blank line, and puts the cursor there. A selection in a branch goes to that branch's
  composer, one in a thread to the thread's. From the full-page Artifacts reader it switches back to the chat
  and quotes into the conversation you were viewing.
- **Thread** (`⌥⇧A`) shows only where the target composer can start threads (@ultimate's, or a standing agent's): it
  turns on that composer's "Start conversations in a thread" (the same as pressing Tab there) before quoting, so
  sending starts a new thread and the conversation carries on. The switch stays on, as it does when you press Tab;
  press Tab again to go back. Only @ultimate and standing agents can start threads, so a branch's reply has no
  thread option: ask the branch itself.
- **Math:** a selection holding math that `artifacts` rendered is quoted as its LaTeX (`$…$`, `$$…$$`), not the
  garbled MathML text. It asks the page's copy handlers for the text (a `copy` event that never reaches the
  clipboard), so artifacts' copy conversion applies; without `artifacts` the plain selected text is quoted.
- **Shortcuts** work while the selection is in a transcript or the reader, and are listed in `⌘K`. There is no
  right-click entry: a web page cannot add items to the browser's own context menu, and replacing that menu would lose
  Copy, Look Up and the rest.

Browser only; no server facet.
