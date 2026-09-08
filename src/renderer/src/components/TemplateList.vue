<script setup lang="ts">
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useI18n } from '../i18n'
import type { BinNode, FolderImportData, MaterialTemplateNode, MaterialTemplatesData, TemplatesData } from '@shared/types'

const { t } = useI18n()

type TemplatePreset = {
  key: string
  name: string
  icon: string
  bins: BinNode[] | MaterialTemplateNode[]
}

const props = withDefaults(defineProps<{
  templates: TemplatesData | MaterialTemplatesData
  selected: string | null
  importEnabled?: boolean
  i18nKeyPrefix?: 'templates' | 'materialTemplates'
  presets?: TemplatePreset[]
}>(), {
  importEnabled: true,
  i18nKeyPrefix: 'templates',
  presets: undefined,
})

const emit = defineEmits<{
  select: [name: string]
  create: [name: string]
  delete: [name: string]
  rename: [oldName: string, newName: string]
  createFromPreset: [name: string, bins: BinNode[] | MaterialTemplateNode[]]
  importFolder: [folders: FolderImportData[]]
}>()

const isCreating = ref(false)
const newTemplateName = ref('')
const createError = ref('')
const editingName = ref<string | null>(null)
const editValue = ref('')
const showPresets = ref(false)
const isDragOver = ref(false)
const isImporting = ref(false)

const defaultPresets = computed<TemplatePreset[]>(() => [
  {
    key: 'youtubeVlog',
    name: t('templates.presets.youtubeVlog'),
    icon: '🎬',
    bins: [
      { name: '01_Footage', children: [
        { name: 'A_Cam', children: [] },
        { name: 'B_Cam', children: [] },
        { name: 'Audio', children: [] },
      ]},
      { name: '02_Assets', children: [
        { name: 'Titles', children: [] },
        { name: 'SFX', children: [] },
        { name: 'BGM', children: [] },
      ]},
      { name: '03_Timelines', children: [] },
      { name: '04_Exports', children: [] },
    ],
  },
  {
    key: 'shortFilm',
    name: t('templates.presets.shortFilm'),
    icon: '🎭',
    bins: [
      { name: '01_Pre-Production', children: [
        { name: 'Script', children: [] },
        { name: 'Storyboard', children: [] },
      ]},
      { name: '02_Production', children: [
        { name: 'Scene_01', children: [] },
        { name: 'Scene_02', children: [] },
        { name: 'Scene_03', children: [] },
      ]},
      { name: '03_Post', children: [
        { name: 'VFX', children: [] },
        { name: 'Color', children: [] },
        { name: 'Sound', children: [] },
      ]},
      { name: '04_Deliverables', children: [] },
    ],
  },
  {
    key: 'commercial',
    name: t('templates.presets.commercial'),
    icon: '📺',
    bins: [
      { name: '01_Client_Assets', children: [
        { name: 'Brand', children: [] },
        { name: 'Footage', children: [] },
      ]},
      { name: '02_Production', children: [
        { name: 'Raw', children: [] },
        { name: 'Selects', children: [] },
      ]},
      { name: '03_Post', children: [
        { name: 'Edit', children: [] },
        { name: 'Graphics', children: [] },
        { name: 'Audio', children: [] },
      ]},
      { name: '04_Approvals', children: [] },
      { name: '05_Final', children: [] },
    ],
  },
  {
    key: 'musicVideo',
    name: t('templates.presets.musicVideo'),
    icon: '🎵',
    bins: [
      { name: '01_Audio', children: [
        { name: 'Master', children: [] },
        { name: 'Stems', children: [] },
      ]},
      { name: '02_Performance', children: [
        { name: 'Wide', children: [] },
        { name: 'Close_Up', children: [] },
        { name: 'Detail', children: [] },
      ]},
      { name: '03_Narrative', children: [
        { name: 'Scene_A', children: [] },
        { name: 'Scene_B', children: [] },
      ]},
      { name: '04_Graphics', children: [] },
      { name: '05_Exports', children: [] },
    ],
  },
])

const presets = computed(() => props.presets ?? defaultPresets.value)
const keyPrefix = computed(() => props.i18nKeyPrefix)

function startCreate() {
  showPresets.value = false
  isCreating.value = true
  newTemplateName.value = ''
  createError.value = ''
  setTimeout(() => {
    const input = document.getElementById('new-template-input') as HTMLInputElement
    input?.focus()
  }, 50)
}

