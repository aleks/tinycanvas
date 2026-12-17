// Capture only an isolated fictional workspace; never attach to an existing app.
import { spawn } from 'node:child_process'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '../web/node_modules/playwright/index.mjs'

const directory = await mkdtemp(join(tmpdir(), 'tinycanvas-site-capture-'))
const images = fileURLToPath(new URL('./screenshots/', import.meta.url))
const server = spawn(
  fileURLToPath(new URL('../tinycanvas', import.meta.url)),
  ['-addr', '127.0.0.1:0', '-db', join(directory, 'capture.db')],
  { stdio: ['ignore', 'ignore', 'pipe'] },
)
let browser
async function stop() {
  if (!server.pid || server.exitCode !== null || server.signalCode !== null) return
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => server.kill('SIGKILL'), 3000),
      fail = setTimeout(() => {
        clean()
        reject(new Error('Capture server did not stop'))
      }, 6000)
    const clean = () => {
      clearTimeout(timeout)
      clearTimeout(fail)
    }
    server.once('exit', () => {
      clean()
      resolve()
    })
    server.kill('SIGTERM')
  })
}
try {
  const url = await new Promise((resolve, reject) => {
    let logs = ''
    const timer = setTimeout(() => {
      clean()
      reject(new Error('Capture startup timeout: ' + logs))
    }, 10000)
    const clean = () => {
      clearTimeout(timer)
      server.off('error', error)
      server.off('exit', exit)
      server.stderr.off('data', data)
    }
    const error = (e) => {
        clean()
        reject(e)
      },
      exit = (code) => error(new Error('Capture server exited ' + code)),
      data = (chunk) => {
        logs += chunk
        const match = logs.match(/http:\/\/[^\s]+/)
        if (match) {
          clean()
          resolve(match[0])
        }
      }
    server.once('error', error)
    server.once('exit', exit)
    server.stderr.on('data', data)
  })
  server.stderr.resume()
  const api = async (path, body, method = 'POST') => {
    const response = await fetch(url + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new Error(await response.text())
    return response.json()
  }
  const project = await api('/projects', { name: 'Release planning' })
  const items = [
    ['draft', 'Draft', 'rectangle', 'blue', 60, 130],
    ['review', 'Review', 'diamond', 'purple', 290, 130],
    ['publish', 'Publish', 'ellipse', 'green', 520, 130],
    ['note', 'Check links and screenshots', 'sticky', 'yellow', 290, 320],
  ].map(([id, text, kind, color, x, y]) => ({ id, text, kind, color, x, y, w: 160, h: 100 }))
  const arrows = [
    { id: 'submit', from: 'draft', to: 'review' },
    { id: 'approve', from: 'review', to: 'publish' },
    { id: 'check', from: 'note', to: 'review' },
  ]
  const board = await api('/nodes', {
    project_id: project.id,
    kind: 'board',
    title: 'Documentation review',
    content: JSON.stringify({ items, arrows }),
  })
  browser = await chromium.launch({ channel: 'chromium' })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: 'light',
  })
  const page = await context.newPage(),
    errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await mkdir(images, { recursive: true })
  const shots = []
  async function capture(file, alt, caption) {
    await page.screenshot({
      path: join(images, file),
      fullPage: true,
      animations: 'disabled',
    })
    shots.push({ file, alt, caption })
  }
  await page.goto(url + '/#/node/' + board.id)
  await page.locator('.tc-item').first().waitFor()
  await capture(
    '01-board.png',
    'Review diagram with three connected shapes and a checklist note.',
    'Follow the arrows from draft to publication.',
  )
  await page.getByRole('button', { name: 'Edit board' }).click()
  await page.getByRole('button', { name: 'Save board' }).waitFor()
  await capture(
    '02-editor.png',
    'Board editor with drawing tools and zoom controls.',
    'Add shapes and connect them in the editor.',
  )
  await page.getByRole('button', { name: 'Switch to dark mode' }).click()
  await page.getByRole('button', { name: 'Full screen', exact: true }).click()
  await capture(
    '03-full-screen.png',
    'Full-screen editor in dark mode.',
    'Use the entire window for a larger diagram.',
  )
  if (errors.length) throw new Error(errors.join('\n'))
  await writeFile(
    join(images, 'manifest.json'),
    JSON.stringify(
      {
        source: 'Isolated fictional workspace. No personal application data.',
        screenshots: shots,
      },
      null,
      2,
    ) + '\n',
  )
  console.log(`Captured ${shots.length} documentation screenshots`)
} finally {
  await browser?.close()
  await stop()
  await rm(directory, { recursive: true, force: true })
}
