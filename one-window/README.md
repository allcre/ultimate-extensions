Shows every project inside the one installed Ultimate app, without Chrome's out-of-scope address bar.

Each project runs on its own port, which Chrome treats as a different site, so following the projects rail out of the
installed app shows a bar with the URL, and closing it returns to the app's own project. In the installed app
(`display-mode: standalone`, on a loopback address), a plain click on another project in the rail now shows that
project in a frame beside the rail, at the app's own hostname and the project's port (same site, so the project keeps
its own settings). The framed page hides its own rail and title bar, so this page's rail keeps switching; clicking the
app's own project closes the frame. Each project already allows loopback pages to frame it (`frame-ancestors` in
`server/main.ts`).

- ⌘-, Ctrl-, Shift- or Alt-click keeps the browser's behaviour (a new tab or window).
- In a normal browser tab nothing changes.
- A framed project cannot ask for notification permission; the app's own project can.
- It relies on the rail's markup (`nav[aria-label="Projects"]`, `[data-project]` rows); if that changes, clicks fall
  back to Chrome's out-of-scope bar.
