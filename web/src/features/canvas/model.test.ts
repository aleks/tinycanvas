import { describe, expect, it } from 'vitest'
import { parseBoard, plainText, fit, edge, remove, limitText, type Item } from './model'

const a: Item = {
  id: 'a',
  kind: 'rectangle',
  x: 0,
  y: 0,
  w: 100,
  h: 100,
  text: 'First',
  color: 'blue',
}
const b: Item = { ...a, id: 'b', x: 200, y: 200, text: '<script>second</script>' }
const board = { items: [a, b], arrows: [{ id: 'ab', from: 'a', to: 'b' }] }

describe('board model', () => {
  it('indexes only literal labels and tolerates empty or malformed drafts', () => {
    expect(plainText(JSON.stringify(board))).toBe('First\n<script>second</script>')
    expect(plainText('')).toBe('')
    expect(plainText('{')).toBe('')
  })
  it('rejects invalid endpoints, duplicate ids and unsafe dimensions', () => {
    for (const patch of [{ to: 'missing' }, { id: 'a' }, { to: 'a' }]) {
      expect(
        parseBoard(JSON.stringify({ ...board, arrows: [{ ...board.arrows[0], ...patch }] })),
      ).toBeNull()
    }
    expect(parseBoard(JSON.stringify({ items: [{ ...a, w: 39 }], arrows: [] }))).toBeNull()
  })
  it('preserves complete Unicode characters at the byte limit', () => {
    const prefix = 'a'.repeat(9997)
    expect(limitText(prefix + '😀')).toBe(prefix)
    expect(limitText(prefix + '€!')).toBe(prefix + '€')
  })
  it('attaches diagonal arrows to the actual shape boundary', () => {
    expect(edge(a, b)).toEqual({ x: 100, y: 100 })
    expect(edge({ ...a, kind: 'diamond' }, b)).toEqual({ x: 75, y: 75 })
    expect(edge({ ...a, kind: 'ellipse' }, b).x).toBeCloseTo(85.355)
  })
  it('removes incident arrows but keeps endpoints when deleting a connector', () => {
    expect(remove(board, 'a')).toEqual({ items: [b], arrows: [] })
    expect(remove(board, 'ab')).toEqual({ items: [a, b], arrows: [] })
  })
  it('fits even widely separated shapes in a narrow history preview', () => {
    const { x, y, scale } = fit(
      [
        { ...a, x: -100000 },
        { ...b, x: 100000 },
      ],
      320,
      200,
    )
    expect(x - 100000 * scale).toBeGreaterThan(0)
    expect(x + 100100 * scale).toBeLessThan(320)
    expect(y + 150 * scale).toBeCloseTo(100)
  })
})
