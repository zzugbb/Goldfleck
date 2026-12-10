import assert from 'node:assert/strict'
import test from 'node:test'
import { categories, interactionPatterns, kindLabels, modelAssetLabel, styleFamilies, topologyScenes } from '../../designs/types.ts'
import { directoryView } from './directory-view.ts'

test('GLB 始终作为独立可清除条件，场景、搜索和类型标题按同一规则呈现', () => {
  const scenes = Object.keys(topologyScenes)
  const scopes = [
    { category: '', scene: [] },
    ...Object.keys(categories).filter(key => key !== 'topology-digital-twins').map(category => ({ category, scene: [] })),
    ...Array.from({ length: 2 ** scenes.length }, (_, selection) => ({
      category: 'topology-digital-twins',
      scene: scenes.filter((_, index) => selection & (1 << index)),
    })),
  ]
  for (const scope of scopes) {
    for (const q of ['', ' 截水 ']) {
      for (const kind of ['', ...Object.keys(kindLabels)]) {
        for (const style of ['', ...Object.keys(styleFamilies)]) {
          for (const method of ['', ...Object.keys(interactionPatterns)]) {
            const filters = { ...scope, q, kind, style, method, asset: '' }
            const withoutAsset = directoryView(filters)
            const withAsset = directoryView({ ...filters, asset: 'glb' })
            const expectedTitle = scope.category ? categories[scope.category].label
              : q ? '“截水”的搜索结果' : kind ? kindLabels[kind] + '作品' : '全部作品'
            assert.equal(withoutAsset.title, expectedTitle)
            assert.equal(withAsset.title, expectedTitle)
            assert.deepEqual(withAsset.chips, [...withoutAsset.chips, { label: modelAssetLabel, changes: { asset: '' } }])

            const conditions = new Map(withoutAsset.chips.map(chip => [chip.label, chip.changes]))
            assert.equal(conditions.has('关键词「截水」'), Boolean(scope.category && q))
            if (scope.category && q) assert.deepEqual(conditions.get('关键词「截水」'), { q: '' })
            if (kind) assert.equal(conditions.has(kindLabels[kind]), Boolean(scope.category || q))
            if (style) assert.deepEqual(conditions.get(styleFamilies[style].label), { style: '' })
            if (method) assert.deepEqual(conditions.get(interactionPatterns[method]), { method: '' })
            for (const key of scope.scene) {
              assert.deepEqual(conditions.get(topologyScenes[key]), { scene: scope.scene.filter(item => item !== key) })
            }
          }
        }
      }
    }
  }
})
