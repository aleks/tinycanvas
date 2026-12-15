// Generate the public contract from a small, reviewable source. No network access.
import { readFile, writeFile } from 'node:fs/promises'

const ref = (name) => ({ $ref: `#/components/schemas/${name}` })
const id = { type: 'integer', format: 'int64', minimum: 1 }
const text = { type: 'string' }
const title = {
  type: 'string',
  minLength: 1,
  maxLength: 300,
  description: 'Nonblank, at most 300 UTF-8 bytes (not Unicode code points).',
}
const parent = { anyOf: [id, { type: 'null' }] }
const object = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const array = (name) => ({ type: 'array', items: ref(name) })
const elementId = { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,64}$' }
const coordinate = { type: 'number', minimum: -100000, maximum: 100000 }
const size = { type: 'number', minimum: 40, maximum: 2000 }
const nodeFields = {
  id,
  project_id: id,
  parent_id: parent,
  kind: { enum: ['board', 'folder'] },
  title,
  content: {
    type: 'string',
    description:
      'Empty string for folders or blank boards. Otherwise a JSON-encoded Board string, up to 1,000,000 UTF-8 bytes.',
    oneOf: [
      { const: '' },
      {
        type: 'string',
        minLength: 1,
        contentMediaType: 'application/json',
        contentSchema: ref('Board'),
      },
    ],
  },
  version: id,
  updated_at: { type: 'string', format: 'date-time' },
  position: {
    type: 'integer',
    minimum: 0,
    description:
      'Server-owned sibling rank; gaps are allowed. Sort by position then id within a parent. Ignored in ordinary node writes; use moveNode to reorder.',
  },
}
const schemas = {
  Board: {
    ...object({
      items: { ...array('Item'), maxItems: 1000 },
      arrows: { ...array('Arrow'), maxItems: 2000 },
    }),
    description:
      'IDs must be unique across both arrays. Each arrow connects two distinct existing items.',
  },
  Item: object({
    id: elementId,
    kind: { enum: ['rectangle', 'ellipse', 'diamond', 'text', 'sticky'] },
    x: coordinate,
    y: coordinate,
    w: size,
    h: size,
    text: {
      type: 'string',
      maxLength: 10000,
      description: 'Plain label, at most 10,000 UTF-8 bytes.',
    },
    color: { enum: ['blue', 'green', 'yellow', 'pink', 'purple'] },
  }),
  Arrow: object({ id: elementId, from: elementId, to: elementId }),
  Project: object({
    id,
    name: title,
    tree_version: {
      ...id,
      description:
        'Structural concurrency token. Changes on create/delete/reparent/reorder, not ordinary edits or project renames.',
    },
  }),
  Node: object(nodeFields),
  Revision: object({
    id,
    node_id: id,
    title,
    content: nodeFields.content,
    version: id,
    created_at: { type: 'string', format: 'date-time' },
  }),
  Workspace: object({ projects: array('Project'), nodes: array('Node') }),
  ProjectWorkspace: object({ project: ref('Project'), nodes: array('Node') }),
  SearchResult: object({
    nodes: array('Node'),
    total: { type: 'integer', minimum: 0 },
  }),
  Version: object({
    version: text,
    revision: text,
    modified: { type: 'boolean' },
  }),
  OK: object({ ok: { type: 'boolean', const: true } }),
  Error: object({ error: text }),
  ProjectInput: object({ name: title }),
  CreateNode: object(
    {
      project_id: id,
      parent_id: parent,
      kind: nodeFields.kind,
      title,
      content: nodeFields.content,
    },
    ['project_id', 'kind', 'title'],
  ),
  UpdateNode: object({ ...nodeFields }, ['version']),
  RestoreInput: object({ version: id, revision_version: id }),
  MoveNode: {
    ...object(
      {
        version: id,
        tree_version: id,
        placement: { enum: ['before', 'after', 'inside', 'root'] },
        target_id: id,
      },
      ['version', 'tree_version', 'placement'],
    ),
    oneOf: [
      {
        properties: { placement: { enum: ['before', 'after', 'inside'] } },
        required: ['target_id'],
      },
      { properties: { placement: { const: 'root' } }, not: { required: ['target_id'] } },
    ],
  },
}
const response = (schema) => ({
  description: 'Success',
  content: { 'application/json': { schema } },
})
const input = (schema) => ({
  required: true,
  content: { 'application/json': { schema } },
})
const idParam = { name: 'id', in: 'path', required: true, schema: id }
const query = (name, schema, required = false) => ({
  name,
  in: 'query',
  required,
  schema,
})
const operation = (operationId, summary, result, { body, params = [], errors = true } = {}) => ({
  operationId,
  summary,
  ...(params.length ? { parameters: params } : {}),
  ...(body ? { requestBody: input(body) } : {}),
  responses: {
    200: response(result),
    ...(errors
      ? Object.fromEntries(
          [400, 404, 409, 500, 503].map((code) => [
            code,
            {
              description: {
                400: 'Invalid input',
                404: 'Not found',
                409: 'Stale version or nonempty container',
                500: 'Internal error',
                503: 'Unavailable; reconcile before another write',
              }[code],
              content: { 'application/json': { schema: ref('Error') } },
            },
          ]),
        )
      : {}),
  },
})
const paths = {
  '/version': {
    get: operation('getVersion', 'Read build identity', ref('Version')),
  },
  '/openapi.json': {
    get: operation(
      'getOpenAPI',
      'Read this OpenAPI contract',
      { type: 'object', additionalProperties: true },
      { errors: false },
    ),
  },
  '/workspace': {
    get: operation('getWorkspace', 'Read the complete consistent workspace', ref('Workspace')),
  },
  '/projects': {
    post: operation('createProject', 'Create a project', ref('Project'), {
      body: ref('ProjectInput'),
    }),
  },
  '/projects/{id}': {
    get: operation('getProject', 'Read a project and all its nodes', ref('ProjectWorkspace'), {
      params: [idParam],
    }),
    patch: operation('renameProject', 'Rename a project (not version-guarded)', ref('OK'), {
      params: [idParam],
      body: ref('ProjectInput'),
    }),
    delete: operation(
      'deleteProject',
      'Permanently delete an empty project; no cascade',
      ref('OK'),
      { params: [idParam] },
    ),
  },
  '/nodes': {
    post: operation('createNode', 'Create a board or folder', ref('Node'), {
      body: ref('CreateNode'),
    }),
  },
  '/nodes/{id}': {
    get: operation('getNode', 'Read a board or folder', ref('Node'), {
      params: [idParam],
    }),
    patch: operation(
      'updateNode',
      'Versioned partial update; omitted fields preserved; parent_id:null moves to root',
      ref('Node'),
      { params: [idParam], body: ref('UpdateNode') },
    ),
    delete: operation(
      'deleteNode',
      'Delete an empty node, its history; no hierarchy cascade',
      ref('OK'),
      {
        params: [idParam, query('version', id, true)],
      },
    ),
  },
  '/nodes/{id}/revisions': {
    get: operation(
      'getNodeHistory',
      'Read board revisions newest first; empty for folders',
      array('Revision'),
      { params: [idParam] },
    ),
  },
  '/nodes/{id}/move': {
    post: {
      ...operation(
        'moveNode',
        'Atomically order or reparent a node in its current project',
        ref('ProjectWorkspace'),
        {
          params: [idParam],
          body: ref('MoveNode'),
        },
      ),
      description:
        'Supply current node version and project tree_version. before/after/inside requires target_id; root omits target_id. Rejects cycles, self and cross-project targets. Returns updated project snapshot. No-op preserves versions; changed moved nodes get a normal revision; neighbours only change position. Never blindly retry.',
    },
  },
  '/nodes/{id}/restore': {
    post: operation(
      'restoreNode',
      'Restore historical title/content as a new revision, preserving location',
      ref('Node'),
      { params: [idParam], body: ref('RestoreInput') },
    ),
  },
  '/search': {
    get: operation(
      'searchDocuments',
      'Search literal title and board labels',
      ref('SearchResult'),
      {
        params: [
          query('query', title, true),
          query('project_id', id),
          query('limit', {
            type: 'integer',
            minimum: 1,
            maximum: 100,
            default: 20,
          }),
        ],
      },
    ),
  },
}
const spec = {
  openapi: '3.1.0',
  info: {
    title: 'TinyCanvas API',
    version: '1.0.0',
    description:
      'Local single-user API. No authentication or project-level access control. Keep private. Never blindly retry writes; read to reconcile. Versioned node updates prevent stale overwrites. Security rejections and routing errors may return plain-text 403/404/405.',
  },
  servers: [{ url: 'http://127.0.0.1:8082/api' }],
  paths,
  components: { schemas },
}
const output = new URL('../docs/openapi.json', import.meta.url)
const contents = JSON.stringify(spec, null, 2) + '\n'
if (process.argv.includes('--check')) {
  if ((await readFile(output, 'utf8')) !== contents)
    throw new Error('docs/openapi.json is stale. Run node scripts/generate-openapi.mjs')
} else await writeFile(output, contents)
