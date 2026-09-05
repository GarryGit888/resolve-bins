<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import TemplateList from './TemplateList.vue'
import TreeCanvas from './TreeCanvas.vue'
import { useI18n } from '../i18n'
import {
  allocateSegmentFrames,
  extractMaterialSegments,
  formatDurationSeconds,
  getResolveMarkerColorHex,
  normalizeSegmentRatios,
  RESOLVE_MARKER_PALETTE,
  reconcileMaterialPlanSegments,
  resizeAdjacentSegments,
} from '@shared/material-planning'
import type {
  ApplyTimelinePlanRequest,
  CreateMaterialBinsRequest,
  MaterialPlanLevelMode,
  MaterialPlanSegment,
  MaterialTemplateNode,
  MaterialTemplatesData,
  ResolveTimelineInfo,
} from '@shared/types'

const props = defineProps<{
  templates: MaterialTemplatesData
  selectedTemplate: string | null
  selectedNodes: MaterialTemplateNode[]
  resolveConnected: boolean
  busy: boolean
  timelineInfo: ResolveTimelineInfo
}>()

const emit = defineEmits<{
  selectTemplate: [name: string]
  createTemplate: [name: string]
  deleteTemplate: [name: string]
  renameTemplate: [oldName: string, newName: string]
  createFromPreset: [name: string, bins: MaterialTemplateNode[]]
  updateNodes: [nodes: MaterialTemplateNode[]]
  createMaterialBins: [request: CreateMaterialBinsRequest]
  applyMarkers: [request: ApplyTimelinePlanRequest]
  refreshTimeline: []
  primaryActionState: [state: { enabled: boolean; label: string }]
}>()

const { t } = useI18n()

const parentBinName = ref('')
const levelMode = ref<MaterialPlanLevelMode>('root')
const levelNumber = ref(1)
const planSegments = ref<MaterialPlanSegment[]>([])
const draggingHandleIndex = ref<number | null>(null)
const dragBounds = ref<{ left: number; width: number } | null>(null)
const splitRatio = ref(Number(localStorage.getItem('materialPlanning.splitRatio')) || 0.44)
const colorMenu = ref<{ segmentId: string; x: number; y: number } | null>(null)
const resizingPanels = ref(false)

const materialPresets = computed(() => [
  {
    key: 'event',
    name: t('materialPlanning.presets.event'),
    icon: '🎤',
    bins: [
      { name: t('materialPlanning.examples.establishing'), color: '#54A0FF', children: [] },
      { name: t('materialPlanning.examples.mainScene'), color: '#FF8A3D', children: [] },
      { name: t('materialPlanning.examples.guest'), color: '#2ED573', children: [] },
      { name: t('materialPlanning.examples.details'), color: '#A55EEA', children: [] },
    ],
  },
  {
    key: 'interview',
    name: t('materialPlanning.presets.interview'),
    icon: '🎙️',
    bins: [
      { name: t('materialPlanning.examples.intro'), color: '#FF8A3D', children: [] },
      { name: t('materialPlanning.examples.host'), color: '#54A0FF', children: [] },
      { name: t('materialPlanning.examples.broll'), color: '#45E6F8', children: [] },
      { name: t('materialPlanning.examples.outro'), color: '#FF4757', children: [] },
    ],
  },
])

const levelOptions = computed(() => {
  const options = [{ label: t('materialPlanning.levelModes.root'), value: 'root' as const }]
  options.push({ label: t('materialPlanning.levelModes.level'), value: 'level' as const })
  options.push({ label: t('materialPlanning.levelModes.leaf'), value: 'leaf' as const })
  return options
})

const segmentSources = computed(() => {
  const zeroBasedLevel = Math.max(0, levelNumber.value - 1)
  return extractMaterialSegments(
    props.selectedNodes,
    levelMode.value,
    levelMode.value === 'level' ? zeroBasedLevel : undefined,
  )
})

const normalizedSegments = computed(() => normalizeSegmentRatios(planSegments.value))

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

watch(
  [segmentSources, () => props.selectedTemplate] as const,
  ([sources]) => {
    planSegments.value = reconcileMaterialPlanSegments(sources, planSegments.value)
  },
  { immediate: true },
)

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
  if (!props.selectedTemplate) {
    return
  }

  emit('applyMarkers', {
    templateName: props.selectedTemplate,
    levelMode: levelMode.value,
    level: levelMode.value === 'level' ? Math.max(0, levelNumber.value - 1) : undefined,
    segments: JSON.parse(JSON.stringify(normalizedSegments.value)),
    overwriteExisting: true,
    markerColor: '',
  })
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
  const normalized = normalizeSegmentRatios(planSegments.value)
  let cumulativeLeft = 0
  for (let i = 0; i < index; i += 1) {
    cumulativeLeft += normalized[i].ratio
  }

  const pairTotal = normalized[index].ratio + normalized[index + 1].ratio
  const cursorRatio = (event.clientX - bounds.left) / bounds.width
  const nextLeftRatio = cursorRatio - cumulativeLeft
  planSegments.value = resizeAdjacentSegments(normalized, index, nextLeftRatio)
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
  planSegments.value = planSegments.value.map((segment) =>
    segment.id === segmentId
      ? { ...segment, color: colorName }
      : segment,
  )
  colorMenu.value = null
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
  stopPanelResize()
  window.removeEventListener('click', handleWindowClick)
})

