import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Canvas } from './Canvas'

const items = ['Start', 'Finish'].map((text, i) => ({
  text,
  id: `i${i}`,
  x: i * 300,
  y: 0,
  w: 120,
  h: 80,
  kind: 'rectangle',
  color: 'green',
}))
const content = JSON.stringify({ items, arrows: [] })
function Editor() {
  const [value, setValue] = useState(content)
  return <Canvas content={value} onChange={setValue} />
}
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
it('renders labels safely in read-only history without mutation controls', () => {
  render(<Canvas content={content.replace('Start', '<img src=x>')} />)
  expect(screen.getByText('<img src=x>')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Rectangle' })).toBeNull()
  click('Fit to view')
})
it('connects items and restores the connection when undoing deletion', () => {
  render(<Editor />)
  click('Arrow')
  fireEvent.click(screen.getByText('Start'))
  fireEvent.click(screen.getByText('Finish'))
  expect(screen.getByTestId('canvas-arrow')).toBeInTheDocument()
  fireEvent.click(screen.getByText('Start'))
  click('Delete selection')
  expect(screen.queryByTestId('canvas-arrow')).toBeNull()
  click('Undo')
  expect(screen.getByTestId('canvas-arrow')).toBeInTheDocument()
  click('Redo')
  expect(screen.queryByText('Start')).toBeNull()
})
it('places and edits from the keyboard, grouping typing into a single undo', () => {
  render(<Editor />)
  click('Sticky note')
  const surface = screen.getByTestId('canvas-surface')
  fireEvent.keyDown(surface, { key: 'Enter' })
  const editor = screen.getByLabelText('Item text')
  for (const value of ['A', 'ABC']) fireEvent.change(editor, { target: { value } })
  fireEvent.keyDown(editor, { key: 'Escape' })
  expect(screen.getByText('ABC')).toBeVisible()
  click('Undo')
  expect(screen.queryByText('ABC')).toBeNull()
  click('Redo')
  expect(screen.getByText('ABC')).toBeVisible()
})
it('does not replace invalid persisted data with an editable blank board', () => {
  const change = vi.fn()
  render(<Canvas content="{" onChange={change} />)
  expect(screen.getByRole('alert')).toBeVisible()
  expect(change).not.toHaveBeenCalled()
})

it('commits one zoom-adjusted move and discards a cancelled resize', () => {
  vi.stubGlobal('PointerEvent', MouseEvent)
  render(<Editor />)
  click('Zoom in')
  const first = screen.getAllByTestId('canvas-item')[0]
  fireEvent.pointerDown(first, { clientX: 50, clientY: 50 })
  fireEvent.pointerMove(first, { clientX: 75, clientY: 75 })
  fireEvent.pointerUp(first, { clientX: 100, clientY: 75 })
  expect(first).toHaveStyle({ left: '40px', top: '20px' })
  const handle = screen.getByLabelText('Resize item')
  fireEvent.pointerDown(handle, { clientX: 100, clientY: 100 })
  fireEvent.pointerMove(handle, { clientX: 150, clientY: 150 })
  expect(first).toHaveStyle({ width: '160px' })
  fireEvent.pointerCancel(handle)
  expect(first).toHaveStyle({ width: '120px' })
  click('Undo')
  expect(first).toHaveStyle({ left: '0px', top: '0px' })
})
