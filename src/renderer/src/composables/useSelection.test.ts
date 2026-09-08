import { describe, it, expect, beforeEach } from 'vitest'
import { useSelection } from './useSelection'
import type { BinNode } from '@shared/types'

describe('useSelection', () => {
  let selection: ReturnType<typeof useSelection>

  beforeEach(() => {
    selection = useSelection()
  })

  const mockBins: BinNode[] = [
    {
      name: 'Folder 1',
      children: [
        { name: 'Sub 1', children: [] },
        { name: 'Sub 2', children: [] },
      ],
    },
    {
      name: 'Folder 2',
      children: [],
    },
    {
      name: 'Folder 3',
      children: [
        { name: 'Sub 3', children: [] },
      ],
    },
  ]

  it('should initialize with empty selection', () => {
    expect(selection.getSelectedCount()).toBe(0)
    expect(selection.getSelectedPaths()).toEqual([])
  })

  it('should select a single node', () => {
    selection.selectNode([0])
    expect(selection.isSelected([0])).toBe(true)
    expect(selection.getSelectedCount()).toBe(1)
  })

  it('should clear selection when selecting without modifiers', () => {
    selection.selectNode([0])
    selection.selectNode([1])
    expect(selection.isSelected([0])).toBe(false)
    expect(selection.isSelected([1])).toBe(true)
    expect(selection.getSelectedCount()).toBe(1)
  })

  it('should toggle selection with ctrl', () => {
    selection.selectNode([0])
    selection.selectNode([1], { ctrl: true })
    expect(selection.isSelected([0])).toBe(true)
    expect(selection.isSelected([1])).toBe(true)
    expect(selection.getSelectedCount()).toBe(2)
  })

  it('should deselect with ctrl', () => {
    selection.selectNode([0])
    selection.selectNode([0], { ctrl: true })
    expect(selection.isSelected([0])).toBe(false)
    expect(selection.getSelectedCount()).toBe(0)
  })

  it('should select all nodes', () => {
    selection.setBins(mockBins)
    selection.selectAll(mockBins)
    expect(selection.getSelectedCount()).toBe(6) // 3 folders + 3 subfolders
  })

  it('should clear selection', () => {
    selection.selectNode([0])
    selection.selectNode([1], { ctrl: true })
    selection.clearSelection()
    expect(selection.getSelectedCount()).toBe(0)
  })

  it('should replace selection with marquee paths', () => {
    selection.selectNode([0])
    selection.setSelection([[1], [2]])
    expect(selection.isSelected([0])).toBe(false)
    expect(selection.isSelected([1])).toBe(true)
    expect(selection.isSelected([2])).toBe(true)
    expect(selection.getSelectedCount()).toBe(2)
  })

  it('should add marquee paths to an existing selection', () => {
    selection.selectNode([0])
    selection.setSelection([[1], [2]], true)
    expect(selection.getSelectedCount()).toBe(3)
  })

  it('should handle range selection', () => {
    selection.setBins(mockBins)
    selection.selectNode([0])
    selection.selectNode([2], { shift: true })
    expect(selection.getSelectedCount()).toBe(5) // All nodes from folder 1 to folder 3
  })

  it('should exclude collapsed children from range selection', () => {
    selection.setBins(mockBins)
    const isExpanded = (path: number[]) => path.join('-') !== '0'
    selection.selectNode([0])
    selection.selectNode([2], { shift: true, isExpanded })
    // Folder 1 is collapsed: only folders 1-3 and Sub 3 are visible/selectable
    expect(selection.getSelectedCount()).toBe(3)
    expect(selection.isSelected([0, 0])).toBe(false)
    expect(selection.isSelected([0, 1])).toBe(false)
    expect(selection.isSelected([1])).toBe(true)
    expect(selection.isSelected([2])).toBe(true)
  })

  it('should exclude collapsed children from select all', () => {
    selection.setBins(mockBins)
    const isExpanded = (path: number[]) => path.join('-') !== '2'
    selection.selectAll(mockBins, isExpanded)
    // Folder 3 is collapsed: 3 folders + Sub 1 + Sub 2 are selected
    expect(selection.getSelectedCount()).toBe(5)
    expect(selection.isSelected([2, 0])).toBe(false)
  })
})
