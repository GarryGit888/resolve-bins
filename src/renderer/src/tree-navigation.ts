import type { BinNode } from '@shared/types'

export function getVisibleTreePaths(
  bins: BinNode[],
  isExpanded: (path: number[]) => boolean,
): number[][] {
  const paths: number[][] = []

  function collectPaths(nodes: BinNode[], currentPath: number[]) {
    nodes.forEach((node, index) => {
      const path = [...currentPath, index]
      paths.push(path)

      if (node.children.length > 0 && isExpanded(path)) {
        collectPaths(node.children, path)
      }
    })
  }

  collectPaths(bins, [])
  return paths
}
