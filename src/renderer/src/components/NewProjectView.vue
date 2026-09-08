<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '../i18n'
import {
  buildProjectPathSegments,
  getProjectNameFromSegments,
  getProjectValueIssues,
  getParameterOptions,
  mergeProjectFormValues,
} from '@shared/project-panel'
import type { BinNode, ProjectCreateRequest, ProjectTemplatesData, ProjectVariable, TemplatesData } from '@shared/types'

const { t } = useI18n()

const props = defineProps<{
  config: ProjectTemplatesData
  busy: boolean
  currentUser: string
  templates: TemplatesData
  selectedResolveTemplate: string | null
  draftValues: Record<string, string>
  draftOutputPath: string
}>()

const emit = defineEmits<{
  generate: [request: ProjectCreateRequest]
  selectResolveTemplate: [templateName: string]
  updateDraft: [draft: { values: Record<string, string>; outputPath: string }]
}>()

const values = ref<Record<string, string>>({})
const outputPath = ref('')
const historyMenu = ref<{ parameterId: string; activeIndex: number } | null>(null)
const editingLockedParameterId = ref<string | null>(null)

const resolveTemplateNames = computed(() => Object.keys(props.templates))

const selectedResolveTemplateName = computed(() => {
  if (props.selectedResolveTemplate && props.templates[props.selectedResolveTemplate]) {
    return props.selectedResolveTemplate
  }

  const lastName = props.config.lastResolveTemplateName || ''
  if (lastName && props.templates[lastName]) {
    return lastName
  }

  return resolveTemplateNames.value[0] ?? ''
})

const selectedBins = computed<BinNode[]>(() => {
  if (!selectedResolveTemplateName.value) {
    return []
  }
  return props.templates[selectedResolveTemplateName.value] ?? []
})

const valueIssues = computed(() => getProjectValueIssues(props.config.parameters, values.value, props.config.general))
const parameterErrors = computed(() => valueIssues.value.map((issue) => issue.label))
const requiredIssues = computed(() => valueIssues.value.filter((issue) => issue.code === 'required'))
const unsafePathIssues = computed(() => valueIssues.value.filter((issue) => issue.code === 'unsafePath'))

const effectiveOutputPath = computed(() => {
  if (props.config.general.fixedOutputLocation) {
    return props.config.general.fixedOutputPath
  }
  return outputPath.value
})

const previewProjectName = computed(() => {
  return getProjectNameFromSegments(buildProjectPathSegments(
    props.config.parameters,
    values.value,
    props.config.general,
  ))
})

const templateFolderCount = computed(() => countBinNodes(selectedBins.value))

const isFormValid = computed(() => {
  return Boolean(selectedResolveTemplateName.value) && Boolean(effectiveOutputPath.value) && parameterErrors.value.length === 0
})

const formMessages = computed(() => {
  const messages: Array<{ tone: 'error' | 'warning'; text: string }> = []

  if (!selectedResolveTemplateName.value && resolveTemplateNames.value.length > 0) {
    messages.push({ tone: 'warning', text: t('projects.selectTemplateHint') })
  }

  if (!effectiveOutputPath.value) {
    messages.push({ tone: 'warning', text: t('projects.selectOutputHint') })
  }

  if (requiredIssues.value.length > 0) {
    messages.push({
      tone: 'error',
      text: t('projects.missingRequired', { fields: requiredIssues.value.map((issue) => issue.label).join(' / ') }),
    })
  }

  if (unsafePathIssues.value.length > 0) {
    messages.push({
      tone: 'error',
      text: t('projects.invalidPathValues', { fields: unsafePathIssues.value.map((issue) => issue.label).join(' / ') }),
    })
  }

  return messages
})

watch(
  () => [
    props.currentUser,
    props.config.parameters,
    props.config.general,
    props.config.lastOutputPath,
    props.draftValues,
    props.draftOutputPath,
  ] as const,
  () => {
    const nextValues = mergeProjectFormValues(
      props.draftValues,
      props.config.parameters,
      props.config.general,
      props.currentUser,
    )

    if (JSON.stringify(values.value) !== JSON.stringify(nextValues)) {
      values.value = nextValues
    }

    if (props.config.general.fixedOutputLocation) {
      if (outputPath.value !== props.config.general.fixedOutputPath) {
        outputPath.value = props.config.general.fixedOutputPath
      }
      return
    }

    const nextOutputPath = props.draftOutputPath || props.config.lastOutputPath || ''
    if (outputPath.value !== nextOutputPath) {
      outputPath.value = nextOutputPath
    }
  },
  { deep: true, immediate: true },
)

