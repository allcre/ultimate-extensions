import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkNote } from '../check.ts'

test('a clean note with math in tables passes', () => {
  const note = [
    '# Note',
    '',
    'Inline $\\langle\\psi\\vert\\phi\\rangle$ and display:',
    '',
    '$$',
    'H\\lvert 0\\rangle = \\lvert +\\rangle',
    '$$',
    '',
    '| | Fact |',
    '|---|---|',
    '| T1 | $\\lvert a, b\\rangle \\to \\lvert a,\\ a\\oplus b\\rangle$ |',
    '',
    'Outside a table $|x|$ is fine.',
  ].join('\n')
  assert.deepEqual(checkNote(note), [])
})

test('reports a bare | in table math, with its line', () => {
  const note = [
    '| state | value |',
    '|---|---|',
    '| ket | $|0\\rangle$ |',
    '| norm | `$\\|v\\|$` |',
  ].join('\n')
  assert.deepEqual(
    checkNote(note).map(({ line, kind, tex }) => ({ line, kind, tex })),
    [
      { line: 3, kind: 'table-pipe', tex: '|0\\rangle' },
      { line: 4, kind: 'table-pipe', tex: '\\|v\\|' },
    ],
  )
})

test('reports math Temml cannot parse, with its line', () => {
  const note = ['Fine $x^2$.', '', 'Broken $\\frac{1}{$ here.', '', '$$', '\\foo x', '$$'].join(
    '\n',
  )
  const problems = checkNote(note)
  assert.deepEqual(
    problems.map(({ line, kind, tex }) => ({ line, kind, tex })),
    [
      { line: 3, kind: 'parse', tex: '\\frac{1}{' },
      { line: 6, kind: 'parse', tex: '\\foo x' },
    ],
  )
  assert.match(problems[1].message, /Unsupported function name: \\foo/)
})

test('math in code fences is not checked', () => {
  assert.deepEqual(checkNote('```\n| $|x|$ |\n|---|\n$\\foo$\n```'), [])
})
