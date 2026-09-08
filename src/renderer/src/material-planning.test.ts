import { describe, expect, it } from 'vitest'
import {
  allocateSegmentFrames,
  createDefaultMaterialPlanSegments,
  extractMaterialSegments,
  insertMaterialPlanSegment,
  normalizeSegmentRatios,
  reconcileMaterialPlanSegments,
  resizeAdjacentSegments,
} from '@shared/material-planning'
import type { MaterialPlanSegment, MaterialTemplateNode } from '@shared/types'

const nodes: MaterialTemplateNode[] = [
  {
    name: 'A',
    color: '#111111',
    children: [
      { name: 'A1', color: '#222222', children: [] },
      { name: 'A2', color: '#333333', children: [] },
    ],
  },
  {
    name: 'B',
    color: '#444444',
    children: [
      { name: 'B1', color: '#555555', children: [] },
    ],
  },
]

describe('material planning helpers', () => {
  it('extracts root, level, and leaf segments', () => {
    expect(extractMaterialSegments(nodes, 'root').map((item) => item.name)).toEqual(['A', 'B'])
    expect(extractMaterialSegments(nodes, 'level', 1).map((item) => item.name)).toEqual(['A1', 'A2', 'B1'])
    expect(extractMaterialSegments(nodes, 'leaf').map((item) => item.name)).toEqual(['A1', 'A2', 'B1'])
  })

  it('reconciles previous ratios by stable segment id', () => {
    const sources = extractMaterialSegments(nodes, 'root')
    const previous: MaterialPlanSegment[] = [
      { id: sources[0].id, name: 'A', color: '#111111', ratio: 0.75, sourcePath: ['A'] },
      { id: sources[1].id, name: 'B', color: '#444444', ratio: 0.25, sourcePath: ['B'] },
    ]

    const reconciled = reconcileMaterialPlanSegments(sources, previous)
    expect(reconciled.map((segment) => segment.ratio)).toEqual([0.75, 0.25])
  })

  it('keeps ratios normalized after resizing adjacent segments', () => {
    const segments = normalizeSegmentRatios(createDefaultMaterialPlanSegments(extractMaterialSegments(nodes, 'root')))
    const resized = resizeAdjacentSegments(segments, 0, 0.7)
    const total = resized.reduce((sum, item) => sum + item.ratio, 0)

    expect(resized[0].ratio).toBeCloseTo(0.7, 5)
    expect(resized[1].ratio).toBeCloseTo(0.3, 5)
    expect(total).toBeCloseTo(1, 8)
  })

  it('allocates frames and fills the final remainder on the last segment', () => {
    const segments: MaterialPlanSegment[] = [
      { id: 'a', name: 'A', color: '#111111', ratio: 0.3333, sourcePath: ['A'] },
      { id: 'b', name: 'B', color: '#222222', ratio: 0.3333, sourcePath: ['B'] },
      { id: 'c', name: 'C', color: '#333333', ratio: 0.3334, sourcePath: ['C'] },
    ]

    const allocated = allocateSegmentFrames(segments, 100, 101)
    expect(allocated.map((item) => item.durationFrames)).toEqual([33, 33, 35])
    expect(allocated[0].startFrame).toBe(100)
    expect(allocated[2].startFrame).toBe(166)
  })

  it('inserts a manually dropped segment at the requested position while preserving 100%', () => {
    const initial = createDefaultMaterialPlanSegments(extractMaterialSegments(nodes, 'root'))
    const inserted = insertMaterialPlanSegment(initial, {
      id: 'manual',
      name: 'Manual',
      color: 'Red',
      ratio: 0,
      sourcePath: ['Manual'],
    }, 1)

    expect(inserted.map((segment) => segment.id)).toEqual([initial[0].id, 'manual', initial[1].id])
    expect(inserted.reduce((sum, segment) => sum + segment.ratio, 0)).toBeCloseTo(1, 8)
  })
})
