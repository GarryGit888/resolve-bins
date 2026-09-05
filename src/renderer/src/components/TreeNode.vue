<script setup lang="ts">
import { ref, nextTick, onMounted, onUnmounted, computed, watch } from 'vue'
import { useI18n } from '../i18n'
import type { BinNode } from '@shared/types'
import type { DragState } from '../composables/useDragDrop'

const { t } = useI18n()

const props = defineProps<{
  node: BinNode
  depth: number
  path: number[]
  dragState: DragState
  isSelected?: boolean
  selectedPaths?: Set<string>
  pendingRenamePath?: number[] | null
  isExpanded?: boolean
  expandedPaths?: Set<string>
}>()

const emit = defineEmits<{
  update: [path: number[], updater: (node: BinNode) => BinNode]
  delete: [path: number[]]
  addChild: [path: number[]]
  addSibling: [path: number[]]
  duplicate: [path: number[]]
  contextMenu: [e: MouseEvent, path: number[]]
  dragStart: [e: MouseEvent, path: number[], node: BinNode]
  dragEnd: []
  nodeClick: [path: number[], event: MouseEvent]
  renameDone: []
  toggleExpand: [path: number[]]
}>()

const isEditing = ref(false)
const editValue = ref('')
const isHovered = ref(false)
const nodeRef = ref<HTMLElement | null>(null)

// Use prop if provided, otherwise default to true
const localExpanded = ref(true)
const isExpandedState = computed(() => props.isExpanded !== undefined ? props.isExpanded : localExpanded.value)

const folderColor = computed(() => props.node.color || '#FF8A3D')

const isDragTarget = computed(() => {
  if (!props.dragState.targetPath || !props.path) return false
  return isSamePath(props.dragState.targetPath, props.path)
})

const dropIndicator = computed(() => {
  if (!isDragTarget.value) return null
  return props.dragState.dropPosition
})

const isDraggingSource = computed(() => {
  if (!props.dragState.sourcePath || !props.path) return false
  return isSamePath(props.dragState.sourcePath, props.path)
})

function isSamePath(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  return a.every((v, i) => v === b[i])
}

function startRename() {
  isEditing.value = true
  editValue.value = props.node.name
  nextTick(() => {
    const input = document.getElementById(`node-input-${props.path.join('-')}`) as HTMLInputElement
    input?.focus()
    input?.select()
  })
}

function confirmRename(createSibling = false) {
  const name = editValue.value.trim()
  if (name && name !== props.node.name) {
    emit('update', props.path, (node) => ({ ...node, name }))
  }
  isEditing.value = false
  
  if (createSibling && props.path.length > 0) {
    emit('addSibling', props.path)
  }
}

function cancelRename() {
  isEditing.value = false
}

function toggleExpand() {
  if (props.node.children.length > 0) {
    emit('toggleExpand', props.path)
  }
}

function handleContextMenu(e: MouseEvent) {
  e.stopPropagation()
  emit('contextMenu', e, props.path)
}

