import type { ConversationId } from '@earendil-works/pi-durable'
import { FileText } from '@lucide/solid'
import { Show } from 'solid-js'
import { Button } from '@/components/ui/button.solid.tsx'
import {
  api,
  cn,
  openPanel,
  setUiState,
  showSurface,
  useConversationId,
  writingAs,
} from '@/sdk/solid'
import type { InlineCodeRenderer, LinkRenderer, SolidToolProps } from '@/sdk/solid'
import { AddAction } from './refs.ts'

/** The full-page reader's surface. */
export const SURFACE = 'artifacts'
/** The UI state key of the open file, shown full page; null shows the list. */
export const OPEN_KEY = 'ext.artifacts.open'
/** The UI state key that is true while the Artifacts panel reads the open file instead of listing them all. */
export const IN_PANEL_KEY = 'ext.artifacts.inPanel'

/** Shows an indexed file full page, or in the Artifacts panel beside the conversation. */
export function showArtifact(path: string, where: 'page' | 'panel' = 'page') {
  setUiState(OPEN_KEY, path)
  setUiState(IN_PANEL_KEY, where === 'panel')
  if (where === 'page') {
    showSurface(SURFACE)
    return
  }
  showSurface('agent')
  openPanel('artifacts')
}

const markdownPath = (value: unknown) =>
  typeof value === 'string' && /^[^\n`]{1,400}\.md$/i.test(value.trim()) ? value.trim() : undefined

/** Adds the file to the index if needed, then shows it full page as `source`. */
async function openArtifact(
  path: string,
  conversationId: ConversationId | undefined,
  source?: string,
) {
  const indexed = await api.action(AddAction, { path }, { conversationId })
  writingAs(source, () => showArtifact(indexed))
}

/** The write and edit cards of a Markdown file get an "open" link to the Artifacts reader. */
export function OpenFromCard(props: SolidToolProps) {
  const conversation = useConversationId()
  const path = () => (props.call.status === 'done' ? markdownPath(props.call.args.path) : undefined)
  return (
    <Show when={path()} fallback={props.core}>
      {(file) => (
        <div class="group/artifact relative">
          {props.core}
          <Button
            aria-label={`Read ${file()} full page (call ${props.call.id})`}
            class="absolute top-1.5 right-7 rounded-sm bg-background px-1.5 font-mono text-[11px] leading-4 font-normal text-muted-foreground/70 opacity-0 transition-opacity group-hover/artifact:opacity-100 hover:text-foreground focus-visible:opacity-100 pointer-coarse:opacity-100"
            data-artifacts-open={props.call.id}
            onClick={(_, details) => openArtifact(file(), conversation(), details.source)}
            size={null}
            title="Read it full page"
            variant={null}
          >
            <FileText class="mr-1 inline size-3" />
            open ›
          </Button>
        </div>
      )}
    </Show>
  )
}

function OpenLink(props: { path: string; class?: string; children: unknown }) {
  const conversation = useConversationId()
  return (
    <a
      class={cn('cursor-pointer', props.class)}
      data-artifacts-path={props.path}
      href={props.path.startsWith('/') ? `file://${props.path}` : props.path}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        void openArtifact(props.path, conversation())
      }}
      title="Read it full page"
    >
      {props.children as never}
    </a>
  )
}

/** A `.md` path in a code span opens the file in Artifacts, unless the span already sits in a link. */
export const PathCode: InlineCodeRenderer = (props) => (
  <Show when={!props.inLink && markdownPath(props.code)} fallback={props.core}>
    {(path) => (
      <OpenLink class="no-underline decoration-brand/40 hover:underline" path={path()}>
        {props.core}
      </OpenLink>
    )}
  </Show>
)

const decoded = (href: string) => {
  try {
    return decodeURI(href)
  } catch {
    return href
  }
}

const localMarkdown = (href: string) => {
  const path = decoded(href.replace(/^file:\/\//, '').replace(/#.*$/, ''))
  return /^[a-z][a-z0-9+.-]*:/i.test(path) ? undefined : markdownPath(path)
}

/** A Markdown link to a local `.md` file opens it in Artifacts instead of a browser tab. */
export const PathLink: LinkRenderer = (props) => (
  <Show when={localMarkdown(props.href)} fallback={props.core}>
    {(path) => (
      <OpenLink
        class="text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand"
        path={path()}
      >
        {props.children}
      </OpenLink>
    )}
  </Show>
)
