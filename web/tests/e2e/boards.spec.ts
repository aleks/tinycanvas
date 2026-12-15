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
