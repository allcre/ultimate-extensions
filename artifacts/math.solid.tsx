import { Show, createEffect, createSignal, onSettled } from 'solid-js'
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

/** `$…$` and `$$…$$` code spans, as the Artifacts reader writes math, render as math in every Markdown view. */
export const MathSpan: InlineCodeRenderer = (props) => {
  const math = () => mathSpan(props.code)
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