watch(
  [values, outputPath],
  ([nextValues, nextOutputPath]) => {
    emit('updateDraft', {
      values: { ...nextValues },
      outputPath: nextOutputPath,
    })
  },
  { deep: true },
)

watch(
  () => [resolveTemplateNames.value, props.selectedResolveTemplate, props.config.lastResolveTemplateName] as const,
  ([names, selectedName, lastName]) => {
    if (!names.length) {
      return
    }

    const nextSelectedName = selectedName && names.includes(selectedName)
      ? selectedName
      : lastName && names.includes(lastName)
        ? lastName
        : names[0]

    if (nextSelectedName && nextSelectedName !== props.selectedResolveTemplate) {
      emit('selectResolveTemplate', nextSelectedName)
    }
  },
  { deep: true, immediate: true },
)

function countBinNodes(nodes: BinNode[]): number {
  return nodes.reduce((count, node) => count + 1 + countBinNodes(node.children), 0)
}

function getSelectOptions(parameter: ProjectVariable): string[] {
  return getParameterOptions(parameter)
}

function historyOptions(parameter: ProjectVariable): string[] {
  return props.config.histories[parameter.key] ?? []
}

function isLockedForEditing(parameter: ProjectVariable): boolean {
  return parameter.locked
    && (parameter.type !== 'text' || editingLockedParameterId.value !== parameter.id)
}

function getFilteredHistoryOptions(parameter: ProjectVariable, query = values.value[parameter.key] ?? ''): string[] {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  return historyOptions(parameter).filter((option) => {
    return !normalizedQuery || option.toLocaleLowerCase().includes(normalizedQuery)
  })
}

function isHistoryMenuOpen(parameter: ProjectVariable): boolean {
  return historyMenu.value?.parameterId === parameter.id
    && getFilteredHistoryOptions(parameter).length > 0
}

function openHistoryMenu(parameter: ProjectVariable, query?: string) {
  if (!parameter.saveHistory || isLockedForEditing(parameter)) {
    return
  }

  const options = getFilteredHistoryOptions(parameter, query)
  historyMenu.value = options.length > 0
    ? { parameterId: parameter.id, activeIndex: 0 }
    : null
}

function closeHistoryMenu(parameterId?: string) {
  if (!parameterId || historyMenu.value?.parameterId === parameterId) {
    historyMenu.value = null
  }
}

function selectHistoryOption(parameter: ProjectVariable, value: string) {
  values.value[parameter.key] = value
  closeHistoryMenu(parameter.id)
}

function handleHistoryInput(parameter: ProjectVariable, value: string) {
  openHistoryMenu(parameter, value)
}

function handleHistoryKeydown(event: KeyboardEvent, parameter: ProjectVariable) {
  if (isLockedForEditing(parameter) || !parameter.saveHistory) {
    return
  }

  const options = getFilteredHistoryOptions(parameter)
  if (!options.length) {
    return
  }

  const activeIndex = historyMenu.value?.parameterId === parameter.id
    ? historyMenu.value.activeIndex
    : -1

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    historyMenu.value = {
      parameterId: parameter.id,
      activeIndex: (activeIndex + 1) % options.length,
    }
    return
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    historyMenu.value = {
      parameterId: parameter.id,
      activeIndex: activeIndex <= 0 ? options.length - 1 : activeIndex - 1,
    }
    return
  }

  if (event.key === 'Enter' && historyMenu.value?.parameterId === parameter.id) {
    event.preventDefault()
    selectHistoryOption(parameter, options[activeIndex >= 0 ? activeIndex : 0])
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    closeHistoryMenu(parameter.id)
  }
}

function startLockedParameterEdit(parameter: ProjectVariable) {
  if (!parameter.locked || parameter.type !== 'text') {
    return
  }

  editingLockedParameterId.value = parameter.id
  nextTick(() => {
    const input = document.getElementById(`project-parameter-${parameter.id}`) as HTMLInputElement | null
    input?.focus()
    input?.select()
    openHistoryMenu(parameter)
  })
}

function finishParameterEdit(parameter: ProjectVariable) {
  closeHistoryMenu(parameter.id)
  if (editingLockedParameterId.value === parameter.id) {
    editingLockedParameterId.value = null
  }
}

function binNodesToFolderNodes(nodes: BinNode[]) {
  return nodes.map((node) => ({
    name: node.name,
    children: binNodesToFolderNodes(node.children),
  }))
}

