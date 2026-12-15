import {
  Shapes,
  PanelsTopLeft,
  StickyNote,
  Folder,
  Plus,
  ArrowUpRight,
  Pencil,
  History as HistoryIcon,
  FolderInput,
  Trash2,
} from 'lucide-react'
import type { DocNode, Project, Workspace } from '../../shared/types'
import { Canvas } from '../canvas/Canvas'
import { plainText } from '../canvas/model'
import { siblingOrder } from './hierarchy'
import { NavLink } from '../../app/AppShell'
import type { View } from '../../app/routing'
import type { Dialog } from './Dialogs'

export function NodeList({
  nodes,
  navigate,
  data,
  showProject = false,
}: {
  nodes: DocNode[]
  navigate: (v: View) => void
  data: Workspace
  showProject?: boolean
}) {
  return (
    <div className="document-list">
      {nodes.map((n) => (
        <NavLink
          key={n.id}
          view={{ type: 'node', id: n.id }}
          navigate={navigate}
          className="document-row"
        >
          <span className={`document-icon ${n.kind}`}>
            {n.kind === 'folder' ? <Folder size={19} /> : <PanelsTopLeft size={19} />}
          </span>
          <span className="document-row-text">
            <strong>{n.title}</strong>
            <small>
              {showProject
                ? data.projects.find((p) => p.id === n.project_id)?.name
                : n.kind === 'folder'
                  ? `${data.nodes.filter((c) => c.parent_id === n.id).length} child items`
                  : plainText(n.content).slice(0, 110) || (n.content ? 'Board' : 'Empty board')}
            </small>
          </span>
          <span className="row-date">
            {new Date(n.updated_at).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
            })}
          </span>
          <ArrowUpRight size={15} className="row-arrow" />
        </NavLink>
      ))}
    </div>
  )
}

export function Overview({
  data,
  navigate,
  setDialog,
}: {
  data: Workspace
  navigate: (v: View) => void
  setDialog: (d: Dialog) => void
}) {
  const boards = data.nodes.filter((n) => n.kind === 'board')
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">TINYCANVAS</div>
          <h1>Workspace</h1>
          <p className="page-subtitle">Your projects and recent boards.</p>
        </div>
        <button className="button primary" onClick={() => setDialog({ type: 'project' })}>
          <Plus size={15} />
          New project
        </button>
      </div>
      {!data.projects.length ? (
        <div className="welcome">
          <span className="welcome-icon">
            <Shapes size={34} strokeWidth={1.4} />
          </span>
          <h2>Start with a blank board.</h2>
          <p>
            Map a process, sketch an idea or gather sticky notes.
            <br />
            Create a project to keep your boards together.
          </p>
          <button className="button primary" onClick={() => setDialog({ type: 'project' })}>
            <Plus size={15} />
            Create your first project
          </button>
          <div className="welcome-features">
            <span>
              <Folder size={17} />
              Projects & folders
            </span>
            <span>
              <PanelsTopLeft size={17} />
              Boards within boards
            </span>
            <span>
              <StickyNote size={17} />
              Shapes & sticky notes
            </span>
          </div>
        </div>
      ) : (
        <>
          <div className="section-heading">
            <h2>
              <Folder size={16} />
              Projects <span className="count">{data.projects.length}</span>
            </h2>
          </div>
          <div className="project-grid">
            {data.projects.map((p, i) => (
              <NavLink
                key={p.id}
                view={{ type: 'project', id: p.id }}
                navigate={navigate}
                className="project-card"
              >
                <span className={`project-card-icon color-${i % 5}`}>
                  <Folder size={22} strokeWidth={1.6} />
                </span>
                <h2>{p.name}</h2>
                <p>
                  {boards.filter((n) => n.project_id === p.id).length} boards <span>·</span>{' '}
                  {data.nodes.filter((n) => n.project_id === p.id && n.kind === 'folder').length}{' '}
                  folders
                </p>
                <ArrowUpRight size={16} className="project-arrow" />
              </NavLink>
            ))}
          </div>
          <div className="section-heading recent-heading">
            <h2>
              <HistoryIcon size={16} />
              Recently updated
            </h2>
            <span className="muted">{boards.length} boards in your workspace</span>
          </div>
          {boards.length ? (
            <NodeList
              nodes={[...boards]
                .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
                .slice(0, 8)}
              navigate={navigate}
              data={data}
              showProject
            />
          ) : (
            <div className="empty-inline">Open a project to create your first board.</div>
          )}
        </>
      )}
    </>
  )
}

