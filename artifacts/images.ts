/**
 * Images a file embeds with a local path. Core Markdown blocks an image it cannot reach by URL, so before parsing,
 * each `![alt](path)` outside code fences becomes a code span behind an invisible mark that the inline-code renderer
 * shows as the image, read through the `image` action.
 */

const MARK = '\u2064'
const fence = /^[ \t]*(`{3,}|~{3,})/
const image = /!\[([^\]\n]*)\]\(\s*(<[^>\n]+>|[^\s)]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'))?\s*\)/g

/** A path on this machine, not a URL: relative, or absolute from the root. */
const isLocal = (src: string) =>
  !!src && !src.startsWith('//') && !src.startsWith('#') && !/^[a-z][a-z0-9+.-]*:/i.test(src)

const span = (src: string, alt: string) =>
  `\`${MARK}${encodeURIComponent(src)} ${encodeURIComponent(alt)}\``

/** The Markdown with every local image outside code fences as a marked code span. */
export function markImages(markdown: string) {
  const lines = markdown.split('\n')
  let open: string | undefined
  return lines
    .map((line) => {
      const marker = fence.exec(line)?.[1]
      if (open) {
        if (marker?.startsWith(open) && line.trim().replace(/[`~]/g, '') === '') open = undefined
        return line
      }
      if (marker) {
        open = marker
        return line
      }
      return line.replace(image, (whole, alt: string, target: string) => {
        const src = target.startsWith('<') ? target.slice(1, -1) : target
        return isLocal(src) ? span(src, alt) : whole
      })
    })
    .join('\n')
}

/** The source and alt text of a code span `markImages` made. */
export function imageSpan(code: string): { src: string; alt: string } | undefined {
  const match = new RegExp(`^${MARK}(\\S+) (\\S*)$`).exec(code)
  if (!match) return undefined
  try {
    return { src: decodeURIComponent(match[1]), alt: decodeURIComponent(match[2]) }
  } catch {
    return undefined
  }
}
