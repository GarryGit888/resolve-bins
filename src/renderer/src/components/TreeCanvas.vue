<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useI18n } from '../i18n'
import type { BinNode } from '@shared/types'
import TreeNode from './TreeNode.vue'
import { useDragDrop } from '../composables/useDragDrop'
import { useSelection } from '../composables/useSelection'
import { getVisibleTreePaths } from '../tree-navigation'

const { t } = useI18n()

const props = defineProps<{
  bins: BinNode[]
  templateName: string | null
  externalDropTarget?: string
}>()

const emit = defineEmits<{
  update: [bins: BinNode[]]
  apply: []
  externalDrop: [node: BinNode, path: number[], clientX: number]
}>()

const contextMenu = ref<{ x: number; y: number; path: number[] | null } | null>(null)
const sortMenu = ref(false)
const sortRecursive = ref(true)
const prefixMenu = ref(false)
const prefixEnabled = ref(localStorage.getItem('prefixEnabled') === 'true')
const prefixPadding = ref(Number(localStorage.getItem('prefixPadding')) || 2)
const prefixRecursive = ref(localStorage.getItem('prefixRecursive') !== 'false')
const pendingRenamePath = ref<number[] | null>(null)
const pendingSelectPath = ref<number[] | null>(null)
const expandedPaths = ref<Set<string>>(new Set())
const MAX_HISTORY_ENTRIES = 100

interface HistoryEntry {
  bins: BinNode[]
  selectedPaths: number[][]
}

const undoStack = ref<HistoryEntry[]>([])
const redoStack = ref<HistoryEntry[]>([])
const currentBinsSnapshot = ref<BinNode[]>([])
const currentSnapshotKey = ref('[]')

watch(prefixEnabled, v => localStorage.setItem('prefixEnabled', String(v)))
watch(prefixPadding, v => localStorage.setItem('prefixPadding', String(v)))
watch(prefixRecursive, v => localStorage.setItem('prefixRecursive', String(v)))

const PREFIX_RE = /^\d+_/

const { dragState, dragGhost, startDrag } = useDragDrop()
const { selectedPaths, isSelected, selectNode, selectAll, clearSelection, setSelection, getSelectedCount, getSelectedPaths, setBins } = useSelection()

const marquee = ref<{ startX: number; startY: number; currentX: number; currentY: number; additive: boolean } | null>(null)
const suppressNextCanvasClick = ref(false)

function cloneBins(bins: BinNode[]): BinNode[] {
  return JSON.parse(JSON.stringify(bins))
}

function clonePaths(paths: number[][]): number[][] {
  return paths.map((path) => [...path])
}

function serializeBins(bins: BinNode[]): string {
  return JSON.stringify(bins)
}

function pathExistsInBins(bins: BinNode[], path: number[]): boolean {
  let current = bins

  for (let i = 0; i < path.length; i++) {
    const index = path[i]
    if (!Number.isInteger(index) || index < 0 || index >= current.length) {
      return false
    }

    if (i === path.length - 1) {
      return true
    }

    current = current[index].children
  }

  return path.length === 0
}

function filterValidPaths(bins: BinNode[], paths: number[][]): number[][] {
  const unique = new Set<string>()
  const valid: number[][] = []

  for (const path of paths) {
    if (!pathExistsInBins(bins, path)) {
      continue
    }

    const key = path.join('-')
    if (unique.has(key)) {
      continue
    }

    unique.add(key)
    valid.push([...path])
  }

  return valid
}

function restoreSelection(paths: number[][]) {
  clearSelection()

  paths.forEach((path, index) => {
    selectNode(path, index === 0 ? undefined : { ctrl: true })
  })
}

function createHistoryEntry(bins: BinNode[], selected: number[][] = getSelectedPaths()): HistoryEntry {
  return {
    bins: cloneBins(bins),
    selectedPaths: clonePaths(filterValidPaths(bins, selected)),
  }
}

function syncSnapshot(bins: BinNode[]) {
  const snapshot = cloneBins(bins)
  currentBinsSnapshot.value = snapshot
  currentSnapshotKey.value = serializeBins(snapshot)
  setBins(snapshot)
}

function resetHistoryState(bins: BinNode[], selected: number[][] = getSelectedPaths()) {
  const validSelected = filterValidPaths(bins, selected)
  undoStack.value = []
  redoStack.value = []
  syncSnapshot(bins)
  restoreSelection(validSelected)
}

function commitBins(
  nextBins: BinNode[],
  options?: {
    selectedPaths?: number[][]
    pendingRenamePath?: number[] | null
  },
) {
  const normalizedBins = cloneBins(nextBins)
  const nextSelectedPaths = filterValidPaths(
    normalizedBins,
    options?.selectedPaths ?? getSelectedPaths(),
  )

  undoStack.value = [...undoStack.value, createHistoryEntry(currentBinsSnapshot.value)].slice(-MAX_HISTORY_ENTRIES)
  redoStack.value = []
  syncSnapshot(normalizedBins)
  emit('update', cloneBins(normalizedBins))
  restoreSelection(nextSelectedPaths)

  pendingRenamePath.value = null
  if (options?.pendingRenamePath) {
    requestAnimationFrame(() => {
      pendingRenamePath.value = [...options.pendingRenamePath!]
    })
  }
}

