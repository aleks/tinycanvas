import { useEffect, useRef, useState } from 'react'
import { Check, Maximize, Minimize } from 'lucide-react'
import { api, APIError } from '../../shared/api'
import type { DocNode, Revision } from '../../shared/types'
import { Canvas } from '../canvas/Canvas'

export function BoardEditor({
  node,
  initial,
  onDirty,
  onBusy,
  saved,
  cancel,
}: {
  node: DocNode
  initial?: Revision
  onDirty: (dirty: boolean) => void
  onBusy: (busy: boolean) => void
  saved: (node: DocNode, keepEditing: boolean) => void
  cancel: () => void
}) {
  const [content, setContent] = useState(initial?.content ?? node.content)
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const toggleLabel = expanded ? 'Exit full screen' : 'Full screen'
  const [error, setError] = useState('')
  const pending = useRef(false)
  const saveButton = useRef<HTMLButtonElement>(null)
  const title = initial?.title ?? node.title
  const changed = !!initial || content !== node.content
  useEffect(() => onDirty(changed), [changed, onDirty])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && !e.repeat) {
        setExpanded(false)
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 's' && !e.isComposing) {
        e.preventDefault()
        if (!e.repeat) saveButton.current?.click()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  async function save() {
    if (!changed || pending.current) return
    pending.current = true
    setSaving(true)
    onBusy(true)
    setError('')
    let updated: DocNode
    try {
      updated = await api.updateNode({ ...node, title, content })
    } catch (e) {
      const advice =
        e instanceof APIError && e.status === 409
          ? 'Your draft is still here. Open this board in another tab to compare versions.'
          : 'Check the saved version before trying again.'
      setError(`${e instanceof Error ? e.message : 'Save could not be confirmed'}. ${advice}`)
      return
    } finally {
      pending.current = false
      setSaving(false)
      onBusy(false)
    }
    saved(updated, expanded)
  }

  return (
    <section className="board-editor" data-expanded={expanded} aria-label="Board editor">
      <div className="page-heading">
        <div hidden={expanded}>
          <div className="eyebrow">
            {initial
              ? `RESTORING VERSION ${initial.version}`
              : changed
                ? 'UNSAVED CHANGES'
                : `VERSION ${node.version}`}
          </div>
          <h1>{title}</h1>
        </div>
        <div className="heading-actions">
          <button
            className="button secondary expand-board"
            aria-label={toggleLabel}
            title={expanded ? 'Exit full screen (Esc)' : toggleLabel}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <Minimize size={16} /> : <Maximize size={16} />}
            <span>{toggleLabel}</span>
          </button>
          <button className="button secondary" onClick={cancel} disabled={saving}>
            Cancel
          </button>
          <button
            ref={saveButton}
            className="button primary"
            onClick={() => void save()}
            disabled={saving || !changed}
          >
            <Check size={15} />
            {saving ? 'Saving…' : expanded && !changed ? 'Saved' : 'Save board'}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="inline-error">
          {error}
        </p>
      )}
      <div className="editor-canvas" inert={saving || undefined}>
        <Canvas content={content} onChange={setContent} />
      </div>
    </section>
  )
}
