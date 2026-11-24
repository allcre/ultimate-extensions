/**
 * Copying rendered math as its LaTeX source. Each equation `MathView` renders carries `data-artifacts-math` (`inline` or
 * `display`) and its TeX in `data-tex`; these helpers swap such elements for `$…$` or `$$…$$` text.
 */

const MATH = '[data-artifacts-math]'

/** An equation's LaTeX with its delimiters: `$…$` inline, `$$…$$` display. */
export const delimited = (tex: string, display: boolean) => (display ? `$$${tex}$$` : `$${tex}$`)

const closestMath = (node: Node) =>
  (node instanceof Element ? node : node.parentElement)?.closest(MATH)

/** Replaces each equation under `root` with its source: a `<span>` inline, a `<div>` for display math. */
export function swapMath(root: ParentNode) {
  for (const element of root.querySelectorAll(MATH)) {
    const display = element.getAttribute('data-artifacts-math') === 'display'
    const source = document.createElement(display ? 'div' : 'span')
    source.textContent = delimited(element.getAttribute('data-tex') ?? '', display)
    element.replaceWith(source)
  }
}

/**
 * The selection as HTML and plain text with every equation in it as its source, or nothing when it holds no math. A
 * selection that starts or ends inside an equation takes the whole equation.
 */
export function selectionWithSource(selection: Selection) {
  if (selection.isCollapsed) return
  const fragment = document.createDocumentFragment()
  let math = false
  for (let index = 0; index < selection.rangeCount; index++) {
    const range = selection.getRangeAt(index).cloneRange()
    const start = closestMath(range.startContainer)
    const end = closestMath(range.endContainer)
    if (start) range.setStartBefore(start)
    if (end) range.setEndAfter(end)
    const part = range.cloneContents()
    math ||= !!start || !!end || !!part.querySelector(MATH)
    fragment.append(part)
  }
  if (!math) return
  swapMath(fragment)
  return serialize(fragment)
}

/** HTML and the text a browser would copy for it: laid out off screen, so blocks and paragraphs keep their breaks. */
export function serialize(content: DocumentFragment | Element) {
  const box = document.createElement('div')
  box.setAttribute('aria-hidden', 'true')
  Object.assign(box.style, { position: 'fixed', left: '-100000px', top: '0', width: '800px' })
  box.append(content)
  document.body.append(box)
  const text = box.innerText.replace(/\n{3,}/g, '\n\n').trim()
  box.remove()
  return { html: `<meta charset="utf-8">${box.innerHTML}`, text }
}

/** A document `copy` listener: a selection with math puts its LaTeX on the clipboard instead of garbled MathML. */
export function copyWithSource(event: ClipboardEvent) {
  const selection = document.getSelection()
  const copied = selection && event.clipboardData && selectionWithSource(selection)
  if (!copied) return
  event.clipboardData!.setData('text/plain', copied.text)
  event.clipboardData!.setData('text/html', copied.html)
  event.preventDefault()
}
