import { MessageSquareQuote, MessagesSquare } from '@lucide/solid'
import { cn } from 'cn'
import { createSignal, onSettled, Show } from 'solid-js'
import { Button } from '@/components/ui/button.solid.tsx'
import {
  defineWebExtension,
  fillComposer,
  formatKeys,
  isMac,
  showSurface,
  uncoveredComposer,
  useConversationId,
} from '@/sdk/solid'

/** Where a selection can be asked about: a conversation's transcript, or a file in the Artifacts reader. */
const ZONE = '[data-ui="transcript"], [data-artifacts-reader]'
const KEYS = { main: 'alt+a', thread: 'alt+shift+a' }
const shortcut = (keys: string) => formatKeys(keys).join(isMac ? '' : '+')
const elementOf = (node: Node | null) => (node instanceof Element ? node : node?.parentElement)

/**
 * The selection as the page would copy it: a synthetic `copy` event lets copy handlers rewrite it (artifacts puts
 * rendered math as `$…$` LaTeX), without touching the clipboard. Plain selected text when none does.
 */
function copiedText(selection: Selection) {
  const clipboardData = new DataTransfer()
  const event = new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true })
  elementOf(selection.anchorNode)?.dispatchEvent(event)
  return (event.defaultPrevented && clipboardData.getData('text/plain')) || selection.toString()
}

/** The transcript or reader the whole selection lies in, or nothing. */
function zoneOf(selection: Selection | null) {
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return
  const zone = elementOf(selection.anchorNode)?.closest(ZONE)
  if (!zone || zone !== elementOf(selection.focusNode)?.closest(ZONE)) return
  return zone
}

/** The composer that answers questions about `zone`: its own conversation's, else the one a person can type into. */
function composerFor(zone: Element) {
  const conversation = zone.closest('[data-ui="conversation"]')
  if (!conversation) {
    const open = uncoveredComposer()
    return open instanceof HTMLTextAreaElement ? open : undefined
  }
  return [...conversation.querySelectorAll('textarea[data-conversation]')].find(
    (editor): editor is HTMLTextAreaElement =>
      editor instanceof HTMLTextAreaElement &&
      editor.closest('[data-ui="conversation"]') === conversation,
  )
}

/** The composer's "Start conversations in a thread" toggle: only @ultimate's and standing agents' composers have one. */
const threadToggle = (editor: HTMLTextAreaElement | undefined) =>
  editor
    ?.closest('[data-ui="composer"]')
    ?.querySelector<HTMLElement>('[aria-label="Start conversations in a thread"]') ?? undefined

/** Text as a Markdown quote, followed by a blank line for the question. */
function quoted(text: string) {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().split('\n')
  return `${lines.map((line) => (line.trim() ? `> ${line.trimEnd()}` : '>')).join('\n')}\n\n`
}

/** Runs `then` with conversation `id`'s composer once it is on the page (after a switch back from the reader). */
function withEditor(id: number, then: (editor: HTMLTextAreaElement) => void, frames = 30) {
  const editor = document.querySelector<HTMLTextAreaElement>(`textarea[data-conversation="${id}"]`)
  if (editor) then(editor)
  else if (frames > 0) requestAnimationFrame(() => withEditor(id, then, frames - 1))
}

/**
 * Quotes the selection at the end of the composer draft of the conversation it was selected in, and focuses it there.
 * `thread` first turns on the composer's "Start conversations in a thread", so sending starts a thread and the
 * conversation carries on. False when nothing applies.
 */
function ask(thread: boolean, shown: number | undefined) {
  const selection = document.getSelection()
  const zone = zoneOf(selection)
  if (!selection || !zone) return false
  const text = copiedText(selection).trim()
  const editor = composerFor(zone)
  const id = Number(editor?.dataset.conversation ?? shown)
  if (!text || !id) return false
  if (thread) {
    const toggle = threadToggle(editor)
    if (!toggle) return false
    if (toggle.getAttribute('aria-pressed') !== 'true') toggle.click()
  }
  selection.removeAllRanges()
  if (!editor) showSurface('agent')
  withEditor(id, (target) => {
    const before = target.value
    const gap = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n'
    fillComposer(id, before + gap + quoted(text))
    requestAnimationFrame(() => {
      target.focus()
      target.setSelectionRange(target.value.length, target.value.length)
    })
  })
  return true
}

type Spot = { x: number; y: number; below: boolean; thread: boolean }

