<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import TreeCanvas from './TreeCanvas.vue'
import { useI18n } from '../i18n'
import {
  allocateSegmentFrames,
  formatDurationSeconds,
  getResolveMarkerColorHex,
  insertMaterialPlanSegment,
  normalizeSegmentRatios,
  RESOLVE_MARKER_PALETTE,
  resizeAdjacentSegments,
} from '@shared/material-planning'
import type {
  ApplyTimelinePlanRequest,
  CreateMaterialBinsRequest,
  MaterialPlanSegment,
  MaterialTemplateNode,
  MaterialTimelinePlan,
  ResolveTimelineInfo,
} from '@shared/types'

const props = defineProps<{
  selectedTemplate: string | null
  selectedNodes: MaterialTemplateNode[]
  plans: MaterialTimelinePlan[]
  resolveConnected: boolean
  busy: boolean
  timelineInfo: ResolveTimelineInfo
}>()

const emit = defineEmits<{
  updateNodes: [nodes: MaterialTemplateNode[]]
  updatePlans: [plans: MaterialTimelinePlan[]]
  createMaterialBins: [request: CreateMaterialBinsRequest]
  applyMarkers: [request: ApplyTimelinePlanRequest]
  refreshTimeline: []
  primaryActionState: [state: { enabled: boolean; label: string }]
}>()

const { t } = useI18n()

const parentBinName = ref('')
const selectedPlanId = ref<string | null>(null)
const isCreatingPlan = ref(false)
const newPlanName = ref('')
const draggingHandleIndex = ref<number | null>(null)
const dragBounds = ref<{ left: number; width: number } | null>(null)
const draggingSegmentIndex = ref<number | null>(null)
const dropSegmentIndex = ref<number | null>(null)
const splitRatio = ref(Number(localStorage.getItem('materialPlanning.splitRatio')) || 0.44)
const colorMenu = ref<{ segmentId: string; x: number; y: number } | null>(null)
const resizingPanels = ref(false)

const selectedPlan = computed(() => props.plans.find((plan) => plan.id === selectedPlanId.value) ?? null)
const normalizedSegments = computed(() => normalizeSegmentRatios(selectedPlan.value?.segments ?? []))

const frameSegments = computed(() => {
  if (props.timelineInfo.startFrame === null || props.timelineInfo.totalFrames === null) {
    return []
  }

  return allocateSegmentFrames(
    normalizedSegments.value,
    props.timelineInfo.startFrame,
    props.timelineInfo.totalFrames,
  )
})

const canCreateBins = computed(() => {
  return props.resolveConnected
    && !!props.selectedTemplate
    && props.selectedNodes.length > 0
    && parentBinName.value.trim().length > 0
    && !props.busy
  })

const canApplyMarkers = computed(() => {
  return props.resolveConnected
    && !!props.selectedTemplate
    && normalizedSegments.value.length > 0
    && !!props.timelineInfo.timelineName
    && !props.busy
  })

watch([() => props.selectedTemplate, () => props.plans] as const, () => {
  if (!props.plans.some((plan) => plan.id === selectedPlanId.value)) {
    selectedPlanId.value = props.plans[0]?.id ?? null
  }
}, { immediate: true, deep: true })

watch(
  () => props.selectedTemplate,
  (templateName) => {
    if (templateName && (parentBinName.value.trim().length === 0 || parentBinName.value.endsWith(`_${t('materialPlanning.defaultParentSuffix')}`))) {
      parentBinName.value = `${templateName}_${t('materialPlanning.defaultParentSuffix')}`
    }
  },
  { immediate: true },
)

watch(
  canCreateBins,
  (enabled) => {
    emit('primaryActionState', {
      enabled,
      label: t('materialPlanning.materialBins.createAction'),
    })
  },
  { immediate: true },
)

function onCreateBins() {
  if (!props.selectedTemplate) {
    return
  }

  emit('createMaterialBins', {
    templateName: props.selectedTemplate,
    parentBinName: parentBinName.value.trim(),
    nodes: JSON.parse(JSON.stringify(props.selectedNodes)),
  })
}

