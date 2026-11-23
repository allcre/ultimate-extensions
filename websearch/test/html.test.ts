import assert from 'node:assert/strict'
import { test } from 'node:test'
import { htmlToMarkdown, parseDuckDuckGo } from '../html.ts'

const result = (classes: string, url: string, title: string, snippet: string) =>
  `<div class="result results_links results_links_deep web-result ${classes}"><h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=${encodeURIComponent(url)}&amp;rut=x">${title}</a></h2><a class="result__snippet" href="#">${snippet}</a></div>`

test('reads DuckDuckGo results and skips ads', () => {
  const html =
    result('result--ad', 'https://ad.example', 'Ad', 'Buy') +
    result(
      '',
      'https://en.wikipedia.org/wiki/Bloch_sphere',
      'Bloch sphere - <b>Wikipedia</b>',
      'A unit&nbsp;2-sphere &amp; more',
    )
  assert.deepEqual(parseDuckDuckGo(html), [
    {
      title: 'Bloch sphere - Wikipedia',
      url: 'https://en.wikipedia.org/wiki/Bloch_sphere',
      snippet: 'A unit 2-sphere & more',
    },
  ])
})

test('a bot check is no result list', () => {
  assert.equal(parseDuckDuckGo('<div class="anomaly-modal__mask"></div>'), null)
})

test('turns a page into markdown with math, code and no hidden parts', () => {
  const page = htmlToMarkdown(
    `<html><head><title>Qubits &amp; more</title><script>x()</script></head><body><nav>Menu</nav><main>
      <h2>State <span class="mw-editsection">[edit]</span></h2>
      <p>A   state <math alttext="{\\displaystyle |\\psi\\rangle }"><mi>ψ</mi></math> and
      <math data-mw='{"name":"math","body":{"extsrc":"\\\\rho"}}' display="block"><mi>ρ</mi></math></p>
      <span aria-hidden="true"><span>ρ again</span></span>
      <pre><code>a  = 1
b = 2</code></pre><ul><li>one</li><li><a href="/two">two</a></li></ul></main></body></html>`,
    'https://example.com/page',
  )
  assert.equal(page.title, 'Qubits & more')
  assert.equal(
    page.text,
    '## State\n\nA state $|\\psi\\rangle$ and\n\n$$\\rho$$\n\n```\na  = 1\nb = 2\n```\n\n- one\n- two',
  )
  assert.match(
    htmlToMarkdown('<a href="/two">two</a>', 'https://example.com/', true).text,
    /\[two\]\(https:\/\/example\.com\/two\)/,
  )
})

test('review findings: no hang, no lost text', () => {
  const text = (html: string) => htmlToMarkdown(html, 'https://example.com/').text
  assert.equal(text('<body><p><i>&#xE000;</i> Error \uE000</p></body>'), 'Error')
  assert.equal(
    text('<p><a href="/x">List&lt;T&gt;</a> and <a href="/y">a &lt; b</a> kept <i>x</i></p>'),
    'List<T> and a < b kept x',
  )
  assert.equal(
    text('<div class="mt-4 hidden sm:block" title="the hidden gems">Shown</div>'),
    'Shown',
  )
  assert.equal(
    // an unclosed hidden element loses only its tag, never the rest of the page
    text('<ul><li aria-hidden="true">icon<li>Two</ul><p>Rest</p>'),
    'icon\n- Two\n\nRest',
  )
  assert.equal(text('<body><form><h1>Article</h1><p>Body</p></form></body>'), '# Article\n\nBody')
  assert.deepEqual(
    parseDuckDuckGo(
      '<div class="result results_links"><a class="result__a" href="//duckduckgo.com/l/?uddg=%E0%A4%A&amp;rut=x">Bad</a></div>',
    ),
    [],
  )
})
