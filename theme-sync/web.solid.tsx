import { createEffect, createMemo } from 'solid-js'
import { api, defineWebExtension, getState, runCommand, useAction, useEvents } from '@/sdk/solid'
import { SetThemeAction, ThemeAction, ThemeChanged } from './refs.ts'
import type { Theme } from './refs.ts'

/** Set while the page follows the machine, so the toggle below switches only this page. */
let following: Theme | undefined

/** A page the browser tool opened with `theme: 'dark'` keeps it; Playwright emulates light otherwise. */
const agentAskedDark = () =>
  sessionStorage.getItem('ultimate.driven') === '1' &&
  matchMedia('(prefers-color-scheme: dark)').matches

/** Mounted on every page: switches it to the machine's theme, at load and whenever any project changes it. */
function FollowMachineTheme() {
  const latest = useEvents({ events: [ThemeChanged], limit: 1 })
  const machine = useAction(ThemeAction, null, { on: () => latest()?.[0]?.id, focus: true })
  const theme = createMemo(() => machine.data())
  createEffect(theme, (next) => {
    if (!next || next === getState().ui.theme || agentAskedDark()) return
    following = next
    runCommand('theme.toggle')
  })
  return null
}

export default defineWebExtension({
  slots: { overlay: [FollowMachineTheme] },
  commands: [
    {
      // Replaces the built-in theme extension's command of the same id, so ⌘K's toggle keeps its name.
      id: 'theme.toggle',
      title: 'Toggle light and dark theme',
      group: 'Ultimate',
      run: (context) => {
        if (following) {
          context.setTheme(following)
          following = undefined
          return
        }
        const next = getState().ui.theme === 'dark' ? 'light' : 'dark'
        context.setTheme(next)
        void api.action(SetThemeAction, next)
      },
    },
  ],
})