watch(colorMenu, (value) => {
  if (value) {
    window.setTimeout(() => window.addEventListener('click', handleWindowClick, { once: true }), 0)
  }
})
</script>

<template>
  <div class="flex flex-1 min-h-0 bg-app-black">
    <div class="w-64 flex-shrink-0 bg-app-dark border-r border-app-border flex flex-col">
      <TemplateList
        :templates="templates"
        :selected="selectedTemplate"
        :import-enabled="false"
        i18n-key-prefix="materialTemplates"
        :presets="materialPresets"
        @select="emit('selectTemplate', $event)"
        @create="emit('createTemplate', $event)"
        @delete="emit('deleteTemplate', $event)"
        @rename="(oldName, newName) => emit('renameTemplate', oldName, newName)"
        @create-from-preset="(name, bins) => emit('createFromPreset', name, bins as MaterialTemplateNode[])"
      />
    </div>

    <div class="flex-1 min-w-0 flex gap-0">
      <div class="min-h-0" :style="{ width: `calc(${(splitRatio * 100).toFixed(2)}% - 4px)` }">
        <TreeCanvas
          :bins="selectedNodes"
          :template-name="selectedTemplate"
          @update="emit('updateNodes', $event)"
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
            <div>
              <h3 class="text-sm font-semibold text-app-text">{{ t('materialPlanning.timelinePlan.title') }}</h3>
              <p class="text-xs text-app-muted mt-1">{{ t('materialPlanning.timelinePlan.hint') }}</p>
            </div>

            <div class="grid grid-cols-[1fr_auto] gap-3 items-end">
              <label class="block">
                <span class="text-xs text-app-muted">{{ t('materialPlanning.timelinePlan.levelMode') }}</span>
                <select v-model="levelMode" class="w-full mt-1 bg-app-gray text-app-text text-sm px-3 py-2 rounded-lg border border-app-border">
                  <option v-for="option in levelOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
              </label>

              <label v-if="levelMode === 'level'" class="block">
                <span class="text-xs text-app-muted">{{ t('materialPlanning.timelinePlan.levelNumber') }}</span>
                <input
                  v-model.number="levelNumber"
                  type="number"
                  min="1"
                  class="w-24 mt-1 bg-app-gray text-app-text text-sm px-3 py-2 rounded-lg border border-app-border"
                />
              </label>
            </div>

            <div class="space-y-3">
              <div class="flex items-center justify-between text-xs text-app-muted">
                <span>{{ t('materialPlanning.timelinePlan.segmentCount', { count: normalizedSegments.length }) }}</span>
                <span>{{ t('materialPlanning.timelinePlan.totalLabel') }}</span>
              </div>

              <div
                data-plan-bar
                class="relative h-16 rounded-xl overflow-hidden border border-app-border bg-app-gray/60 flex"
              >
                <template v-if="normalizedSegments.length > 0">
                  <div
                    v-for="(segment, index) in normalizedSegments"
                    :key="segment.id"
                    class="relative h-full min-w-[44px] flex items-center justify-center px-2 text-[11px] font-medium text-white"
                    :style="{ width: `${segment.ratio * 100}%`, backgroundColor: getResolveMarkerColorHex(segment.color) }"
                    @contextmenu="openColorMenu($event, segment.id)"
                  >
                    <div class="text-center leading-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] max-w-full">
                      <div class="truncate">{{ segment.name }}</div>
                      <div class="opacity-90">{{ (segment.ratio * 100).toFixed(1) }}%</div>
                    </div>

                    <button
                      v-if="index < normalizedSegments.length - 1"
                      class="absolute right-0 top-0 h-full w-3 -mr-1.5 cursor-col-resize bg-white/15 hover:bg-white/30 transition-colors"
                      @mousedown.prevent="startResize($event, index)"
                    ></button>
                  </div>
                </template>
                <div v-else class="w-full h-full flex items-center justify-center text-xs text-app-muted">
                  {{ t('materialPlanning.timelinePlan.empty') }}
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
                  {{ t('materialPlanning.timelinePlan.empty') }}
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