function applyHistoryEntry(entry: HistoryEntry) {
  syncSnapshot(entry.bins)
  emit('update', cloneBins(entry.bins))
  restoreSelection(entry.selectedPaths)
  pendingRenamePath.value = null
}

function undo() {
  const previous = undoStack.value[undoStack.value.length - 1]
  if (!previous) {
    return
  }

  undoStack.value = undoStack.value.slice(0, -1)
  redoStack.value = [...redoStack.value, createHistoryEntry(currentBinsSnapshot.value)]
  applyHistoryEntry(previous)
}

function redo() {
  const next = redoStack.value[redoStack.value.length - 1]
  if (!next) {
    return
  }

  redoStack.value = redoStack.value.slice(0, -1)
  undoStack.value = [...undoStack.value, createHistoryEntry(currentBinsSnapshot.value)].slice(-MAX_HISTORY_ENTRIES)
  applyHistoryEntry(next)
}

function updateNode(path: number[], updater: (node: BinNode) => BinNode) {
  const newBins = cloneBins(currentBinsSnapshot.value)
  if (path.length === 0) return

  let current = newBins
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]].children
  }
  const lastIndex = path[path.length - 1]
  current[lastIndex] = updater(current[lastIndex])

  commitBins(newBins)
}

function deleteNode(path: number[]) {
  const newBins = cloneBins(currentBinsSnapshot.value)
  if (path.length === 0) return

  let current = newBins
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]].children
  }
  
  const deletedIndex = path[path.length - 1]
  current.splice(deletedIndex, 1)
  
  // Calculate which path to select after deletion
  let selectPath: number[] | null = null
  if (current.length > 0) {
    const newIndex = deletedIndex > 0 ? deletedIndex - 1 : 0
    selectPath = [...path.slice(0, -1), newIndex]
  } else if (path.length > 1) {
    selectPath = path.slice(0, -1)
  }

  commitBins(newBins, { selectedPaths: selectPath ? [selectPath] : [] })
}

function prefixedName(index: number): string {
  const baseName = t('tree.newBin')
  return `${String(index + 1).padStart(prefixPadding.value, '0')}_${baseName}`
}

function renumberSiblings(nodes: BinNode[]) {
  nodes.forEach((node, i) => {
    const clean = node.name.replace(PREFIX_RE, '')
    node.name = `${String(i + 1).padStart(prefixPadding.value, '0')}_${clean}`
  })
}

function addChild(path: number[]) {
  const newBins = cloneBins(currentBinsSnapshot.value)

  let current = newBins
  for (let i = 0; i < path.length; i++) {
    current = current[path[i]].children
  }
  const newIndex = current.length
  current.push({ name: prefixEnabled.value ? prefixedName(newIndex) : t('tree.newBin'), children: [] })

  if (prefixEnabled.value) {
    renumberSiblings(current)
  }

  commitBins(newBins, { pendingRenamePath: [...path, newIndex] })
}

function addRootBin() {
  const newBins = cloneBins(currentBinsSnapshot.value)
  const newIndex = newBins.length
  newBins.push({ name: prefixEnabled.value ? prefixedName(newIndex) : t('tree.newBin'), children: [] })

  if (prefixEnabled.value) {
    renumberSiblings(newBins)
  }

  commitBins(newBins, { pendingRenamePath: [newIndex] })
}

function duplicateNode(path: number[]) {
  const newBins = cloneBins(currentBinsSnapshot.value)
  if (path.length === 0) return

  let current = newBins
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]].children
  }
  const lastIndex = path[path.length - 1]
  const clone = JSON.parse(JSON.stringify(current[lastIndex]))
  clone.name = clone.name + t('tree.copySuffix')
  current.splice(lastIndex + 1, 0, clone)

  commitBins(newBins, { selectedPaths: [[...path.slice(0, -1), lastIndex + 1]] })
}

function getNodeAtPath(bins: BinNode[], path: number[]): BinNode | null {
  let current = bins
  for (let i = 0; i < path.length; i++) {
    if (!current[path[i]]) return null
    if (i === path.length - 1) return current[path[i]]
    current = current[path[i]].children
  }
  return null
}

function removeNodeAtPath(bins: BinNode[], path: number[]): BinNode | null {
  let current = bins
  for (let i = 0; i < path.length - 1; i++) {
    if (!current[path[i]]) return null
    current = current[path[i]].children
  }
  const lastIndex = path[path.length - 1]
  return current.splice(lastIndex, 1)[0]
}

function insertNodeAtPath(bins: BinNode[], path: number[], node: BinNode) {
  let current = bins
  for (let i = 0; i < path.length - 1; i++) {
    if (!current[path[i]]) return
    current = current[path[i]].children
  }
  const lastIndex = path[path.length - 1]
  current.splice(lastIndex, 0, node)
}