function confirmCreate() {
  const name = newTemplateName.value.trim()
  if (!name) {
    isCreating.value = false
    createError.value = ''
    return
  }
  if (props.templates[name]) {
    createError.value = t(`${keyPrefix}.nameExists`)
    return
  }
  emit('create', name)
  isCreating.value = false
  createError.value = ''
  newTemplateName.value = ''
}

function cancelCreate() {
  isCreating.value = false
  newTemplateName.value = ''
  createError.value = ''
}

function togglePresets() {
  isCreating.value = false
  showPresets.value = !showPresets.value
}

function loadPreset(preset: { name: string; bins: BinNode[] }) {
  let name = preset.name
  if (props.templates[name]) {
    name = name + ' ' + new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })
  }
  emit('createFromPreset', name, JSON.parse(JSON.stringify(preset.bins)))
  showPresets.value = false
}

function startRename(name: string) {
  editingName.value = name
  editValue.value = name
  setTimeout(() => {
    const input = document.getElementById('edit-template-input') as HTMLInputElement
    input?.focus()
    input?.select()
  }, 50)
}

function confirmRename() {
  if (editingName.value && editValue.value.trim()) {
    emit('rename', editingName.value, editValue.value.trim())
  }
  editingName.value = null
  editValue.value = ''
}

function cancelRename() {
  editingName.value = null
  editValue.value = ''
}

function handleDelete(name: string) {
  pendingDelete.value = name
}

const pendingDelete = ref<string | null>(null)
const cancelDeleteBtn = ref<HTMLButtonElement | null>(null)

function confirmDelete() {
  const name = pendingDelete.value
  pendingDelete.value = null
  if (name) {
    emit('delete', name)
  }
}

function cancelDelete() {
  pendingDelete.value = null
}

watch(pendingDelete, (value) => {
  if (value) {
    document.body.setAttribute('data-modal-open', 'true')
    nextTick(() => cancelDeleteBtn.value?.focus())
  } else {
    document.body.removeAttribute('data-modal-open')
  }
})

onBeforeUnmount(() => {
  document.body.removeAttribute('data-modal-open')
})

// Enter must not commit while an IME composition is active (typing Chinese/Japanese)
function isImeComposing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229
}

function onCreateInputKeydown(event: KeyboardEvent) {
  if (isImeComposing(event)) return
  if (event.key === 'Enter') {
    confirmCreate()
  } else if (event.key === 'Escape') {
    cancelCreate()
  }
}

function onRenameInputKeydown(event: KeyboardEvent) {
  if (isImeComposing(event)) return
  if (event.key === 'Enter') {
    confirmRename()
  } else if (event.key === 'Escape') {
    cancelRename()
  }
}

function handleDragEnter(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  isDragOver.value = true
}

function handleDragOver(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'copy'
  }
}

function handleDragLeave(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = e.clientX
  const y = e.clientY
  if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
    isDragOver.value = false
  }
}

async function handleDrop(e: DragEvent) {
  e.preventDefault()
  e.stopPropagation()
  isDragOver.value = false

  if (!props.importEnabled) {
    return
  }

  const files = e.dataTransfer?.files
  if (!files || files.length === 0) return

  const folders: { name: string; bins: BinNode[] }[] = []
  isImporting.value = true

  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      try {
        const filePath = window.electronAPI.fs.getPathForFile(file)
        if (filePath) {
          const bins = await window.electronAPI.fs.readFolder(filePath)
          if (bins.length > 0) {
            folders.push({ name: file.name, bins })
          }
        }
      } catch (err) {
        // Not a folder, skip
      }
    }

    if (folders.length > 0) {
      emit('importFolder', folders)
    }
  } finally {
    isImporting.value = false
  }
}

async function importLocalFolders() {
  if (!props.importEnabled) {
    return
  }

  isImporting.value = true
  try {
    const folders = await window.electronAPI.fs.selectFolders()
    if (folders.length > 0) {
      emit('importFolder', folders)
    }
  } finally {
    isImporting.value = false
  }
}

const templateNames = () => Object.keys(props.templates)
</script>

