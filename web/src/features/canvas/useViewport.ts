import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { fit, type Item, type Point, type View } from './model'

export function useViewport(items: Item[]) {
  const surface = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [manual, setView] = useState<View | null>(null)
  const fitted = fit(items, size.width, size.height)
  const view = manual ?? fitted
  const { x, y, scale } = view
  const minScale = Math.min(0.1, fitted.scale)
  const zoom = useCallback(
    (factor: number, at: Point = { x: size.width / 2, y: size.height / 2 }) => {
      const next = Math.max(minScale, Math.min(4, scale * factor))
      setView({
        x: at.x - ((at.x - x) * next) / scale,
        y: at.y - ((at.y - y) * next) / scale,
        scale: next,
      })
    },
    [x, y, scale, size, minScale],
  )

  useLayoutEffect(() => {
    const node = surface.current!
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const node = surface.current!
    function wheel(event: WheelEvent) {
      if (event.target instanceof HTMLTextAreaElement) return
      event.preventDefault()
      const rect = node.getBoundingClientRect()
      zoom(Math.exp(-event.deltaY * 0.002), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      })
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [zoom])

  function world(client: Point) {
    const rect = surface.current!.getBoundingClientRect()
    return { x: (client.x - rect.left - x) / scale, y: (client.y - rect.top - y) / scale }
  }
  return {
    surface,
    view,
    setView,
    zoom,
    world,
    center: { x: (size.width / 2 - x) / scale, y: (size.height / 2 - y) / scale },
  }
}