/** Where the button goes for the current selection: centred above it, or below when there is no room or on touch. */
function spotOf(): Spot | undefined {
  const selection = document.getSelection()
  const zone = zoneOf(selection)
  if (!selection || !zone || !selection.toString().trim()) return
  const rect = selection.getRangeAt(selection.rangeCount - 1).getBoundingClientRect()
  const area = (zone.closest('[role="log"]') ?? zone).getBoundingClientRect()
  const top = Math.max(area.top, 0)
  const bottom = Math.min(area.bottom, innerHeight)
  if (rect.bottom < top || rect.top > bottom) return
  const below = matchMedia('(pointer: coarse)').matches || rect.top - 40 < top
  const y = below ? Math.min(rect.bottom + 6, bottom - 34) : Math.max(rect.top - 6, top + 34)
  const x = Math.min(Math.max(rect.left + rect.width / 2, 120), innerWidth - 120)
  return { x, y, below, thread: !!threadToggle(composerFor(zone)) }
}

/** The small "Ask about this" bar that follows a selection in a transcript or the Artifacts reader. */
function AskBar() {
  const shown = useConversationId()
  const [spot, setSpot] = createSignal<Spot>()
  onSettled(() => {
    let pressing = false
    let frame = 0
    const place = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setSpot(pressing ? undefined : spotOf()))
    }
    // While a mouse drags out a selection the bar waits, so it does not chase the pointer.
    const down = (event: PointerEvent) => {
      if ((event.target as Element | null)?.closest?.('[data-ask-about]')) return
      pressing = event.pointerType === 'mouse'
      if (pressing) setSpot(undefined)
    }
    const up = () => {
      if (!pressing) return
      pressing = false
      place()
    }
    document.addEventListener('selectionchange', place)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointerup', up, true)
    window.addEventListener('scroll', place, { capture: true, passive: true })
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('selectionchange', place)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointerup', up, true)
      window.removeEventListener('scroll', place, { capture: true })
      window.removeEventListener('resize', place)
    }
  })
  // Pressing the bar must not take the selection away before the click reads it.
  const keep = (event: MouseEvent) => event.preventDefault()
  const press = (thread: boolean) => {
    ask(thread, shown())
    setSpot(undefined)
  }
  return (
    <Show when={spot()}>
      {(at) => (
        <div
          class={cn(
            'fixed z-50 flex -translate-x-1/2 items-center gap-px rounded-lg border border-border/80 bg-popover p-0.5 text-popover-foreground shadow-lg shadow-black/10',
            !at().below && '-translate-y-full',
          )}
          data-ask-about
          style={{ left: `${at().x}px`, top: `${at().y}px` }}
        >
          <Button
            aria-label="Ask about the selected text"
            class="gap-1.5 px-2 text-[12px] font-normal"
            onClick={() => press(false)}
            onMouseDown={keep}
            size="xs"
            title={`Quote it in the composer, then type your question · ${shortcut(KEYS.main)}`}
            variant="ghost"
          >
            <MessageSquareQuote class="size-3.5 text-brand" />
            Ask about this
          </Button>
          <Show when={at().thread}>
            <span aria-hidden="true" class="h-4 w-px bg-border" />
            <Button
              aria-label="Ask about the selected text in a thread"
              class="gap-1.5 px-2 text-[12px] font-normal text-muted-foreground hover:text-foreground"
              onClick={() => press(true)}
              onMouseDown={keep}
              size="xs"
              title={`Quote it in a new thread, so the conversation carries on · ${shortcut(KEYS.thread)}`}
              variant="ghost"
            >
              <MessagesSquare class="size-3 text-brand" />
              Thread
            </Button>
          </Show>
        </div>
      )}
    </Show>
  )
}

const selectedIn = () => zoneOf(document.getSelection())

export default defineWebExtension({
  slots: { overlay: [AskBar] },
  commands: [
    {
      id: 'ask-about.ask',
      title: 'Ask about the selected text',
      keys: KEYS.main,
      when: () => !!selectedIn(),
      run: (context) => void ask(false, context.conversationId),
    },
    {
      id: 'ask-about.thread',
      title: 'Ask about the selected text in a thread',
      keys: KEYS.thread,
      when: () => {
        const zone = selectedIn()
        return !!zone && !!threadToggle(composerFor(zone))
      },
      run: (context) => void ask(true, context.conversationId),
    },
  ],
})
