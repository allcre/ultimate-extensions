Opens links to outside websites in Safari instead of a Chrome tab, in every project.

A plain click on an external `http(s)` link anywhere in Ultimate (a tool card, a panel), and "Open link" in a message's
"Open external link?" dialog (`window.open`), go to the server action `open`, which runs `open -a Safari <url>` (an
argument list, no shell). It works in every page, so also inside one-window's project frames, each calling its own
project's server on this Mac.

- Links to Ultimate itself (the page's own origin, `localhost`, `127.0.0.1`, `*.localhost`) and in-app navigation keep
  the browser's behaviour, so the projects rail and one-window are untouched.
- ⌘-, Ctrl-, Shift-, Alt- or middle-click keeps the browser's behaviour (a new Chrome tab or window).
- A page an agent drives with the browser tool keeps the browser's behaviour, so agents never open Safari windows.

Action: `open` (an `http:` or `https:` URL → null; anything else throws). Only the page calls it. Since Ultimate v2
every action is open to agents too (codemode `tools.action`), so nothing stops an agent from calling it: don't.
