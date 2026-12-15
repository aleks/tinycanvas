export const colors = ['blue', 'green', 'yellow', 'pink', 'purple'] as const
const kinds = ['rectangle', 'ellipse', 'diamond', 'text', 'sticky'] as const
export type Kind = (typeof kinds)[number]
export type Color = (typeof colors)[number]
export type Point = { x: number; y: number }
export type View = Point & { scale: number }
export type Item = Point & {
  id: string
  kind: Kind
  w: number
  h: number
  text: string
  color: Color
}
export type Board = { items: Item[]; arrows: { id: string; from: string; to: string }[] }
export const maxItems = 1000
export const maxArrows = 2000
const encoder = new TextEncoder()

export function limitText(text: string) {
  if (encoder.encode(text).length <= 10000) return text
  const { read } = encoder.encodeInto(text, new Uint8Array(10000))
  return text.slice(0, read)
}

export function parseBoard(content: string): Board | null {
  if (!content) return { items: [], arrows: [] }
  try {
    const board: Board = JSON.parse(content)
    const { items, arrows } = board
    if (
      !Array.isArray(items) ||
      items.length > maxItems ||
      !Array.isArray(arrows) ||
      arrows.length > maxArrows
    )
      return null
    const ids = new Set<string>()
    function unique(id: string) {
      if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id) || ids.has(id)) return false
      ids.add(id)
      return true
    }
    for (const { id, x, y, w, h, kind, color, text } of items) {
      if (
        !unique(id) ||
        ![x, y, w, h].every(Number.isFinite) ||
        Math.abs(x) > 100000 ||
        Math.abs(y) > 100000 ||
        w < 40 ||
        h < 40 ||
        w > 2000 ||
        h > 2000 ||
        !kinds.includes(kind) ||
        !colors.includes(color) ||
        typeof text !== 'string' ||
        encoder.encode(text).length > 10000
      )
        return null
    }
    const endpoints = new Set(ids)
    for (const { id, from, to } of arrows) {
      if (!unique(id) || from === to || !endpoints.has(from) || !endpoints.has(to)) return null
    }
    return board
  } catch {
    return null
  }
}

export function plainText(content: string) {
  return (
    parseBoard(content)
      ?.items.map((item) => item.text)
      .join('\n') ?? ''
  )
}

export function remove(board: Board, id: string): Board {
  return {
    items: board.items.filter((item) => item.id !== id),
    arrows: board.arrows.filter((a) => a.id !== id && a.from !== id && a.to !== id),
  }
}

export function bounded(item: Item): Item {
  const position = (n: number) => Math.max(-100000, Math.min(100000, Math.round(n)))
  const size = (n: number) => Math.max(40, Math.min(2000, Math.round(n)))
  return { ...item, x: position(item.x), y: position(item.y), w: size(item.w), h: size(item.h) }
}

export function fit(items: Item[], width: number, height: number): View {
  if (!items.length || !width || !height) return { x: width / 2, y: height / 2, scale: 1 }
  const left = Math.min(...items.map((i) => i.x))
  const top = Math.min(...items.map((i) => i.y))
  const right = Math.max(...items.map((i) => i.x + i.w))
  const bottom = Math.max(...items.map((i) => i.y + i.h))
  const scale = Math.min(1, (width * 0.86) / (right - left), (height * 0.86) / (bottom - top))
  return {
    x: (width - (left + right) * scale) / 2,
    y: (height - (top + bottom) * scale) / 2,
    scale,
  }
}

// Intersect the center ray with each shape in normalized half-width/height units.
export function edge(item: Item, target: Item): Point {
  const x = item.x + item.w / 2,
    y = item.y + item.h / 2
  const dx = target.x + target.w / 2 - x,
    dy = target.y + target.h / 2 - y
  const u = (Math.abs(dx) * 2) / item.w,
    v = (Math.abs(dy) * 2) / item.h
  const distance =
    item.kind === 'diamond' ? u + v : item.kind === 'ellipse' ? Math.hypot(u, v) : Math.max(u, v)
  return distance ? { x: x + dx / distance, y: y + dy / distance } : { x, y }
}
