<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useI18n } from '../i18n'
import type { BinNode } from '@shared/types'
import TreeNode from './TreeNode.vue'
import { useDragDrop } from '../composables/useDragDrop'
import { useSelection } from '../composables/useSelection'

const { t } = useI18n()

const props = defineProps<{
  bins: BinNode[]
  templateName: string | null
}>()

const emit = defineEmits<{
  update: [bins: BinNode[]]
  apply: []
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

watch(prefixEnabled, v => localStorage.setItem('prefixEnabled', String(v)))
watch(prefixPadding, v => localStorage.setItem('prefixPadding', String(v)))
watch(prefixRecursive, v => localStorage.setItem('prefixRecursive', String(v)))

const PREFIX_RE = /^\d+_/

const { dragState, dragGhost, startDrag } = useDragDrop()
const { selectedPaths, isSelected, selectNode, selectAll, clearSelection, getSelectedCount, getSelectedPaths, setBins } = useSelection()

function updateNode(path: number[], updater: (node: BinNode) => BinNode) {
  const newBins = JSON.parse(JSON.stringify(props.bins))
  if (path.length === 0) return

  let current = newBins
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]].children
  }
  const lastIndex = path[path.length - 1]
  current[lastIndex] = updater(current[lastIndex])

  emit('update', newBins)
}

function deleteNode(path: number[]) {
  const newBins = JSON.parse(JSON.stringify(props.bins))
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
  
  clearSelection()
  emit('update', newBins)
  
  // Use requestAnimationFrame to ensure DOM is updated
  if (selectPath) {
    requestAnimationFrame(() => {
      selectNode(selectPath!)
    })
  }
}

function addChild(path: number[]) {
  const newBins = JSON.parse(JSON.stringify(props.bins))

  let current = newBins
  for (let i = 0; i < path.length; i++) {
    current = current[path[i]].children
  }
  const newIndex = current.length
  const baseName = t('tree.newBin')
  current.push({ name: prefixEnabled.value ? `${String(newIndex + 1).padStart(prefixPadding.value, '0')}_${baseName}` : baseName, children: [] })

  if (prefixEnabled.value) {
    current.forEach((node, i) => {
      const clean = node.name.replace(PREFIX_RE, '')
      node.name = `${String(i + 1).padStart(prefixPadding.value, '0')}_${clean}`
    })
  }

  emit('update', newBins)
  
  // Use requestAnimationFrame to ensure DOM is updated
  requestAnimationFrame(() => {
    pendingRenamePath.value = [...path, newIndex]
  })
}

function addRootBin() {
  const newBins = JSON.parse(JSON.stringify(props.bins))
  const newIndex = newBins.length
  const baseName = t('tree.newBin')
  newBins.push({ name: prefixEnabled.value ? `${String(newIndex + 1).padStart(prefixPadding.value, '0')}_${baseName}` : baseName, children: [] })

  if (prefixEnabled.value) {
    newBins.forEach((node, i) => {
      const clean = node.name.replace(PREFIX_RE, '')
      node.name = `${String(i + 1).padStart(prefixPadding.value, '0')}_${clean}`
    })
  }
  
  emit('update', newBins)
  
  // Use requestAnimationFrame to ensure DOM is updated
  requestAnimationFrame(() => {
    pendingRenamePath.value = [newIndex]
  })
}

