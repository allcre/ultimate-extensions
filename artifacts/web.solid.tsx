import { FileText } from '@lucide/solid'
import { defineWebExtension } from '@/sdk/solid'
import { ImageSpan } from './document.solid.tsx'
import { CopyMathAsSource, CopyWithMath, MathBlock, MathSpan } from './math.solid.tsx'
import { OpenFromCard, PathCode, PathLink, SURFACE } from './open.solid.tsx'
import { ArtifactsPage } from './page.solid.tsx'
import { ArtifactsPanel } from './panel.solid.tsx'

export default defineWebExtension({
  surfaces: [
    {
      id: SURFACE,
      title: 'Artifacts',
      icon: FileText,
      description: 'Read the Markdown files agents wrote, full page',
      order: 30,
      component: ArtifactsPage,
    },
  ],
  panels: [
    {
      id: 'artifacts',
      title: 'Artifacts',
      icon: FileText,
      component: ArtifactsPanel,
      order: 3,
    },
  ],
  slots: { overlay: [CopyMathAsSource] },
  tools: { write: OpenFromCard, edit: OpenFromCard },
  messageActions: [CopyWithMath],
  inlineCode: (props) => (
    <ImageSpan
      code={props.code}
      core={
        <MathSpan
          code={props.code}
          core={<PathCode code={props.code} core={props.core} inLink={props.inLink} />}
          inLink={props.inLink}
        />
      }
      inLink={props.inLink}
    />
  ),
  link: PathLink,
  codeBlocks: { math: MathBlock },
  commands: [
    {
      id: 'artifacts.open',
      title: 'Show artifacts: the Markdown files agents wrote',
      run: (context) => context.openPanel('artifacts'),
    },
  ],
})
