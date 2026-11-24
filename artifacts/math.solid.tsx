import { Show, createContext, createEffect, createSignal, onSettled, useContext } from 'solid-js'
import type { CodeBlockRenderer, InlineCodeRenderer } from '@/sdk/solid'
import type temmlType from './temml.mjs'
import { mathSpan } from './math.ts'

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
      class={
        props.display
          ? 'my-2 block overflow-x-auto overflow-y-hidden py-1 text-center text-[1.08em] [&_math]:mx-auto'
          : 'text-[1.05em]'
      }
      data-artifacts-math={props.display ? 'display' : 'inline'}
    >
      <Show when={!temml()}>
        <code class="font-mono text-[0.9em] text-muted-foreground">{props.tex}</code>
      </Show>
      <span
        ref={(node) => {
          element = node
        }}
      />
    </span>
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
    <MathView display tex={props.code} />
  </Show>
)
