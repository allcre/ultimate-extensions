import { stat, readFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import {
  defineDoc,
  defineExtension,
  hook,
  ROOT_CONVERSATION_ID,
  ToolTask,
} from '@earendil-works/pi-durable'
import type { ConversationId, Cursor, Tx } from '@earendil-works/pi-durable'
import { ArtifactsDoc } from './refs.ts'
import type { ArtifactFile, ArtifactIndex } from './refs.ts'

/** The part of Ultimate's extension host this facet uses; its type lives in the clone, out of reach of a user extension. */
type Host = {
  projectRoot: string
  ultimateRoot: string
  userHome: string
  home: string
  conversations(): { id: number; cwd?: string }[]
  harness(): {
    commit<T>(work: (tx: Tx) => Promise<T>, context: typeof BACKGROUND_CONTEXT): Promise<T>
    conversation(
      id: ConversationId,
      context: typeof BACKGROUND_CONTEXT,
    ): Promise<
      | {
          entries(
            query: object,
            limit: number,
            cursor: Cursor | undefined,
            context: typeof BACKGROUND_CONTEXT,
          ): Promise<{ items: EntryLike[]; next?: Cursor }>
        }
      | undefined
    >
  }
  notice(message: string): void
  onOpen(open: () => Promise<void>): void
}
type Context = { host: Host; conversationId?: number }
type EntryLike = {
  conversationId: number
  model?: readonly {
    role: string
    timestamp?: number
    toolCallId?: string
    isError?: boolean
    content?: unknown
  }[]
}
type Written = {
  path: string
  written?: string
  conversation: number
  at: number
}

const MAX_BYTES = 2 * 1024 * 1024

export const Index = defineDoc<ArtifactIndex>({
  kind: ArtifactsDoc.kind,
  checkpointWhen: () => false,
  version: 1,
  scope: 'conversation',
  history: 'latest',
  fork: 'initial',
  initial: () => ({ files: {} }),
})
export const docs = [Index]

const isMarkdown = (path: unknown): path is string =>
  typeof path === 'string' && /\.md$/i.test(path.trim())

function located(host: Host, path: string, cwd: string) {
  const expanded = path.trim().replace(/^~(?=\/)/, host.userHome)
  const absolute = isAbsolute(expanded) ? resolve(expanded) : resolve(cwd, expanded)
  const worktrees = join(host.home, 'worktrees')
  const inWorktree = relative(worktrees, absolute)
  if (inWorktree.startsWith('..') || isAbsolute(inWorktree)) return { path: absolute }
  const [, ...rest] = inWorktree.split('/')
  return { path: join(host.projectRoot, ...rest), written: absolute }
}

const inside = (folder: string, path: string) => {
  const rest = relative(folder, path)
  return !rest.startsWith('..') && !isAbsolute(rest)
}

/** Ultimate's own files (its home, settings, skills and clone) and scratch files are not artifacts. */
const ultimatesOwn = (host: Host, path: string) =>
  path.includes('/.ultimate/') ||
  path.includes('/node_modules/') ||
  inside(host.ultimateRoot, path) ||
  ['/tmp', '/private', '/var/folders'].some((folder) => inside(folder, path))

const cwdOf = (host: Host, conversation: number) =>
  host.conversations().find((summary) => summary.id === conversation)?.cwd ?? host.projectRoot

async function record(tx: Tx, written: Written[], explicit = false) {
  const index = await tx.doc(Index, ROOT_CONVERSATION_ID)
  for (const file of written) {
    const known = index.files[file.path]
    if (known && known.at >= file.at && !explicit) continue
    index.files[file.path] = {
      path: file.path,
      ...(file.written && { written: file.written }),
      conversation: file.conversation,
      at: Math.max(file.at, known?.at ?? 0),
      ...(known?.pinned && { pinned: true }),
    }
  }
}

function writesIn(host: Host, entry: EntryLike): Written[] {
  const failed = new Set(
    (entry.model ?? []).flatMap((message) =>
      message.role === 'toolResult' && message.isError && message.toolCallId
        ? [message.toolCallId]
        : [],
    ),
  )
  return (entry.model ?? []).flatMap((message) => {
    if (message.role !== 'assistant' || !Array.isArray(message.content)) return []
    return (
      message.content as {
        type: string
        id: string
        name: string
        arguments?: { path?: unknown }
      }[]
    ).flatMap((part) => {
      const path = part.arguments?.path
      if (part.type !== 'toolCall' || (part.name !== 'write' && part.name !== 'edit')) return []
      if (!isMarkdown(path) || failed.has(part.id)) return []
      const file = located(host, path, cwdOf(host, entry.conversationId))
      if (ultimatesOwn(host, file.path)) return []
      return [
        {
          ...file,
          conversation: entry.conversationId,
          at: message.timestamp ?? 0,
        },
      ]
    })
  })
}

/** Reads every conversation's history once, so files written before this extension existed are listed too. */
async function backfill(host: Host) {
  const context = BACKGROUND_CONTEXT
  const harness = host.harness()
  const done = await harness.commit(
    async (tx) => (await tx.doc(Index, ROOT_CONVERSATION_ID)).backfilled,
    context,
  )
  if (done) return
  const found: Written[] = []
  for (const { id } of host.conversations()) {
    const conversation = await harness.conversation(id as ConversationId, context)
    if (!conversation) continue
    let cursor: Cursor | undefined
    do {
      const page = await conversation.entries({}, 200, cursor, context)
      for (const entry of page.items)
        if (entry.conversationId === id) found.push(...writesIn(host, entry))
      cursor = page.next
    } while (cursor !== undefined)
  }
  await harness.commit(async (tx) => {
    await record(tx, found)
    ;(await tx.doc(Index, ROOT_CONVERSATION_ID)).backfilled = true
  }, context)
}

export const actions = {
  async read(args: { path?: unknown }, { host }: Context): Promise<ArtifactFile> {
    const path = String(args?.path ?? '')
    const file = await host.harness().commit(async (tx) => {
      const known = (await tx.doc(Index, ROOT_CONVERSATION_ID)).files[path]
      return known && { path: known.path, written: known.written }
    }, BACKGROUND_CONTEXT)
    if (!file) throw new Error(`Not an artifact: ${path}`)
    for (const candidate of [file.written, file.path]) {
      if (!candidate) continue
      const info = await stat(candidate).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined
        throw error
      })
      if (!info?.isFile()) continue
      if (info.size > MAX_BYTES)
        throw new Error(`${candidate} is ${Math.round(info.size / 1024)} KB, too large to show`)
      return {
        path,
        read: candidate,
        text: await readFile(candidate, 'utf8'),
        size: info.size,
        modified: info.mtimeMs,
      }
    }
    return { path, missing: true }
  },

  async mark(
    args: { path?: unknown; pinned?: unknown; dismissed?: unknown },
    { host }: Context,
  ): Promise<null> {
    const path = String(args?.path ?? '')
    await host.harness().commit(async (tx) => {
      const file = (await tx.doc(Index, ROOT_CONVERSATION_ID)).files[path]
      if (!file) throw new Error(`Not an artifact: ${path}`)
      if (typeof args.pinned === 'boolean')
        if (args.pinned) file.pinned = true
        else delete file.pinned
      if (typeof args.dismissed === 'boolean')
        if (args.dismissed) file.dismissed = true
        else delete file.dismissed
    }, BACKGROUND_CONTEXT)
    return null
  },

  async add(args: { path?: unknown }, { host, conversationId }: Context): Promise<string> {
    if (!isMarkdown(args?.path)) throw new Error('Only Markdown (.md) files open in Artifacts')
    const conversation = conversationId ?? ROOT_CONVERSATION_ID
    const file = located(host, args.path, cwdOf(host, conversation))
    const exists = async (path?: string) =>
      !!path && (await stat(path).catch(() => undefined))?.isFile()
    if (!(await exists(file.written)) && !(await exists(file.path)))
      throw new Error(`No such file: ${file.written ?? file.path}`)
    await host
      .harness()
      .commit(
        (tx) => record(tx, [{ ...file, conversation, at: Date.now() }], true),
        BACKGROUND_CONTEXT,
      )
    return file.path
  },
}

export default function artifacts(host: Host) {
  host.onOpen(async () => {
    backfill(host).catch((error: unknown) => host.notice(`Artifacts backfill: ${String(error)}`))
  })
  return defineExtension({
    name: 'artifacts',
    hooks: [
      hook(ToolTask, {
        afterTool: async (call, result, api, context) => {
          if (result.isError || (call.name !== 'write' && call.name !== 'edit')) return undefined
          const path = call.arguments.path
          if (!isMarkdown(path)) return undefined
          const file = located(host, path, cwdOf(host, api.conversationId))
          if (ultimatesOwn(host, file.path)) return undefined
          const at = api.now()
          await host
            .harness()
            .commit(
              (tx) => record(tx, [{ ...file, conversation: api.conversationId, at }]),
              context as typeof BACKGROUND_CONTEXT,
            )
          return undefined
        },
      }),
    ],
  })
}
