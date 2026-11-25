import { ArrowLeft, FileText, List as ListIcon, PanelRightOpen } from '@lucide/solid'
import type { JSX } from '@solidjs/web'
import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { Button } from '@/components/ui/button.solid.tsx'
import {
  ROOT,
  cn,
  elidePath,
  formatAgo,
  formatBytes,
  showSurface,
  StatusLine,
  useDocOf,
  useNow,
  useUiState,
  useViewport,
} from '@/sdk/solid'
import {
  Body,
  CopyButtons,
  PinButton,
  Problems,
  fileName,
  folderOf,
  useArtifactFile,
  useShort,
} from './document.solid.tsx'
import { OPEN_KEY, showArtifact } from './open.solid.tsx'
import { List } from './panel.solid.tsx'
import { ArtifactsDoc } from './refs.ts'
import type { Artifact } from './refs.ts'

/**
 * Long notes read at a book's measure: larger type, roomier headings and lists. `.markdown` is unlayered CSS tuned
 * for the transcript, so these overrides are `!important`.
 */
const PROSE = cn(
  'text-[16px] leading-[1.7] tracking-[-0.003em]',
  '[&_:is(p,ul,ol,blockquote)]:my-4!',
  '[&_li]:py-1!',
  '[&_:is(h1,h2,h3,h4)]:scroll-mt-6 [&_:is(h1,h2,h3,h4)]:leading-snug! [&_:is(h1,h2,h3,h4)]:tracking-tight!',
  '[&_h1]:mt-2! [&_h1]:mb-6! [&_h1]:text-[1.75em]!',
  '[&_h2]:mt-12! [&_h2]:mb-4! [&_h2]:border-b [&_h2]:border-border/70 [&_h2]:pb-2 [&_h2]:text-[1.35em]!',
  '[&_h3]:mt-8! [&_h3]:mb-2.5! [&_h3]:text-[1.1em]!',
  '[&_h4]:mt-6! [&_h4]:mb-2! [&_h4]:text-[1em]!',
  '[&_.table]:my-6! [&_.table_:is(th,td)]:px-3.5! [&_.table_:is(th,td)]:py-2! [&_.table_:is(th,td)]:text-[14px]!',
  '[&_.code-block]:my-5! [&_.code-block_pre]:max-h-none! [&_.code-block_pre]:text-[13px]!',
  '[&_hr]:my-10!',
)

/** The Artifacts surface: one file full page, with the list beside it and an outline of its sections. */
export function ArtifactsPage() {
  const index = useDocOf(() => ROOT, ArtifactsDoc)
  const [open, setOpen] = useUiState<string | null>(OPEN_KEY, null)
  const viewport = useViewport()
  const phone = () => viewport() === 'phone'
  const shown = createMemo(() => {
    const path = open()
    return path && index()?.files[path] ? [path] : []
  })
  const list = (selected: string | null) => (
    <List files={index()?.files} open={(path) => showArtifact(path)} selected={selected} />
  )
  return (
    <>
      <div class="flex min-h-0 flex-1" data-artifacts-page>
        <Show
          when={shown().length}
          fallback={
            <main class="flex min-w-0 flex-1 flex-col">
              <Bar>
                <span class="flex items-center gap-2 text-[13px] font-medium">
                  <FileText class="size-4 text-muted-foreground" />
                  Artifacts
                </span>
              </Bar>
              <div class="min-h-0 flex-1 overflow-y-auto">
                <div class="mx-auto max-w-2xl py-4">{list(null)}</div>
              </div>
            </main>
          }
        >
          <Show when={!phone()}>
            <aside class="flex w-72 shrink-0 flex-col overflow-y-auto border-r border-border/70 bg-sidebar">
              {list(open())}
            </aside>
          </Show>
          <For each={shown()} keyed={(path) => path}>
            {(path) => (
              <Reader
                allFiles={phone() ? () => setOpen(null) : undefined}
                file={index()!.files[path()]!}
                gone={() => setOpen(null)}
              />
            )}
          </For>
        </Show>
      </div>
      <StatusLine />
    </>
  )
}

function Bar(props: { children: JSX.Element }) {
  return (
    <div class="flex h-10 shrink-0 items-center gap-1 border-b border-border/70 px-2">
      <Button
        aria-label="Back to chat"
        class="size-7 shrink-0 text-muted-foreground hover:text-foreground"
        onClick={() => showSurface('agent')}
        size="icon-xs"
        title="Back to the conversation"
        variant="ghost"
      >
        <ArrowLeft class="size-4" />
      </Button>
      {props.children}
    </div>
  )
}

