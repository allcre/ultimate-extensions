import { Check, Copy, Sigma } from '@lucide/solid'
import type { EntryRecord } from '@earendil-works/pi-durable'
import {
  Show,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  useContext,
} from 'solid-js'
import { Button } from '@/components/ui/button.solid.tsx'
import { cn, useCopy } from '@/sdk/solid'
import type { CodeBlockRenderer, InlineCodeRenderer } from '@/sdk/solid'
import type temmlType from './temml.mjs'
import { copyWithSource } from './copy.ts'
import { mathSpan, unwrapMath } from './math.ts'

type Temml = typeof temmlType

let loading: Promise<Temml> | undefined
const loadTemml = () => (loading ??= import('./temml.mjs').then((module) => module.default))

function MathView(props: { tex: string; display: boolean }) {
  const [temml, setTemml] = createSignal<Temml>()
  let element: HTMLElement | undefined
  onSettled(() => {
    void loadTemml().then((module) => setTemml(() => module))
  })
  createEffect(
    () => [temml(), props.tex, props.display] as const,
    ([module, tex, display]) => {
      if (!module || !element) return
      module.render(tex, element, {
        displayMode: display,
        throwOnError: false,
        annotate: true,
        trust: false,
      })
    },
  )
  return (
    <span
      class={cn(
        'group/math relative',
        props.display
          ? 'my-2 block overflow-x-auto overflow-y-hidden py-1 text-center text-[1.08em] [&_math]:mx-auto'
          : 'text-[1.05em]',
      )}
      data-artifacts-math={props.display ? 'display' : 'inline'}
      data-tex={props.tex}
    >
      <Show when={!temml()}>
        <code class="font-mono text-[0.9em] text-muted-foreground">{props.tex}</code>
      </Show>
      <span
        ref={(node) => {
          element = node
        }}
      />
      <CopyTex display={props.display} tex={props.tex} />
    </span>
  )
}

/** A small button that shows on hover over an equation and copies its LaTeX, without delimiters. */
function CopyTex(props: { tex: string; display: boolean }) {
  const { copied, copy } = useCopy()
  return (
    <Button
      aria-label={`Copy LaTeX ${props.tex}`}
      class={cn(
        'absolute z-10 rounded border border-border/70 bg-background p-0.5 font-normal text-muted-foreground opacity-0 shadow-xs transition-opacity select-none group-hover/math:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:hidden',
        props.display ? 'top-0 right-0' : '-top-3.5 -right-3',
        copied() && 'opacity-100',
      )}
      onClick={() => copy(props.tex)}
      size={null}
      title="Copy LaTeX"
      variant={null}
    >
      <Show when={copied()} fallback={<Copy class="size-3" />}>
        <Check class="size-3 text-success" />
      </Show>
    </Button>
  )
}

/** Inside it, only the math spans `prepare` made render as math, so a `` `$x$` `` a file's author wrote stays code. */
export const MarkedMathOnly = createContext(false)

/** `` `$…$` `` and `` `$$…$$` `` code spans render as math in every Markdown view: how agents write math in chat. */
export const MathSpan: InlineCodeRenderer = (props) => {
  const markedOnly = useContext(MarkedMathOnly)
  const math = () => mathSpan(props.code, markedOnly)
  return (
    <Show when={math()} fallback={props.core}>
      {(found) => <MathView display={found().display} tex={found().tex} />}
    </Show>
  )
}

/** A ```math fence renders as display math, here and in messages. */
export const MathBlock: CodeBlockRenderer = (props) => (
  <Show when={!props.incomplete && props.code.trim()} fallback={props.core}>
    <MathView display tex={props.code.trim()} />
  </Show>
)

/** Copying a selection anywhere on the page puts its math on the clipboard as LaTeX. */
export function CopyMathAsSource() {
  onSettled(() => {
    document.addEventListener('copy', copyWithSource)
    return () => document.removeEventListener('copy', copyWithSource)
  })
  return null
}

/** On a message with math: copy it with `$…$` math instead of the code spans agents write it in. */
export function CopyWithMath(props: { entry: EntryRecord; text: string }) {
  const unwrapped = createMemo(() => unwrapMath(props.text))
  const { copied, copy } = useCopy()
  return (
    <Show when={unwrapped()}>
      {(text) => (
        <Button
          aria-label={`Copy message #${props.entry.id} with math`}
          class="rounded p-0.5 transition-colors hover:text-foreground"
          onClick={() => copy(text())}
          size={null}
          title="Copy with math as $…$ (Notion, Obsidian, Overleaf)"
          variant={null}
        >
          <Show when={copied()} fallback={<Sigma class="size-3" />}>
            <Check class="size-3" />
          </Show>
        </Button>
      )}
    </Show>
  )
}