function handleDrop(event: MouseEvent) {
  if (!dragState.sourcePath || !dragState.dropPosition) return

  if (props.externalDropTarget) {
    const externalTarget = document.elementFromPoint(event.clientX, event.clientY)?.closest(props.externalDropTarget)
    if (externalTarget && dragState.sourceNode) {
      emit('externalDrop', cloneBins([dragState.sourceNode])[0], [...dragState.sourcePath], event.clientX)
      dragState.sourcePath = null
      dragState.sourceNode = null
      return
    }
  }

  const newBins = cloneBins(currentBinsSnapshot.value)
  const sourcePath = dragState.sourcePath
  const sourceNode = removeNodeAtPath(newBins, sourcePath)
  if (!sourceNode) return

  // After removing the source, sibling indices that came after it shift by one.
  function adjustedTargetPath(targetPath: number[]): number[] {
    const sameParent = sourcePath.length === targetPath.length
      && sourcePath.slice(0, -1).join('-') === targetPath.slice(0, -1).join('-')
    if (!sameParent) return [...targetPath]
    const sourceIndex = sourcePath[sourcePath.length - 1]
    const targetIndex = targetPath[targetPath.length - 1]
    if (sourceIndex < targetIndex) {
      return [...targetPath.slice(0, -1), targetIndex - 1]
    }
    return [...targetPath]
  }

  if (dragState.dropPosition === 'root') {
    newBins.push(sourceNode)
  } else if (dragState.targetPath) {
    if (dragState.dropPosition === 'inside') {
      const targetNode = getNodeAtPath(newBins, adjustedTargetPath(dragState.targetPath))
      if (targetNode) {
        targetNode.children.push(sourceNode)
      }
    } else if (dragState.dropPosition === 'before') {
      insertNodeAtPath(newBins, adjustedTargetPath(dragState.targetPath), sourceNode)
    } else if (dragState.dropPosition === 'after') {
      const targetPath = adjustedTargetPath(dragState.targetPath)
      targetPath[targetPath.length - 1]++
      insertNodeAtPath(newBins, targetPath, sourceNode)
    }
  }

  commitBins(newBins)
  dragState.sourcePath = null
  dragState.sourceNode = null
}

const predefinedColors = [
  '#FF8A3D', // Orange (default)
  '#FF4757', // Red
  '#FFB142', // Amber
  '#2ED573', // Emerald
  '#54A0FF', // Blue
  '#A55EEA', // Violet
  '#FF6B9D', // Pink
  '#45E6F8', // Cyan
  '#A8E063', // Lime
]

function handleDragStart(e: MouseEvent, path: number[], node: BinNode) {
  startDrag(e, path, node)
}

function handleNodeClick(path: number[], event: MouseEvent) {
  const isCtrl = event.ctrlKey || event.metaKey
  const isShift = event.shiftKey
  selectNode(path, { ctrl: isCtrl, shift: isShift, isExpanded: isPathExpanded })
}

function handleAddSibling(path: number[]) {
  if (path.length === 0) {
    addRootBin()
    return
  }

  const parentPath = path.slice(0, -1)
  const newBins = cloneBins(currentBinsSnapshot.value)

  let current = newBins
  for (let i = 0; i < parentPath.length; i++) {
    current = current[parentPath[i]].children
  }

  const siblingIndex = path[path.length - 1] + 1
  current.splice(siblingIndex, 0, { name: prefixEnabled.value ? prefixedName(siblingIndex) : t('tree.newBin'), children: [] })

  if (prefixEnabled.value) {
    renumberSiblings(current)
  }

  commitBins(newBins, { pendingRenamePath: [...parentPath, siblingIndex] })
}

function getFirstSelectedPath(): number[] | null {
  const paths = Array.from(selectedPaths.value).map(key => key.split('-').map(Number))
  return paths.length > 0 ? paths[0] : null
}

function getParentPath(path: number[]): number[] | null {
  if (path.length <= 1) return null
  return path.slice(0, -1)
}

// Check if a path is expanded (default: expanded, only track collapsed state)
function isPathExpanded(path: number[]): boolean {
  // Default is expanded, only collapsed if explicitly in the set
  return !expandedPaths.value.has('collapsed-' + path.join('-'))
}

// Check if a node has children
function nodeHasChildren(path: number[]): boolean {
  const node = getNodeAtPath(props.bins, path)
  return node ? node.children.length > 0 : false
}

// Toggle expand/collapse for a node
function toggleNodeExpand(path: number[]) {
  const pathKey = 'collapsed-' + path.join('-')
  const newSet = new Set(expandedPaths.value)
  if (newSet.has(pathKey)) {
    newSet.delete(pathKey)
  } else {
    newSet.add(pathKey)
  }
  expandedPaths.value = newSet
}

// Start rename for a node
function startNodeRename(path: number[]) {
  pendingRenamePath.value = path
}