export function ContainerView({
  project,
  node,
  data,
  navigate,
  setDialog,
  edit,
  history,
}: {
  project: Project
  node?: DocNode
  data: Workspace
  navigate: (v: View) => void
  setDialog: (d: Dialog) => void
  edit: () => void
  history: () => void
}) {
  const children = data.nodes
    .filter((n) => n.project_id === project.id && n.parent_id === (node?.id || null))
    .sort(siblingOrder)
  const board = node?.kind === 'board'
  function create(kind: 'folder' | 'board') {
    setDialog({ type: 'create', projectId: project.id, parentId: node?.id || null, kind })
  }
  function documentActions() {
    return (
      <div className="document-actions">
        {node ? (
          <button className="text-button" onClick={() => setDialog({ type: 'organize', node })}>
            <FolderInput size={14} /> Rename or move
          </button>
        ) : (
          <button className="text-button" onClick={() => setDialog({ type: 'project', project })}>
            <Pencil size={13} /> Rename project
          </button>
        )}
        <button
          className="text-button danger-text"
          onClick={() => setDialog({ type: 'delete', node, project: node ? undefined : project })}
        >
          <Trash2 size={13} /> Delete
        </button>
      </div>
    )
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{node ? node.kind.toUpperCase() : 'PROJECT'}</div>
          <h1>
            {node?.kind === 'folder' ? (
              <Folder size={25} className="heading-icon" />
            ) : !node ? (
              <Shapes size={25} className="heading-icon" />
            ) : null}
            {node?.title || project.name}
          </h1>
          <p className="page-subtitle">
            {board
              ? `Updated ${new Date(node.updated_at).toLocaleString()} · Version ${node.version}`
              : `${children.length} items`}
          </p>
        </div>
        <div className="heading-actions">
          {board ? (
            <>
              <button className="button secondary" onClick={history}>
                <HistoryIcon size={14} />
                <span className="action-label">History</span>
              </button>
              <button className="button primary" onClick={edit}>
                <Pencil size={14} />
                Edit board
              </button>
            </>
          ) : (
            <>
              <button className="button secondary" onClick={() => create('folder')}>
                <Folder size={14} />
                New folder
              </button>
              <button className="button primary" onClick={() => create('board')}>
                <Plus size={14} />
                New board
              </button>
            </>
          )}
        </div>
      </div>
      {documentActions()}
      {board && <Canvas key={`${node.id}:${node.version}`} content={node.content} />}
      <div className="section-heading children-heading">
        <h2>
          {board ? 'Child boards & folders' : 'Boards & folders'}
          <span className="count">{children.length}</span>
        </h2>
        {board && (
          <div className="heading-actions">
            <button className="text-button" onClick={() => create('folder')}>
              <Folder size={13} />
              New folder
            </button>
            <button className="text-button" onClick={() => create('board')}>
              <Plus size={14} />
              New child board
            </button>
          </div>
        )}
      </div>
      {children.length ? (
        <NodeList nodes={children} navigate={navigate} data={data} />
      ) : (
        <div className="empty-inline">
          <span>
            {board
              ? 'Add a child board to explore part of this diagram in more detail.'
              : 'Nothing here yet. Add a board or a folder to get started.'}
          </span>
          {!board && (
            <button className="text-button" onClick={() => create('board')}>
              Create a board <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      )}
    </>
  )
}