function onApplyMarkers() {
  if (!props.selectedTemplate || !selectedPlan.value) {
    return
  }

  emit('applyMarkers', {
    templateName: props.selectedTemplate,
    levelMode: 'root',
    segments: JSON.parse(JSON.stringify(normalizedSegments.value)),
    overwriteExisting: true,
    markerColor: '',
  })
}

function createPlanId() {
  return typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : `plan-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function createSegmentId() {
  return `segment-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function startCreatePlan() {
  newPlanName.value = ''
  isCreatingPlan.value = true
}

function createPlan() {
  if (!props.selectedTemplate) return
  const name = newPlanName.value.trim()
  if (!name) return
  const now = new Date().toISOString()
  const plan: MaterialTimelinePlan = {
    id: createPlanId(),
    name,
    templateName: props.selectedTemplate,
    segments: [],
    createdAt: now,
    updatedAt: now,
  }
  emit('updatePlans', [...props.plans, plan])
  selectedPlanId.value = plan.id
  isCreatingPlan.value = false
}

function deleteSelectedPlan() {
  if (!selectedPlan.value) return
  const nextPlans = props.plans.filter((plan) => plan.id !== selectedPlan.value?.id)
  selectedPlanId.value = nextPlans[0]?.id ?? null
  emit('updatePlans', nextPlans)
}

function commitSegments(segments: MaterialPlanSegment[]) {
  if (!selectedPlan.value) return
  const now = new Date().toISOString()
  emit('updatePlans', props.plans.map((plan) => plan.id === selectedPlan.value?.id
    ? { ...plan, segments: normalizeSegmentRatios(segments), updatedAt: now }
    : plan))
}

function getSourcePath(path: number[]): string[] {
  const names: string[] = []
  let nodes = props.selectedNodes
  for (const index of path) {
    const node = nodes[index]
    if (!node) break
    names.push(node.name)
    nodes = node.children
  }
  return names
}

function onExternalDrop(node: MaterialTemplateNode, path: number[], clientX: number) {
  if (!selectedPlan.value) return
  const bar = document.querySelector<HTMLElement>('[data-material-timeline-drop]')
  const rect = bar?.getBoundingClientRect()
  const position = rect ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 1
  let cursor = 0
  let insertionIndex = normalizedSegments.value.length
  for (let index = 0; index < normalizedSegments.value.length; index += 1) {
    cursor += normalizedSegments.value[index].ratio
    if (position <= cursor) {
      insertionIndex = index + (position > cursor - normalizedSegments.value[index].ratio / 2 ? 1 : 0)
      break
    }
  }
  commitSegments(insertMaterialPlanSegment(normalizedSegments.value, {
    id: createSegmentId(),
    name: node.name,
    color: node.color || RESOLVE_MARKER_PALETTE[normalizedSegments.value.length % RESOLVE_MARKER_PALETTE.length].name,
    ratio: 0,
    sourcePath: getSourcePath(path),
  }, insertionIndex))
}

function onGlobalDragEnd(event: Event) {
  const customEvent = event as CustomEvent<{ node?: MaterialTemplateNode; path?: number[]; clientX?: number; clientY?: number }>
  const detail = customEvent.detail
  if (!detail?.node || !Array.isArray(detail.path)) return
  const target = document.elementFromPoint(detail.clientX ?? 0, detail.clientY ?? 0)?.closest('[data-material-timeline-drop]')
  if (target) {
    onExternalDrop(detail.node, detail.path, detail.clientX ?? 0)
  }
}

function triggerPrimaryAction() {
  if (canCreateBins.value) {
    onCreateBins()
  }
}

function startResize(event: MouseEvent, index: number) {
  const container = (event.currentTarget as HTMLElement).closest('[data-plan-bar]')
  if (!(container instanceof HTMLElement)) {
    return
  }

  draggingHandleIndex.value = index
  const rect = container.getBoundingClientRect()
  dragBounds.value = { left: rect.left, width: rect.width }
  window.addEventListener('mousemove', handleResizeMove)
  window.addEventListener('mouseup', stopResize)
}

function handleResizeMove(event: MouseEvent) {
  if (draggingHandleIndex.value === null || !dragBounds.value) {
    return
  }

  const index = draggingHandleIndex.value
  const bounds = dragBounds.value
  const normalized = normalizedSegments.value
  let cumulativeLeft = 0
  for (let i = 0; i < index; i += 1) {
    cumulativeLeft += normalized[i].ratio
  }

  const pairTotal = normalized[index].ratio + normalized[index + 1].ratio
  const cursorRatio = (event.clientX - bounds.left) / bounds.width
  const nextLeftRatio = cursorRatio - cumulativeLeft
  commitSegments(resizeAdjacentSegments(normalized, index, nextLeftRatio))
}

function stopResize() {
  draggingHandleIndex.value = null
  dragBounds.value = null
  window.removeEventListener('mousemove', handleResizeMove)
  window.removeEventListener('mouseup', stopResize)
}

function openColorMenu(event: MouseEvent, segmentId: string) {
  event.preventDefault()
  // Keep the menu inside the viewport
  colorMenu.value = {
    segmentId,
    x: Math.max(4, Math.min(event.clientX, window.innerWidth - 180)),
    y: Math.max(4, Math.min(event.clientY, window.innerHeight - 240)),
  }
}

function setSegmentColor(segmentId: string, colorName: string) {
  commitSegments(normalizedSegments.value.map((segment) =>
    segment.id === segmentId
      ? { ...segment, color: colorName }
      : segment,
  ))
  colorMenu.value = null
}

function deleteSegment(segmentId: string) {
  commitSegments(normalizedSegments.value.filter((segment) => segment.id !== segmentId))
}

function startSegmentReorder(event: MouseEvent, index: number) {
  if ((event.target as HTMLElement).closest('button')) return
  draggingSegmentIndex.value = index
  window.addEventListener('mousemove', handleSegmentReorder)
  window.addEventListener('mouseup', stopSegmentReorder)
}

function handleSegmentReorder(event: MouseEvent) {
  const bar = document.querySelector<HTMLElement>('[data-material-timeline-drop]')
  if (draggingSegmentIndex.value === null || !bar) return
  const rect = bar.getBoundingClientRect()
  const position = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
  let cursor = 0
  dropSegmentIndex.value = normalizedSegments.value.length - 1
  normalizedSegments.value.forEach((segment, index) => {
    cursor += segment.ratio
    if (position <= cursor) dropSegmentIndex.value = index
  })
}

function stopSegmentReorder() {
  if (draggingSegmentIndex.value !== null && dropSegmentIndex.value !== null && draggingSegmentIndex.value !== dropSegmentIndex.value) {
    const next = [...normalizedSegments.value]
    const [segment] = next.splice(draggingSegmentIndex.value, 1)
    next.splice(dropSegmentIndex.value, 0, segment)
    commitSegments(next)
  }
  draggingSegmentIndex.value = null
  dropSegmentIndex.value = null
  window.removeEventListener('mousemove', handleSegmentReorder)
  window.removeEventListener('mouseup', stopSegmentReorder)
}

function handleWindowClick() {
  colorMenu.value = null
}

function startPanelResize() {
  resizingPanels.value = true
  window.addEventListener('mousemove', handlePanelResize)
  window.addEventListener('mouseup', stopPanelResize)
}

function handlePanelResize(event: MouseEvent) {
  if (!resizingPanels.value) {
    return
  }

  const viewportWidth = window.innerWidth
  const leftSidebarWidth = 256
  const availableWidth = Math.max(320, viewportWidth - leftSidebarWidth)
  const offsetX = event.clientX - leftSidebarWidth
  const nextRatio = Math.min(0.72, Math.max(0.28, offsetX / availableWidth))
  splitRatio.value = nextRatio
  localStorage.setItem('materialPlanning.splitRatio', String(nextRatio))
}

function stopPanelResize() {
  resizingPanels.value = false
  window.removeEventListener('mousemove', handlePanelResize)
  window.removeEventListener('mouseup', stopPanelResize)
}

defineExpose({
  triggerPrimaryAction,
})

onBeforeUnmount(() => {
  stopResize()
  stopSegmentReorder()
  stopPanelResize()
  window.removeEventListener('click', handleWindowClick)
  document.removeEventListener('resolve-bins:drag-end', onGlobalDragEnd)
})

document.addEventListener('resolve-bins:drag-end', onGlobalDragEnd)

watch(colorMenu, (value) => {
  if (value) {
    window.setTimeout(() => window.addEventListener('click', handleWindowClick, { once: true }), 0)
  }
})
</script>

<template>
  <div class="flex flex-1 min-h-0 bg-app-black">
    <div class="flex-1 min-w-0 flex gap-0">
      <div class="min-h-0" :style="{ width: `calc(${(splitRatio * 100).toFixed(2)}% - 4px)` }">
        <TreeCanvas
          :bins="selectedNodes"
          :template-name="selectedTemplate"
          external-drop-target="[data-material-timeline-drop]"
          @update="emit('updateNodes', $event)"
          @external-drop="onExternalDrop"
        />
      </div>
      <div
        class="w-2 flex-shrink-0 cursor-col-resize bg-app-border/40 hover:bg-app-orange/60 transition-colors"
        @mousedown.prevent="startPanelResize"
      ></div>

      <div class="min-h-0 overflow-y-auto flex-1">
        <div class="p-5 space-y-5">
          <section class="rounded-xl border border-app-border bg-app-dark/60 p-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <h2 class="text-sm font-semibold text-app-text">{{ t('materialPlanning.title') }}</h2>
                <p class="text-xs text-app-muted mt-1">{{ t('materialPlanning.subtitle') }}</p>
              </div>
              <button
                class="no-drag px-3 py-1.5 text-xs rounded-lg bg-app-gray hover:bg-app-gray/80 text-app-text transition-colors"
                @click="emit('refreshTimeline')"
              >
                {{ t('materialPlanning.refreshTimeline') }}
              </button>
            </div>

            <div class="grid grid-cols-2 gap-3 mt-4 text-xs">
              <div class="rounded-lg bg-app-gray/60 px-3 py-2">
                <div class="text-app-muted">{{ t('materialPlanning.timeline.project') }}</div>
                <div class="text-app-text mt-1 truncate">{{ props.timelineInfo.projectName || '--' }}</div>
              </div>
              <div class="rounded-lg bg-app-gray/60 px-3 py-2">
                <div class="text-app-muted">{{ t('materialPlanning.timeline.timeline') }}</div>
                <div class="text-app-text mt-1 truncate">{{ props.timelineInfo.timelineName || '--' }}</div>
              </div>
              <div class="rounded-lg bg-app-gray/60 px-3 py-2">
                <div class="text-app-muted">{{ t('materialPlanning.timeline.frames') }}</div>
                <div class="text-app-text mt-1">
                  {{ props.timelineInfo.startFrame ?? '--' }} - {{ props.timelineInfo.endFrame ?? '--' }}
                </div>
              </div>
              <div class="rounded-lg bg-app-gray/60 px-3 py-2">
                <div class="text-app-muted">{{ t('materialPlanning.timeline.duration') }}</div>
                <div class="text-app-text mt-1">
                  {{ props.timelineInfo.totalFrames ?? '--' }}f / {{ formatDurationSeconds(props.timelineInfo.durationSeconds) }}
                </div>
              </div>
            </div>

            <p v-if="props.timelineInfo.error" class="mt-3 text-xs text-app-error">{{ props.timelineInfo.error }}</p>
          </section>

          <section class="rounded-xl border border-app-border bg-app-dark/60 p-4 space-y-3">
            <div>
              <h3 class="text-sm font-semibold text-app-text">{{ t('materialPlanning.materialBins.title') }}</h3>
              <p class="text-xs text-app-muted mt-1">{{ t('materialPlanning.materialBins.hint') }}</p>
            </div>

            <label class="block">
              <span class="text-xs text-app-muted">{{ t('materialPlanning.materialBins.parentName') }}</span>
              <input
                v-model="parentBinName"
                class="w-full mt-1 bg-app-gray text-app-text text-sm px-3 py-2 rounded-lg border border-app-border focus:border-app-orange transition-colors"
                :placeholder="t('materialPlanning.materialBins.placeholder')"
              />
            </label>

            <button
              class="no-drag px-4 py-2 text-sm font-semibold rounded-lg transition-colors"
              :class="canCreateBins ? 'bg-app-orange text-white hover:bg-app-orange-dark' : 'bg-app-gray text-app-muted opacity-50 cursor-not-allowed'"
              :disabled="!canCreateBins"
              @click="onCreateBins"
            >
              {{ t('materialPlanning.materialBins.createAction') }}
            </button>
          </section>

          <section class="rounded-xl border border-app-border bg-app-dark/60 p-4 space-y-4">
            <div class="flex items-start justify-between gap-3">
              <div>
                <h3 class="text-sm font-semibold text-app-text">{{ t('materialPlanning.timelinePlan.title') }}</h3>
                <p class="text-xs text-app-muted mt-1">{{ t('materialPlanning.timelinePlan.hint') }}</p>
              </div>
              <button
                class="no-drag w-8 h-8 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-border text-app-muted hover:text-app-orange transition-colors"
                :title="t('materialPlanning.timelinePlan.newStructure')"
                @click="startCreatePlan"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
                </svg>
              </button>
            </div>

            <div v-if="isCreatingPlan" class="flex gap-2">
              <input
                v-model="newPlanName"
                class="min-w-0 flex-1 bg-app-gray text-app-text text-sm px-3 py-2 rounded-lg border border-app-border focus:border-app-orange"
                :placeholder="t('materialPlanning.timelinePlan.structurePlaceholder')"
                @keydown.enter="createPlan"
                @keydown.escape="isCreatingPlan = false"
              />
              <button class="no-drag px-3 py-2 text-xs font-semibold rounded-lg bg-app-orange text-white" @click="createPlan">
                {{ t('common.create') }}
              </button>
            </div>

            <div v-if="props.plans.length > 0" class="flex gap-2">
              <select v-model="selectedPlanId" class="min-w-0 flex-1 bg-app-gray text-app-text text-sm px-3 py-2 rounded-lg border border-app-border">
                <option v-for="plan in props.plans" :key="plan.id" :value="plan.id">{{ plan.name }}</option>
              </select>
              <button
                class="no-drag w-9 h-9 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-error/20 text-app-muted hover:text-app-error transition-colors"
                :title="t('materialPlanning.timelinePlan.deleteStructure')"
                @click="deleteSelectedPlan"
              >
                <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4h10M6 4V2.5h4V4M4.5 4l.7 9h5.6l.7-9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
              </button>
            </div>

            <div v-if="!selectedPlan" class="rounded-xl border border-dashed border-app-border bg-app-gray/30 px-4 py-8 text-center">
              <p class="text-sm text-app-text">{{ t('materialPlanning.timelinePlan.noStructure') }}</p>
              <p class="text-xs text-app-muted mt-1">{{ t('materialPlanning.timelinePlan.noStructureHint') }}</p>
            </div>

            <div v-else class="space-y-3">
              <div class="flex items-center justify-between text-xs text-app-muted">
                <span>{{ t('materialPlanning.timelinePlan.segmentCount', { count: normalizedSegments.length }) }}</span>
                <span>{{ t('materialPlanning.timelinePlan.totalLabel') }}</span>
              </div>

              <div
                data-plan-bar
                data-material-timeline-drop
                class="relative h-20 rounded-xl overflow-hidden border border-app-border bg-app-gray/60 flex"
              >
                <template v-if="normalizedSegments.length > 0">
                  <div
                    v-for="(segment, index) in normalizedSegments"
                    :key="segment.id"
                    class="group relative h-full min-w-[44px] flex items-center justify-center px-2 text-[11px] font-medium text-white cursor-grab active:cursor-grabbing"
                    :class="{ 'ring-2 ring-white/80 z-10': dropSegmentIndex === index && draggingSegmentIndex !== null }"
                    :style="{ width: `${segment.ratio * 100}%`, backgroundColor: getResolveMarkerColorHex(segment.color) }"
                    @contextmenu="openColorMenu($event, segment.id)"
                    @mousedown="startSegmentReorder($event, index)"
                  >
                    <div class="text-center leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] max-w-full">
                      <div class="truncate">{{ segment.name }}</div>
                      <div class="opacity-90">{{ (segment.ratio * 100).toFixed(1) }}%</div>
                    </div>

                    <button
                      class="absolute top-1 right-1 w-5 h-5 hidden group-hover:flex items-center justify-center rounded bg-black/20 hover:bg-black/35 text-white"
                      :title="t('materialPlanning.timelinePlan.deleteSegment')"
                      @mousedown.stop
                      @click.stop="deleteSegment(segment.id)"
                    >
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
                    </button>

                    <button
                      v-if="index < normalizedSegments.length - 1"
                      class="absolute right-0 top-0 h-full w-3 -mr-1.5 cursor-col-resize bg-white/15 hover:bg-white/30 transition-colors"
                      @mousedown.prevent="startResize($event, index)"
                    ></button>
                  </div>
                </template>
                <div v-else class="w-full h-full flex items-center justify-center text-xs text-app-muted">
                  {{ t('materialPlanning.timelinePlan.emptyStructure') }}
                </div>
              </div>

              <Transition name="menu-spring">
                <div
                  v-if="colorMenu"
                  class="app-flyout origin-top-left fixed z-50 border border-app-border rounded-xl p-2 w-44"
                  :style="{ left: `${colorMenu.x}px`, top: `${colorMenu.y}px` }"
                  @click.stop
                >
                  <div class="text-[10px] uppercase tracking-wider text-app-muted px-1 pb-2">
                    {{ t('materialPlanning.timelinePlan.segmentColor') }}
                  </div>
                  <div class="grid grid-cols-4 gap-1.5">
                    <button
                      v-for="color in RESOLVE_MARKER_PALETTE"
                      :key="color.name"
                      class="w-8 h-8 rounded-lg border border-white/10 hover:scale-105 transition-transform"
                      :style="{ backgroundColor: color.hex }"
                      :title="color.name"
                      @click="setSegmentColor(colorMenu.segmentId, color.name)"
                    ></button>
                  </div>
                </div>
              </Transition>

              <div class="rounded-xl border border-app-border overflow-hidden">
                <div class="grid grid-cols-[minmax(0,1fr)_92px_110px] bg-app-gray/60 text-[11px] uppercase tracking-wider text-app-muted">
                  <div class="px-3 py-2">{{ t('materialPlanning.table.category') }}</div>
                  <div class="px-3 py-2">{{ t('materialPlanning.table.ratio') }}</div>
                  <div class="px-3 py-2">{{ t('materialPlanning.table.frames') }}</div>
                </div>
                <div v-if="frameSegments.length === 0" class="px-3 py-6 text-sm text-app-muted text-center">
                  {{ t('materialPlanning.timelinePlan.emptyStructure') }}
                </div>
                <div v-else class="divide-y divide-app-border">
                  <div
                    v-for="segment in frameSegments"
                    :key="segment.id"
                    class="grid grid-cols-[minmax(0,1fr)_92px_110px] items-center text-sm"
                  >
                    <div class="px-3 py-2 min-w-0 flex items-center gap-2">
                      <span class="w-2.5 h-2.5 rounded-full flex-shrink-0" :style="{ backgroundColor: getResolveMarkerColorHex(segment.color) }"></span>
                      <span class="truncate">{{ segment.name }}</span>
                    </div>
                    <div class="px-3 py-2 text-app-muted">{{ (segment.ratio * 100).toFixed(1) }}%</div>
                    <div class="px-3 py-2 text-app-muted">{{ segment.durationFrames }}f</div>
                  </div>
                </div>
              </div>
            </div>

            <button
              class="no-drag px-4 py-2 text-sm font-semibold rounded-lg transition-colors"
              :class="canApplyMarkers ? 'bg-app-orange text-white hover:bg-app-orange-dark' : 'bg-app-gray text-app-muted opacity-50 cursor-not-allowed'"
              :disabled="!canApplyMarkers"
              @click="onApplyMarkers"
            >
              {{ t('materialPlanning.timelinePlan.applyAction') }}
            </button>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>
