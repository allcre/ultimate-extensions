import { ChevronLeft, Copy, Check, FileText, Pin, X } from '@lucide/solid'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { Markdown } from '@/components/markdown/markdown.solid.tsx'
import { Button } from '@/components/ui/button.solid.tsx'
import { Input } from '@/components/ui/input.solid.tsx'
import {
  ROOT,
  api,
  cn,
  elidePath,
  errorMessage,
  formatAgo,
  formatBytes,
  notify,
  shortenPath,
  useAction,
  useCopy,
  useDocOf,
  useNow,
  useStore,
  useUiState,
} from '@/sdk/solid'
import { serialize, swapMath } from './copy.ts'
import { prepare } from './math.ts'
import { MarkedMathOnly } from './math.solid.tsx'
import { OPEN_KEY } from './open.solid.tsx'
import { ArtifactsDoc, MarkAction, ReadAction } from './refs.ts'
import type { Artifact } from './refs.ts'

/** Past this size the reader shows the text as it is: rendering Markdown that long stalls the page. */
const RENDER_LIMIT = 300 * 1024

const fileName = (path: string) => path.split('/').at(-1) ?? path
const folderOf = (path: string) => path.split('/').slice(0, -1).join('/') || '/'

function useShort() {
  const home = useStore((state) => state.system?.machine.home)
  return (path: string) => shortenPath(path, { home: home() })
}

const mark = (path: string, marks: { pinned?: boolean; dismissed?: boolean }) =>
  api.action(MarkAction, { path, ...marks })

export function ArtifactsPanel() {
  const index = useDocOf(() => ROOT, ArtifactsDoc)
  const [open, setOpen] = useUiState<string | null>(OPEN_KEY, null)
  const shown = createMemo(() => {
    const path = open()
    return path && index()?.files[path] ? [path] : []
  })
  return (
    <Show when={shown().length} fallback={<List files={index()?.files} open={setOpen} />}>
      <For each={shown()} keyed={(path) => path}>
        {(path) => <Reader back={() => setOpen(null)} file={index()!.files[path()]!} />}
      </For>
    </Show>
  )
}

function List(props: {
  files: Readonly<Record<string, Artifact>> | undefined
  open: (path: string) => void
}) {
  const now = useNow(60_000)
  const short = useShort()
  const [filter, setFilter] = createSignal('')
  const files = createMemo(() =>
    Object.values(props.files ?? {})
      .filter((file) => !file.dismissed)
      .toSorted(
        (a, b) =>
          Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at || a.path.localeCompare(b.path),
      ),
  )
  const repeated = createMemo(() => {
    const names = files().map((file) => fileName(file.path))
    return new Set(names.filter((name, index) => names.indexOf(name) !== index))
  })
  const shown = createMemo(() => {
    const words = filter().toLowerCase().split(/\s+/).filter(Boolean)
    return files().filter((file) =>
      words.every((word) => short(file.path).toLowerCase().includes(word)),
    )
  })
  return (
    <div class="py-2" data-artifacts>
      <div class="flex items-center gap-2 px-3 pb-2 section-label">
        Artifacts
        <span class="ml-auto text-muted-foreground/70">
          {files().length ? `${files().length} file${files().length === 1 ? '' : 's'}` : ''}
        </span>
      </div>
      <Show when={files().length > 6}>
        <div class="px-3 pb-2">
          <Input
            aria-label="Filter artifacts"
            class="h-7 font-sans text-[12.5px]"
            onValueChange={setFilter}
            placeholder="Filter by name or folder…"
            value={filter()}
          />
        </div>
      </Show>
      <Show
        when={files().length}
        fallback={
          <p class="px-3 pt-3 font-sans text-[12px] leading-relaxed text-muted-foreground/70">
            Markdown files that agents write or edit show up here, newest first.
          </p>
        }
      >
        <ul class="px-1">
          <For each={shown()} keyed={(file) => file.path}>
            {(file) => (
              <Row
                file={file()}
                now={now()}
                open={props.open}
                repeated={repeated().has(fileName(file().path))}
                short={short(file().path)}
              />
            )}
          </For>
        </ul>
      </Show>
    </div>
  )
}