function handleKeyDown(event: KeyboardEvent) {
  const isMeta = event.ctrlKey || event.metaKey

  // Skip if user is typing in an input
  const target = event.target as HTMLElement
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
    return
  }

  // Skip while a modal dialog is open (delete confirmation, shortcuts help, ...)
  if (document.body.hasAttribute('data-modal-open')) {
    return
  }

  if (isMeta && !event.shiftKey && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    undo()
    return
  }

  if (isMeta && event.shiftKey && event.key.toLowerCase() === 'z') {
    event.preventDefault()
    redo()
    return
  }

  // Ctrl/Cmd + A: Select all
  if (isMeta && event.key.toLowerCase() === 'a') {
    event.preventDefault()
    selectAll(props.bins, isPathExpanded)
    return
  }

  // Escape: Close menus and clear selection
  if (event.key === 'Escape') {
    hideContextMenu()
    sortMenu.value = false
    prefixMenu.value = false
    clearSelection()
    return
  }

  // Cmd + N: New root folder
  if (isMeta && !event.shiftKey && event.key.toLowerCase() === 'n') {
    event.preventDefault()
    addRootBin()
    return
  }

  // Cmd + Shift + N: New child folder
  if (isMeta && event.shiftKey && event.key.toLowerCase() === 'n') {
    event.preventDefault()
    const selectedPath = getFirstSelectedPath()
    if (selectedPath) {
      addChild(selectedPath)
    } else {
      addRootBin()
    }
    return
  }

  // Cmd + Backspace or Delete: Delete selected folder
  if ((isMeta && event.key === 'Backspace') || event.key === 'Delete') {
    event.preventDefault()
    const selectedPath = getFirstSelectedPath()
    if (selectedPath) {
      deleteNode(selectedPath)
    }
    return
  }

  // Cmd + 1/2/3/4/5: Change folder color
  if (isMeta && ['1', '2', '3', '4', '5'].includes(event.key)) {
    event.preventDefault()
    const selectedPath = getFirstSelectedPath()
    if (selectedPath) {
      const colorIndex = parseInt(event.key) - 1
      const color = predefinedColors[colorIndex]
      if (color) {
        changeNodeColor(selectedPath, color)
      }
    }
    return
  }

  // Single-key shortcuts below must not fire while Cmd/Ctrl is held
  if (isMeta || event.altKey) {
    return
  }

  // Space or F2: Start rename selected folder
  if (event.key === ' ' || event.key === 'F2') {
    event.preventDefault()
    const selectedPath = getFirstSelectedPath()
    if (selectedPath) {
      startNodeRename(selectedPath)
    }
    return
  }

  // B: Apply to DaVinci Resolve
  if (event.key === 'b' || event.key === 'B') {
    event.preventDefault()
    emit('apply')
    return
  }

  // Arrow keys and WASD navigation
  const selectedPath = getFirstSelectedPath()
  const visiblePaths = getVisibleTreePaths(props.bins, isPathExpanded)

  if (!selectedPath) {
    // If nothing selected, select first item on arrow down/right or S/D
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 's' || event.key === 'd' || event.key === 'S' || event.key === 'D') {
      event.preventDefault()
      if (props.bins.length > 0) {
        selectNode([0])
      }
    }
    return
  }

  const currentIndex = visiblePaths.findIndex(p => p.join('-') === selectedPath.join('-'))

  // Home or End: Jump to first / last visible folder
  if (event.key === 'Home' || event.key === 'End') {
    event.preventDefault()
    if (visiblePaths.length > 0) {
      selectNode(event.key === 'Home' ? visiblePaths[0] : visiblePaths[visiblePaths.length - 1])
    }
    return
  }

  // Up arrow or W: Select previous folder
  if (event.key === 'ArrowUp' || event.key === 'w' || event.key === 'W') {
    event.preventDefault()
    if (currentIndex > 0) {
      selectNode(visiblePaths[currentIndex - 1])
    }
    return
  }

  // Down arrow or S: Select next folder
  if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
    event.preventDefault()
    if (currentIndex < visiblePaths.length - 1) {
      selectNode(visiblePaths[currentIndex + 1])
    }
    return
  }

  // Left arrow or A: Collapse folder or select parent
  if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
    event.preventDefault()
    if (nodeHasChildren(selectedPath)) {
      toggleNodeExpand(selectedPath)
    } else if (selectedPath.length > 1) {
      selectNode(selectedPath.slice(0, -1))
    }
    return
  }

  // Right arrow or D: Expand folder or select first child
  if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
    event.preventDefault()
    if (nodeHasChildren(selectedPath)) {
      toggleNodeExpand(selectedPath)
      // Select first child after expand
      requestAnimationFrame(() => {
        selectNode([...selectedPath, 0])
      })
    }
    return
  }
}

function handleCanvasClick(event: MouseEvent) {
  if (suppressNextCanvasClick.value) {
    suppressNextCanvasClick.value = false
    return
  }

  // Click on empty area clears selection
  if ((event.target as HTMLElement).closest('[data-tree-canvas]') && 
      !(event.target as HTMLElement).closest('[data-tree-path]')) {
    clearSelection()
  }
}

function updateMarquee(event: MouseEvent) {
  if (!marquee.value) return
  marquee.value.currentX = event.clientX
  marquee.value.currentY = event.clientY
}