function Reader(props: { file: Artifact; gone: () => void; allFiles?: () => void }) {
  const short = useShort()
  const now = useNow(60_000)
  const doc = useArtifactFile(props)
  let body: HTMLElement | undefined
  let scroller: HTMLElement | undefined
  return (
    <main class="flex min-w-0 flex-1 flex-col" data-artifacts-reader={props.file.path}>
      <Bar>
        <Show when={props.allFiles}>
          {(all) => (
            <Button
              aria-label="All artifacts"
              class="size-7 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => all()()}
              size="icon-xs"
              title="All artifacts"
              variant="ghost"
            >
              <ListIcon class="size-4" />
            </Button>
          )}
        </Show>
        <div class="ml-1 flex min-w-0 flex-1 items-baseline gap-2">
          <span class="shrink-0 truncate text-[13px] font-medium" title={props.file.path}>
            {fileName(props.file.path)}
          </span>
          <span
            class="min-w-0 truncate font-mono text-[11px] text-muted-foreground/70 max-md:hidden"
            title={doc.loaded()?.read ?? props.file.path}
          >
            {elidePath(folderOf(short(props.file.path)), 56)}
            <Show when={doc.loaded()}>
              {(file) => (
                <>
                  {' · '}
                  {formatBytes(file().size)} · {formatAgo(file().modified, now())}
                </>
              )}
            </Show>
          </span>
        </div>
        <div class="flex shrink-0 items-center gap-1.5">
          <PinButton file={props.file} />
          <Show when={doc.loaded()}>
            {(file) => <CopyButtons body={() => body} text={file().text} />}
          </Show>
          <span class="mx-0.5 h-4 w-px bg-border" />
          <Button
            aria-label="Read in the side panel"
            class="size-7 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => showArtifact(props.file.path, 'panel')}
            size="icon-xs"
            title="Read in the side panel, beside the conversation"
            variant="ghost"
          >
            <PanelRightOpen class="size-4" />
          </Button>
        </div>
      </Bar>
      <div
        class="min-h-0 flex-1 overflow-y-auto"
        ref={(node) => {
          scroller = node
        }}
      >
        <Problems dismissed={() => props.gone()} doc={doc} file={props.file} />
        <Show when={doc.loaded()}>
          {(file) => (
            <div class="mx-auto flex max-w-[72rem] justify-center gap-12 px-6 md:px-10">
              <article
                class="w-full max-w-[46rem] min-w-0 pt-10 pb-24"
                ref={(node) => {
                  body = node
                }}
              >
                <Body class={PROSE} doc={doc} file={props.file} text={file().text} />
              </article>
              <Outline body={() => body} scroller={() => scroller} />
            </div>
          )}
        </Show>
      </div>
    </main>
  )
}

type Section = { node: HTMLElement; level: number; label: string; content: Node[] }

/** The heading's rendered content, math included, without its copy buttons or ids. */
function sectionOf(node: HTMLElement): Section {
  const clone = node.cloneNode(true) as HTMLElement
  for (const extra of clone.querySelectorAll('button, [data-artifacts-math] > code')) extra.remove()
  for (const tagged of clone.querySelectorAll('[id]')) tagged.removeAttribute('id')
  const text = clone.cloneNode(true) as HTMLElement
  for (const source of text.querySelectorAll('annotation')) source.remove()
  return {
    node,
    level: Number(node.tagName[1]),
    label: (text.textContent ?? '').replace(/\s+/g, ' ').trim(),
    content: [...clone.childNodes],
  }
}

const INDENT = ['pl-2', 'pl-5', 'pl-8']

/** Every h1–h3 of the file, kept current as it renders and changes; the one being read is marked. */
function Outline(props: {
  body: () => HTMLElement | undefined
  scroller: () => HTMLElement | undefined
}) {
  const [sections, setSections] = createSignal<Section[]>([])
  const [active, setActive] = createSignal(0)
  onSettled(() => {
    const body = props.body()
    const scroller = props.scroller()
    if (!body || !scroller) return
    let nodes: HTMLElement[] = []
    const track = () => {
      const top = scroller.getBoundingClientRect().top + 96
      const passed = nodes.findLastIndex((node) => node.getBoundingClientRect().top <= top)
      setActive(Math.max(0, passed))
    }
    const collect = () => {
      frame = 0
      nodes = [...body.querySelectorAll<HTMLElement>('.markdown :is(h1, h2, h3)')]
      setSections(nodes.map(sectionOf))
      track()
    }
    let frame = requestAnimationFrame(collect)
    const observer = new MutationObserver(() => {
      frame ||= requestAnimationFrame(collect)
    })
    observer.observe(body, { childList: true, subtree: true, characterData: true })
    scroller.addEventListener('scroll', track, { passive: true })
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', track)
    }
  })
  const top = createMemo(() => Math.min(...sections().map((section) => section.level)))
  return (
    <Show when={sections().length >= 3}>
      <nav
        aria-label="Outline"
        class="sticky top-0 hidden max-h-[calc(100dvh-6rem)] w-56 shrink-0 self-start overflow-y-auto pt-12 pb-6 xl:block"
      >
        <p class="mb-2 px-2 section-label">On this page</p>
        <For each={sections()}>
          {(section, index) => (
            <Button
              aria-label={`Go to section ${index() + 1}: ${section.label}`}
              class={cn(
                'block h-auto w-full truncate rounded-none border-l-2 py-1 pr-2 text-left text-[12.5px] leading-snug font-normal whitespace-nowrap transition-colors hover:text-foreground',
                INDENT[section.level - top()] ?? 'pl-8',
                index() === active()
                  ? 'border-brand text-foreground'
                  : 'border-border/70 text-muted-foreground',
              )}
              onClick={() => section.node.scrollIntoView({ block: 'start', behavior: 'smooth' })}
              size={null}
              title={section.label}
              variant={null}
            >
              {section.content}
            </Button>
          )}
        </For>
      </nav>
    </Show>
  )
}
