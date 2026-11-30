/** Temml 0.14.0 (MIT, temml.LICENSE): LaTeX to MathML, vendored as `temml.mjs`. Only what the reader and `check` use. */
declare const temml: {
  render(tex: string, element: HTMLElement, options?: object): void
  renderToString(tex: string, options?: object): string
}
export default temml