function finishMarquee() {
  const activeMarquee = marquee.value
  if (!activeMarquee) return

  const left = Math.min(activeMarquee.startX, activeMarquee.currentX)
  const right = Math.max(activeMarquee.startX, activeMarquee.currentX)
  const top = Math.min(activeMarquee.startY, activeMarquee.currentY)
  const bottom = Math.max(activeMarquee.startY, activeMarquee.currentY)
  const selected = Array.from(document.querySelectorAll<HTMLElement>('[data-tree-path]'))
    .map((element) => {
      const rect = element.getBoundingClientRect()
      const intersects = rect.right >= left && rect.left <= right && rect.bottom >= top && rect.top <= bottom
      return intersects ? element.dataset.treePath : undefined
    })
    .filter((path): path is string => Boolean(path))
    .map((path) => path.split('-').map(Number))

  setSelection(selected, activeMarquee.additive)
  suppressNextCanvasClick.value = true
  marquee.value = null
  document.removeEventListener('mousemove', updateMarquee)
  document.removeEventListener('mouseup', finishMarquee)
}

function startMarquee(event: MouseEvent) {
  if (event.button !== 0) return
  const target = event.target as HTMLElement
  if (target.closest('[data-tree-path]')) return

  event.preventDefault()
  marquee.value = {
    startX: event.clientX,
    startY: event.clientY,
    currentX: event.clientX,
    currentY: event.clientY,
    additive: event.ctrlKey || event.metaKey,
  }
  document.addEventListener('mousemove', updateMarquee)
  document.addEventListener('mouseup', finishMarquee)
}

watch(
  [() => props.templateName, () => serializeBins(props.bins)],
  ([templateName, binsKey], previous) => {
    const prevTemplateName = previous?.[0]
    const nextBins = cloneBins(props.bins)
    setBins(nextBins)

    if (templateName !== prevTemplateName || binsKey !== currentSnapshotKey.value) {
      resetHistoryState(nextBins)
    }
  },
  { immediate: true },
)

function showContextMenu(e: MouseEvent, path: number[] | null) {
  e.preventDefault()
  // If right-clicking on a node that's not selected, select it first
  if (path && !isSelected(path)) {
    selectNode(path)
  }
  // Keep the menu inside the viewport
  const menuX = Math.min(e.clientX, window.innerWidth - 200)
  const menuY = Math.min(e.clientY, window.innerHeight - 360)
  contextMenu.value = { x: Math.max(4, menuX), y: Math.max(4, menuY), path }
}

function hideContextMenu() {
  contextMenu.value = null
}

function handleContextAction(action: string) {
  if (!contextMenu.value) return
  const { path } = contextMenu.value

  switch (action) {
    case 'addRoot':
      addRootBin()
      break
    case 'addChild':
      if (path) addChild(path)
      break
    case 'rename':
      if (path) startNodeRename(path)
      break
    case 'duplicate':
      if (path) duplicateNode(path)
      break
    case 'delete':
      if (path) deleteNode(path)
      break
  }
  hideContextMenu()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
  document.removeEventListener('mousemove', updateMarquee)
  document.removeEventListener('mouseup', finishMarquee)
})

function sortNodes(nodes: BinNode[], mode: string, recursive: boolean): BinNode[] {
  const sorted = [...nodes]

  if (recursive) {
    for (const node of sorted) {
      if (node.children.length > 0) {
        node.children = sortNodes(node.children, mode, true)
      }
    }
  }

  switch (mode) {
    case 'nameAsc':
      sorted.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
      break
    case 'nameDesc':
      sorted.sort((a, b) => b.name.localeCompare(a.name, undefined, { sensitivity: 'base' }))
      break
    case 'childrenDesc':
      sorted.sort((a, b) => b.children.length - a.children.length)
      break
    case 'childrenAsc':
      sorted.sort((a, b) => a.children.length - b.children.length)
      break
    case 'foldersFirst':
      sorted.sort((a, b) => {
        const aHas = a.children.length > 0 ? 0 : 1
        const bHas = b.children.length > 0 ? 0 : 1
        if (aHas !== bHas) return aHas - bHas
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      })
      break
  }

  return sorted
}

function handleSort(mode: string) {
  const newBins = sortNodes(cloneBins(currentBinsSnapshot.value), mode, sortRecursive.value)
  commitBins(newBins)
  sortMenu.value = false
}

function addPrefix(nodes: BinNode[], padding: number, recursive: boolean): BinNode[] {
  return nodes.map((node, index) => {
    const num = String(index + 1).padStart(padding, '0')
    const newName = node.name.replace(PREFIX_RE, '')
    const updated: BinNode = { ...node, name: `${num}_${newName}` }
    if (recursive && node.children.length > 0) {
      updated.children = addPrefix(node.children, padding, true)
    }
    return updated
  })
}

function removePrefix(nodes: BinNode[], recursive: boolean): BinNode[] {
  return nodes.map(node => {
    const newName = node.name.replace(PREFIX_RE, '')
    const updated: BinNode = { ...node, name: newName }
    if (recursive && node.children.length > 0) {
      updated.children = removePrefix(node.children, true)
    }
    return updated
  })
}

function handleApplyPrefix() {
  if (props.bins.length === 0) return
  const newBins = addPrefix(cloneBins(currentBinsSnapshot.value), prefixPadding.value, prefixRecursive.value)
  commitBins(newBins)
  prefixMenu.value = false
}

function handleRemovePrefix() {
  if (props.bins.length === 0) return
  const newBins = removePrefix(cloneBins(currentBinsSnapshot.value), prefixRecursive.value)
  commitBins(newBins)
  prefixMenu.value = false
}

function getNodeColor(path: number[]): string | null {
  const node = getNodeAtPath(props.bins, path)
  return node?.color || null
}

