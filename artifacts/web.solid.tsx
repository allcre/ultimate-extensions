import { FileText } from '@lucide/solid'
import { defineWebExtension } from '@/sdk/solid'
import { MathBlock, MathSpan } from './math.solid.tsx'
import { OpenFromCard, PathCode, PathLink } from './open.solid.tsx'
import { ArtifactsPanel } from './panel.solid.tsx'

export default defineWebExtension({
  panels: [
    {
      id: 'artifacts',
      title: 'Artifacts',
      icon: FileText,
      component: ArtifactsPanel,
      order: 3,
    },
  ],
  tools: { write: OpenFromCard, edit: OpenFromCard },
  inlineCode: (props) => (
    <MathSpan code={props.code} core={<PathCode code={props.code} core={props.core} />} />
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
