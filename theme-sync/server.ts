import { randomUUID } from 'node:crypto'
import { watch } from 'node:fs'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { BACKGROUND_CONTEXT as context } from '@earendil-works/chord/context'
import { defineExtension } from '@earendil-works/pi-durable'
import { fallback, ThemeChanged } from './refs.ts'
import type { Theme } from './refs.ts'

/** The part of Ultimate's extension host this facet uses; its type lives in the clone, out of reach of a user extension. */
type Host = {
  userHome: string
  harness(): {
    commit(work: (tx: never) => Promise<unknown>, ctx: typeof context): Promise<unknown>
  }
  emit(tx: never, event: typeof ThemeChanged, data: { theme: Theme }): Promise<unknown>
  notice(message: string): void
  onOpen(open: () => Promise<void>): void
  onClose(close: () => Promise<void>): void
}

const settingsPath = (userHome: string) => join(userHome, '.ultimate/settings.json')

async function readSettings(path: string): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {}
    throw error
  }
}

const readTheme = async (path: string): Promise<Theme> => {
  const { theme } = await readSettings(path)
  return theme === 'light' || theme === 'dark' ? theme : fallback
}

export const actions = {
  get: (_args: unknown, { host }: { host: Host }) => readTheme(settingsPath(host.userHome)),
  async set(theme: unknown, { host }: { host: Host }) {
    if (theme !== 'light' && theme !== 'dark')
      throw new Error(`Not a theme: ${JSON.stringify(theme)}`)
    const path = settingsPath(host.userHome)
    const settings = await readSettings(path)
    if (settings.theme === theme) return null
    settings.theme = theme
    // Written whole and renamed into place, so another project never reads half a file.
    const temporary = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, JSON.stringify(settings, null, 2) + '\n')
      await rename(temporary, path)
    } finally {
      await rm(temporary, { force: true })
    }
    return null
  },
}

export default function themeSync(host: Host) {
  host.onOpen(async () => {
    const path = settingsPath(host.userHome)
    let known = await readTheme(path)
    // The directory, not the file: a write renames a new file over the old one.
    const watcher = watch(dirname(path), (_event, name) => {
      if (name !== basename(path)) return
      readTheme(path)
        .then(async (theme) => {
          if (theme === known) return
          known = theme
          await host.harness().commit((tx) => host.emit(tx, ThemeChanged, { theme }), context)
        })
        .catch((error: unknown) => host.notice(`Theme sync: ${String(error)}`))
    })
    host.onClose(async () => watcher.close())
  })
  return defineExtension({ name: 'theme-sync' })
}