function Row(props: {
  file: Artifact
  now: number
  short: string
  repeated: boolean
  open: (path: string) => void
}) {
  const parts = () => props.short.split('/')
  const parent = () => (props.repeated && parts().length > 1 ? parts().at(-2) : undefined)
  const folder = () =>
    parts()
      .slice(0, parent() ? -2 : -1)
      .join('/') || '/'
  return (
    <li
      class="group/artifact flex items-start rounded hover:bg-muted/50"
      data-artifact={props.file.path}
    >
      <Button
        aria-label={`Read ${props.short}`}
        class="flex h-auto min-w-0 flex-1 items-start justify-start gap-2 px-2 py-1.5 text-left font-normal"
        onClick={() => props.open(props.file.path)}
        size={null}
        title={props.file.path}
        variant={null}
      >
        <FileText class="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="truncate text-[13px] text-foreground">
            <Show when={parent()}>
              <span class="text-foreground/60">{parent()}/</span>
            </Show>
            {fileName(props.file.path)}
          </span>
          <span class="truncate font-mono text-[11px] text-muted-foreground/70">
            {elidePath(folder(), 48)}
          </span>
        </span>
        <span class="shrink-0 pt-px font-mono text-[11px] text-muted-foreground/70">
          {formatAgo(props.file.at, props.now)}
        </span>
      </Button>
      <div class="flex shrink-0 items-center gap-0.5 py-1 pr-1.5">
        <Button
          aria-label={`${props.file.pinned ? 'Unpin' : 'Pin'} ${props.short}`}
          class={cn(
            'size-5 rounded text-muted-foreground hover:text-foreground focus-visible:opacity-100',
            props.file.pinned
              ? 'text-brand'
              : 'opacity-0 group-hover/artifact:opacity-100 pointer-coarse:opacity-100',
          )}
          onClick={() => mark(props.file.path, { pinned: !props.file.pinned })}
          size="icon-xs"
          title={props.file.pinned ? 'Unpin' : 'Pin to the top'}
          variant="ghost"
        >
          <Pin class={props.file.pinned ? 'fill-current' : undefined} />
        </Button>
        <Button
          aria-label={`Dismiss ${props.short}`}
          class="size-5 rounded text-muted-foreground opacity-0 group-hover/artifact:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
          onClick={() => mark(props.file.path, { dismissed: true })}
          size="icon-xs"
          title="Dismiss: hide it until an agent writes it again"
          variant="ghost"
        >
          <X />
        </Button>
      </div>
    </li>
  )
}

