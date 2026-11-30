/**
 * Checks a Markdown note for math the reader cannot show: math Temml fails to parse, and a `|` inside math in a table
 * row, which the table takes as a column break even inside a code span. Pure and fast: no model, no DOM.
 */
import temml from './temml.mjs'
import { mathSpan, prepare } from './math.ts'

export type Problem = {
  /** 1-based line in the file; missing when the math could not be found again in the source. */
  line?: number
  kind: 'parse' | 'table-pipe'
  tex: string
  message: string
}

const PIPE_FIX =
  '`|` in math splits a table cell, even in a code span: use \\lvert/\\rvert for kets and bras, \\mid for "given", \\Vert for norms'

const fence = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})(.*)$/
const codeSpan = /(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g
const delimiterRow = /^[ \t]*(?:>[ \t]*)*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/

/** Each piece of math the reader renders, in order: `math` fences and the code spans `prepare` marks. */
function mathIn(body: string, markedOnly: boolean) {
  const found: { tex: string; display: boolean }[] = []
  const lines = body.split('\n')
  let prose: string[] = []
  const flush = () => {
    for (const [, , code] of prose.join('\n').matchAll(codeSpan)) {
      const math = mathSpan(code, markedOnly)
      if (math) found.push(math)
    }
    prose = []
  }
  for (let i = 0; i < lines.length; i++) {
    const open = fence.exec(lines[i])
    if (!open) {
      prose.push(lines[i])
      continue
    }
    flush()
    const content: string[] = []
    while (++i < lines.length) {
      const closing = lines[i].trim().replace(/^(?:>[ \t]*)*/, '')
      if (closing.startsWith(open[1]) && closing.replace(/[`~]/g, '') === '') break
      content.push(lines[i])
    }
    const tex = content.join('\n').trim()
    if (open[2].trim() === 'math' && tex) found.push({ tex, display: true })
  }
  flush()
  return found
}

const parseError = (tex: string, display: boolean) => {
  try {
    temml.renderToString(tex, { displayMode: display, throwOnError: true, trust: false })
    return undefined
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return message.split('\n')[0].trim()
  }
}

/** The lines of GFM tables (header and body rows, not the delimiter row), outside code fences. */
function tableRows(lines: string[]) {
  const rows: number[] = []
  let inFence: string | undefined
  for (let i = 0; i < lines.length; i++) {
    const open = fence.exec(lines[i])
    if (inFence) {
      if (open && open[1].startsWith(inFence) && !open[2].trim()) inFence = undefined
      continue
    }
    if (open) {
      inFence = open[1]
      continue
    }
    if (!lines[i].includes('|') || !lines[i + 1]?.includes('|') || !delimiterRow.test(lines[i + 1]))
      continue
    rows.push(i)
    for (i += 2; i < lines.length && lines[i].trim(); i++) rows.push(i)
    i--
  }
  return rows
}

export function checkNote(markdown: string): Problem[] {
  const { body } = prepare(markdown)
  const lines = markdown.split('\n')
  const problems: Problem[] = []

  let cursor = 0
  const lineOf = (tex: string) => {
    const first = tex.split('\n').find((line) => line.trim())?.trim() ?? tex
    let at = markdown.indexOf(first, cursor)
    if (at < 0) at = markdown.indexOf(first)
    if (at < 0) return undefined
    cursor = at + first.length
    return markdown.slice(0, at).split('\n').length
  }
  for (const { tex, display } of mathIn(body, true)) {
    const line = lineOf(tex)
    const message = parseError(tex, display)
    if (message) problems.push({ ...(line && { line }), kind: 'parse', tex, message })
  }

  for (const row of tableRows(lines))
    for (const { tex } of mathIn(prepare(lines[row]).body, false))
      if (tex.includes('|'))
        problems.push({ line: row + 1, kind: 'table-pipe', tex, message: PIPE_FIX })

  return problems.sort((a, b) => (a.line ?? 0) - (b.line ?? 0))
}