function handleMouseDown(e: MouseEvent) {
  if (isEditing.value) return
  if (e.button !== 0) return

  const startX = e.clientX
  const startY = e.clientY
  let moved = false

  const onMove = (me: MouseEvent) => {
    if (Math.abs(me.clientX - startX) > 5 || Math.abs(me.clientY - startY) > 5) {
      moved = true
      emit('dragStart', me, props.path, props.node)
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
  }

  const onUp = (me: MouseEvent) => {
    if (!moved) {
      emit('nodeClick', props.path, me)
    }
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
  }

  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

function handleChildUpdate(path: number[], updater: (node: BinNode) => BinNode) {
  emit('update', path, updater)
}

function handleChildDelete(path: number[]) {
  emit('delete', path)
}

function handleChildAdd(path: number[]) {
  emit('addChild', path)
}

function handleChildDuplicate(path: number[]) {
  emit('duplicate', path)
}

function handleChildAddSibling(path: number[]) {
  emit('addSibling', path)
}

function handleChildRenameDone() {
  emit('renameDone')
}

function handleChildToggleExpand(path: number[]) {
  emit('toggleExpand', path)
}

function handleChildContext(e: MouseEvent, path: number[]) {
  emit('contextMenu', e, path)
}

function handleChildDragStart(e: MouseEvent, path: number[], node: BinNode) {
  emit('dragStart', e, path, node)
}

function isSamePathArray(a: number[], b: number[]): boolean {
  if (a.length !== b.length) return false
  return a.every((v, i) => v === b[i])
}

function isChildSelected(path: number[]): boolean {
  return props.selectedPaths?.has(path.join('-')) ?? false
}



watch(() => props.pendingRenamePath, (newPath) => {
  if (newPath && isSamePathArray(newPath, props.path)) {
    nextTick(() => {
      startRename()
    })
  }
}, { immediate: true })

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

// Height-measured spring animation for expand/collapse (replaces the janky max-height transition)
function onChildrenBeforeEnter(el: Element) {
  if (prefersReducedMotion.matches) return
  const container = el as HTMLElement
  container.style.height = '0px'
  container.style.opacity = '0'
}

function onChildrenEnter(el: Element, done: () => void) {
  const container = el as HTMLElement

  if (prefersReducedMotion.matches) {
    container.style.height = ''
    container.style.opacity = ''
    done()
    return
  }

  const targetHeight = container.scrollHeight
  const animation = container.animate(
    [
      { height: '0px', opacity: '0', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      { height: `${Math.round(targetHeight * 1.03)}px`, opacity: '1', offset: 0.7, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      { height: `${targetHeight}px`, opacity: '1' },
    ],
    { duration: 260 },
  )

  const finish = () => {
    container.style.height = ''
    container.style.opacity = ''
    done()
  }
  animation.onfinish = finish
  animation.oncancel = finish
}

function onChildrenLeave(el: Element, done: () => void) {
  const container = el as HTMLElement

  if (prefersReducedMotion.matches) {
    done()
    return
  }

  const animation = container.animate(
    [
      { height: `${container.scrollHeight}px`, opacity: '1' },
      { height: '0px', opacity: '0' },
    ],
    { duration: 170, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
  )
  animation.onfinish = done
  animation.oncancel = done
}
</script>

<template>
  <div class="relative">
    <!-- Drop Indicator: Before -->
    <div
      v-if="dropIndicator === 'before'"
      class="absolute left-0 right-0 h-0.5 bg-app-orange rounded-full z-10 -top-0.5"
      :style="{ marginLeft: (depth * 20 + 28) + 'px' }"
    ></div>

    <!-- Node Row -->
    <div
      ref="nodeRef"
      :data-tree-path="path.join('-')"
      class="group flex items-center gap-2 py-1.5 px-2 rounded-lg cursor-pointer transition-all duration-150"
      :class="[
        isHovered && !isDraggingSource ? 'bg-app-gray/70' : 'bg-transparent',
        isDraggingSource ? 'opacity-50' : '',
        isDragTarget && dropIndicator === 'inside' ? 'ring-1 ring-app-orange bg-app-orange/10' : '',
        isSelected ? 'bg-app-orange/20 ring-1 ring-app-orange/50' : '',
      ]"
      :style="{ paddingLeft: (depth * 20 + 8) + 'px' }"
      @mouseenter="isHovered = true"
      @mouseleave="isHovered = false"
      @mousedown="handleMouseDown"
      @dblclick="startRename"
      @contextmenu.prevent="handleContextMenu"
    >
      <!-- Expand Toggle -->
      <button
        @click.stop="toggleExpand"
        class="w-5 h-5 flex items-center justify-center flex-shrink-0 rounded transition-colors"
        :class="node.children.length > 0 ? 'text-app-muted hover:text-app-text' : 'text-transparent'"
      >
        <svg
          width="10" height="10" viewBox="0 0 10 10" fill="none"
          class="transition-transform duration-200"
          :class="{ 'rotate-90': isExpandedState }"
        >
          <path d="M3 1l4 4-4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>

      <!-- Drag Handle -->
      <div class="w-4 h-5 flex flex-col items-center justify-center gap-0.5 opacity-0 group-hover:opacity-60 transition-opacity cursor-grab active:cursor-grabbing">
        <div class="w-1 h-1 rounded-full bg-app-muted"></div>
        <div class="w-1 h-1 rounded-full bg-app-muted"></div>
        <div class="w-1 h-1 rounded-full bg-app-muted"></div>
      </div>

      <!-- Folder Icon -->
      <div class="w-5 h-5 flex items-center justify-center flex-shrink-0">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
          :style="{ color: isExpandedState ? folderColor : 'var(--app-muted)' }"
          class="transition-colors duration-150"
        >
          <path
            v-if="isExpandedState"
            d="M5 4h6l2 2h8a1 1 0 011 1v11a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z"
            fill="currentColor" opacity="0.5" stroke="currentColor" stroke-width="1.5"
          />
          <path
            v-else
            d="M5 4h6l2 2h8a1 1 0 011 1v11a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z"
            stroke="currentColor" stroke-width="1.5" fill="none"
          />
        </svg>
      </div>

      <!-- Name -->
      <input
        v-if="isEditing"
        :id="`node-input-${path.join('-')}`"
        v-model="editValue"
        @keydown.enter="confirmRename(true)"
        @keydown.escape="cancelRename"
        @blur="confirmRename(false)"
        class="flex-1 min-w-0 bg-app-gray text-app-text text-sm px-2 py-1 rounded-md border border-app-orange outline-none"
        @click.stop
      />
      <span v-else class="flex-1 min-w-0 text-sm text-app-text truncate select-none">
        {{ node.name }}
      </span>

      <!-- Action Buttons -->
      <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
        <!-- Add Child Button -->
        <button
          @click.stop="emit('addChild', path)"
          class="w-6 h-6 flex items-center justify-center rounded-md hover:bg-app-gray text-app-muted hover:text-app-orange transition-all"
          :title="t('tree.tooltip.addChild')"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M5 4h6l2 2h8a1 1 0 011 1v11a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M12 11v6M9 14h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>

        <!-- Delete Button -->
        <button
          @click.stop="emit('delete', path)"
          class="w-6 h-6 flex items-center justify-center rounded-md hover:bg-app-error/20 text-app-muted hover:text-app-error transition-all"
          :title="t('tree.tooltip.delete')"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>
      </div>

      <!-- Child Count Badge -->
      <span
        v-if="node.children.length > 0"
        class="text-[10px] text-app-muted bg-app-gray/80 px-1.5 py-0.5 rounded-full font-mono opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {{ node.children.length }}
      </span>
    </div>

    <!-- Children -->
    <Transition
      :css="false"
      @before-enter="onChildrenBeforeEnter"
      @enter="onChildrenEnter"
      @leave="onChildrenLeave"
    >
      <div v-if="isExpandedState && node.children.length > 0" class="relative overflow-hidden">
        <!-- Vertical Line -->
        <div
          class="absolute top-0 bottom-2 w-px bg-app-border/50"
          :style="{ left: (depth * 20 + 18) + 'px' }"
        ></div>

        <TreeNode
          v-for="(child, index) in node.children"
          :key="index"
          :node="child"
          :depth="depth + 1"
          :path="[...path, index]"
          :drag-state="dragState"
          :is-selected="isChildSelected([...path, index])"
          :selected-paths="selectedPaths"
          :pending-rename-path="pendingRenamePath"
          :is-expanded="!expandedPaths?.has('collapsed-' + [...path, index].join('-'))"
          :expanded-paths="expandedPaths"
          @update="handleChildUpdate"
          @delete="handleChildDelete"
          @add-child="handleChildAdd"
          @add-sibling="handleChildAddSibling"
          @duplicate="handleChildDuplicate"
          @context-menu="handleChildContext"
          @drag-start="handleChildDragStart"
          @drag-end="emit('dragEnd')"
          @node-click="(path, event) => emit('nodeClick', path, event)"
          @rename-done="handleChildRenameDone"
          @toggle-expand="handleChildToggleExpand"
        />
      </div>
    </Transition>

    <!-- Drop Indicator: After -->
    <div
      v-if="dropIndicator === 'after'"
      class="absolute left-0 right-0 h-0.5 bg-app-orange rounded-full z-10 -bottom-0.5"
      :style="{ marginLeft: (depth * 20 + 28) + 'px' }"
    ></div>
  </div>
</template>