function Reader(props: { file: Artifact; back: () => void }) {
  const short = useShort()
  const now = useNow(60_000)
  const read = useAction(
    ReadAction,
    { path: props.file.path },
    {
      on: () => props.file.at,
      focus: true,
    },
  )
  const loaded = () => {
    const file = read.data()
    return file && 'text' in file ? file : undefined
  }
  const missing = () => {
    const file = read.data()
    return !!file && 'missing' in file
  }
  const prepared = createMemo(() => {
    const file = loaded()
    return file && file.size <= RENDER_LIMIT ? prepare(file.text) : undefined
  })
  const name = () => props.file.path.split('/').slice(-2).join('/')
  const markdown = useCopy()
  const [richCopied, setRichCopied] = createSignal(false)
  let body: HTMLDivElement | undefined
  const copyRich = () => {
    const file = loaded()
    if (!file || !body) return
    const page = body.cloneNode(true) as HTMLElement
    swapMath(page)
    const { html } = serialize(page)
    return navigator.clipboard
      .write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([file.text], { type: 'text/plain' }),
        }),
      ])
      .then(
        () => setRichCopied(true),
        (error: unknown) => notify({ level: 'error', message: errorMessage(error) }),
      )
  }
  return (
    <div class="flex min-h-0 flex-col" data-artifacts-reader={props.file.path}>
      <div class="sticky top-0 z-10 border-b border-border/70 bg-background px-2 pt-1.5 pb-2">
        <div class="flex items-center gap-1">
          <Button
            aria-label="Back to all artifacts"
            class="size-6 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => props.back()}
            size="icon-xs"
            title="All artifacts"
            variant="ghost"
          >
            <ChevronLeft />
          </Button>
          <span class="min-w-0 flex-1 truncate text-[13px] font-medium" title={props.file.path}>
            {name()}
          </span>
          <Button
            aria-label={`${props.file.pinned ? 'Unpin' : 'Pin'} this artifact`}
            class={cn(
              'size-6 shrink-0 hover:text-foreground',
              props.file.pinned ? 'text-brand' : 'text-muted-foreground',
            )}
            onClick={() => mark(props.file.path, { pinned: !props.file.pinned })}
            size="icon-xs"
            title={props.file.pinned ? 'Unpin' : 'Pin to the top'}
            variant="ghost"
          >
            <Pin class={props.file.pinned ? 'fill-current' : undefined} />
          </Button>
        </div>
        <div class="mt-1 flex items-center gap-2 pl-7">
          <span
            class="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground/70"
            title={loaded()?.read ?? props.file.path}
          >
            {elidePath(folderOf(short(props.file.path)), 56)}
            <Show when={loaded()}>
              {(file) => (
                <>
                  {' · '}
                  {formatBytes(file().size)} · {formatAgo(file().modified, now())}
                </>
              )}
            </Show>
          </span>
          <Show when={loaded()}>
            {(file) => (
              <>
                <Button
                  aria-label="Copy as Markdown"
                  class="h-6 shrink-0 gap-1 px-1.5 text-[11.5px] font-normal"
                  onClick={() => markdown.copy(file().text)}
                  size="xs"
                  title="Copy the file as written, math and all"
                  variant="outline"
                >
                  <Show when={markdown.copied()} fallback={<Copy />}>
                    <Check class="text-success" />
                  </Show>
                  Markdown
                </Button>
                <Button
                  aria-label="Copy as rich text"
                  class="h-6 shrink-0 gap-1 px-1.5 text-[11.5px] font-normal"
                  onBlur={() => setRichCopied(false)}
                  onClick={copyRich}
                  onPointerLeave={() => setRichCopied(false)}
                  size="xs"
                  title="Copy formatted, for Docs or email"
                  variant="outline"
                >
                  <Show when={richCopied()} fallback={<Copy />}>
                    <Check class="text-success" />
                  </Show>
                  Rich text
                </Button>
              </>
            )}
          </Show>
        </div>
      </div>
      <Show when={missing()}>
        <div class="px-4 py-6 text-[12.5px] text-muted-foreground">
          <p>This file is gone: it was moved or deleted.</p>
          <Button
            aria-label="Dismiss this artifact"
            class="mt-3"
            onClick={async () => {
              await mark(props.file.path, { dismissed: true })
              props.back()
            }}
            size="xs"
            variant="outline"
          >
            Dismiss
          </Button>
        </div>
      </Show>
      <Show when={read.error() && !loaded()}>
        <p class="px-4 py-6 font-mono text-[11.5px] break-words text-error">
          {errorMessage(read.error())}
        </p>
      </Show>
      <Show when={loaded()}>
        {(file) => (
          <div
            class="px-4 pt-3 pb-10"
            ref={(node) => {
              body = node
            }}
          >
            <Show
              when={prepared()}
              fallback={<pre class="font-mono text-[12px] whitespace-pre-wrap">{file().text}</pre>}
            >
              {(doc) => (
                <>
                  <Show when={doc().frontmatter}>{(front) => <FrontMatter text={front()} />}</Show>
                  <MarkedMathOnly value>
                    <Markdown class="text-[14px] leading-relaxed" text={doc().body} />
                  </MarkedMathOnly>
                </>
              )}
            </Show>
          </div>
        )}
      </Show>
    </div>
  )
}

function FrontMatter(props: { text: string }) {
  const fields = createMemo(() =>
    props.text.split('\n').flatMap((line) => {
      const match = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
      return match ? [[match[1], match[2].replace(/^"(.*)"$/, '$1')] as const] : []
    }),
  )
  return (
    <dl class="mb-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-md border border-border/70 bg-muted/30 px-3 py-2 font-mono text-[11px]">
      <For each={fields()} keyed={false}>
        {(field) => (
          <>
            <dt class="text-muted-foreground">{field()[0]}</dt>
            <dd class="min-w-0 truncate text-foreground/85" title={field()[1]}>
              {field()[1]}
            </dd>
          </>
        )}
      </For>
    </dl>
  )
}
