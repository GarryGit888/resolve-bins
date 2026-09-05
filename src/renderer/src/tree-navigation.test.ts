import { describe, expect, it } from 'vitest'
import type { BinNode } from '@shared/types'
import { getVisibleTreePaths } from './tree-navigation'

const bins: BinNode[] = [
  {
    name: 'Folder 1',
    children: [
      { name: 'Sub 1', children: [] },
      { name: 'Sub 2', children: [] },
    ],
  },
  { name: 'Folder 2', children: [] },
]

describe('getVisibleTreePaths', () => {
  it('includes every expanded child folder in display order', () => {
    expect(getVisibleTreePaths(bins, () => true)).toEqual([
      [0],
      [0, 0],
      [0, 1],
      [1],
    ])
  })

  it('skips descendants of collapsed folders', () => {
    expect(getVisibleTreePaths(bins, (path) => path.join('-') !== '0')).toEqual([
      [0],
      [1],
    ])
  })
})
