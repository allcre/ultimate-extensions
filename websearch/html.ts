const entities: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  middot: '·',
  bull: '•',
  times: '×',
  minus: '−',
  deg: '°',
  copy: '©',
  reg: '®',
  trade: '™',
}

export function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name: string) => {
    if (name[0] !== '#') return entities[name.toLowerCase()] ?? match
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : +name.slice(1)
    if (code === 0xe000 || code === 0xe001) return '' // htmlToMarkdown's placeholder marks
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
  })
}

const inline = (html: string) =>
  decodeEntities(html.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim()

export type SearchResult = {
  title: string
  url: string
  snippet: string
}

/** Results of DuckDuckGo's HTML endpoint, ads left out; null when the page is a bot check. */
export function parseDuckDuckGo(html: string): SearchResult[] | null {
  if (/anomaly-modal|challenge-form/.test(html)) return null
  const results: SearchResult[] = []
  for (const block of html.split(/<div class="result results_links/).slice(1)) {
    if (/^[^"]*result--ad/.test(block)) continue
    const link = /<a[^>]*class="result__a"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(block)
    if (!link) continue
    const href = decodeEntities(link[1])
    const target = /[?&]uddg=([^&]+)/.exec(href)
    let url = href.startsWith('//') ? `https:${href}` : href
    try {
      if (target) url = decodeURIComponent(target[1])
    } catch (error) {
      if (!(error instanceof URIError)) throw error
      continue
    }
    if (!/^https?:\/\//.test(url)) continue
    const snippet = /class="result__snippet"[^>]*>([\s\S]*?)<\/a>/.exec(block)
    results.push({ title: inline(link[2]), url, snippet: snippet ? inline(snippet[1]) : '' })
  }
  return results
}

/** The TeX source of a MathML element: alttext, a TeX annotation, or Wikipedia's data-mw. */
function math(attrs: string, body: string) {
  const encoded =
    /alttext="([^"]*)"/.exec(attrs)?.[1] ??
    /<annotation[^>]*x-tex[^>]*>([\s\S]*?)<\/annotation>/.exec(body)?.[1]
  let tex = encoded === undefined ? undefined : decodeEntities(encoded)
  const source = /"extsrc":("(?:[^"\\]|\\.)*")/.exec(decodeEntities(attrs))?.[1]
  if (tex === undefined && source)
    try {
      tex = JSON.parse(source) as string
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error
    }
  return tex
    ?.replace(/^\s*\{\\displaystyle\s*([\s\S]*)\}\s*$/, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

const voids = /^(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i

/** Removes each element whose opening tag passes test, with everything inside it (only the tag when it is never closed). */
function drop(html: string, test: (tag: string) => boolean) {
  const tag = /<([a-z][\w-]*)\b[^>]*>/gi
  let out = ''
  let last = 0
  for (let open = tag.exec(html); open; open = tag.exec(html)) {
    if (!test(open[0])) continue
    out += html.slice(last, open.index)
    let end = open.index + open[0].length
    if (!voids.test(open[1]) && !open[0].endsWith('/>')) {
      const nested = new RegExp(`<(/?)${open[1]}\\b[^>]*>`, 'gi')
      nested.lastIndex = end
      let depth = 1
      for (let next = nested.exec(html); depth && next; next = depth ? nested.exec(html) : null) {
        depth += next[1] ? -1 : 1
        end = next.index + next[0].length
      }
      if (depth) end = open.index + open[0].length
    }
    last = tag.lastIndex = end
  }
  return out + html.slice(last)
}

/** Tags of parts nobody reads: hidden, navigation, and Wikipedia's edit links, menus and navboxes. */
const hidden = (tag: string) =>
  /\saria-hidden="true"|\srole="(navigation|banner|contentinfo|search)"|\sclass="[^"]*\b(mw-editsection|vector-dropdown|navbox|mw-jump-link)\b/i.test(
    tag,
  ) || /\shidden(?=[\s>=/])/i.test(tag.replace(/"[^"]*"|'[^']*'/g, '""'))

const pick = (html: string, tag: string) => {
  const start = html.search(new RegExp(`<${tag}[\\s>]`, 'i'))
  const end = html.toLowerCase().lastIndexOf(`</${tag}>`)
  return start >= 0 && end > start ? html.slice(start, end) : undefined
}

/** Readable markdown of an HTML page: the main or article content when the page marks it; links as markdown when asked. */
export function htmlToMarkdown(html: string, base: string, links = false) {
  const title = inline(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? '')
  html = html.replace(/<!--[\s\S]*?-->|[\uE000\uE001]/g, '')
  const content = pick(html, 'main') ?? pick(html, 'article')
  html = content ?? pick(html, 'body') ?? html
  html = html.replace(
    /<(script|style|noscript|template|svg|iframe|canvas|nav|footer|aside|button|select|dialog)\b[\s\S]*?<\/\1>/gi,
    '',
  )
  if (!content) html = html.replace(/<header\b[\s\S]*?<\/header>/gi, '')
  html = drop(html, hidden)
  const blocks: string[] = []
  const keep = (text: string) => `\uE000${blocks.push(text) - 1}\uE001`
  html = html
    .replace(/<math\b([^>]*)>([\s\S]*?)<\/math>/gi, (_, attrs: string, body: string) => {
      const tex = math(attrs, body)
      if (!tex) return keep(inline(body))
      return keep(
        /display="block"|math-element-block/.test(attrs) ? `\n\n$$${tex}$$\n\n` : `$${tex}$`,
      )
    })
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, code: string) =>
      keep(
        `\n\n\`\`\`\n${decodeEntities(code.replace(/<[^>]*>/g, '')).replace(/^\n|\n$/g, '')}\n\`\`\`\n\n`,
      ),
    )
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, code: string) => keep(`\`${inline(code)}\``))
    .replace(
      /<a\b[^>]*?href="([^"]*)"[^>]*>((?:[^<]|<(?!\/?a\b))*)<\/a>/gi,
      (_, href: string, text: string) => {
        const label = inline(text)
        if (!label || !links) return keep(label)
        try {
          const url = new URL(decodeEntities(href), base)
          return /^https?:$/.test(url.protocol) &&
            !(url.hash && url.href.split('#')[0] === base.split('#')[0])
            ? keep(`[${label}](${url.href})`)
            : keep(label)
        } catch (error) {
          if (!(error instanceof TypeError)) throw error
          return keep(label)
        }
      },
    )
    .replace(/\s+/g, ' ')
    .replace(
      /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi,
      (_, level: string, text: string) => `\n\n${'#'.repeat(+level)} ${text}\n\n`,
    )
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<(br|tr)\b[^>]*>/gi, '\n')
    .replace(/<hr\b[^>]*>/gi, '\n\n---\n\n')
    .replace(/<(td|th)\b[^>]*>/gi, ' | ')
    .replace(
      /<\/?(p|div|section|article|main|header|ul|ol|table|blockquote|figure|figcaption|dl|dt|dd)\b[^>]*>/gi,
      '\n\n',
    )
    .replace(/<[^>]*>/g, '')
  let text = decodeEntities(html)
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
  while (/\uE000\d+\uE001/.test(text))
    text = text.replace(/\uE000(\d+)\uE001/g, (_, index: string) => blocks[+index])
  return {
    title,
    text: text
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  }
}
