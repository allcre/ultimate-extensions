/** Artifacts in the browser and on the server: the Markdown files agents wrote, kept on the root. Imports only types. */
import type { ActionRef, DocRef } from '@/sdk/solid'

export type Artifact = {
  /** Where the file lives once landed: a worktree path is kept as the same path in the project. */
  path: string
  /** The path the agent wrote, when it differs from `path` (a branch's worktree). */
  written?: string
  conversation: number
  at: number
  pinned?: true
  dismissed?: true
}

export type ArtifactIndex = {
  files: Record<string, Artifact>
  backfilled?: true
}

/** The root's index of every Markdown file an agent of this project wrote or edited, by `path`. */
export const ArtifactsDoc: DocRef<ArtifactIndex> = { kind: 'artifacts.index' }

export type ArtifactFile =
  | { path: string; read: string; text: string; size: number; modified: number }
  | { path: string; missing: true }

/** An indexed path → the file's text, from the worktree that wrote it while it exists, else the project. */
export const ReadAction: ActionRef<{ path: string }, ArtifactFile> = {
  extension: 'artifacts',
  name: 'read',
}
/** An indexed path and the `.md` file's own source path for an image beside or under it → a `data:` URL. */
export const ImageAction: ActionRef<{ path: string; src: string }, string> = {
  extension: 'artifacts',
  name: 'image',
}
/** An indexed path and the marks to set → null. */
export const MarkAction: ActionRef<{ path: string; pinned?: boolean; dismissed?: boolean }, null> =
  { extension: 'artifacts', name: 'mark' }
/** A `.md` path from a card or a message, absolute or relative to the conversation → its indexed path. */
export const AddAction: ActionRef<{ path: string }, string> = {
  extension: 'artifacts',
  name: 'add',
}
