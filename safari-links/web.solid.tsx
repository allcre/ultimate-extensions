import { onSettled } from 'solid-js'
import { actionRef, api, defineWebExtension } from '@/sdk/solid'

/** An `http:` or `https:` URL → null, once Safari opened it. */
const OpenAction = actionRef<string, null>('safari-links', 'open')

const loopback = (hostname: string) => /^(127\.0\.0\.1|localhost|\[::1\])$|\.localhost$/.test(hostname)
const plain = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
/** A page the browser tool drives keeps the browser's behaviour, so agents never open Safari windows. */
const driven = () => sessionStorage.getItem('ultimate.driven') === '1'

/** The URL to open in Safari, or undefined for Ultimate itself and anything not http(s). */
function external(url: string | URL | undefined) {
  if (url === undefined || driven() || !URL.canParse(url, location.href)) return
  const parsed = new URL(url, location.href)
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return
  if (parsed.origin === location.origin || loopback(parsed.hostname)) return
  return parsed.href
}

/** Mounted on every page, framed ones included: sends external links to Safari instead of a browser tab. */
function SafariLinks() {
  onSettled(() => {
    const click = (event: MouseEvent) => {
      if (event.defaultPrevented || !plain(event)) return
      const link = (event.target as Element | null)?.closest?.('a[href]')
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute('download')) return
      const href = external(link.href)
      if (!href) return
      event.preventDefault()
      void api.action(OpenAction, href)
    }
    // Markdown links open with window.open after their "Open external link?" dialog.
    const original = window.open
    window.open = (url, target, features) => {
      const href = external(url)
      if (!href) return original.call(window, url, target, features)
      void api.action(OpenAction, href)
      return null
    }
    window.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('click', click, true)
      window.open = original
    }
  })
  return null
}

export default defineWebExtension({ slots: { overlay: [SafariLinks] } })
