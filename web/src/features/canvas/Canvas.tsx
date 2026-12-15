import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Focus, Minus, Plus, Redo2, Trash2, Undo2, Pencil } from 'lucide-react'
import {
  bounded,
  colors,
  edge,
  limitText,
  maxItems,
  maxArrows,
  parseBoard,
  remove,
  type Board,
  type Item,
  type Kind,
  type Point,
  type View,
} from './model'
import { Action, Tools, type Tool } from './Controls'
import { useViewport } from './useViewport'

type Props = { content: string; onChange?: (content: string) => void }
type Gesture = { pointer: number; start: Point; view: View } & (
  { mode: 'pan' } | { mode: 'move' | 'resize' | 'create'; item: Item }
)
const client = (event: PointerEvent) => ({ x: event.clientX, y: event.clientY })
const id = () => crypto.getRandomValues(new Uint32Array(4)).join('-')

function create(kind: Kind, at: Point): Item {
  const w = kind === 'sticky' ? 144 : 168
  const h = kind === 'sticky' ? 144 : kind === 'text' ? 56 : kind === 'diamond' ? 128 : 96
  return bounded({
    kind,
    id: id(),
    x: at.x - w / 2,
    y: at.y - h / 2,
    w,
    h,
    text: '',
    color: kind === 'sticky' ? 'yellow' : 'blue',
  })
}
function replace(board: Board, item: Item) {
  return { ...board, items: board.items.map((i) => (i.id === item.id ? item : i)) }
}
function geometry(item: Item) {
  return { left: item.x, top: item.y, width: item.w, height: item.h }
}

export function Canvas({ content, onChange }: Props) {
  const board = useMemo(() => parseBoard(content), [content])
  if (!board) return <p role="alert">This canvas could not be read.</p>
  return (
    <Workspace
      key={onChange ? 'editor' : content}
      board={board}
      content={content}
      onChange={onChange}
    />
  )
}

