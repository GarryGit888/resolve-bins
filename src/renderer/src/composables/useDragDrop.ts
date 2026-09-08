import { ref, reactive } from 'vue'
import type { BinNode } from '@shared/types'

export interface DragState {
  isDragging: boolean
  sourcePath: number[] | null
  sourceNode: BinNode | null
  targetPath: number[] | null
  dropPosition: 'before' | 'inside' | 'after' | 'root' | null
  mouseX: number
  mouseY: number
}

export function useDragDrop() {
  const dragState = reactive<DragState>({
    isDragging: false,
    sourcePath: null,
    sourceNode: null,
    targetPath: null,
    dropPosition: null,
    mouseX: 0,
    mouseY: 0,
  })

  const dragGhost = ref<{ x: number; y: number; name: string } | null>(null)

  function startDrag(e: MouseEvent, path: number[], node: BinNode) {
    dragState.isDragging = true
    dragState.sourcePath = [...path]
    dragState.sourceNode = JSON.parse(JSON.stringify(node))
    dragGhost.value = { x: e.clientX, y: e.clientY, name: node.name }

    document.addEventListener('mousemove', onDrag)
    document.addEventListener('mouseup', endDrag)
  }

  function onDrag(e: MouseEvent) {
    if (!dragState.isDragging) return

    dragState.mouseX = e.clientX
    dragState.mouseY = e.clientY

    if (dragGhost.value) {
      dragGhost.value.x = e.clientX + 12
      dragGhost.value.y = e.clientY - 12
    }

    const target = document.elementFromPoint(e.clientX, e.clientY)
    const treeNode = target?.closest('[data-tree-path]')

    if (treeNode) {
      const targetPathStr = treeNode.getAttribute('data-tree-path')
      if (targetPathStr) {
        const targetPath = targetPathStr.split('-').map(Number)

        if (dragState.sourcePath && isSamePath(dragState.sourcePath, targetPath)) {
          dragState.targetPath = null
          dragState.dropPosition = null
          return
        }

        if (dragState.sourcePath && isDescendant(dragState.sourcePath, targetPath)) {
          dragState.targetPath = null
          dragState.dropPosition = null
          return
        }

        const rect = treeNode.getBoundingClientRect()
        const yRatio = (e.clientY - rect.top) / rect.height

        if (yRatio < 0.25) {
          dragState.targetPath = targetPath
          dragState.dropPosition = 'before'
        } else if (yRatio > 0.75) {
          dragState.targetPath = targetPath
          dragState.dropPosition = 'after'
        } else {
          dragState.targetPath = targetPath
          dragState.dropPosition = 'inside'
        }
      }
    } else {
      const canvas = target?.closest('[data-tree-canvas]')
      if (canvas) {
        dragState.targetPath = null
        dragState.dropPosition = 'root'
      } else {
        dragState.targetPath = null
        dragState.dropPosition = null
      }
    }
  }

  function endDrag(event?: MouseEvent) {
    if (dragState.isDragging && dragState.sourceNode) {
      document.dispatchEvent(new CustomEvent('resolve-bins:drag-end', {
        detail: {
          node: JSON.parse(JSON.stringify(dragState.sourceNode)),
          path: dragState.sourcePath ? [...dragState.sourcePath] : [],
          clientX: event?.clientX ?? dragState.mouseX,
          clientY: event?.clientY ?? dragState.mouseY,
        },
      }))
    }

    document.removeEventListener('mousemove', onDrag)
    document.removeEventListener('mouseup', endDrag)

    dragState.isDragging = false
    dragGhost.value = null
    dragState.targetPath = null
    dragState.dropPosition = null
  }

  function isSamePath(a: number[], b: number[]): boolean {
    if (a.length !== b.length) return false
    return a.every((v, i) => v === b[i])
  }

  function isDescendant(parent: number[], child: number[]): boolean {
    if (child.length <= parent.length) return false
    return parent.every((v, i) => v === child[i])
  }

  return {
    dragState,
    dragGhost,
    startDrag,
  }
}
