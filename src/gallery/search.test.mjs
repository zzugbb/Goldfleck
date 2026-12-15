import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { modelFiles } from '../../scripts/model-index.mjs'
import { defaultModels, matchingFiles, modelFilters, modelOptions, modelScale, totalBytes } from './models.ts'
import { directoryUrl } from './directory-params.ts'
import { directoryView, orderWorks } from './directory-view.ts'
import { buildSearch } from './search.ts'
import { topologyScenes } from '../../designs/types.ts'

const root = new URL('../../designs/', import.meta.url)
const works = (await Promise.all((await readdir(root, { withFileTypes: true }))
  .filter(entry => entry.isDirectory())
  .map(async ({ name: id }) => {
    const path = new URL(id + '/design.ts', root)
    try {
      return { id, ...(await import(path)).default, files: modelFiles(fileURLToPath(new URL('.', path))) }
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

test('完整中英文名和目录名置顶，详情页的使用场景与风格细节能搜回原作', () => {
  for (const work of works) {
    for (const name of [work.title, work.englishTitle, work.id].filter(Boolean)) {
      assert.equal(ids(name)[0], work.id, name)
    }
    for (const label of [work.scene, ...work.styles ?? []]) {
      assert.ok(ids(label).includes(work.id), work.id + ' · ' + label)
    }
  }
})

test('缩写不误中英文单词内部，型号兼容空格、连字符、全角及连写', () => {
  assert.ok(!ids('UPS').includes('shared-source'))
  assert.ok(!ids('AC').includes('liquid-rack'))
  assert.equal(ids('LV')[0], 'lv-switchgear')
  assert.equal(ids('模块化UPS主机柜')[0], 'modular-ups')
  assert.equal(ids('C2500D5A-PB')[0], 'standby-power')
  assert.equal(ids('RTAF245')[0], 'air-cooled-chiller')
  assert.deepEqual(ids('GB300NVL72'), ids('GB 300 NVL 72'))
  for (const term of ['QF25', 'ＱＦ－２５', 'qf 25']) {
    assert.deepEqual(new Set(ids(term)), new Set(['lv-switchgear', 'precision-ac']))
  }
})

test('模型同义词、下载部件、场景与交互可组合搜索', () => {
  const downloadable = new Set(works.filter(work => work.modelAsset).map(work => work.id))
  for (const term of ['GLB', 'GLB模型', '模型下载', '可下载模型', '3D 模型', '三维模型']) {
    assert.deepEqual(new Set(ids(term)), downloadable, term)
  }
  assert.deepEqual(ids('UPS三维模型'), ids('UPS GLB'))
  assert.deepEqual(ids('数字孪生风机'), ids('digital twin 风机'))
  assert.deepEqual(ids('UPS 控制单元'), ['modular-ups'])
  assert.deepEqual(ids('检修与周转 零件盒'), ['tool-cabinet'])
  assert.deepEqual(ids('机房 空调 送风软接'), ['precision-ac'])
  assert.deepEqual(new Set(ids('暖通 通风')), new Set(['wall-vent', 'inline-fan']))
  assert.deepEqual(new Set(ids('供配电 UPS 剖面查看')), new Set(['modular-ups', 'ups-battery']))
})

test('可下载标记、下载内容检索及动画与详情页实际提供的 GLB 一致', async () => {
  const animated = new Set()
  for (const work of works) {
    const folder = new URL(work.id + '/', root)
    assert.ok((await readFile(new URL('README.md', folder), 'utf8')).trim(), work.id)
    const html = await readFile(new URL('index.html', folder), 'utf8')
    const fileLinks = (html.match(/<a\b[^>]*>/g) ?? []).filter(link => /\bdownload(?=[\s=>])/.test(link))
      .map(link => link.match(/\bhref="(\.\/[^"]+\.glb)"/)?.[1]).filter(Boolean)
    assert.equal(Boolean(work.modelAsset), fileLinks.length > 0, work.id)
    if (work.modelAsset) {
      assert.ok(html.includes('id="' + work.modelAsset.anchor.slice(1) + '"'), work.id)
      assert.ok(work.modelAsset.contents.trim(), work.id)
      assert.ok(ids(work.modelAsset.contents).includes(work.id), work.id)
      const { form } = work.modelAsset
      const sources = work.files.map(file => file.source)
      assert.deepEqual(sources, fileLinks.map(link => link.slice(2)), work.id)
      if (typeof form === 'object') assert.deepEqual(Object.keys(form).sort(), sources.sort(), work.id)
      for (const file of work.files) {
        const key = typeof form === 'string' ? form : form[file.source]
        assert.ok(Object.hasOwn(modelOptions.form, key), work.id)
        assert.ok(file.bytes > 0 && file.triangles > 0, file.name)
        if (file.animated) animated.add(work.id)
      }
    }
  }
  assert.deepEqual(new Set(ids('GLB 动画')), animated)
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

test('按原文件名和保存名检索，重名保留所有来源，其他关键词继续缩小范围', () => {
  for (const work of works) {
    for (const { name, source } of work.files) {
      for (const term of [name, source, source.toUpperCase(), name.slice(0, -4)]) {
        assert.ok(ids(term).includes(work.id), work.id + ' · ' + term)
      }
    }
  }
  assert.deepEqual(new Set(ids('bin.glb')), new Set(['tool-cabinet', 'workbench']))
  assert.deepEqual(ids('bin.glb 工具柜'), ['tool-cabinet'])
  assert.deepEqual(ids('ec-fan.glb 机房'), ['precision-ac'])
  assert.deepEqual(ids('ups-cabinet.glb'), ['modular-ups'])
  assert.deepEqual(ids('3D 风机'), ids('GLB 风机'))
  assert.deepEqual(ids('风机 三维'), ids('风机 GLB'))
  assert.equal(ids('配电盘')[0], 'lv-switchgear')
})

test('形态、动画、网格规模、文件名必须同时命中同一份 GLB', () => {
  const work = id => works.find(w => w.id === id)
  const filters = { ...defaultModels, form: 'part', motion: 'animated', scale: 'light' }
  assert.deepEqual(matchingFiles(work('precision-ac'), filters).map(f => f.source), ['ec-fan.glb'])
  assert.deepEqual(matchingFiles(work('precision-ac'), filters, 'coil.glb'), [])
  assert.deepEqual(matchingFiles(work('precision-ac'), { ...defaultModels, motion: 'static' }, 'coil.glb')
    .map(f => f.source), ['coil.glb'])
  assert.deepEqual(matchingFiles(work('modular-ups'), filters), [])
  const { files } = work('greenbelt')
  assert.deepEqual(files.slice(0, 2).map(file => modelScale(file, files)), ['detailed', 'light'])
  assert.equal(files[0].triangles, 1065010)
})

test('普通模型按三角面数区分网格规模，显式配对版本优先', () => {
  const files = [50000, 50001, 250000, 250001].map(triangles => ({ source: triangles + '.glb', triangles }))
  assert.deepEqual(files.map(file => modelScale(file, files)), ['light', 'standard', 'standard', 'detailed'])
  const pair = ['tree.glb', 'tree-lite.glb'].map(source => ({ source, triangles: 100000 }))
  assert.deepEqual(pair.map(file => modelScale(file, pair)), ['detailed', 'light'])
})

test('总大小按整件作品计算，默认顺序保持检索相关性', () => {
  const list = works.filter(work => work.files.length)
  const original = [...list]
  orderWorks(list, '')
  assert.deepEqual(list, original)
  for (const sort of ['small', 'large']) {
    orderWorks(list, sort)
    const values = list.map(w => totalBytes(w))
    assert.deepEqual(values, [...values].sort((a, b) => sort === 'small' ? a - b : b - a))
  }
})

test('模型条件与场景、关键词一起往返网址，关闭下载或非法值不会留下隐藏条件', () => {
  const model = { form: 'part', motion: 'animated', scale: 'light' }
  const filters = { ...model, asset: 'glb', scene: 'campus', sort: 'small', q: 'bin.glb' }
  const url = directoryUrl('https://example.com/Goldfleck/', filters)
  assert.deepEqual(modelFilters(url.searchParams), model)
  assert.deepEqual(url.searchParams.getAll('scene'), [filters.scene])
  assert.equal(url.searchParams.get('scenes'), '2')
  assert.equal(url.searchParams.get('q'), 'bin.glb')
  assert.equal(url.searchParams.get('sort'), 'small')
  assert.equal(directoryView(filters).modelCount, 3)
  assert.deepEqual(modelFilters(new URLSearchParams('asset=glb&scale=bad&motion=constructor')), defaultModels)
  url.searchParams.delete('asset')
  assert.deepEqual(modelFilters(url.searchParams), defaultModels)
})

test('部件别名、下载文件和动画必须命中同一件模型', () => {
  const work = works.find(w => w.id === 'precision-ac')
  const animated = { ...defaultModels, form: 'part', motion: 'animated' }
  const fixed = { ...animated, motion: 'static' }
  for (const term of ['盘管', '冷冻水盘管', '机房 盘管', '冷却盘管', 'coil.glb', 'coil']) {
    assert.ok(ids(term).includes(work.id), term)
    assert.deepEqual(matchingFiles(work, animated, term), [], term)
    assert.deepEqual(matchingFiles(work, fixed, term).map(f => f.source), ['coil.glb'], term)
  }
  for (const term of ['风机', '离心风机', 'EC 风机', 'ec-fan.glb']) {
    assert.deepEqual(matchingFiles(work, fixed, term), [], term)
    assert.deepEqual(matchingFiles(work, animated, term).map(f => f.source), ['ec-fan.glb'], term)
  }
  assert.deepEqual(matchingFiles(work, defaultModels, '盘管 ec-fan.glb'), [])
  assert.deepEqual(matchingFiles(work, defaultModels, '盘管 动画'), [])
  assert.deepEqual(matchingFiles(work, defaultModels, '离心风机 静态'), [])
  assert.deepEqual(matchingFiles(work, defaultModels, '静态 盘管').map(f => f.source), ['coil.glb'])
  assert.equal(matchingFiles(work, defaultModels, '机房').length, 7)
})

test('每份说明能打开对应作品，每个多文件下载名称都能搜回对应文件', async () => {
  for (const work of works) {
    const doc = await readFile(new URL(work.id + '/README.md', root), 'utf8')
    assert.ok(doc.includes('](https://zzugbb.github.io/Goldfleck/designs/' + work.id + '/)'), work.id)
    assert.equal(new Set(work.files.map(f => f.anchor)).size, work.files.length)
    if (work.files.length < 2) continue
    for (const file of work.files) {
      assert.ok(file.label, work.id + '/' + file.name)
      assert.ok(ids(file.label).includes(work.id), file.label)
      assert.ok(matchingFiles(work, defaultModels, file.label).includes(file), file.label)
    }
  }
})