async function selectOutputPath() {
  if (props.config.general.fixedOutputLocation) {
    return
  }

  const path = await window.electronAPI.projects.selectFolder()
  if (path) {
    outputPath.value = path
  }
}

function handleGenerate() {
  if (!selectedResolveTemplateName.value || !isFormValid.value) {
    return
  }

  const timestamp = new Date().toISOString()

  emit('generate', {
    template: {
      id: selectedResolveTemplateName.value,
      name: selectedResolveTemplateName.value,
      description: '',
      icon: '📁',
      folderStructure: binNodesToFolderNodes(JSON.parse(JSON.stringify(selectedBins.value))),
      createdAt: timestamp,
      updatedAt: timestamp,
    },
    parameters: props.config.parameters,
    values: JSON.parse(JSON.stringify(values.value)),
    outputPath: effectiveOutputPath.value,
    general: props.config.general,
  })
}
</script>

<template>
  <div class="flex-1 flex flex-col bg-app-black overflow-hidden">
    <div class="flex-1 overflow-auto">
      <div class="max-w-[940px] mx-auto px-3 py-3">
        <div class="mb-2 flex items-end justify-between gap-3">
          <div>
            <p class="text-[10px] uppercase tracking-[0.18em] text-app-muted/60">{{ t('projects.header') }}</p>
            <h2 class="mt-0.5 text-[17px] leading-6 text-app-text font-semibold">{{ t('projects.generateTitle') }}</h2>
          </div>
          <p class="text-[10px] text-app-muted/80 text-right">
            {{ t('projects.compactUnifiedHint') }}
          </p>
        </div>

        <div class="app-panel rounded-xl border border-app-border overflow-hidden">
          <div class="grid grid-cols-[160px_minmax(0,1fr)] items-center gap-0 border-b border-app-border">
            <div class="px-4 py-2.5 text-sm text-app-text bg-app-gray/12">
              {{ t('projects.compactTemplateLabel') }}
            </div>
            <div class="px-3 py-2">
              <template v-if="resolveTemplateNames.length > 0">
                <select
                  :value="selectedResolveTemplateName"
                  @change="emit('selectResolveTemplate', ($event.target as HTMLSelectElement).value)"
                  class="app-input h-8 w-full rounded-md border px-3 text-sm text-app-text outline-none focus:border-app-orange"
                >
                  <option v-for="name in resolveTemplateNames" :key="name" :value="name">
                    {{ name }}
                  </option>
                </select>
              </template>
              <template v-else>
                <div class="h-8 flex items-center rounded-md border border-dashed border-app-border px-3 text-sm text-app-muted">
                  {{ t('projects.compactNoTemplateHint') }}
                </div>
              </template>
            </div>
          </div>

          <div class="grid grid-cols-[160px_minmax(0,1fr)] items-center gap-0 border-b border-app-border/70">
            <div class="px-4 py-2 text-sm text-app-text bg-app-gray/8">
              {{ t('projects.compactTemplateInfoLabel') }}
            </div>
            <div class="px-3 py-2 text-[11px] text-app-muted">
              <span v-if="selectedResolveTemplateName">
                {{ t('projects.compactTemplateInfoText', { count: templateFolderCount }) }}
              </span>
              <span v-else>
                {{ t('projects.noTemplates') }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-[220px_minmax(0,1fr)] border-b border-app-border bg-app-gray/18 text-[11px] text-app-muted">
            <div class="px-4 py-2">{{ t('projects.compactParameterHeader') }}</div>
            <div class="px-4 py-2">{{ t('projects.compactValueHeader') }}</div>
          </div>

          <div
            v-for="parameter in props.config.parameters"
            :key="parameter.id"
            class="grid grid-cols-[220px_minmax(0,1fr)] border-b border-app-border/50 last:border-b-0"
          >
            <div class="px-4 py-2 bg-app-gray/10">
              <div class="flex min-h-[30px] items-center gap-1.5 leading-[18px]">
                <span class="text-sm text-app-text">{{ parameter.label }}</span>
                <span v-if="parameter.required" class="text-app-error text-[11px]">*</span>
              </div>
            </div>

            <div class="relative px-3 py-1">
              <template v-if="parameter.type === 'select'">
                <select
                  v-model="values[parameter.key]"
                  :disabled="parameter.locked"
                  class="app-input h-[30px] w-full rounded-md border px-3 text-sm text-app-text outline-none focus:border-app-orange disabled:opacity-60"
                >
                  <option v-for="option in getSelectOptions(parameter)" :key="option" :value="option">{{ option }}</option>
                </select>
              </template>

              <template v-else>
                <input
                  :id="`project-parameter-${parameter.id}`"
                  v-model="values[parameter.key]"
                  :type="parameter.type === 'number' ? 'number' : 'text'"
                  :readonly="isLockedForEditing(parameter)"
                  :aria-readonly="isLockedForEditing(parameter)"
                  class="app-input h-[30px] w-full rounded-md border px-3 text-sm text-app-text outline-none placeholder-app-muted/45 focus:border-app-orange read-only:cursor-default read-only:opacity-60"
                  :placeholder="parameter.type === 'date' ? props.config.general.dateFormat : parameter.label"
                  @dblclick="startLockedParameterEdit(parameter)"
                  @focus="openHistoryMenu(parameter)"
                  @input="handleHistoryInput(parameter, ($event.target as HTMLInputElement).value)"
                  @keydown="handleHistoryKeydown($event, parameter)"
                  @blur="finishParameterEdit(parameter)"
                />
                <div
                  v-if="isHistoryMenuOpen(parameter)"
                  class="absolute z-20 left-3 right-3 top-[calc(100%-4px)] max-h-40 overflow-auto rounded-md border border-app-border bg-app-dark py-1 shadow-lg"
                  role="listbox"
                >
                  <button
                    v-for="(option, index) in getFilteredHistoryOptions(parameter)"
                    :key="option"
                    type="button"
                    class="block w-full px-3 py-1.5 text-left text-sm text-app-text transition-colors"
                    :class="historyMenu?.activeIndex === index ? 'bg-app-orange/15 text-app-orange' : 'hover:bg-app-gray/70'"
                    role="option"
                    :aria-selected="historyMenu?.activeIndex === index"
                    @mousedown.prevent
                    @click="selectHistoryOption(parameter, option)"
                  >
                    {{ option }}
                  </button>
                </div>
              </template>
            </div>
          </div>

          <div class="px-4 py-2.5 border-t border-app-border bg-app-black/10 space-y-2">
            <div class="grid grid-cols-[160px_minmax(0,1fr)_auto] items-start gap-2">
              <div class="pt-1 text-sm text-app-text">{{ t('projects.compactOutputLabel') }}</div>
              <div
                class="app-input min-w-0 min-h-[30px] rounded-md border px-3 py-1.5 text-sm text-app-text leading-5 break-all"
                :title="effectiveOutputPath || t('projects.newProject.selectOutput')"
              >
                {{ effectiveOutputPath || t('projects.newProject.selectOutput') }}
              </div>
              <button
                type="button"
                @click="selectOutputPath"
                :disabled="props.config.general.fixedOutputLocation"
                class="h-[30px] px-3 rounded-md border border-app-border bg-app-gray/24 text-sm text-app-text hover:bg-app-gray/40 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                {{ props.config.general.fixedOutputLocation ? t('projects.fixedOutput') : t('projects.browse') }}
              </button>
            </div>

            <div class="grid grid-cols-[160px_minmax(0,1fr)] items-start gap-2">
              <div class="pt-1 text-sm text-app-text">{{ t('projects.preview') }}</div>
              <div class="min-w-0 rounded-md border border-app-border bg-app-gray/20 px-3 py-1.5">
                <div
                  class="min-h-[30px] text-sm text-app-text font-mono leading-5 break-all"
                  :title="previewProjectName"
                >
                  {{ previewProjectName }}
                </div>
              </div>
            </div>

            <div v-if="formMessages.length" class="space-y-1">
              <div
                v-for="message in formMessages"
                :key="message.text"
                class="rounded-md border px-2.5 py-2 text-[11px]"
                :class="message.tone === 'error'
                  ? 'border-app-error/35 bg-app-error/8 text-app-error'
                  : 'border-app-orange/35 bg-app-orange/8 text-app-orange'"
              >
                {{ message.text }}
              </div>
            </div>

            <div class="flex justify-center pt-1">
              <button
                type="button"
                @click="handleGenerate"
                :disabled="!isFormValid || props.busy || resolveTemplateNames.length === 0"
                class="min-w-36 h-[32px] rounded-md bg-app-orange px-4 text-sm font-semibold text-white hover:bg-app-orange/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
              >
                <svg v-if="props.busy" class="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-opacity="0.3"/>
                  <path d="M12 2a10 10 0 019.95 9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
                </svg>
                {{ props.busy ? t('projects.newProject.creating') : t('projects.newProject.createButton') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
