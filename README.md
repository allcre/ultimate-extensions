# ultimate-extensions

Personal extensions for [Ultimate](https://github.com/HazAT/ultimate). They live in `~/.ultimate/extensions/`, load in every project on the machine, and Ultimate updates leave them alone.

| Extension | What it does |
|---|---|
| [`artifacts`](artifacts/README.md) | An **Artifacts** tab in the right panel that lists every Markdown file an agent writes, and a full-page reader for them (outline, file list, math with Temml, images beside the file) with buttons to copy each file as Markdown or rich text. Also typesets math in chat: `` `$…$` `` code spans and ` ```math ` blocks, and copies math as LaTeX (selections, each equation, whole messages). A `check` action reports math in a note that would show broken (Temml parse errors, a `\|` inside table math). |
| [`ask-about`](ask-about/README.md) | Select part of an agent's reply (or of a file in the Artifacts reader) and press **Ask about this** (`⌥A`) to quote it, math as LaTeX, in that conversation's composer and type your question. In @ultimate's chat, **Side chat** (`⌥⇧A`) quotes it into a side chat instead. |
| [`one-window`](one-window/README.md) | Shows every project inside the one installed Ultimate Chrome app, with no out-of-scope address bar when switching projects from the rail. |
| [`safari-links`](safari-links/README.md) | Opens links to outside websites in Safari instead of Chrome (macOS). |
| [`theme-sync`](theme-sync/README.md) | Keeps the light or dark theme the same in every project, light by default. The ⌘K toggle changes all of them. |
| [`websearch`](websearch/README.md) | Free `web_search` (DuckDuckGo) and `web_fetch` (page to Markdown) tools for agents. No API key, account or cost. |

## Install

```sh
git clone https://github.com/allcre/ultimate-extensions ~/.ultimate/extensions
```

To merge them into an existing `~/.ultimate/extensions/`, copy the folders you want instead. Ultimate loads them live, with no restart. Each folder's README covers what it does, its settings and its limits.

## Related settings

These aren't extensions, but they pair well with them. They go in `~/.ultimate/settings.json`; never put tokens inline.

```json
{
  "mcpServers": {
    "brightspace": { "command": "npx", "args": ["-y", "brightspace-mcp-server@latest"] },
    "notion": { "command": "npx", "args": ["-y", "mcp-remote@latest", "https://mcp.notion.com/mcp"] }
  }
}
```

- [`brightspace-mcp-server`](https://github.com/RohanMuppa/brightspace-mcp-server) is read-only access to D2L Brightspace courses. Run its `setup` once in a terminal to sign in.
- `mcp-remote` handles Notion's OAuth sign-in in the browser, which Ultimate's MCP client doesn't support yet.

## License

MIT, see [LICENSE](LICENSE). `artifacts/temml.mjs` is [Temml](https://temml.org), MIT, see [artifacts/temml.LICENSE](artifacts/temml.LICENSE).
