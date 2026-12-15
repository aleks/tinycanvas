import type { Page } from 'playwright/test'
import { expect, test } from './fixtures'
import type { DocNode } from '../../src/shared/types'

function controls(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const surface = page.getByTestId('canvas-surface')
  const item = (label: string) => page.getByTestId('canvas-item').filter({ hasText: label })
  async function create(action: string, title: string) {
    await button(action).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('textbox').fill(title)
    await dialog.getByRole('button', { name: 'Create', exact: true }).click()
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  }
  async function add(tool: string, label: string, x: number, y: number) {
    await button(tool).click()
    await surface.click({ position: { x, y } })
    const input = page.getByRole('textbox', { name: 'Item text' })
    await input.fill(label)
    await input.press('Escape')
    await expect(item(label)).toBeVisible()
  }
  return { button, surface, item, create, add }
}

test('create a nested flow, edit and move connected shapes, save, search and restore', async ({
  page,
  request,
}) => {
  const { button, create, add, item } = controls(page)
  await page.goto('/')
  await create('Create your first project', 'Design')
  await create('New folder', 'Flows')
  await create('New board', 'Release')
  await button('Edit board').click()
  await add('Rectangle', 'Draft', 130, 90)
  await add('Diamond', 'Approved?', 410, 100)
  await add('Ellipse', 'Ship', 700, 100)
  await add('Sticky note', 'Check notes', 160, 300)
  await add('Text', '<b>Review</b>', 470, 300)
  await button('Arrow').click()
  await item('Draft').click()
  await item('Approved?').click()
  await expect(page.getByTestId('canvas-arrow')).toHaveCount(1)
  const start = await item('Draft').boundingBox()
  await page.mouse.move(start!.x + 40, start!.y + 30)
  await page.mouse.down()
  await page.mouse.move(start!.x + 90, start!.y + 40, { steps: 6 })
  await page.mouse.up()
  await expect
    .poll(async () => (await item('Draft').boundingBox())!.x)
    .toBeGreaterThan(start!.x + 35)
  await button('Save board').click()
  await expect(button('Edit board')).toBeVisible()
  await page.reload()
  await expect(item('<b>Review</b>')).toBeVisible()
  await expect(item('Draft')).toHaveCSS('opacity', '1')
  await expect(page.getByTestId('canvas-arrow')).toHaveCount(1)
  const read = async (): Promise<DocNode> =>
    (await request.get(`/api/nodes/${page.url().split('/').pop()}`)).json()
  const saved = await read()
  expect(saved.parent_id).not.toBeNull()
  const { items, arrows } = JSON.parse(saved.content)
  expect(items).toHaveLength(5)
  expect(arrows[0]).toMatchObject({ from: items[0].id, to: items[1].id })
  await button('Edit board').click()
  await item('Draft').click()
  await button('Delete selection').click()
  await expect(page.getByTestId('canvas-arrow')).toHaveCount(0)
  await button('Save board').click()
  await button('History').click()
  await page.getByRole('button', { name: /Version 2/ }).click()
  await expect(page.getByRole('dialog').getByTestId('canvas-arrow')).toHaveCount(1)
  await button('Restore to editor').click()
  await button('Save board').click()
  await expect(button('Edit board')).toBeVisible()
  expect(await read()).toMatchObject({
    content: saved.content,
    version: 4,
    parent_id: saved.parent_id,
  })
  await page.getByRole('textbox', { name: 'Search boards and folders' }).fill('check NOTES')
  await expect(page.getByRole('main').getByRole('link', { name: /Release/ })).toBeVisible()
})

test('full screen uses the window and retains the draft, camera and undo history', async ({
  page,
}) => {
  const { button, create, add, item, surface } = controls(page)
  await page.goto('/')
  await create('Create your first project', 'Engineering')
  await create('New board', 'Architecture')
  await button('Edit board').click()
  await add('Rectangle', 'Service', 450, 240)
  await button('Zoom in').click()
  const offset = () =>
    item('Service').evaluate((el) => {
      const area = el.closest('[role="region"]')!.getBoundingClientRect()
      const rect = el.getBoundingClientRect()
      return [rect.x - area.x - area.width / 2, rect.y - area.y - area.height / 2, rect.width]
    })
  const before = await offset()
  await button('Full screen').click()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(page.getByRole('heading')).toHaveCount(0)
  const area = await surface.boundingBox()
  expect(area!.width).toBe(page.viewportSize()!.width)
  expect(area!.height).toBeGreaterThan(page.viewportSize()!.height - 110)
  await expect.poll(offset).toEqual(before)
  await add('Sticky note', 'Review', 850, 310)
  await button('Exit full screen').click()
  await expect(page.getByRole('heading', { name: 'Architecture' })).toBeVisible()
  await expect.poll(offset).toEqual(before)
  await button('Undo').click()
  await expect(item('Review')).toHaveCount(0)
  await button('Redo').click()
  await button('Full screen').click()
  await button('Save board').click()
  await expect(button('Saved')).toBeDisabled()
  await expect(button('Exit full screen')).toBeVisible()
  await expect.poll(offset).toEqual(before)
  await button('Undo').click()
  await expect(button('Save board')).toBeEnabled()
  await button('Redo').click()
  await expect(button('Saved')).toBeDisabled()
  await add('Text', 'API', 640, 450)
  await page.keyboard.press('Control+s')
  await expect(button('Saved')).toBeDisabled()
  await expect(button('Exit full screen')).toBeVisible()
  await button('Cancel').click()
  await expect(button('Edit board')).toBeVisible()
  await page.reload()
  await expect(item('API')).toBeVisible()
  await expect(item('Review')).toBeVisible()
  await expect(page.getByText(/Updated .*Version 3/)).toBeVisible()
})

test('mobile full screen keeps controls reachable and guards cancellation', async ({ page }) => {
  const { button, create, add, item } = controls(page)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/')
  await create('Create your first project', 'Studio')
  await create('New board', 'Ideas')
  await button('Edit board').click()
  await button('Full screen').click()
  await add('Text', 'Keep draft', 155, 170)
  for (const name of ['Exit full screen', 'Save board', 'Cancel', 'Fit to view']) {
    await expect(button(name)).toBeInViewport({ ratio: 1 })
  }
  page.once('dialog', (d) => void d.dismiss())
  await button('Cancel').click()
  await expect(item('Keep draft')).toBeVisible()
  page.once('dialog', (d) => void d.accept())
  await button('Cancel').click()
  await expect(button('Edit board')).toBeVisible()
  await expect(item('Keep draft')).toHaveCount(0)
})

test('narrow dark workspace preserves a dirty board on navigation and concurrent update', async ({
  page,
  request,
}) => {
  const { button, create, add, item } = controls(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'))
  await page.goto('/')
  await create('Create your first project', 'Product')
  await create('New board', 'Plan')
  await button('Edit board').click()
  await add('Sticky note', 'Pending', 150, 150)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  page.once('dialog', (d) => void d.dismiss())
  await page.getByRole('link', { name: 'Workspace', exact: true }).click()
  await expect(item('Pending')).toBeVisible()
  const url = `/api/nodes/${page.url().split('/').pop()}`
  const external = await request.patch(url, { data: { version: 1, title: 'New plan' } })
  expect(external.ok()).toBeTruthy()
  await button('Save board').click()
  await expect(page.getByRole('alert')).toContainText('Your draft is still here')
  await expect(item('Pending')).toBeVisible()
  expect(await (await request.get(url)).json()).toMatchObject({
    version: 2,
    content: '',
    title: 'New plan',
  })
})
