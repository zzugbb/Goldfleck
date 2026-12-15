import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const base = process.argv[2] || '/'
const server = await preview({ base, preview: { host: '127.0.0.1', port: 0 } })
const url = new URL(base, server.resolvedUrls.local[0]).href
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  for (const width of [1280, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 830 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(10000)
    const button = name => page.getByRole('button', { name, exact: true })
    const query = page.getByRole('searchbox')
    const heading = page.locator('#works h3')
    const layout = async () => assert.ok(await page.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth), page.url())
    await page.goto(url)
    await heading.first().waitFor()
    await layout()
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
      .filter(entry => entry.name.endsWith('.glb')).length), 0)
    await page.getByLabel('可下载 GLB', { exact: true }).check()
    await button('模型筛选').click()
    await page.getByText('零部件', { exact: true }).click()
    await page.getByText('含动画', { exact: true }).click()
    await button('完成').click()
    await query.fill('盘管')
    await button('清除动画条件').waitFor()
    assert.equal(await heading.count(), 0)
    await button('清除动画条件').click()
    await page.locator('.card-download', { hasText: '冷冻水盘管' }).click()
    await page.locator('a[download="coil.glb"]:target').waitFor()
    const info = page.locator('#work-tags')
    assert.equal(await info.locator('details').count(), 0)
    assert.ok(await info.getByText('可下载 GLB', { exact: true }).isVisible())
    assert.match(await info.getByText('复用说明').getAttribute('href'), /precision-ac\/README.md$/)
    await layout()
    await info.getByRole('link', { name: '水封' }).click()
    await page.waitForURL('**/water-seal/**')
    await page.getByRole('link', { name: '返回目录' }).click()
    await page.locator('#work-precision-ac:focus').waitFor()
    assert.equal(await query.inputValue(), '盘管')
    assert.equal(new URL(page.url()).searchParams.get('form'), 'part')
    assert.deepEqual(errors, [])
    console.log(width + 'px · 组合筛选、空结果恢复、下载定位、作品标签与返回通过')
    await page.close()
  }

  // Simulate a failed large download without transferring the rack on every CI run.
  const rack = await browser.newPage()
  rack.setDefaultTimeout(10000)
  let requests = 0
  await rack.route('**/*.glb', route => {
    requests++
    return route.abort()
  })
  await rack.goto(url + 'designs/liquid-rack/')
  const retry = rack.getByRole('button', { name: '重新加载' })
  await retry.click()
  await retry.waitFor()
  assert.equal(requests, 2)
  assert.ok(await rack.locator('#model-download').isVisible())
  await rack.close()
  console.log('大型模型失败重试与备用下载入口通过')
} finally {
  await browser?.close()
  await server.close()
}
