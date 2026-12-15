import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { api, APIError } from '../../shared/api'
import { BoardEditor } from './BoardEditor'

vi.mock('../canvas/Canvas', () => ({
  Canvas: ({ content, onChange }: { content: string; onChange: (s: string) => void }) => (
    <textarea aria-label="Draft" value={content} onChange={(e) => onChange(e.target.value)} />
  ),
}))

const node = {
  id: 4,
  title: 'Map',
  content: '',
  version: 7,
  project_id: 1,
  parent_id: 3,
  kind: 'board' as const,
  updated_at: '',
}
const draft = '{"items":[],"arrows":[]}'

it('preserves the draft on a stale save without retrying or rebasing', async () => {
  const save = vi.spyOn(api, 'updateNode').mockRejectedValue(new APIError('Changed elsewhere', 409))
  const saved = vi.fn(),
    onDirty = vi.fn()
  render(
    <BoardEditor node={node} saved={saved} onDirty={onDirty} onBusy={vi.fn()} cancel={vi.fn()} />,
  )
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: draft } })
  fireEvent.click(screen.getByRole('button', { name: 'Save board' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Changed elsewhere')
  expect(save).toHaveBeenCalledExactlyOnceWith({ ...node, content: draft })
  expect(screen.getByLabelText('Draft')).toHaveValue(draft)
  expect(onDirty).toHaveBeenLastCalledWith(true)
  expect(saved).not.toHaveBeenCalled()
})

it('restores a historical title and canvas only with explicit save at the current location and version', async () => {
  const restored = { ...node, title: 'Earlier', content: draft }
  const save = vi.spyOn(api, 'updateNode').mockResolvedValue({ ...restored, version: 8 })
  const saved = vi.fn()
  render(
    <BoardEditor
      node={node}
      initial={{ id: 1, node_id: 4, title: 'Earlier', content: draft, version: 2, created_at: '' }}
      saved={saved}
      onDirty={vi.fn()}
      onBusy={vi.fn()}
      cancel={vi.fn()}
    />,
  )
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Save board' }))
  await vi.waitFor(() => expect(saved).toHaveBeenCalledWith({ ...restored, version: 8 }, false))
  expect(save).toHaveBeenCalledExactlyOnceWith(restored)
})
