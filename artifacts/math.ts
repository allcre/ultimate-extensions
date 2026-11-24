/**
 * Splits a Markdown file into its front matter and a body whose math the Markdown parser cannot touch: display math
 * on lines of its own becomes a `math` fence, other `$…$`, `$$…$$`, `\(…\)` and `\[…\]` become code spans
 * (`` `$…$` `` behind an invisible mark) that the inline-code renderer shows as math. Code fences and code spans stay
 * as written.
 */
export function prepare(markdown: string): {
  frontmatter?: string
  body: string
} {
  const front = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown)
  const body = front ? markdown.slice(front[0].length) : markdown
  return { frontmatter: front?.[1], body: protectMath(body) }
}

const fence = /^([ \t]*)(`{3,}|~{3,})/

function protectMath(markdown: string) {
  const lines = markdown.split('\n')
  const out: string[] = []
  let prose: string[] = []
  const flush = () => {
    if (prose.length) out.push(protectProse(prose.join('\n')))
    prose = []
  }
  for (let i = 0; i < lines.length; i++) {
    const open = fence.exec(lines[i])
    if (!open) {
      prose.push(lines[i])
      continue
    }
    flush()
    const marker = open[2]
    out.push(lines[i])
    while (++i < lines.length) {
      out.push(lines[i])
      if (lines[i].trim().startsWith(marker) && lines[i].trim().replace(/[`~]/g, '') === '') break
    }
  }
  flush()
  return out.join('\n')
}

const displayBlock =
  /^([ \t]*(?:>[ \t]*)*)(\$\$|\\\[)[ \t]*\n?([\s\S]*?)\n?[ \t]*(\$\$|\\\])[ \t]*$/gm

function protectProse(text: string) {
  const blocks = text.replace(displayBlock, (whole, indent: string, start, tex: string, end) => {
    if ((start === '$$') !== (end === '$$') || !tex.trim()) return whole
    const lines = tex.trim().split('\n')
    return [`${indent}\`\`\`math`, ...lines.map((line) => indent + line), `${indent}\`\`\``].join(
      '\n',
    )
  })
  return blocks
    .split(/(^[ \t]*```math\n[\s\S]*?\n[ \t]*```$)/m)
    .map((part, index) => (index % 2 ? part : protectInline(part)))
    .join('')
}

const inline =
  /(`+)[\s\S]*?\1|\\\$|\$\$([\s\S]+?)\$\$|\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|\$(?=[^\s$])((?:\\.|[^$\\\n])+?)(?<=[^\s\\])\$(?!\d)/g

function protectInline(text: string) {
  return text.replace(
    inline,
    (whole, ticks: string, display?: string, paren?: string, bracket?: string, math?: string) => {
      if (ticks || whole === '\\$') return whole
      const tex = display ?? bracket
      if (tex !== undefined) return code(`$$${tex.trim()}$$`)
      return code(`$${(paren ?? math)!.trim()}$`)
    },
  )
}

/** Starts every code span `protectMath` makes, so a code span someone wrote as `$x$` stays code. */
const MARK = '\u2063'

const code = (text: string) => {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const ticks = '`'.repeat(longest + 1)
  return longest ? `${ticks} ${MARK}${text} ${ticks}` : `${ticks}${MARK}${text}${ticks}`
}

/**
 * A chat message with its math as plain `$…$` and `$$…$$`, for Notion, Obsidian or Overleaf: a `` `$x$` `` code span
 * loses its backticks and a ` ```math ` fence becomes a `$$` block. Other code stays as written. Nothing when the
 * message holds no math.
 */
export function unwrapMath(markdown: string): string | undefined {
  const lines = markdown.split('\n')
  const out: string[] = []
  let found = false
  for (let i = 0; i < lines.length; i++) {
    const open = fence.exec(lines[i])
    if (!open) {
      out.push(
        lines[i].replace(/(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (whole, _ticks, code: string) => {
          const math = mathSpan(code)
          if (!math) return whole
          found = true
          return math.display ? `$$${math.tex}$$` : `$${math.tex}$`
        }),
      )
      continue
    }
    const math = /^math\s*$/.test(lines[i].slice(open[0].length))
    const opening = lines[i]
    const body: string[] = []
    let closing: string | undefined
    while (++i < lines.length) {
      if (lines[i].trim().startsWith(open[2]) && lines[i].trim().replace(/[`~]/g, '') === '') {
        closing = lines[i]
        break
      }
      body.push(lines[i])
    }
    if (math && body.join('').trim()) {
      found = true
      out.push(`${open[1]}$$`, ...body, `${open[1]}$$`)
    } else out.push(opening, ...body, ...(closing === undefined ? [] : [closing]))
  }
  return found ? out.join('\n') : undefined
}

/**
 * A code span that holds math: its TeX and whether it is display math. In chat any `` `$…$` `` or `` `$$…$$` `` span
 * is math; with `markedOnly`, as in the Artifacts reader, only the spans `protectMath` made are.
 */
export function mathSpan(
  code: string,
  markedOnly = false,
): { tex: string; display: boolean } | undefined {
  const match = (markedOnly ? /^\u2063(\$\$?)([\s\S]+)\1$/ : /^\u2063?(\$\$?)([\s\S]+)\1$/).exec(
    code.trim(),
  )
  const tex = match?.[2]
  if (!tex || /^[\s$]|[\s$]$|(?<!\\)\$/.test(tex)) return undefined
  return { tex, display: match[1] === '$$' }
}