function duplicateNode(path: number[]) {
  const newBins = JSON.parse(JSON.stringify(props.bins))
  if (path.length === 0) return

  let current = newBins
  for (let i = 0; i < path.length - 1; i++) {
    current = current[path[i]].children
  }
  const lastIndex = path[path.length - 1]
  const clone = JSON.parse(JSON.stringify(current[lastIndex]))
  clone.name = clone.name + t('tree.copySuffix')
  current.splice(lastIndex + 1, 0, clone)

  emit('update', newBins)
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

function handleDrop() {
  if (!dragState.sourcePath || !dragState.dropPosition) return

  const newBins = JSON.parse(JSON.stringify(props.bins))
  const sourceNode = removeNodeAtPath(newBins, dragState.sourcePath)
  if (!sourceNode) return

  if (dragState.dropPosition === 'root') {
    newBins.push(sourceNode)
  } else if (dragState.targetPath) {
    if (dragState.dropPosition === 'inside') {
      const targetNode = getNodeAtPath(newBins, dragState.targetPath)
      if (targetNode) {
        targetNode.children.push(sourceNode)
      }
    } else if (dragState.dropPosition === 'before') {
      insertNodeAtPath(newBins, dragState.targetPath, sourceNode)
    } else if (dragState.dropPosition === 'after') {
      const targetPath = [...dragState.targetPath]
      targetPath[targetPath.length - 1]++
      insertNodeAtPath(newBins, targetPath, sourceNode)
    }
  }

  emit('update', newBins)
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
  selectNode(path, { ctrl: isCtrl, shift: isShift })
}

function handleAddSibling(path: number[]) {
  if (path.length === 0) {
    addRootBin()
    return
  }
  
  const parentPath = path.slice(0, -1)
  const newBins = JSON.parse(JSON.stringify(props.bins))
  
  let current = newBins
  for (let i = 0; i < parentPath.length; i++) {
    current = current[parentPath[i]].children
  }
  
  const siblingIndex = path[path.length - 1] + 1
  current.splice(siblingIndex, 0, { name: t('tree.newBin'), children: [] })
  
  emit('update', newBins)
  
  // Use requestAnimationFrame to ensure DOM is updated
  requestAnimationFrame(() => {
    pendingRenamePath.value = [...parentPath, siblingIndex]
  })
}

function getFirstSelectedPath(): number[] | null {
  const paths = Array.from(selectedPaths.value).map(key => key.split('-').map(Number))
  return paths.length > 0 ? paths[0] : null
}

function getParentPath(path: number[]): number[] | null {
  if (path.length <= 1) return null
  return path.slice(0, -1)
}

// Get all visible paths in order (for navigation)
function getVisiblePaths(): number[][] {
  const paths: number[][] = []
  
  function collectPaths(nodes: BinNode[], currentPath: number[]) {
    for (let i = 0; i < nodes.length; i++) {
      const path = [...currentPath, i]
      paths.push(path)
      if (nodes[i].children.length > 0 && isPathExpanded(path)) {
        collectPaths(nodes[i].children, path)
      }
    }
  }
  
  collectPaths(props.bins, [])
  return paths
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
  
  // Ctrl/Cmd + A: Select all
  if (isMeta && event.key === 'a') {
    event.preventDefault()
    selectAll(props.bins)
    return
  }

  // Escape: Clear selection
  if (event.key === 'Escape') {
    clearSelection()
    return
  }

  // Cmd + N: New root folder
  if (isMeta && !event.shiftKey && event.key === 'n') {
    event.preventDefault()
    addRootBin()
    return
  }

  // Cmd + Shift + N: New child folder
  if (isMeta && event.shiftKey && (event.key === 'N' || event.key === 'n')) {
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

  // Space: Start rename selected folder
  if (event.key === ' ') {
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
  if (!selectedPath) {
    // If nothing selected, select first item on arrow down/right or S/D
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 's' || event.key === 'd') {
      event.preventDefault()
      if (props.bins.length > 0) {
        selectNode([0])
      }
    }
    return
  }

  const visiblePaths = getVisiblePaths()
  const currentIndex = visiblePaths.findIndex(p => p.join('-') === selectedPath.join('-'))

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
  // Click on empty area clears selection
  if ((event.target as HTMLElement).closest('[data-tree-canvas]') && 
      !(event.target as HTMLElement).closest('[data-tree-path]')) {
    clearSelection()
  }
}

// Watch for bins changes and update selection state
watch(() => props.bins, (newBins) => {
  setBins(newBins)
}, { immediate: true })

function showContextMenu(e: MouseEvent, path: number[] | null) {
  e.preventDefault()
  // If right-clicking on a node that's not selected, select it first
  if (path && !isSelected(path)) {
    selectNode(path)
  }
  contextMenu.value = { x: e.clientX, y: e.clientY, path }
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
  const newBins = sortNodes(JSON.parse(JSON.stringify(props.bins)), mode, sortRecursive.value)
  emit('update', newBins)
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
  const newBins = addPrefix(JSON.parse(JSON.stringify(props.bins)), prefixPadding.value, prefixRecursive.value)
  emit('update', newBins)
  prefixMenu.value = false
}

function handleRemovePrefix() {
  if (props.bins.length === 0) return
  const newBins = removePrefix(JSON.parse(JSON.stringify(props.bins)), prefixRecursive.value)
  emit('update', newBins)
  prefixMenu.value = false
}

function getNodeColor(path: number[]): string | null {
  const node = getNodeAtPath(props.bins, path)
  return node?.color || null
}

function changeNodeColor(path: number[], color: string | null) {
  const newBins = JSON.parse(JSON.stringify(props.bins))
  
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
  
  emit('update', newBins)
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
    <div class="px-4 py-3 border-b border-app-border flex items-center justify-between">
      <div class="flex items-center gap-2">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" class="text-app-muted">
          <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span class="text-xs font-semibold text-app-muted uppercase tracking-wider">
          {{ templateName || t('tree.noTemplate') }}
        </span>
        <span v-if="bins.length > 0" class="text-[10px] text-app-muted bg-app-gray px-1.5 py-0.5 rounded-full font-mono">
          {{ bins.length }}
        </span>
        <span v-if="getSelectedCount() > 0" class="text-[10px] text-app-orange bg-app-orange/20 px-1.5 py-0.5 rounded-full font-mono">
          {{ t('tree.selected', { count: getSelectedCount() }) }}
        </span>
      </div>
      <div v-if="templateName" class="flex items-center gap-1.5">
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
          <Transition
            enter-active-class="transition duration-100 ease-out"
            enter-from-class="scale-95 opacity-0"
            enter-to-class="scale-100 opacity-100"
            leave-active-class="transition duration-75 ease-in"
            leave-from-class="scale-100 opacity-100"
            leave-to-class="scale-95 opacity-0"
          >
            <div
              v-if="prefixMenu"
              @click.stop
              class="app-flyout absolute left-0 top-full mt-1 z-50 border border-app-border rounded-xl py-1.5 min-w-[220px] backdrop-blur-sm"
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
          <Transition
            enter-active-class="transition duration-100 ease-out"
            enter-from-class="scale-95 opacity-0"
            enter-to-class="scale-100 opacity-100"
            leave-active-class="transition duration-75 ease-in"
            leave-from-class="scale-100 opacity-100"
            leave-to-class="scale-95 opacity-0"
          >
            <div
              v-if="sortMenu"
              @click.stop
              class="app-flyout absolute right-0 top-full mt-1 z-50 border border-app-border rounded-xl py-1.5 min-w-[180px] backdrop-blur-sm"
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
    <div class="flex-1 overflow-auto p-4">
      <div v-if="bins.length === 0" class="flex items-center justify-center h-full">
        <div class="text-center">
          <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-app-gray/50 flex items-center justify-center">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" class="text-app-muted">
              <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <p class="text-sm text-app-muted mb-1">
            {{ templateName ? t('tree.empty') : t('tree.noSelection') }}
          </p>
          <p v-if="templateName" class="text-xs text-app-muted/60">
            {{ t('tree.hint') }}
          </p>
        </div>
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

    <!-- Drag Ghost -->
    <Teleport to="body">
      <div
        v-if="dragGhost"
        :style="{
          left: dragGhost.x + 'px',
          top: dragGhost.y + 'px',
          boxShadow: '0 18px 36px -24px rgb(var(--app-shadow-strong) / 0.45)',
        }"
        class="fixed z-[9999] pointer-events-none px-3 py-1.5 bg-app-dark border border-app-orange rounded-lg text-sm text-app-text"
      >
        {{ dragGhost.name }}
      </div>
    </Teleport>

    <!-- Context Menu -->
    <Teleport to="body">
      <Transition
        enter-active-class="transition duration-100 ease-out"
        enter-from-class="scale-95 opacity-0"
        enter-to-class="scale-100 opacity-100"
        leave-active-class="transition duration-75 ease-in"
        leave-from-class="scale-100 opacity-100"
        leave-to-class="scale-95 opacity-0"
      >
        <div
          v-if="contextMenu"
          :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
          class="app-flyout fixed z-50 border border-app-border rounded-xl py-1.5 min-w-[160px] backdrop-blur-sm"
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
