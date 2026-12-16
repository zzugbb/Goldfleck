import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium, webkit } from 'playwright-core'
import { preview } from 'vite'

const base = process.argv.slice(2).find(arg => !arg.startsWith('--')) || '/'
const server = await preview({ base, preview: { host: '127.0.0.1', port: 0 } })
const url = new URL(base, server.resolvedUrls.local[0]).href

const renderWorks = (process.env.RENDER_WORKS || 'tool-cabinet').split(',').slice(0, 3)
let screenshots = 0

async function captureFailure(page) {
  if (screenshots >= 5 || page.isClosed()) return
  try {
    const name = new URL(page.url()).pathname.split('/').filter(Boolean).at(-1) || 'home'
    const file = [++screenshots, page.context().browser().browserType().name(), page.viewportSize().width, name].join('-')
    const path = join(process.env.RUNNER_TEMP || '.cache', 'browser-failures', file + '.png')
    await page.screenshot({ path, timeout: 3000 })
    console.log('巡检失败截图 ' + path)
  } catch (error) {
    console.warn('截图失败', error.message)
  }
}

// Measure the existing cold navigation before any scrolling or filtering.
async function checkBudget(page) {
  await page.waitForLoadState('networkidle')
  const sizes = await page.evaluate(() => {
    const entries = performance.getEntriesByType('resource')
    const sum = items => items.reduce((n, item) => n + item.decodedBodySize, 0)
    return {
      js: sum(entries.filter(item => new URL(item.name).pathname.endsWith('.js'))),
      images: sum(entries.filter(item => item.initiatorType === 'img')),
      total: sum(entries) + sum(performance.getEntriesByType('navigation')),
    }
  })
  for (const [name, bytes, limit] of [
    ['脚本', sizes.js, 170_000], ['缩略图', sizes.images, 1_800_000], ['首屏总量', sizes.total, 2_000_000],
  ]) {
    console.log((bytes > limit ? '::warning::' : '') + '首页' + name + ' ' + Math.ceil(bytes / 1000) + ' / ' + limit / 1000 + ' kB（解压后）')
  }
}

// Only sampled pages retain their last WebGL frame for pixel inspection.
function keepFrame() {
  const original = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    if (type !== 'webgl2') return original.call(this, type, options)
    const gl = original.call(this, type, { ...options, preserveDrawingBuffer: true })
    if (gl) this.dataset.renderProbe = ''
    return gl
  }
}

function hasModel() {
  const canvas = [...document.querySelectorAll('canvas[data-render-probe]')]
    .filter(c => c.clientWidth > 100 && c.clientHeight > 100 && c.checkVisibility({ opacityProperty: true }))
    .sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]
  if (!canvas || canvas.getContext('webgl2').isContextLost()) return false
  const ctx = new OffscreenCanvas(48, 36).getContext('2d')
  ctx.drawImage(canvas, 0, 0, 48, 36)
  const pixels = ctx.getImageData(0, 0, 48, 36).data
  // Look for contrast in the central two thirds, ignoring empty margins and alpha.
  let edges = 0
  for (let y = 6; y < 30; y++) {
    for (let x = 8; x < 40; x++) {
      const i = (y * 48 + x) * 4
      if (pixels[i + 3] < 30) continue
      for (let c = i; c < i + 3; c++) {
        if (Math.abs(pixels[c] - pixels[c - 4]) > 18 || Math.abs(pixels[c] - pixels[c - 48 * 4]) > 18) {
          edges++
          break
        }
      }
    }
  }
  return edges >= 12
}

async function checkDirectory(browser, widths) {
  for (const width of widths) {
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
    console.log(browser.browserType().name(), width + 'px · 组合筛选、空结果恢复、下载定位、作品标签与返回通过')
    await page.close()
  }
}

async function checkRetry(browser) {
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
}

