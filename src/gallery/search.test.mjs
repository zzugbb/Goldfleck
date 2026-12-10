import assert from 'node:assert/strict'
import { access, readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { buildSearch } from './search.ts'
import { topologyScenes } from '../../designs/types.ts'

const root = new URL('../../designs/', import.meta.url)
const works = (await Promise.all((await readdir(root, { withFileTypes: true }))
  .filter(entry => entry.isDirectory())
  .map(async ({ name: id }) => {
    const path = new URL(id + '/design.ts', root)
    try {
      return { id, ...(await import(path)).default }
    } catch (error) {
      if (error.code !== 'ERR_MODULE_NOT_FOUND' || error.url !== path.href) throw error
      return undefined
    }
  }))).filter(Boolean)
const search = buildSearch(works)
const ids = term => search(term).map(work => work.id)

test('具体设备词只命中相关作品，整组名称仍可检索', () => {
  for (const term of ['机柜', '机柜拓扑', '三维机房']) {
    assert.ok(ids(term).length > 0)
    assert.ok(!ids(term).includes('standby-power'))
    assert.ok(!ids(term).includes('trench-drain'))
  }
  assert.ok(ids('机柜拓扑').includes('rack-gauge'))
  assert.deepEqual(ids('数字孪生').filter(id => !works.some(work => work.id === id && work.category === 'topology-digital-twins')), [])
  assert.ok(works.filter(work => work.category === 'topology-digital-twins').every(work => ids('拓扑与数字孪生').includes(work.id)))
})

test('连续中文和混合型号可检索，完整作品名排在首位', () => {
  assert.equal(ids('园区排水')[0], 'trench-drain')
  assert.equal(ids('机房冷通道')[0], 'cold-aisle')
  assert.deepEqual(new Set(ids('ＧＢ３００　ＮＶＬ７２')), new Set(['liquid-rack', 'rack-wiring']))
  assert.deepEqual(ids('液冷CDU'), ids('液冷 CDU'))
  assert.equal(ids('截水')[0], 'trench-drain')
  assert.equal(ids('Cable Register')[0], 'rack-wiring')
  assert.equal(ids('Liquid Rack')[0], 'liquid-rack')
  assert.equal(ids('Van Lift')[0], 'tail-lift')
  assert.equal(ids('Trench Drain')[0], 'trench-drain')
  assert.deepEqual(new Set(ids('来源定位')), new Set(['margin-notes', 'frame-ledger', 'regex-loupe']))
})

test('可下载模型的标记与各详情页实际提供的 GLB 一致', async () => {
  for (const work of works) {
    const folder = new URL(work.id + '/', root)
    const html = await readFile(new URL('index.html', folder), 'utf8')
    const fileLinks = (html.match(/<a\b[^>]*>/g) ?? []).filter(link => /\bdownload(?=[\s=>])/.test(link))
      .map(link => link.match(/\bhref="(\.\/[^"]+\.glb)"/)?.[1]).filter(Boolean)
    assert.equal(Boolean(work.modelAsset), fileLinks.length > 0, work.id)
    if (work.modelAsset) {
      assert.ok(html.includes('id="' + work.modelAsset.anchor.slice(1) + '"'), work.id)
      assert.ok(work.modelAsset.contents.trim(), work.id)
      await Promise.all(fileLinks.map(link => access(new URL(link, folder))))
    }
  }
})

test('细分场景与相关作品对应有效收录资料', () => {
  const known = new Set(works.map(work => work.id))
  for (const work of works) {
    if (work.category === 'topology-digital-twins') assert.ok(Object.hasOwn(topologyScenes, work.topologyScene), work.id)
    const seen = new Set()
    for (const { id, reason } of work.related ?? []) {
      assert.ok(known.has(id) && work.id !== id && !seen.has(id) && reason.trim(), work.id + ' → ' + id)
      seen.add(id)
    }
  }
})