function Workspace({ content, onChange, board }: Props & { board: Board }) {
  const { surface, view, setView, zoom, world, center } = useViewport(board.items)
  const [tool, setTool] = useState<Tool>('select')
  const [selection, select] = useState<string>()
  const [editing, edit] = useState<string>()
  const [preview, setPreview] = useState<Item>()
  const gesture = useRef<Gesture | null>(null)
  const typing = useRef(false)
  const [past, setPast] = useState<string[]>([])
  const [future, setFuture] = useState<string[]>([])
  // Keep the captured element mounted in place for the entire drag.
  const items = !preview
    ? board.items
    : board.items.some((i) => i.id === preview.id)
      ? replace(board, preview).items
      : [...board.items, preview]
  const byId = new Map(items.map((item) => [item.id, item]))
  const selected = selection ? byId.get(selection) : undefined
  const drawing = tool !== 'pan' && tool !== 'select' && tool !== 'arrow'
  const panning = tool === 'pan' || !onChange

  function choose(next: Tool) {
    gesture.current = null
    setPreview(undefined)
    edit(undefined)
    select(undefined)
    setTool(next)
    surface.current?.focus({ preventScroll: true })
  }
  function change(next: Board, group = false) {
    if (!onChange) return
    const value = JSON.stringify(next)
    if (value === content) return
    setView(view)
    if (!group) setPast([...past.slice(-49), content])
    setFuture([])
    onChange(value)
  }
  function travel(redo = false) {
    const stack = redo ? future : past
    if (!stack.length || !onChange) return
    choose('select')
    setPast(redo ? [...past, content] : past.slice(0, -1))
    setFuture(redo ? future.slice(0, -1) : [...future, content])
    onChange(stack[stack.length - 1])
  }
  function startEditing(item: Item) {
    select(item.id)
    typing.current = false
    edit(item.id)
  }
  function insert(item: Item) {
    if (board.items.length >= maxItems) return
    change({ ...board, items: [...board.items, item] })
    setTool('select')
    startEditing(item)
  }
  function activate(item: Item) {
    if (tool === 'arrow' && selected) {
      if (item.id === selected.id || board.arrows.length >= maxArrows) return
      const arrow = { id: id(), from: selected.id, to: item.id }
      change({ ...board, arrows: [...board.arrows, arrow] })
      setTool('select')
      select(arrow.id)
    } else select(item.id)
  }
  function erase() {
    if (!selection) return
    change(remove(board, selection))
    choose('select')
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || gesture.current || event.target instanceof HTMLTextAreaElement) return
    edit(undefined)
    const target = (event.target as Element).closest('button')
    const resize = target?.dataset.resize !== undefined
    const item = resize ? selected : byId.get(target?.dataset.item ?? '')
    const base = { pointer: event.pointerId, start: client(event), view }
    if (drawing) {
      gesture.current = { ...base, mode: 'create', item: create(tool, world(base.start)) }
    } else if (panning || !target) {
      select(undefined)
      gesture.current = { ...base, mode: 'pan' }
    } else if (tool === 'select' && item) {
      select(item.id)
      gesture.current = { ...base, mode: resize ? 'resize' : 'move', item }
    } else return
    const capture = target ?? event.currentTarget
    capture.setPointerCapture?.(event.pointerId)
  }

  function drag(event: PointerEvent<HTMLDivElement>, finish = false) {
    const g = gesture.current
    if (!g || g.pointer !== event.pointerId) return
    const dx = event.clientX - g.start.x,
      dy = event.clientY - g.start.y
    if (finish) gesture.current = null
    if (g.mode === 'pan') {
      if (dx || dy || !finish) setView({ ...g.view, x: g.view.x + dx, y: g.view.y + dy })
      return
    }
    const item = g.item
    const x = dx / g.view.scale,
      y = dy / g.view.scale
    let next = item
    if (Math.hypot(dx, dy) > 3) {
      if (g.mode === 'move') next = bounded({ ...item, x: item.x + x, y: item.y + y })
      else if (g.mode === 'resize') next = bounded({ ...item, w: item.w + x, h: item.h + y })
      else {
        const start = world(g.start)
        next = bounded({
          ...item,
          x: start.x + Math.min(x, 0),
          y: start.y + Math.min(y, 0),
          w: Math.abs(x),
          h: Math.abs(y),
        })
      }
    }
    if (!finish) {
      setPreview(next)
      return
    }
    setPreview(undefined)
    if (g.mode === 'create') insert(next)
    else if (next !== item) change(replace(board, next))
  }

  function keyDown(event: KeyboardEvent) {
    const key = event.key
    if (event.target instanceof HTMLTextAreaElement) {
      if (key === 'Escape' || (key === 'Enter' && (event.metaKey || event.ctrlKey))) {
        event.preventDefault()
        event.stopPropagation()
        edit(undefined)
        surface.current?.focus()
      }
      return
    }
    if (key === 'Escape') {
      // Let the editor exit full screen only after cancelling the active tool.
      if (tool === 'select' && !selection && !gesture.current) return
      choose('select')
    } else if (onChange && (event.metaKey || event.ctrlKey) && key.toLowerCase() === 'z')
      travel(event.shiftKey)
    else if ((key === 'Delete' || key === 'Backspace') && selection) erase()
    else if (key === 'Enter' && event.target === surface.current && drawing)
      insert(create(tool, center))
    else if (key === 'Enter' && selected && tool === 'select' && event.target === surface.current)
      startEditing(selected)
    else if (key === '+' || key === '=') zoom(1.25)
    else if (key === '-') zoom(0.8)
    else if (key.startsWith('Arrow')) {
      const step = event.shiftKey ? 10 : 1
      const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0
      const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0
      if (selected && tool === 'select') {
        const resize = event.altKey || (event.target as HTMLElement).hasAttribute('data-resize')
        change(
          replace(
            board,
            bounded(
              resize
                ? { ...selected, w: selected.w + dx, h: selected.h + dy }
                : { ...selected, x: selected.x + dx, y: selected.y + dy },
            ),
          ),
        )
      } else setView({ ...view, x: view.x - dx * 20, y: view.y - dy * 20 })
    } else return
    event.preventDefault()
    event.stopPropagation()
  }

  const hint = drawing
    ? 'Click or drag to place · Enter to center'
    : tool === 'arrow'
      ? selected
        ? 'Choose the destination'
        : 'Choose the starting item'
      : panning
        ? 'Drag to pan · Scroll to zoom'
        : selected
          ? 'Arrows to move · Alt + arrows to resize'
          : 'Drag to pan · Double-click to edit'
  const grid = 24 * view.scale
  return (
    <div className="tc-board" role="application" aria-label="Canvas" onKeyDownCapture={keyDown}>
      {onChange && (
        <div className="tc-bar">
          <Tools
            tool={tool}
            choose={choose}
            full={board.items.length >= maxItems}
            arrowFull={board.arrows.length >= maxArrows}
          />
          <div className="tc-controls">
            <Action label="Undo" icon={Undo2} disabled={!past.length} run={() => travel()} />
            <Action label="Redo" icon={Redo2} disabled={!future.length} run={() => travel(true)} />
            <Action label="Delete selection" icon={Trash2} disabled={!selection} run={erase} />
          </div>
        </div>
      )}
      <div
        ref={surface}
        className="tc-surface"
        data-testid="canvas-surface"
        data-mode={panning ? 'pan' : tool}
        role="region"
        aria-label="Drawing area"
        tabIndex={0}
        style={{
          backgroundSize: `${grid < 8 ? 24 : grid}px ${grid < 8 ? 24 : grid}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
        onPointerDown={down}
        onPointerMove={(event) => drag(event)}
        onPointerUp={(event) => drag(event, true)}
        onPointerCancel={() => {
          gesture.current = null
          setPreview(undefined)
        }}
      >
        <div
          className="tc-world"
          style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.scale})` }}
        >
          {board.arrows.map((arrow) => {
            const from = byId.get(arrow.from)!,
              to = byId.get(arrow.to)!
            const start = edge(from, to),
              end = edge(to, from)
            const dx = end.x - start.x,
              dy = end.y - start.y
            return (
              <button
                type="button"
                key={arrow.id}
                className="tc-arrow"
                data-testid="canvas-arrow"
                aria-label={`Arrow from ${from.text || from.kind} to ${to.text || to.kind}`}
                disabled={!onChange}
                aria-pressed={selection === arrow.id}
                style={{
                  left: start.x,
                  top: start.y,
                  width: Math.hypot(dx, dy),
                  transform: `rotate(${Math.atan2(dy, dx)}rad)`,
                }}
                onClick={() => {
                  if (tool === 'select') select(arrow.id)
                }}
              />
            )
          })}
          {items.map((item) => (
            <button
              type="button"
              key={item.id}
              className="tc-item"
              data-testid="canvas-item"
              data-item={item.id}
              data-kind={item.kind}
              data-color={item.color}
              style={geometry(item)}
              disabled={!onChange}
              aria-label={item.text || item.kind}
              title={item.text || item.kind}
              aria-pressed={selection === item.id}
              onClick={(event) => {
                if (tool === 'arrow') activate(item)
                else if (tool === 'select' && !event.detail) {
                  if (selection === item.id) startEditing(item)
                  else activate(item)
                }
              }}
              onDoubleClick={() => {
                if (tool === 'select') startEditing(item)
              }}
            >
              {item.kind === 'diamond' && (
                <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none">
                  <polygon points="50,0 100,50 50,100 0,50" vectorEffect="non-scaling-stroke" />
                </svg>
              )}
              <span>{item.text}</span>
            </button>
          ))}
          {selected &&
            tool === 'select' &&
            (editing === selected.id ? (
              <textarea
                ref={(node) => {
                  if (node && document.activeElement !== node) node.focus({ preventScroll: true })
                }}
                className="tc-editor"
                style={geometry(selected)}
                aria-label="Item text"
                placeholder="Type here…"
                value={selected.text}
                onBlur={() => edit(undefined)}
                onChange={(event) => {
                  const text = limitText(event.target.value)
                  if (text === selected.text) return
                  change(replace(board, { ...selected, text }), typing.current)
                  typing.current = true
                }}
              />
            ) : (
              <button
                type="button"
                data-resize=""
                className="tc-resize"
                aria-label="Resize item"
                title="Drag or use arrow keys to resize"
                style={{
                  left: selected.x + selected.w,
                  top: selected.y + selected.h,
                  transform: `translate(-50%,-50%) scale(${1 / view.scale})`,
                }}
              />
            ))}
        </div>
        {!items.length && !drawing && (
          <div className="tc-empty">
            {onChange ? 'Choose a tool to start drawing' : 'Empty canvas'}
          </div>
        )}
      </div>
      <div className="tc-bar tc-bottom">
        {selected && tool === 'select' ? (
          <div className="tc-controls">
            <Action label="Edit text" icon={Pencil} run={() => startEditing(selected)} />
            {colors.map((color) => (
              <button
                type="button"
                key={color}
                data-color={color}
                className="tc-color"
                title={color}
                aria-label={color}
                aria-pressed={selected.color === color}
                onClick={() => change(replace(board, { ...selected, color }))}
              />
            ))}
          </div>
        ) : null}
        <span className="tc-hint" role="status">
          {hint}
        </span>
        <div className="tc-controls tc-zoom">
          <Action label="Zoom out" icon={Minus} run={() => zoom(0.8)} />
          <span>{Math.round(view.scale * 100) || '<1'}%</span>
          <Action label="Zoom in" icon={Plus} run={() => zoom(1.25)} />
          <Action label="Fit to view" icon={Focus} run={() => setView(null)} />
        </div>
      </div>
    </div>
  )
}
