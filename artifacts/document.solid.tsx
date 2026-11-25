import { Check, Copy, Pin } from '@lucide/solid'
import { For, Show, createContext, createMemo, createSignal, useContext } from 'solid-js'
import { Markdown } from '@/components/markdown/markdown.solid.tsx'
import { Button } from '@/components/ui/button.solid.tsx'
import {
  api,
  cn,
  errorMessage,
  notify,
  shortenPath,
  useAction,
  useCopy,
  useStore,
} from '@/sdk/solid'
import type { InlineCodeRenderer } from '@/sdk/solid'
import { serialize, swapMath } from './copy.ts'
import { imageSpan, markImages } from './images.ts'
import { prepare } from './math.ts'
import { MarkedMathOnly } from './math.solid.tsx'
import { ImageAction, MarkAction, ReadAction } from './refs.ts'
import type { Artifact } from './refs.ts'

/** Past this size the reader shows the text as it is: rendering Markdown that long stalls the page. */
const RENDER_LIMIT = 300 * 1024

export const fileName = (path: string) => path.split('/').at(-1) ?? path
export const folderOf = (path: string) => path.split('/').slice(0, -1).join('/') || '/'

export function useShort() {
  const home = useStore((state) => state.system?.machine.home)
  return (path: string) => shortenPath(path, { home: home() })
}

export const mark = (path: string, marks: { pinned?: boolean; dismissed?: boolean }) =>
  api.action(MarkAction, { path, ...marks })

/** The file's text, read again when an agent writes it and when the window regains focus. */
export function useArtifactFile(props: { file: Artifact }) {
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
    return file && file.size <= RENDER_LIMIT ? prepare(markImages(file.text)) : undefined
  })
  return { read, loaded, missing, prepared }
}

export type ArtifactFile = ReturnType<typeof useArtifactFile>

export function PinButton(props: { file: Artifact; class?: string }) {
  return (
    <Button
      aria-label={`${props.file.pinned ? 'Unpin' : 'Pin'} this artifact`}
      class={cn(
        'size-6 shrink-0 hover:text-foreground',
        props.file.pinned ? 'text-brand' : 'text-muted-foreground',
        props.class,
      )}
      onClick={() => mark(props.file.path, { pinned: !props.file.pinned })}
      size="icon-xs"
      title={props.file.pinned ? 'Unpin' : 'Pin to the top'}
      variant="ghost"
    >
      <Pin class={props.file.pinned ? 'fill-current' : undefined} />
    </Button>
  )
}

/** "Markdown" copies the file as written; "Rich text" the rendered page, its math as LaTeX. */
export function CopyButtons(props: { text: string; body: () => HTMLElement | undefined }) {
  const markdown = useCopy()
  const [richCopied, setRichCopied] = createSignal(false)
  const copyRich = () => {
    const body = props.body()
    if (!body) return
    const page = body.cloneNode(true) as HTMLElement
    swapMath(page)
    const { html } = serialize(page)
    return navigator.clipboard
      .write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([props.text], { type: 'text/plain' }),
        }),
      ])
      .then(
        () => setRichCopied(true),
        (error: unknown) => notify({ level: 'error', message: errorMessage(error) }),
      )
  }
  return (
    <>
      <Button
        aria-label="Copy as Markdown"
        class="h-6 shrink-0 gap-1 px-1.5 text-[11.5px] font-normal"
        onClick={() => markdown.copy(props.text)}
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
  )
}

/** A gone file offers to dismiss it; a failed read shows why. */
export function Problems(props: { file: Artifact; doc: ArtifactFile; dismissed: () => void }) {
  return (
    <>
      <Show when={props.doc.missing()}>
        <div class="px-4 py-6 text-[12.5px] text-muted-foreground">
          <p>This file is gone: it was moved or deleted.</p>
          <Button
            aria-label="Dismiss this artifact"
            class="mt-3"
            onClick={() => mark(props.file.path, { dismissed: true }).then(() => props.dismissed())}
            size="xs"
            variant="outline"
          >
            Dismiss
          </Button>
        </div>
      </Show>
      <Show when={props.doc.read.error() && !props.doc.loaded()}>
        <p class="px-4 py-6 font-mono text-[11.5px] break-words text-error">
          {errorMessage(props.doc.read.error())}
        </p>
      </Show>
    </>
  )
}

/** The rendered file: front matter, then Markdown with math and images; past the render limit, the plain text. */
export function Body(props: { file: Artifact; doc: ArtifactFile; text: string; class: string }) {
  return (
    <Show
      when={props.doc.prepared()}
      fallback={<pre class="font-mono text-[12px] whitespace-pre-wrap">{props.text}</pre>}
    >
      {(doc) => (
        <>
          <Show when={doc().frontmatter}>{(front) => <FrontMatter text={front()} />}</Show>
          <ShownFile value={{ path: props.file.path, at: () => props.file.at }}>
            <MarkedMathOnly value>
              <Markdown class={props.class} text={doc().body} />
            </MarkedMathOnly>
          </ShownFile>
        </>
      )}
    </Show>
  )
}

type Shown = { path: string; at: () => number }

/** The artifact a reader shows, so its images resolve against the file's folder. */
const ShownFile = createContext<Shown | null>(null)

/** A code span `markImages` made shows its image, read beside the artifact and again when the file changes. */
export const ImageSpan: InlineCodeRenderer = (props) => {
  const file = useContext(ShownFile)
  const marked = () => (file && imageSpan(props.code) ? props.code : undefined)
  return (
    <Show fallback={props.core} keyed when={marked()}>
      {(code) => {
        const { src, alt } = imageSpan(code)!
        // A refused or missing image says why in place, so its failed read raises no notice.
        const read = useAction(
          ImageAction,
          { path: file!.path, src },
          { on: () => file!.at(), focus: true, onError: () => undefined },
        )
        return <ArtifactImage alt={alt} read={read} src={src} />
      }}
    </Show>
  )
}

function ArtifactImage(props: {
  src: string
  alt: string
  read: { data: () => string | undefined; error: () => unknown }
}) {
  return (
    <Show
      when={props.read.data()}
      fallback={
        <span
          class="my-2 inline-block rounded border border-dashed border-border px-2 py-1 font-mono text-[11.5px] text-muted-foreground"
          title={props.src}
        >
          {props.read.error()
            ? `Image not shown: ${errorMessage(props.read.error())}`
            : `Loading ${props.src}…`}
        </span>
      }
    >
      {(url) => (
        <span class="image">
          <img
            alt={props.alt}
            class="max-w-full rounded-lg"
            src={url()}
            title={props.alt || props.src}
          />
        </span>
      )}
    </Show>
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
