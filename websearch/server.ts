import { bool, int, obj, opt, str } from '@earendil-works/pi-schema'
import { defineExtension, defineTool } from '@earendil-works/pi-durable'
import { htmlToMarkdown, parseDuckDuckGo } from './html.ts'

const userAgent =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const pageChars = 40_000
const maxBytes = 5 * 1024 * 1024
/** Both tools only read the web, so replaying a call after a crash does no harm (lib/replay.ts's readOnly). */
const readOnly = { replay: 'safe' } as const

class WebError extends Error {}

async function request(
  url: string,
  seconds: number,
  signal: AbortSignal | undefined,
  what: string,
) {
  const timeout = AbortSignal.timeout(seconds * 1000)
  const failed = (error: unknown) => {
    if (signal?.aborted) return new WebError(`${what} was cancelled.`)
    if (timeout.aborted) return new WebError(`${what} timed out after ${seconds} seconds.`)
    const cause =
      error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : ''
    return new WebError(`Could not reach ${new URL(url).host}${cause}.`)
  }
  try {
    const response = await fetch(url, {
      headers: {
        'user-agent': userAgent,
        accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
        'accept-language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
    const reader = response.body?.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) {
      chunks.push(part.value)
      size += part.value.length
      if (size >= maxBytes) {
        await reader?.cancel()
        break
      }
    }
    const type = response.headers.get('content-type') ?? ''
    const body = Buffer.concat(chunks)
    const charset =
      /charset=([^;\s]+)/i.exec(type)?.[1] ??
      /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 2048).toString('latin1'))?.[1]
    let decoder: TextDecoder
    try {
      decoder = new TextDecoder(charset ?? 'utf-8')
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
      decoder = new TextDecoder()
    }
    return { response, type, text: decoder.decode(body), cut: size >= maxBytes }
  } catch (error) {
    throw failed(error)
  }
}

const fail = (error: unknown) => {
  const text =
    error instanceof WebError
      ? error.message
      : `Unexpected error: ${error instanceof Error ? error.message : String(error)}`
  return {
    details: { status: 'error', error: text },
    output: { isError: true, output: [{ type: 'text' as const, text }] },
  }
}

export default function websearch() {
  return defineExtension({
    name: 'websearch',
    tools: [
      defineTool({
        name: 'web_search',
        ...readOnly,
        description:
          'Search the public web with DuckDuckGo (free, no key). Returns up to 10 results with title, URL and snippet. Use short keyword queries. To read a result, call web_fetch with its URL.',
        parameters: obj({
          query: str({ minLength: 1, maxLength: 500, description: 'Keyword search query.' }),
          count: opt(
            int({
              minimum: 1,
              maximum: 10,
              description: 'Number of results, 1-10. Defaults to 10.',
            }),
          ),
        }),
        async execute(args, api, context) {
          try {
            const { response, text: html } = await request(
              `https://html.duckduckgo.com/html/?q=${encodeURIComponent(args.query)}`,
              20,
              context.abortSignal,
              'The search',
            )
            const results =
              response.status === 202 || response.status === 429 || response.status === 403
                ? null
                : parseDuckDuckGo(html)
            if (!results)
              throw new WebError(
                `DuckDuckGo is rate-limiting or blocking searches from this machine right now (HTTP ${response.status}, bot check). Wait a few minutes and try again.`,
              )
            if (!response.ok) throw new WebError(`DuckDuckGo answered HTTP ${response.status}.`)
            if (!results.length && !/class="no-results"|No results\./i.test(html))
              throw new WebError(
                'Could not read DuckDuckGo results: its page layout may have changed.',
              )
            const shown = results.slice(0, args.count ?? 10)
            await api.details({ status: 'success', query: args.query, results: shown }, context)
            const output = shown.length
              ? `Found ${shown.length} results for: ${args.query}\n\n` +
                shown
                  .map(
                    (result, index) =>
                      `${index + 1}. ${result.title}\nURL: ${result.url}\n${result.snippet}`,
                  )
                  .join('\n\n')
              : `No results for: ${args.query}`
            return { output: [{ type: 'text', text: output }] }
          } catch (error) {
            const result = fail(error)
            await api.details(result.details, context)
            return result.output
          }
        },
      }),
      defineTool({
        name: 'web_fetch',
        ...readOnly,
        description: `Fetch a public web page and return its readable text as markdown (title, headings, lists, code and math kept). Long pages are cut at ${pageChars.toLocaleString('en-US')} characters; pass start to read further. HTML and plain text only: no PDFs, and no JavaScript rendering, so script-only pages come back nearly empty.`,
        parameters: obj({
          url: str({ minLength: 1, maxLength: 4096, description: 'The http(s) URL of the page.' }),
          start: opt(
            int({
              minimum: 0,
              description: 'Character offset to continue a long page from. Defaults to 0.',
            }),
          ),
          links: opt(
            bool({
              description:
                'Keep links as markdown [text](url), to find pages to follow. Defaults to false: link text only.',
            }),
          ),
        }),
        async execute(args, api, context) {
          try {
            let url: URL
            try {
              url = new URL(args.url.trim())
            } catch (error) {
              if (!(error instanceof TypeError)) throw error
              throw new WebError('web_fetch needs a valid http(s) URL.')
            }
            if (!/^https?:$/.test(url.protocol))
              throw new WebError('web_fetch needs a valid http(s) URL.')
            const { response, type, text, cut } = await request(
              url.href,
              30,
              context.abortSignal,
              'The fetch',
            )
            if (!response.ok)
              throw new WebError(`${url.host} answered HTTP ${response.status} for ${url.href}.`)
            const final = response.url || url.href
            let title = ''
            let content: string
            if (/html|xml/i.test(type) || (!type && /^\s*</.test(text)))
              ({ title, text: content } = htmlToMarkdown(text, final, args.links))
            else if (/^text\/|json|javascript|csv/i.test(type)) content = text
            else
              throw new WebError(
                `${final} is ${type.split(';')[0] || 'not text'}, which web_fetch cannot read (HTML and plain text only).`,
              )
            const start = Math.min(args.start ?? 0, content.length)
            const end = Math.min(content.length, start + pageChars)
            const part = content.slice(start, end)
            await api.details(
              {
                status: 'success',
                url: final,
                title,
                contentType: type,
                length: content.length,
                start,
                end,
                cut,
              },
              context,
            )
            const note =
              (end < content.length
                ? `\n\n[Showing characters ${start}-${end} of ${content.length}. Call web_fetch with start: ${end} to read on.]`
                : start
                  ? `\n\n[Showing characters ${start}-${end} of ${content.length}: the end of the page.]`
                  : '') +
              (cut
                ? `\n\n[The page is over ${maxBytes / 1024 / 1024} MB; only its first ${maxBytes / 1024 / 1024} MB were read.]`
                : '')
            return {
              output: [
                {
                  type: 'text',
                  text: `${title ? `# ${title}\n\n` : ''}Source: ${final}\n\n${part || (start ? 'Nothing more on this page.' : 'The page has no readable text (it may need JavaScript).')}${note}`,
                },
              ],
            }
          } catch (error) {
            const result = fail(error)
            await api.details(result.details, context)
            return result.output
          }
        },
      }),
    ],
  })
}
