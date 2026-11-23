Keeps Ultimate's light or dark theme the same in every project on this machine, light unless chosen otherwise.

Each project runs on its own port, so each browser origin keeps its own `localStorage` theme, which the core treats as
dark until toggled. This extension keeps one machine-wide choice as `theme` (`"light"` or `"dark"`) in
`~/.ultimate/settings.json`; a machine without that key is light.

- It replaces the ⌘K command "Toggle light and dark theme" (`theme.toggle`, the built-in `theme` extension's id): the
  command switches this page at once and writes the choice to the settings file.
- Every project's server watches the file and records `theme-sync.changed` when `theme` changes, by a toggle or by hand,
  so every open page of every project reads it again and follows. A page also reads it when it loads and when its
  window regains focus. A page writes only when someone toggles, never to follow another page.
- A page the browser tool opens with `theme: "dark"` keeps dark; other agent-driven pages follow the machine.

Actions: `get` (no arguments → `"light"` or `"dark"`) and `set` (`"light"` or `"dark"` → null).
