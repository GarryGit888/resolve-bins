import { ref, computed } from 'vue'
import type { BinNode } from '@shared/types'

export interface SelectionState {
  selectedPaths: Set<string>
  lastSelectedPath: string | null
}

export function useSelection() {
  const selectedPaths = ref<Set<string>>(new Set())
  const lastSelectedPath = ref<string | null>(null)
  const bins = ref<BinNode[]>([])

  function pathToKey(path: number[]): string {
    return path.join('-')
  }

  function keyToPath(key: string): number[] {
    return key.split('-').map(Number)
  }

  function isSelected(path: number[]): boolean {
    return selectedPaths.value.has(pathToKey(path))
  }

  function selectNode(path: number[], options?: { ctrl?: boolean; shift?: boolean }) {
    const key = pathToKey(path)

    if (options?.shift && lastSelectedPath.value) {
      // Range selection
      const lastPath = keyToPath(lastSelectedPath.value)
      const rangePaths = getRangePaths(lastPath, path)
      rangePaths.forEach(p => selectedPaths.value.add(pathToKey(p)))
    } else if (options?.ctrl) {
      // Toggle selection
      if (selectedPaths.value.has(key)) {
        selectedPaths.value.delete(key)
      } else {
        selectedPaths.value.add(key)
      }
    } else {
      // Single selection
      selectedPaths.value.clear()
      selectedPaths.value.add(key)
    }

    lastSelectedPath.value = key
  }

  function selectAll(bins: BinNode[]) {
    const allPaths: number[][] = []
    collectAllPaths(bins, [], allPaths)
    selectedPaths.value = new Set(allPaths.map(pathToKey))
  }

  function clearSelection() {
    selectedPaths.value.clear()
    lastSelectedPath.value = null
  }

  function setBins(newBins: BinNode[]) {
    bins.value = newBins
  }

  function getSelectedCount(): number {
    return selectedPaths.value.size
  }

  function getSelectedPaths(): number[][] {
    return Array.from(selectedPaths.value).map(keyToPath)
  }

  function collectAllPaths(nodes: BinNode[], currentPath: number[], result: number[][]) {
    nodes.forEach((node, index) => {
      const path = [...currentPath, index]
      result.push(path)
      if (node.children.length > 0) {
        collectAllPaths(node.children, path, result)
      }
    })
  }

  function getRangePaths(startPath: number[], endPath: number[]): number[][] {
    // Get all visible paths in order
    const allPaths: number[][] = []
    collectAllPaths(bins.value, [], allPaths)
    
    // Find indices of start and end paths
    const startKey = pathToKey(startPath)
    const endKey = pathToKey(endPath)
    
    let startIndex = -1
    let endIndex = -1
    
    for (let i = 0; i < allPaths.length; i++) {
      const key = pathToKey(allPaths[i])
      if (key === startKey) startIndex = i
      if (key === endKey) endIndex = i
    }
    
    if (startIndex === -1 || endIndex === -1) {
      return [startPath, endPath]
    }
    
    // Ensure start is before end
    const from = Math.min(startIndex, endIndex)
    const to = Math.max(startIndex, endIndex)
    
    return allPaths.slice(from, to + 1)
  }

  return {
    selectedPaths,
    lastSelectedPath,
    isSelected,
    selectNode,
    selectAll,
    clearSelection,
    getSelectedCount,
    getSelectedPaths,
    setBins,
  }
}