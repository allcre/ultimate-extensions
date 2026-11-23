import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { defineExtension } from '@earendil-works/pi-durable'

const run = promisify(execFile)

export default defineExtension({ name: 'safari-links' })

export const actions = {
  /** An `http:` or `https:` URL → null, once Safari opened it. */
  async open(url: unknown) {
    const parsed = typeof url === 'string' && URL.canParse(url) ? new URL(url) : undefined
    if (parsed?.protocol !== 'http:' && parsed?.protocol !== 'https:')
      throw new Error(`Not an http(s) URL: ${JSON.stringify(url)}`)
    await run('open', ['-a', 'Safari', parsed.href], { timeout: 10_000 })
    return null
  },
}

// Only a page opens links: an agent calling it would put Safari windows on the user's screen.
export const userActions = ['open']