<template>
  <div
    class="flex-1 flex flex-col relative min-h-0"
    @dragenter="handleDragEnter"
    @dragover="handleDragOver"
    @dragleave="handleDragLeave"
    @drop="handleDrop"
  >
    <!-- Drag Overlay -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isDragOver"
        class="absolute inset-0 z-50 bg-app-orange/10 border-2 border-dashed border-app-orange rounded-lg flex flex-col items-center justify-center pointer-events-none"
      >
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" class="text-app-orange mb-3">
          <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M12 11v6M9 14l3 3 3-3" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <p class="text-sm font-medium text-app-orange">{{ t(`${keyPrefix}.import.dropHere`) }}</p>
        <p class="text-xs text-app-orange/70 mt-1">{{ t(`${keyPrefix}.import.dropHint`) }}</p>
      </div>
    </Transition>

    <!-- Importing Indicator -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="isImporting"
        class="absolute inset-0 z-50 bg-app-dark/80 backdrop-blur-sm flex flex-col items-center justify-center"
      >
        <div class="w-8 h-8 border-2 border-app-orange border-t-transparent rounded-full animate-spin mb-3"></div>
        <p class="text-sm text-app-text">{{ t(`${keyPrefix}.import.importing`) }}</p>
      </div>
    </Transition>

    <!-- Header -->
    <div class="px-3 py-3 border-t border-b border-app-border flex items-center justify-between">
      <span class="text-xs font-semibold text-app-muted uppercase tracking-wider">{{ t(`${keyPrefix}.header`) }}</span>
      <div class="flex items-center gap-0.5">
        <!-- Preset Button -->
        <button
          @click="togglePresets"
          class="no-drag w-7 h-7 flex items-center justify-center rounded-md transition-all active:scale-90"
          :class="showPresets ? 'bg-app-orange text-white' : 'hover:bg-app-gray text-app-muted hover:text-app-text'"
          :title="t(`${keyPrefix}.loadPreset`)"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <rect x="1" y="1" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.3"/>
            <rect x="8" y="1" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.3"/>
            <rect x="1" y="8" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.3"/>
            <rect x="8" y="8" width="5" height="5" rx="1" stroke="currentColor" stroke-width="1.3"/>
          </svg>
        </button>
        <button
          v-if="importEnabled"
          @click="importLocalFolders"
          class="no-drag w-7 h-7 flex items-center justify-center rounded-md hover:bg-app-gray text-app-muted hover:text-app-orange transition-all active:scale-90"
          :title="t(`${keyPrefix}.import.selectFolders`)"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M1 2.25h3.3l1.1 1.5h6.6c.6 0 1 .4 1 1v6.75c0 .6-.4 1-1 1H2c-.6 0-1-.4-1-1v-8.25c0-.6.4-1 1-1Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>
            <path d="M7 6.75v3.5M5.6 8.85 7 10.25l1.4-1.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <!-- New Template Button -->
        <button
          @click="startCreate"
          class="no-drag w-7 h-7 flex items-center justify-center rounded-md hover:bg-app-gray text-app-muted hover:text-app-orange transition-all active:scale-90"
          :title="t(`${keyPrefix}.newEmpty`)"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
            <path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    </div>

    <!-- Presets Panel -->
    <Transition name="slide-spring">
      <div v-if="showPresets" class="border-b border-app-border bg-app-gray/30">
        <div class="p-2 space-y-0.5">
          <p class="text-[10px] text-app-muted uppercase tracking-wider px-2 py-1">{{ t(`${keyPrefix}.quickStart`) }}</p>
          <button
            v-for="preset in presets"
            :key="preset.key"
            @click="loadPreset(preset)"
            class="w-full text-left px-3 py-2 text-sm text-app-text hover:bg-app-gray rounded-lg flex items-center gap-3 transition-colors"
          >
            <span class="text-base">{{ preset.icon }}</span>
            <span>{{ preset.name }}</span>
          </button>
        </div>
      </div>
    </Transition>

    <!-- List -->
    <div class="flex-1 overflow-y-auto py-1">
      <!-- New Template Input -->
      <Transition name="slide-spring">
        <div v-if="isCreating" class="px-3 py-1.5">
          <input
            id="new-template-input"
            v-model="newTemplateName"
            @keydown="onCreateInputKeydown"
            @blur="confirmCreate"
            @input="createError = ''"
            :placeholder="t(`${keyPrefix}.placeholder`)"
            class="w-full bg-app-gray text-app-text text-sm px-3 py-2 rounded-lg border outline-none transition-colors"
            :class="createError ? 'border-app-error' : 'border-app-border focus:border-app-orange'"
          />
          <p v-if="createError" class="mt-1 text-[11px] text-app-error">{{ createError }}</p>
        </div>
      </Transition>

      <!-- Template Items -->
      <div
        v-for="name in templateNames()"
        :key="name"
        @click="emit('select', name)"
        @dblclick="startRename(name)"
        class="group relative px-3 py-2 cursor-pointer flex items-center hover:bg-app-gray/50 transition-colors mx-1 rounded-lg"
        :class="{ 'bg-app-gray/40': selected === name }"
      >
        <!-- Selection Indicator -->
        <div
          v-if="selected === name"
          class="absolute left-0 top-1.5 bottom-1.5 w-[3px] bg-app-orange rounded-r-full"
        ></div>

        <!-- Icon -->
        <div class="w-5 h-5 flex items-center justify-center mr-2.5 flex-shrink-0">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            :class="selected === name ? 'text-app-orange' : 'text-app-muted'"
          >
            <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>

        <!-- Name -->
        <div class="flex-1 min-w-0">
          <input
            v-if="editingName === name"
            id="edit-template-input"
            v-model="editValue"
            @keydown="onRenameInputKeydown"
            @blur="confirmRename"
            class="w-full bg-app-gray text-app-text text-sm px-2 py-0.5 rounded border border-app-orange outline-none"
            @click.stop
          />
          <span v-else class="text-sm truncate block" :class="selected === name ? 'text-app-text' : 'text-app-text/80'">
            {{ name }}
          </span>
        </div>

        <!-- Delete Button -->
        <button
          v-if="editingName !== name"
          @click.stop="handleDelete(name)"
          class="no-drag opacity-0 group-hover:opacity-100 ml-1 w-6 h-6 flex items-center justify-center rounded-md hover:bg-app-error/20 text-app-muted hover:text-app-error transition-all"
          :title="t(`${keyPrefix}.delete`)"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
        </button>
      </div>

      <!-- Empty State -->
      <div v-if="templateNames().length === 0 && !isCreating" class="px-3 py-12 text-center">
        <div class="w-14 h-14 mx-auto mb-4 rounded-2xl bg-app-gray/50 flex items-center justify-center">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" class="text-app-muted">
            <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <p class="text-sm text-app-muted mb-1">{{ t(`${keyPrefix}.noTemplates`) }}</p>
        <p class="text-xs text-app-muted/60">{{ t(`${keyPrefix}.noTemplatesHint`) }}</p>
      </div>
    </div>

    <!-- Footer -->
    <div class="px-3 py-2 border-t border-app-border">
      <p class="text-[10px] text-app-muted/60 text-center">
        {{ t(`${keyPrefix}.count`, { count: templateNames().length, s: templateNames().length !== 1 ? 's' : '' }) }}
      </p>
    </div>

    <!-- Delete Confirmation Dialog -->
    <Teleport to="body">
      <Transition name="overlay-spring">
        <div
          v-if="pendingDelete"
          class="fixed inset-0 z-[150] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6"
          @click.self="cancelDelete"
          @keydown.escape.prevent="cancelDelete"
        >
          <div class="app-flyout w-full max-w-sm border border-app-border rounded-2xl bg-app-dark overflow-hidden">
            <div class="p-5">
              <div class="flex items-start gap-3">
                <div class="w-9 h-9 rounded-xl bg-app-error/15 text-app-error flex items-center justify-center flex-shrink-0">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <path d="M2 4h12M5.5 4V2.5h5V4M4 4l0.7 9a1 1 0 001 0.9h4.6a1 1 0 001-0.9L12 4M6.5 7v3.5M9.5 7v3.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </div>
                <div class="min-w-0">
                  <h3 class="text-sm font-semibold text-app-text leading-5">
                    {{ t(`${keyPrefix}.deleteConfirm`, { name: pendingDelete }) }}
                  </h3>
                  <p class="mt-1.5 text-xs text-app-muted break-all">{{ pendingDelete }}</p>
                </div>
              </div>
            </div>
            <div class="px-5 py-3.5 border-t border-app-border bg-app-gray/20 flex justify-end gap-2">
              <button
                ref="cancelDeleteBtn"
                type="button"
                @click="cancelDelete"
                class="no-drag px-3.5 py-2 text-xs rounded-lg bg-app-gray hover:bg-app-border text-app-text transition-all active:scale-95"
              >
                {{ t('common.cancel') }}
              </button>
              <button
                type="button"
                @click="confirmDelete"
                class="no-drag px-3.5 py-2 text-xs font-semibold rounded-lg bg-app-error text-white hover:brightness-110 transition-all active:scale-95"
              >
                {{ t(`${keyPrefix}.delete`) }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
