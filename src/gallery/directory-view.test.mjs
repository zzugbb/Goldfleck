import assert from 'node:assert/strict'
import test from 'node:test'
import { categories, interactionPatterns, kindLabels, styleFamilies, topologyScenes } from '../../designs/types.ts'
import { datesFromLog } from '../../scripts/work-dates.mjs'
import { availableSorts, directoryUrl, legacyScene } from './directory-params.ts'
import { directoryView, orderWorks } from './directory-view.ts'
import { defaultModels } from './models.ts'

const base = { ...defaultModels, q: '', category: '', scene: '', asset: '', kind: '', method: '', style: '', sort: '' }

test('场景单选，筛选状态可读，单个开关不重复显示重置入口', () => {
  const category = 'topology-digital-twins'
  assert.equal(directoryView({ ...base, asset: 'glb' }).canReset, false)
  assert.equal(directoryView({ ...base, kind: 'page' }).title, '页面作品')
  assert.equal(directoryView({ ...base, q: ' UPS ' }).title, '“UPS”的搜索结果')
  for (const scene of Object.keys(topologyScenes)) {
    const filters = { ...base, category, scene }
    assert.equal(directoryView(filters).canReset, false)
    for (const style of Object.keys(styleFamilies)) {
      for (const method of Object.keys(interactionPatterns)) {
        const view = directoryView({ ...filters, q: 'UPS', style, method, kind: 'component', asset: 'glb', motion: 'animated' })
        assert.equal(view.title, categories[category].label)
        assert.equal(view.sort, '相关性优先')
        assert.equal(view.canReset, true)
        assert.equal(view.modelCount, 1)
        for (const label of ['UPS', topologyScenes[scene], styleFamilies[style].label, interactionPatterns[method],
          kindLabels.component, '可下载 GLB', '含动画']) assert.ok(view.status.includes(label))
      }
    }
  }
})

test('旧多选链接优先还原目标卡片，其次选择有结果的首个场景，更新地址时只保留一个场景', () => {
  const matches = [{ id: 'fan', topologyScene: 'hvac' }, { id: 'bench', topologyScene: 'maintenance' }]
  const url = new URL('https://example.org/?scene=maintenance&scene=hvac&sort=updated#work-fan')
  assert.equal(legacyScene(url, 'maintenance', matches), 'hvac')
  url.hash = ''
  assert.equal(legacyScene(url, 'maintenance', matches), 'maintenance')
  assert.equal(legacyScene(url, 'maintenance', matches.slice(0, 1)), 'hvac')
  const single = directoryUrl(url, { scene: 'hvac', sort: 'updated' })
  assert.deepEqual(single.searchParams.getAll('scene'), ['hvac'])
  assert.equal(single.searchParams.get('sort'), 'updated')
  url.searchParams.set('scene', 'campus')
  assert.equal(legacyScene(url, 'campus', matches), 'hvac')
  const campus = directoryUrl(url, { scene: 'campus' })
  assert.equal(legacyScene(campus, 'campus', matches), 'campus')
  assert.equal(directoryUrl(campus, { scene: '' }).search, '')
})

test('首次登记和内容更新分别取值，文档、分类、测试、缩略图和跨作品统一导航不触发更新', () => {
  const dates = datesFromLog([
    '@400', 'M\tdesigns/a/design.ts', 'M\tdesigns/b/README.md', 'M\tdesigns/b/cover.jpg',
    'M\tdesigns/b/model.test.mjs', 'M\tdesigns/b/cover-small.webp', 'M\tdesigns/b/build.py',
    '@350', 'M\tdesigns/a/index.html', 'M\tdesigns/b/style.css',
    '@300', 'M\tdesigns/a/part.glb', '@250', 'M\tdesigns/b/main.ts',
    '@200', 'A\tdesigns/b/design.ts', '@100', 'A\tdesigns/a/design.ts',
  ].join('\n'))
  assert.deepEqual(dates.a, { added: 100000, updated: 300000 })
  assert.deepEqual(dates.b, { added: 200000, updated: 250000 })
})

test('全局时间和名称排序兼容搜索，缺少历史时隐藏时间选项，模型体积仅在 GLB 下可用', () => {
  assert.deepEqual(availableSorts(false, true), ['recent', 'updated', 'oldest', 'name'])
  assert.deepEqual(availableSorts(true, false), ['name', 'small', 'large'])
  const items = [{ title: 'A10', added: 10, updated: 40 }, { title: 'A2', added: 20, updated: 30 }]
  for (const [sort, title] of Object.entries({ recent: 'A2', updated: 'A10', oldest: 'A10', name: 'A2' })) {
    const list = [{ title: 'B' }, ...items]
    orderWorks(list, sort)
    assert.equal(list[0].title, title)
    assert.equal(list[2].title, 'B')
  }
  assert.equal(directoryView({ ...base, sort: 'updated', q: '设备' }).sort, '最近更新')
})
