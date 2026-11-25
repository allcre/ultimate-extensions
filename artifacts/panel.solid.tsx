import { ChevronLeft, FileText, Maximize2, Pin, X } from '@lucide/solid'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { Button } from '@/components/ui/button.solid.tsx'
import { Input } from '@/components/ui/input.solid.tsx'
import {
  ROOT,
  cn,
  elidePath,
  formatAgo,
  formatBytes,
  useDocOf,
  useNow,
  useUiState,
} from '@/sdk/solid'
import {
  Body,
  CopyButtons,
  PinButton,
  Problems,
  fileName,
  folderOf,
  mark,
  useArtifactFile,
  useShort,
} from './document.solid.tsx'
import { IN_PANEL_KEY, OPEN_KEY, showArtifact } from './open.solid.tsx'
import { ArtifactsDoc } from './refs.ts'
import type { Artifact } from './refs.ts'

/** The right panel's tab: every artifact, or the open one when someone chose to read it here. */
export function ArtifactsPanel() {
  const index = useDocOf(() => ROOT, ArtifactsDoc)
  const [open] = useUiState<string | null>(OPEN_KEY, null)
  const [inPanel, setInPanel] = useUiState(IN_PANEL_KEY, false)
  const shown = createMemo(() => {
    const path = open()
    return inPanel() && path && index()?.files[path] ? [path] : []
  })
  return (
    <Show
      when={shown().length}
      fallback={
        <List files={index()?.files} open={(path) => showArtifact(path)} selected={open()} />
      }
    >
      <For each={shown()} keyed={(path) => path}>
        {(path) => <Reader back={() => setInPanel(false)} file={index()!.files[path()]!} />}
      </For>
    </Show>
  )
}

export function List(props: {
  files: Readonly<Record<string, Artifact>> | undefined
  open: (path: string) => void
  selected?: string | null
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
                selected={file().path === props.selected}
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
  selected: boolean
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
      class={cn(
        'group/artifact flex items-start rounded hover:bg-muted/50',
        props.selected && 'bg-muted/70 hover:bg-muted/70',
      )}
      data-artifact={props.file.path}
      data-selected={props.selected ? '' : undefined}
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

/** Reading in the panel, beside the conversation. */
function Reader(props: { file: Artifact; back: () => void }) {
  const short = useShort()
  const now = useNow(60_000)
  const doc = useArtifactFile(props)
  const name = () => props.file.path.split('/').slice(-2).join('/')
  let body: HTMLDivElement | undefined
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
          <PinButton file={props.file} />
          <Button
            aria-label="Open full page"
            class="size-6 shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => showArtifact(props.file.path)}
            size="icon-xs"
            title="Read full page"
            variant="ghost"
          >
            <Maximize2 />
          </Button>
        </div>
        <div class="mt-1 flex items-center gap-2 pl-7">
          <span
            class="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground/70"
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
          <Show when={doc.loaded()}>
            {(file) => <CopyButtons body={() => body} text={file().text} />}
          </Show>
        </div>
      </div>
      <Problems dismissed={() => props.back()} doc={doc} file={props.file} />
      <Show when={doc.loaded()}>
        {(file) => (
          <div
            class="px-4 pt-3 pb-10"
            ref={(node) => {
              body = node
            }}
          >
            <Body
              class="text-[14px] leading-relaxed"
              doc={doc}
              file={props.file}
              text={file().text}
            />
          </div>
        )}
      </Show>
    </div>
  )
}
