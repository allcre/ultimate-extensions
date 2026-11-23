/** Theme sync in the browser and on the server: the machine-wide light or dark theme. Imports only types. */
import type { ActionRef, EventRecord, EventToken } from '@/sdk/solid'

export type Theme = 'dark' | 'light'

/** The theme of a machine whose `~/.ultimate/settings.json` has no `theme` yet. */
export const fallback: Theme = 'light'

/** No arguments → the theme in `~/.ultimate/settings.json`, or `fallback` when it has none. */
export const ThemeAction: ActionRef<null, Theme> = { extension: 'theme-sync', name: 'get' }
/** The theme to keep for every Ultimate project on this machine → null. */
export const SetThemeAction: ActionRef<Theme, null> = { extension: 'theme-sync', name: 'set' }

const kind = 'event.theme-sync.changed'
/** The machine's theme in `~/.ultimate/settings.json` changed, written by any project or by hand. */
export const ThemeChanged: EventToken<{ theme: Theme }> = {
  name: 'theme-sync.changed',
  kind,
  version: 1,
  is: (event): event is EventRecord<{ theme: Theme }> => event?.kind === kind,
}