// Compare the actual gallery thumbnail with the detail page's share image.
// Sample at low resolution to tolerate WebP compression and different resamplers.
async function checkCover(thumbnail) {
  const original = new URL(document.querySelector('meta[property="og:image"]').content).pathname
  const canvas = document.createElement('canvas')
  canvas.width = 32
  canvas.height = 18
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  async function sample(src) {
    const img = new Image()
    img.src = src
    await img.decode()
    const bitmap = await createImageBitmap(img, { resizeWidth: 32, resizeHeight: 18, resizeQuality: 'high' })
    ctx.drawImage(bitmap, 0, 0)
    bitmap.close()
    return { width: img.naturalWidth, height: img.naturalHeight, pixels: ctx.getImageData(0, 0, 32, 18).data }
  }
  const [full, small] = await Promise.all([sample(original), sample(thumbnail)])
  const scale = Math.min(1, 864 / Math.max(full.width, full.height))
  if (Math.abs(full.width * scale - small.width) > 1 || Math.abs(full.height * scale - small.height) > 1)
    throw new Error('封面缩略图尺寸不符')
  const error = full.pixels.reduce((sum, value, i) => sum + Math.abs(value - small.pixels[i]), 0)
  return error / (32 * 18 * 3)
}

async function checkWorks(browser) {
  const home = await browser.newPage()
  await home.goto(url)
  await checkBudget(home)
  const cards = await home.locator('#works .work-card').evaluateAll(items => items.map(item => [
    item.querySelector('.work-link').href, item.querySelector('img.cover')?.src,
  ]))
  const works = readdirSync('dist/designs')
  assert.deepEqual(cards.map(([href]) => href).sort(), works.map(id => url + 'designs/' + id + '/').sort())
  for (const id of renderWorks) assert.ok(works.includes(id), '未找到抽查作品 ' + id)
  await home.close()
  const failures = []
  const covers = []
  for (const [href, thumbnail] of cards) {
    const page = await browser.newPage()
    const errors = new Set()
    page.setDefaultTimeout(15000)
    page.on('pageerror', error => errors.add(error.message))
    page.on('response', r => {
      if (r.status() >= 400) errors.add(r.status() + ' ' + r.url())
    })
    page.on('requestfailed', r => errors.add(r.failure().errorText + ' ' + r.url()))
    try {
      const id = href.split('/').at(-2)
      if (renderWorks.includes(id)) await page.addInitScript(keepFrame)
      await page.goto(href)
      await page.locator('#work-tags li a').first().waitFor()
      await page.locator('a.gallery-return').first().waitFor()
      assert.equal(await page.locator('a.gallery-return').first().evaluate(a => a.href), url)
      assert.match(thumbnail, /\.webp$/)
      const difference = await page.evaluate(checkCover, thumbnail)
      if (difference > 8) covers.push(href.slice(url.length))
      if (renderWorks.includes(id)) {
        await page.waitForFunction(hasModel, null, { timeout: 10000, polling: 250 })
          .catch(error => { throw new Error('模型画布中心未检测到有效画面，' + error.message) })
        console.log('WebGL 画面检查通过 ' + id)
      }
    } catch (error) {
      errors.add(error.message)
    }
    if (errors.size) {
      await captureFailure(page)
      failures.push(href + ' ' + [...errors].join(', '))
    }
    await page.close()
  }
  if (covers.length) console.log('::warning::请核对封面和缩略图 ' + covers.join('、'))
  assert.equal(failures.length, 0, failures.join('\n'))
  console.log(works.length + ' 件作品的页面加载、相关作品、返回目录和封面检查通过')
}

let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  await checkDirectory(browser, [1280, 390, 320])
  await checkRetry(browser)
  await checkWorks(browser)
  if (process.argv.includes('--webkit')) {
    await browser.close()
    browser = await webkit.launch()
    await checkDirectory(browser, [390])
  }
} catch (error) {
  for (const context of browser?.contexts() ?? []) {
    for (const page of context.pages()) await captureFailure(page)
  }
  throw error
} finally {
  await browser?.close()
  await server.close()
}