function changeNodeColor(path: number[], color: string | null) {
  const newBins = cloneBins(currentBinsSnapshot.value)
  
  // If the right-clicked node is selected, change all selected nodes
  const pathsToChange: number[][] = []
  if (isSelected(path) && getSelectedCount() > 1) {
    pathsToChange.push(...getSelectedPaths())
  } else {
    pathsToChange.push(path)
  }
  
  for (const p of pathsToChange) {
    let current = newBins
    for (let i = 0; i < p.length - 1; i++) {
      current = current[p[i]].children
    }
    const lastIndex = p[p.length - 1]
    if (color) {
      current[lastIndex].color = color
    } else {
      delete current[lastIndex].color
    }
  }

  commitBins(newBins)
}
</script>

<template>
  <div
    class="flex-1 flex flex-col bg-app-black min-w-0"
    @click="hideContextMenu(); sortMenu = false; prefixMenu = false"
    @contextmenu.prevent="showContextMenu($event, null)"
    @mouseup="handleDrop"
    data-tree-canvas
  >
    <!-- Header -->
    <div class="px-4 py-3 border-b border-app-border flex items-center justify-between gap-3">
      <div class="flex items-center gap-2 min-w-0 flex-1">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" class="text-app-muted flex-shrink-0">
          <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span class="text-xs font-semibold text-app-muted uppercase tracking-wider truncate" :title="templateName || t('tree.noTemplate')">
          {{ templateName || t('tree.noTemplate') }}
        </span>
        <span v-if="bins.length > 0" class="text-[10px] text-app-muted bg-app-gray px-1.5 py-0.5 rounded-full font-mono flex-shrink-0">
          {{ bins.length }}
        </span>
        <span v-if="getSelectedCount() > 0" class="text-[10px] text-app-orange bg-app-orange/20 px-1.5 py-0.5 rounded-full font-mono flex-shrink-0">
          {{ t('tree.selected', { count: getSelectedCount() }) }}
        </span>
      </div>
      <div v-if="templateName" class="flex items-center gap-1.5 flex-shrink-0">
        <!-- Undo / Redo -->
        <div class="flex items-center gap-0.5 mr-0.5">
          <button
            @click="undo"
            :disabled="undoStack.length === 0"
            class="no-drag w-7 h-7 flex items-center justify-center rounded-md bg-app-gray hover:bg-app-border text-app-muted hover:text-app-text transition-all active:scale-90 disabled:opacity-30 disabled:cursor-not-allowed"
            :title="t('tree.undo')"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
              <path d="M5 2.5L1.5 6L5 9.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M1.5 6H8.5a3.5 3.5 0 013.5 3.5V11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
            </svg>
          </button>
          <button
            @click="redo"
            :disabled="redoStack.length === 0"
            class="no-drag w-7 h-7 flex items-center justify-center rounded-md bg-app-gray hover:bg-app-border text-app-muted hover:text-app-text transition-all active:scale-90 disabled:opacity-30 disabled:cursor-not-allowed"
            :title="t('tree.redo')"
          >
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none">
              <path d="M9 2.5L12.5 6L9 9.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M12.5 6H5.5A3.5 3.5 0 002 9.5V11" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
            </svg>
          </button>
        </div>
        <!-- Prefix Rules Button -->
        <div class="relative">
          <button
            @click.stop="prefixMenu = !prefixMenu; sortMenu = false"
            :class="[
              'no-drag text-xs px-3 py-1.5 rounded-md transition-all active:scale-95 flex items-center gap-1.5',
              prefixEnabled
                ? 'bg-app-orange/20 text-app-orange hover:bg-app-orange/30'
                : 'bg-app-gray hover:bg-app-border text-app-muted hover:text-app-text'
            ]"
            :title="t('tree.prefix.title')"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M4 7V4h16v3M9 20h6M12 4v16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            {{ t('tree.prefix.title') }}
          </button>
          <!-- Prefix Dropdown -->
          <Transition name="menu-spring">
            <div
              v-if="prefixMenu"
              @click.stop
              class="app-flyout origin-top-left absolute left-0 top-full mt-1 z-50 border border-app-border rounded-xl py-1.5 min-w-[220px] backdrop-blur-sm"
            >
              <label
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div class="w-5 h-5 flex items-center justify-center">
                  <input
                    type="checkbox"
                    v-model="prefixEnabled"
                    class="w-3.5 h-3.5 rounded border-app-border bg-app-gray text-app-orange focus:ring-app-orange/50 cursor-pointer"
                  />
                </div>
                {{ t('tree.prefix.autoNumber') }}
              </label>
              <div class="px-3 pb-1 text-xs text-app-muted -mt-1">
                {{ t('tree.prefix.autoNumberHint') }}
              </div>
              <div class="border-t border-app-border my-1 mx-2"></div>
              <div class="px-3 py-2 flex items-center justify-between">
                <span class="text-sm text-app-text">{{ t('tree.prefix.paddingWidth') }}</span>
                <div class="flex items-center gap-1">
                  <button
                    v-for="w in [1, 2, 3]"
                    :key="w"
                    @click="prefixPadding = w"
                    :class="[
                      'px-2 py-0.5 text-xs rounded-md transition-colors',
                      prefixPadding === w
                        ? 'bg-app-orange text-white'
                        : 'bg-app-gray text-app-muted hover:bg-app-border hover:text-app-text'
                    ]"
                  >
                    {{ String(1).padStart(w, '0') }}
                  </button>
                </div>
              </div>
              <div class="border-t border-app-border my-1 mx-2"></div>
              <label
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div class="w-5 h-5 flex items-center justify-center">
                  <input
                    type="checkbox"
                    v-model="prefixRecursive"
                    class="w-3.5 h-3.5 rounded border-app-border bg-app-gray text-app-orange focus:ring-app-orange/50 cursor-pointer"
                  />
                </div>
                {{ t('tree.prefix.recursive') }}
              </label>
              <div class="border-t border-app-border my-1 mx-2"></div>
              <button
                @click="handleApplyPrefix"
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center text-app-orange">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                </span>
                {{ t('tree.prefix.apply') }}
              </button>
              <button
                @click="handleRemovePrefix"
                class="w-full text-left px-3 py-2 text-sm text-app-muted hover:bg-app-gray hover:text-app-text flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                    <path d="M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
                  </svg>
                </span>
                {{ t('tree.prefix.remove') }}
              </button>
            </div>
          </Transition>
        </div>
        <!-- Sort Button -->
        <div class="relative">
          <button
            @click.stop="sortMenu = !sortMenu; prefixMenu = false"
            class="no-drag text-xs px-3 py-1.5 rounded-md bg-app-gray hover:bg-app-border text-app-muted hover:text-app-text transition-all active:scale-95 flex items-center gap-1.5"
            :title="t('tree.sort.title')"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
              <path d="M3 6h18M3 12h12M3 18h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
            </svg>
            {{ t('tree.sort.title') }}
          </button>
          <!-- Sort Dropdown -->
          <Transition name="menu-spring">
            <div
              v-if="sortMenu"
              @click.stop
              class="app-flyout origin-top-right absolute right-0 top-full mt-1 z-50 border border-app-border rounded-xl py-1.5 min-w-[180px] backdrop-blur-sm"
            >
              <button
                @click="handleSort('nameAsc')"
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2 3h8M2 6h6M2 9h4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
                  </svg>
                </span>
                {{ t('tree.sort.nameAsc') }}
              </button>
              <button
                @click="handleSort('nameDesc')"
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M2 9h8M2 6h6M2 3h4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
                  </svg>
                </span>
                {{ t('tree.sort.nameDesc') }}
              </button>
              <div class="border-t border-app-border my-1 mx-2"></div>
              <button
                @click="handleSort('childrenDesc')"
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M6 2v8M3 7l3 3 3-3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
                {{ t('tree.sort.childrenDesc') }}
              </button>
              <button
                @click="handleSort('childrenAsc')"
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M6 10V2M3 5l3-3 3 3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
                {{ t('tree.sort.childrenAsc') }}
              </button>
              <div class="border-t border-app-border my-1 mx-2"></div>
              <button
                @click="handleSort('foldersFirst')"
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
              >
                <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                    <path d="M1 3h4l1-1h4a1 1 0 011 1v7a1 1 0 01-1 1H2a1 1 0 01-1-1V3z" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
                {{ t('tree.sort.foldersFirst') }}
              </button>
              <div class="border-t border-app-border my-1 mx-2"></div>
              <label
                @click.stop
                class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors cursor-pointer"
              >
                <div class="w-5 h-5 flex items-center justify-center">
                  <input
                    type="checkbox"
                    v-model="sortRecursive"
                    class="w-3.5 h-3.5 rounded border-app-border bg-app-gray text-app-orange focus:ring-app-orange/50 cursor-pointer"
                  />
                </div>
                {{ t('tree.sort.recursive') }}
              </label>
            </div>
          </Transition>
        </div>
        <!-- Add Bin Button -->
        <button
          @click="addRootBin"
          class="no-drag text-xs px-3 py-1.5 rounded-md bg-app-gray hover:bg-app-border text-app-muted hover:text-app-text transition-all active:scale-95 flex items-center gap-1.5"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M5 4h6l2 2h8a1 1 0 011 1v11a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M12 11v6M9 14h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
          {{ t('tree.addBin') }}
        </button>
      </div>
    </div>

    <!-- Tree -->
    <div class="flex-1 overflow-auto p-4" @mousedown="startMarquee">
      <div v-if="bins.length === 0" class="flex items-center justify-center h-full">
        <button
          @click="templateName && addRootBin()"
          class="group text-center cursor-pointer transition-all hover:scale-[1.03] active:scale-[0.98] disabled:cursor-default disabled:hover:scale-100"
          :disabled="!templateName"
        >
          <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-app-gray/50 flex items-center justify-center transition-colors group-hover:bg-app-gray">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" class="text-app-muted">
              <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <p class="text-sm text-app-muted mb-1">
            {{ templateName ? t('tree.empty') : t('tree.noSelection') }}
          </p>
          <p v-if="templateName" class="text-xs text-app-muted/60 group-hover:text-app-muted transition-colors">
            {{ t('tree.hint') }}
          </p>
        </button>
      </div>

      <div v-else class="space-y-0.5" @click="handleCanvasClick">
        <TreeNode
          v-for="(node, index) in bins"
          :key="index"
          :node="node"
          :depth="0"
          :path="[index]"
          :drag-state="dragState"
          :is-selected="isSelected([index])"
          :selected-paths="selectedPaths"
          :pending-rename-path="pendingRenamePath"
          :is-expanded="isPathExpanded([index])"
          :expanded-paths="expandedPaths"
          @update="(path, updater) => updateNode(path, updater)"
          @delete="deleteNode"
          @add-child="addChild"
          @add-sibling="handleAddSibling"
          @duplicate="duplicateNode"
          @context-menu="showContextMenu"
          @drag-start="handleDragStart"
          @drag-end="handleDrop"
          @node-click="handleNodeClick"
          @rename-done="pendingRenamePath = null"
          @toggle-expand="toggleNodeExpand"
        />
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="marquee"
        class="pointer-events-none fixed z-[9998] border border-app-orange bg-app-orange/15"
        :style="{
          left: Math.min(marquee.startX, marquee.currentX) + 'px',
          top: Math.min(marquee.startY, marquee.currentY) + 'px',
          width: Math.abs(marquee.currentX - marquee.startX) + 'px',
          height: Math.abs(marquee.currentY - marquee.startY) + 'px',
        }"
      ></div>
    </Teleport>

    <!-- Drag Ghost -->
    <Teleport to="body">
      <div
        v-if="dragGhost"
        :style="{
          left: dragGhost.x + 'px',
          top: dragGhost.y + 'px',
          boxShadow: '0 18px 36px -24px rgb(var(--app-shadow-strong) / 0.45)',
        }"
        class="drag-ghost fixed z-[9999] pointer-events-none px-3 py-1.5 bg-app-dark border border-app-orange rounded-lg text-sm text-app-text"
      >
        {{ dragGhost.name }}
      </div>
    </Teleport>

    <!-- Context Menu -->
    <Teleport to="body">
      <Transition name="menu-spring">
        <div
          v-if="contextMenu"
          :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
          class="app-flyout origin-top-left fixed z-50 border border-app-border rounded-xl py-1.5 min-w-[160px] backdrop-blur-sm"
          @click.stop
        >
          <button
            v-if="contextMenu.path === null"
            @click="handleContextAction('addRoot')"
            class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
          >
            <span class="w-5 h-5 flex items-center justify-center text-app-orange">
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </span>
            {{ t('tree.contextMenu.addRoot') }}
          </button>
          <template v-if="contextMenu.path !== null">
            <button
              @click="handleContextAction('addChild')"
              class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
            >
              <span class="w-5 h-5 flex items-center justify-center text-app-orange">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M6 1v10M1 6h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                </svg>
              </span>
              {{ t('tree.contextMenu.addChild') }}
            </button>
            <button
              @click="handleContextAction('rename')"
              class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
            >
              <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M8.5 1.5l2 2L4 10H2v-2l6.5-6.5z" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              {{ t('tree.contextMenu.rename') }}
            </button>
            <button
              @click="handleContextAction('duplicate')"
              class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray flex items-center gap-3 transition-colors"
            >
              <span class="w-5 h-5 flex items-center justify-center text-app-muted">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <rect x="3" y="3" width="7" height="7" rx="1" stroke="currentColor" stroke-width="1.2"/>
                  <path d="M2 9V2h7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
              {{ t('tree.contextMenu.duplicate') }}
            </button>
            <div class="border-t border-app-border my-1 mx-2"></div>
            <div class="px-3 py-2">
              <div class="text-xs text-app-muted mb-2">
                {{ t('tree.contextMenu.color') }}
                <span v-if="contextMenu.path && isSelected(contextMenu.path) && getSelectedCount() > 1" class="text-app-orange">
                  ({{ getSelectedCount() }})
                </span>
              </div>
              <div class="flex gap-1.5">
                <button
                  v-for="color in predefinedColors"
                  :key="color"
                  @click="changeNodeColor(contextMenu.path, color)"
                  class="w-6 h-6 rounded-full border-2 transition-all hover:scale-110"
                  :class="getNodeColor(contextMenu.path) === color ? 'border-app-text' : 'border-transparent'"
                  :style="{ backgroundColor: color }"
                ></button>
                <button
                  @click="changeNodeColor(contextMenu.path, null)"
                  class="w-6 h-6 rounded-full border-2 border-app-border hover:border-app-text/50 transition-all flex items-center justify-center"
                  :title="t('tree.colorPicker.reset')"
                >
                  <svg width="10" height="10" viewBox="0 0 12 12" fill="none" class="text-app-muted">
                    <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                  </svg>
                </button>
              </div>
            </div>
            <div class="border-t border-app-border my-1 mx-2"></div>
            <button
              @click="handleContextAction('delete')"
              class="w-full text-left px-3 py-2 text-sm text-app-error hover:bg-app-error/10 flex items-center gap-3 transition-colors"
            >
              <span class="w-5 h-5 flex items-center justify-center">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
                </svg>
              </span>
              {{ t('tree.contextMenu.delete') }}
            </button>
          </template>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
