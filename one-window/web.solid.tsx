import { Show, createSignal, onSettled } from 'solid-js'
import { defineWebExtension } from '@/sdk/solid'

const loopback = (hostname: string) => /^(127\.0\.0\.1|localhost|\[::1\])$|\.localhost$/.test(hostname)
const plain = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey

/**
 * Inside the installed app, shows another project in a frame beside the projects rail, so Chrome never leaves the
 * app's scope. The framed page hides its own rail and title bar, so this page's rail keeps switching.
 */
function OneWindow() {
  const [port, setPort] = createSignal<string>()
  const [left, setLeft] = createSignal(0)
  let frame: HTMLIFrameElement | undefined

  onSettled(() => {
    if (window.top !== window || !loopback(location.hostname)) return
    const click = (event: MouseEvent) => {
      if (!plain(event) || !matchMedia('(display-mode: standalone)').matches) return
      const target = event.target as Element | null
      // While a frame shows, the current project's (disabled) row lets clicks through to its wrapper.
      if (target?.querySelector?.(':scope > [aria-current="page"][data-project]')) return setPort()
      const row = target?.closest?.('nav[aria-label="Projects"] [data-project]')
      if (!(row instanceof HTMLAnchorElement)) return
      const url = new URL(row.href)
      if (!loopback(url.hostname) || !url.port) return
      event.preventDefault()
      event.stopPropagation()
      resized.disconnect()
      resized.observe(row.closest('nav')!.parentElement!)
      setPort(url.port === location.port ? undefined : url.port)
    }
    // The rail's width changes when it is pinned open.
    const resized = new ResizeObserver(([entry]) =>
      setLeft(entry.target.getBoundingClientRect().right),
    )
    window.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('click', click, true)
      resized.disconnect()
    }
  })

  return (
    <Show when={port()}>
      {(shown) => (
        <>
          <style>{`
            nav[aria-label="Projects"] [aria-current="page"] { pointer-events: none; background-color: transparent }
            nav[aria-label="Projects"] [aria-current="page"] > span:first-child { height: 0 }
            nav[aria-label="Projects"] [aria-current="page"] [class*="outline-"] { outline-color: transparent }
            nav[aria-label="Projects"] :has(> [aria-current="page"]) { cursor: pointer }
            nav[aria-label="Projects"] a[data-project][href$=":${shown()}/"] { background-color: var(--color-sidebar-accent) }
          `}</style>
          <iframe
            ref={frame}
            title="Project"
            src={`${location.protocol}//${location.hostname}:${shown()}/`}
            allow="clipboard-read; clipboard-write; microphone; fullscreen"
            class="fixed inset-y-0 z-30 h-full border-0 bg-background"
            style={{ left: `${left()}px`, width: `calc(100% - ${left()}px)` }}
            onLoad={() => frame?.focus()}
          />
        </>
      )}
    </Show>
  )
}

export default defineWebExtension({ slots: { overlay: [OneWindow] } })
