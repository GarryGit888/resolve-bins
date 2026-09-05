<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '../i18n'
import { createDefaultProjectConfig, hydrateProjectConfig } from '../project-defaults'
import { duplicateParameter, validateProjectConfig } from '../project-settings'
import type { ProjectTemplatesData, ProjectVariable, ProjectVariableType } from '@shared/types'

const { t } = useI18n()

const props = defineProps<{
  config: ProjectTemplatesData
}>()

const emit = defineEmits<{
  close: []
  update: [config: ProjectTemplatesData]
}>()

const activeTab = ref<'parameters' | 'general'>('parameters')
const draft = ref<ProjectTemplatesData>(hydrateProjectConfig(props.config, t))
const selectedParamId = ref<string | null>(null)
const actionMessage = ref<{ tone: 'success' | 'error' | 'info'; text: string } | null>(null)
let syncTimer: number | null = null
let actionTimer: number | null = null

watch(
  () => props.config,
  (config) => {
    draft.value = hydrateProjectConfig(config, t)
    if (selectedParamId.value && !draft.value.parameters.some((parameter) => parameter.id === selectedParamId.value)) {
      selectedParamId.value = null
    }
  },
  { deep: true, immediate: true },
)

watch(
  draft,
  () => {
    if (syncTimer) {
      window.clearTimeout(syncTimer)
    }

    syncTimer = window.setTimeout(() => {
      emit('update', JSON.parse(JSON.stringify(draft.value)))
    }, 150)
  },
  { deep: true },
)

const validationIssues = computed(() => validateProjectConfig(draft.value.parameters, draft.value.general, t))

const selectedParameterRef = computed(() => selectedParameter())

const selectedParameterIndex = computed(() => {
  if (!selectedParamId.value) {
    return -1
  }

  return draft.value.parameters.findIndex((parameter) => parameter.id === selectedParamId.value)
})

const canMoveSelectedUp = computed(() => selectedParameterIndex.value > 0)
const canMoveSelectedDown = computed(
  () => selectedParameterIndex.value >= 0 && selectedParameterIndex.value < draft.value.parameters.length - 1,
)

const selectedParameterIssues = computed(() =>
  validationIssues.value.filter((issue) => issue.scope === 'parameter' && issue.id === selectedParamId.value),
)

const validationSummary = computed(() =>
  validationIssues.value.length > 0
    ? t('projects.settings.validationSummary', { count: validationIssues.value.length })
    : t('projects.settings.validationReady'),
)

const validationPreview = computed(() => validationIssues.value.slice(0, 2).map((issue) => issue.message).join(' · '))
const typeOptions = computed<{ value: ProjectVariableType; label: string }[]>(() => [
  { value: 'date', label: t('projects.settings.typeDate') },
  { value: 'text', label: t('projects.settings.typeText') },
  { value: 'number', label: t('projects.settings.typeNumber') },
  { value: 'select', label: t('projects.settings.typeSelect') },
  { value: 'user', label: t('projects.settings.typeUser') },
])

const dateFormatOptions = computed(() => [
  '%Y%m%d',
  '%Y-%m-%d',
  '%y%m%d',
  '%m%d',
  '%Y%m%d_%H%M',
])

type GeneralBooleanKey =
  | 'fixedOutputLocation'
  | 'openFolderAfterCreate'
  | 'preventOverwrite'
  | 'strictNaming'
  | 'autoRenameTemplateFiles'

function selectedParameter(): ProjectVariable | null {
  return draft.value.parameters.find((parameter) => parameter.id === selectedParamId.value) ?? null
}

function setActiveTab(tab: 'parameters' | 'general') {
  activeTab.value = tab
}

function toggleGeneralFlag(key: GeneralBooleanKey) {
  draft.value.general[key] = !draft.value.general[key]
}

function setActionFeedback(text: string, tone: 'success' | 'error' | 'info' = 'info', duration = 4200) {
  if (actionTimer) {
    window.clearTimeout(actionTimer)
  }

  actionMessage.value = { tone, text }

  if (duration > 0) {
    actionTimer = window.setTimeout(() => {
      actionMessage.value = null
      actionTimer = null
    }, duration)
  }
}

function hasIssue(scope: 'parameter' | 'general', field: string, parameterId?: string | null): boolean {
  return validationIssues.value.some(
    (issue) => issue.scope === scope && issue.field === field && (scope !== 'parameter' || issue.id === parameterId),
  )
}

function rowHasIssue(parameterId: string): boolean {
  return validationIssues.value.some((issue) => issue.scope === 'parameter' && issue.id === parameterId)
}

function fieldInputClass(hasValidationError: boolean) {
  return hasValidationError
    ? 'w-full rounded-md px-1.5 py-1 text-xs text-app-text outline-none ring-1 ring-app-error/60 bg-app-error/8 hover:bg-app-error/12 focus:bg-app-error/12'
    : 'w-full rounded-md px-1.5 py-1 text-xs text-app-text outline-none bg-transparent hover:bg-app-gray/50 focus:bg-app-gray/50'
}

function addParameter() {
  const id = `param-${Date.now()}`
  const newParameter: ProjectVariable = {
    id,
    key: `Field${draft.value.parameters.length + 1}`,
    label: '',
    type: 'text',
    defaultValue: '',
    saveHistory: false,
    folderBreak: false,
    useInPath: false,
    locked: false,
    required: false,
    prefix: '',
    suffix: '',
  }

  draft.value.parameters.push(newParameter)
  selectedParamId.value = id
  setActionFeedback(t('projects.settings.parameterAdded'), 'success', 2600)
}

function duplicateSelectedParameter() {
  const parameter = selectedParameter()
  if (!parameter) {
    return
  }

  const duplicated = duplicateParameter(parameter, draft.value.parameters, t('projects.settings.copySuffix'))
  const index = selectedParameterIndex.value
  const insertIndex = index >= 0 ? index + 1 : draft.value.parameters.length

  draft.value.parameters.splice(insertIndex, 0, duplicated)
  selectedParamId.value = duplicated.id
  setActionFeedback(t('projects.settings.parameterDuplicated'), 'success', 2600)
}

function removeParameter() {
  const parameter = selectedParameter()
  if (!selectedParamId.value || !parameter) {
    return
  }

  const index = draft.value.parameters.findIndex((parameter) => parameter.id === selectedParamId.value)
  if (index === -1) {
    return
  }

  draft.value.parameters.splice(index, 1)
  selectedParamId.value = null
  setActionFeedback(
    t('projects.settings.parameterRemoved', { name: parameter.label || parameter.key }),
    'info',
    2600,
  )
}

function selectRow(id: string) {
  selectedParamId.value = id
}

function moveSelected(offset: number) {
  if (!selectedParamId.value) {
    return
  }

  const index = draft.value.parameters.findIndex((parameter) => parameter.id === selectedParamId.value)
  const targetIndex = index + offset

  if (index === -1 || targetIndex < 0 || targetIndex >= draft.value.parameters.length) {
    return
  }

  const [parameter] = draft.value.parameters.splice(index, 1)
  draft.value.parameters.splice(targetIndex, 0, parameter)
  selectedParamId.value = parameter.id
}

function restoreDefaults() {
  const defaults = createDefaultProjectConfig(t)
  draft.value = {
    ...draft.value,
    parameters: defaults.parameters,
    general: defaults.general,
  }
  selectedParamId.value = null
  setActionFeedback(t('projects.settings.defaultsRestored'), 'success')
}

async function importConfig() {
  try {
    const imported = await window.electronAPI.projects.importConfig()
    if (!imported) {
      setActionFeedback(t('projects.settings.importCanceled'))
      return
    }

    draft.value = hydrateProjectConfig(imported, t)
    selectedParamId.value = null
    setActionFeedback(t('projects.settings.imported', { count: draft.value.parameters.length }), 'success')
  } catch (error) {
    setActionFeedback(
      t('projects.settings.importFailed', { error: error instanceof Error ? error.message : String(error) }),
      'error',
      5200,
    )
  }
}

async function exportConfig() {
  try {
    const result = await window.electronAPI.projects.exportConfig(draft.value)
    if (result.success) {
      setActionFeedback(t('projects.settings.exported', { path: result.path ?? '' }), 'success')
      return
    }

    if (result.error === 'Export canceled') {
      setActionFeedback(t('projects.settings.exportCanceled'))
      return
    }

    setActionFeedback(
      t('projects.settings.exportFailed', { error: result.error || t('messages.unknownError') }),
      'error',
      5200,
    )
  } catch (error) {
    setActionFeedback(
      t('projects.settings.exportFailed', { error: error instanceof Error ? error.message : String(error) }),
      'error',
      5200,
    )
  }
}

async function chooseFixedOutputPath() {
  const path = await window.electronAPI.projects.selectFolder()
  if (!path) {
    return
  }

  draft.value.general.fixedOutputPath = path
  setActionFeedback(t('projects.settings.fixedOutputSelected'), 'success', 2600)
}

function clearFixedOutputPath() {
  draft.value.general.fixedOutputPath = ''
  draft.value.general.fixedOutputLocation = false
  setActionFeedback(t('projects.settings.fixedOutputCleared'), 'info', 2600)
}

function autoFillKey(parameter: ProjectVariable) {
  if (!parameter.label || parameter.key.trim()) {
    return
  }

  parameter.key = parameter.label.replace(/[^A-Za-z0-9]+/g, '')
}

function normalizeParameterType(parameter: ProjectVariable) {
  if (parameter.type === 'select' && !parameter.defaultValue) {
    parameter.defaultValue = `${t('projects.projectTypes.event')}, ${t('projects.projectTypes.commercial')}`
  }

  if (parameter.type === 'number' && !parameter.defaultValue) {
    parameter.defaultValue = '1'
    parameter.nextValue = 1
  } else if (parameter.type !== 'number') {
    parameter.nextValue = undefined
  }

  if (parameter.type === 'user') {
    parameter.locked = true
    parameter.saveHistory = false
    parameter.required = false
  }
}
</script>

<template>
  <div class="flex-1 flex flex-col bg-app-black overflow-hidden">
    <div class="flex-shrink-0 px-4 py-3 border-b border-app-border flex items-center justify-between bg-app-dark">
      <div>
        <p class="text-[10px] uppercase tracking-[0.18em] text-app-muted/70">{{ t('projects.settings.title') }}</p>
        <h2 class="mt-1 text-base font-semibold text-app-text">{{ t('projects.settings.subtitle') }}</h2>
      </div>
      <button
        @click="emit('close')"
        type="button"
        class="settings-pressable w-7 h-7 flex items-center justify-center rounded-lg hover:bg-app-gray/50 text-app-muted hover:text-app-text"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path d="M2 2L10 10M10 2L2 10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
        </svg>
      </button>
    </div>

    <div class="flex-shrink-0 px-4 border-b border-app-border bg-app-gray/12">
      <div class="flex gap-1">
        <button
          @click="setActiveTab('parameters')"
          type="button"
          class="settings-tab-button settings-pressable px-3 py-2.5 text-xs font-medium border-b-2"
          :class="activeTab === 'parameters'
            ? 'is-current border-app-orange'
            : 'text-app-muted border-transparent hover:text-app-text'"
        >
          <span class="settings-tab-label">{{ t('projects.settings.parameters') }}</span>
        </button>
        <button
          @click="setActiveTab('general')"
          type="button"
          class="settings-tab-button settings-pressable px-3 py-2.5 text-xs font-medium border-b-2"
          :class="activeTab === 'general'
            ? 'is-current border-app-orange'
            : 'text-app-muted border-transparent hover:text-app-text'"
        >
          <span class="settings-tab-label">{{ t('projects.settings.general') }}</span>
        </button>
      </div>
    </div>

    <div class="flex-shrink-0 px-4 pt-3 space-y-2">
      <Transition name="settings-banner">
        <div
          v-if="actionMessage"
          class="rounded-xl border px-3 py-2 text-[11px]"
          :class="{
            'border-app-success/30 bg-app-success/10 text-app-success': actionMessage.tone === 'success',
            'border-app-error/30 bg-app-error/10 text-app-error': actionMessage.tone === 'error',
            'border-app-border bg-app-dark text-app-muted': actionMessage.tone === 'info',
          }"
        >
          {{ actionMessage.text }}
        </div>
      </Transition>

      <div
        class="rounded-xl border px-3 py-2 text-[11px]"
        :class="validationIssues.length > 0
          ? 'border-app-error/35 bg-app-error/8 text-app-error'
          : 'border-app-border bg-app-dark text-app-muted'"
      >
        <p class="font-medium">{{ validationSummary }}</p>
        <p v-if="validationPreview" class="mt-0.5 opacity-80">{{ validationPreview }}</p>
      </div>
    </div>

    <Transition name="settings-panel-slide" mode="out-in">
      <div :key="activeTab" class="flex-1 min-h-0 overflow-hidden flex flex-col">
        <template v-if="activeTab === 'parameters'">
        <div class="flex-shrink-0 px-4 pt-3 pb-2 flex items-center justify-between gap-3">
          <div>
            <p class="text-sm text-app-text">{{ t('projects.settings.parameterTitle') }}</p>
            <p class="mt-1 text-[11px] text-app-muted">{{ t('projects.settings.parameterHint') }}</p>
          </div>
          <div class="text-[11px] text-app-muted text-right">
            <p>{{ t('projects.settings.parameterCount', { count: draft.parameters.length }) }}</p>
            <p class="mt-0.5">{{ t('projects.settings.selectOptionsHint') }}</p>
          </div>
        </div>

        <div class="flex-1 overflow-auto px-4 pb-4">
          <div class="rounded-xl border border-app-border overflow-hidden">
            <table class="w-full text-xs">
              <thead class="sticky top-0 bg-app-dark z-10">
                <tr class="border-b border-app-border">
                  <th class="px-2 py-2 text-left text-app-muted font-medium w-24">{{ t('projects.settings.columnKey') }}</th>
                  <th class="px-2 py-2 text-left text-app-muted font-medium w-32">{{ t('projects.settings.columnTitle') }}</th>
                  <th class="px-2 py-2 text-left text-app-muted font-medium w-20">{{ t('projects.settings.columnType') }}</th>
                  <th class="px-2 py-2 text-left text-app-muted font-medium w-36">{{ t('projects.settings.columnDefault') }}</th>
                  <th class="px-2 py-2 text-left text-app-muted font-medium w-16">{{ t('projects.settings.columnPrefix') }}</th>
                  <th class="px-2 py-2 text-left text-app-muted font-medium w-16">{{ t('projects.settings.columnSuffix') }}</th>
                  <th class="px-2 py-2 text-center text-app-muted font-medium w-16">{{ t('projects.settings.columnHistory') }}</th>
                  <th class="px-2 py-2 text-center text-app-muted font-medium w-16">{{ t('projects.settings.columnFolderBreak') }}</th>
                  <th class="px-2 py-2 text-center text-app-muted font-medium w-16">{{ t('projects.settings.columnUseInPath') }}</th>
                  <th class="px-2 py-2 text-center text-app-muted font-medium w-14">{{ t('projects.settings.columnLocked') }}</th>
                  <th class="px-2 py-2 text-center text-app-muted font-medium w-14">{{ t('projects.settings.columnRequired') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(parameter, idx) in draft.parameters"
                  :key="parameter.id"
                  @click="selectRow(parameter.id)"
                  class="border-b border-app-border/50 cursor-pointer transition-[background-color,box-shadow,transform] duration-200"
                  :class="[
                    idx % 2 === 0 ? 'bg-app-dark' : 'bg-app-gray/16',
                    selectedParamId === parameter.id
                      ? rowHasIssue(parameter.id)
                        ? 'ring-1 ring-app-error/50 bg-app-error/8 shadow-[inset_0_0_0_1px_rgba(255,95,95,0.18)]'
                        : 'ring-1 ring-app-orange/50 bg-app-orange/5 shadow-[inset_0_0_0_1px_rgba(255,156,32,0.16)]'
                      : rowHasIssue(parameter.id)
                        ? 'bg-app-error/6 hover:bg-app-error/10'
                        : 'hover:bg-app-gray/40',
                  ]"
                  :title="rowHasIssue(parameter.id) ? validationIssues.find((issue) => issue.id === parameter.id)?.message : ''"
                >
                  <td class="px-2 py-1.5">
                    <input
                      v-model="parameter.key"
                      :class="fieldInputClass(hasIssue('parameter', 'key', parameter.id))"
                      :placeholder="t('projects.settings.columnKey')"
                    />
                  </td>
                  <td class="px-2 py-1.5">
                    <input
                      v-model="parameter.label"
                      @blur="autoFillKey(parameter)"
                      :class="fieldInputClass(hasIssue('parameter', 'label', parameter.id))"
                      :placeholder="t('projects.settings.columnTitle')"
                    />
                  </td>
                  <td class="px-2 py-1.5">
                    <select
                      v-model="parameter.type"
                      @change="normalizeParameterType(parameter)"
                      :class="fieldInputClass(false) + ' appearance-none cursor-pointer'"
                    >
                      <option v-for="opt in typeOptions" :key="opt.value" :value="opt.value" class="bg-app-gray text-app-text">
                        {{ opt.label }}
                      </option>
                    </select>
                  </td>
                  <td class="px-2 py-1.5">
                    <input
                      v-model="parameter.defaultValue"
                      :class="fieldInputClass(hasIssue('parameter', 'defaultValue', parameter.id))"
                      :placeholder="t('projects.settings.columnDefault')"
                    />
                  </td>
                  <td class="px-2 py-1.5">
                    <input
                      v-model="parameter.prefix"
                      :class="fieldInputClass(false)"
                      :placeholder="t('projects.settings.columnPrefix')"
                    />
                  </td>
                  <td class="px-2 py-1.5">
                    <input
                      v-model="parameter.suffix"
                      :class="fieldInputClass(false)"
                      :placeholder="t('projects.settings.columnSuffix')"
                    />
                  </td>
                  <td class="px-2 py-1.5 text-center">
                    <input v-model="parameter.saveHistory" type="checkbox" class="settings-check w-3.5 h-3.5 rounded border-app-border text-app-orange focus:ring-app-orange/50 cursor-pointer" />
                  </td>
                  <td class="px-2 py-1.5 text-center">
                    <input v-model="parameter.folderBreak" type="checkbox" class="settings-check w-3.5 h-3.5 rounded border-app-border text-app-orange focus:ring-app-orange/50 cursor-pointer" />
                  </td>
                  <td class="px-2 py-1.5 text-center">
                    <input v-model="parameter.useInPath" type="checkbox" class="settings-check w-3.5 h-3.5 rounded border-app-border text-app-orange focus:ring-app-orange/50 cursor-pointer" />
                  </td>
                  <td class="px-2 py-1.5 text-center">
                    <input v-model="parameter.locked" type="checkbox" class="settings-check w-3.5 h-3.5 rounded border-app-border text-app-orange focus:ring-app-orange/50 cursor-pointer" />
                  </td>
                  <td class="px-2 py-1.5 text-center">
                    <input v-model="parameter.required" type="checkbox" class="settings-check w-3.5 h-3.5 rounded border-app-border text-app-orange focus:ring-app-orange/50 cursor-pointer" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="flex-shrink-0 px-4 py-2.5 border-t border-app-border flex items-center justify-between gap-3 bg-app-dark">
          <div class="flex items-center gap-1">
            <button
              @click="addParameter"
              type="button"
              class="settings-pressable w-7 h-7 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-gray/80 border border-app-border text-app-text"
              :title="t('projects.settings.addParameter')"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M6 2V10M2 6H10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </button>
            <button
              @click="duplicateSelectedParameter"
              type="button"
              :disabled="!selectedParameterRef"
              class="settings-pressable w-7 h-7 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-gray/80 border border-app-border text-app-text disabled:opacity-40 disabled:cursor-not-allowed"
              :title="t('projects.settings.duplicateParameter')"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <rect x="2.75" y="2.75" width="5.5" height="5.5" rx="1" stroke="currentColor" stroke-width="1.2"/>
                <path d="M4.5 9.25H8.75C9.30228 9.25 9.75 8.80228 9.75 8.25V4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
              </svg>
            </button>
            <button
              @click="removeParameter"
              type="button"
              :disabled="!selectedParameterRef"
              class="settings-pressable w-7 h-7 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-gray/80 border border-app-border text-app-text disabled:opacity-40 disabled:cursor-not-allowed"
              :title="t('projects.settings.removeParameter')"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                <path d="M2 6H10" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
              </svg>
            </button>
            <div class="w-px h-5 bg-app-border mx-1"></div>
            <button
              @click="moveSelected(-1)"
              type="button"
              :disabled="!canMoveSelectedUp"
              class="settings-pressable w-7 h-7 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-gray/80 border border-app-border text-app-text disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path d="M5 2L2 6H8L5 2Z" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
            <button
              @click="moveSelected(1)"
              type="button"
              :disabled="!canMoveSelectedDown"
              class="settings-pressable w-7 h-7 flex items-center justify-center rounded-lg bg-app-gray hover:bg-app-gray/80 border border-app-border text-app-text disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                <path d="M5 8L2 4H8L5 8Z" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
          </div>

          <div class="min-w-0 flex-1 text-[11px] text-app-muted">
            {{ selectedParameterIssues[0]?.message || t('projects.settings.parameterFooterHint') }}
          </div>

          <div class="flex items-center gap-1.5">
            <button
              @click="importConfig"
              type="button"
              class="settings-pressable px-2.5 py-1.5 text-xs bg-app-gray hover:bg-app-gray/80 text-app-text rounded-lg border border-app-border"
            >
              {{ t('projects.settings.import') }}
            </button>
            <button
              @click="exportConfig"
              type="button"
              class="settings-pressable px-2.5 py-1.5 text-xs bg-app-gray hover:bg-app-gray/80 text-app-text rounded-lg border border-app-border"
            >
              {{ t('projects.settings.export') }}
            </button>
            <button
              @click="restoreDefaults"
              type="button"
              class="settings-pressable px-2.5 py-1.5 text-xs bg-app-gray hover:bg-app-gray/80 text-app-text rounded-lg border border-app-border"
            >
              {{ t('projects.settings.restoreDefaults') }}
            </button>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="flex-1 min-h-0 overflow-auto p-4">
          <div class="max-w-3xl space-y-4">
            <div>
              <p class="text-sm text-app-text">{{ t('projects.settings.generalTitle') }}</p>
              <p class="mt-1 text-[11px] text-app-muted">{{ t('projects.settings.generalHint') }}</p>
            </div>

            <div class="grid gap-3 md:grid-cols-2">
              <div class="rounded-xl border border-app-border bg-app-dark/40 p-3 space-y-2.5">
                <label class="flex items-center justify-between gap-3 text-sm text-app-text">
                  <span>{{ t('projects.settings.fixedOutputLocation') }}</span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="draft.general.fixedOutputLocation"
                    class="settings-switch settings-pressable"
                    :class="{ 'is-on': draft.general.fixedOutputLocation }"
                    @click="toggleGeneralFlag('fixedOutputLocation')"
                  >
                    <span class="settings-switch-thumb"></span>
                  </button>
                </label>
                <div class="space-y-2">
                  <div
                    class="rounded-lg border px-3 py-2 text-sm text-app-text break-all"
                    :class="hasIssue('general', 'fixedOutputPath')
                      ? 'border-app-error/50 bg-app-error/8'
                      : 'border-app-border bg-app-gray/20'"
                  >
                    {{ draft.general.fixedOutputPath || t('projects.settings.noFixedOutputPath') }}
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      @click="chooseFixedOutputPath"
                      type="button"
                      class="settings-pressable px-2.5 py-1.5 text-xs rounded-lg border border-app-border bg-app-gray/30 text-app-text hover:bg-app-gray/50"
                    >
                      {{ t('projects.browse') }}
                    </button>
                    <Transition name="settings-fade-quick">
                      <button
                        v-if="draft.general.fixedOutputPath"
                        @click="clearFixedOutputPath"
                        type="button"
                        class="settings-pressable px-2.5 py-1.5 text-xs rounded-lg border border-app-border bg-app-dark text-app-muted hover:text-app-text hover:bg-app-gray/40"
                      >
                        {{ t('projects.settings.clearFixedOutputPath') }}
                      </button>
                    </Transition>
                  </div>
                </div>
              </div>

              <div class="rounded-xl border border-app-border bg-app-dark/40 p-3 space-y-2.5">
                <label class="flex items-center justify-between gap-3 text-sm text-app-text">
                  <span>{{ t('projects.settings.openFolderAfterCreate') }}</span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="draft.general.openFolderAfterCreate"
                    class="settings-switch settings-pressable"
                    :class="{ 'is-on': draft.general.openFolderAfterCreate }"
                    @click="toggleGeneralFlag('openFolderAfterCreate')"
                  >
                    <span class="settings-switch-thumb"></span>
                  </button>
                </label>
                <label class="flex items-center justify-between gap-3 text-sm text-app-text">
                  <span>{{ t('projects.settings.preventOverwrite') }}</span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="draft.general.preventOverwrite"
                    class="settings-switch settings-pressable"
                    :class="{ 'is-on': draft.general.preventOverwrite }"
                    @click="toggleGeneralFlag('preventOverwrite')"
                  >
                    <span class="settings-switch-thumb"></span>
                  </button>
                </label>
                <label class="flex items-center justify-between gap-3 text-sm text-app-text">
                  <span>{{ t('projects.settings.strictNaming') }}</span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="draft.general.strictNaming"
                    class="settings-switch settings-pressable"
                    :class="{ 'is-on': draft.general.strictNaming }"
                    @click="toggleGeneralFlag('strictNaming')"
                  >
                    <span class="settings-switch-thumb"></span>
                  </button>
                </label>
                <label class="flex items-center justify-between gap-3 text-sm text-app-text">
                  <span>{{ t('projects.settings.autoRenameTemplateFiles') }}</span>
                  <button
                    type="button"
                    role="switch"
                    :aria-checked="draft.general.autoRenameTemplateFiles"
                    class="settings-switch settings-pressable"
                    :class="{ 'is-on': draft.general.autoRenameTemplateFiles }"
                    @click="toggleGeneralFlag('autoRenameTemplateFiles')"
                  >
                    <span class="settings-switch-thumb"></span>
                  </button>
                </label>
              </div>
            </div>

            <div class="grid gap-3 md:grid-cols-2">
              <div class="rounded-xl border border-app-border bg-app-dark/40 p-3 space-y-2.5">
                <label class="block text-sm text-app-text">{{ t('projects.settings.dateFormatLabel') }}</label>
                <input
                  v-model="draft.general.dateFormat"
                  list="project-date-formats"
                  class="w-full rounded-lg border bg-app-gray/20 px-3 py-2 text-sm text-app-text outline-none"
                  :class="hasIssue('general', 'dateFormat') ? 'border-app-error/60 focus:border-app-error' : 'border-app-border focus:border-app-orange'"
                />
                <datalist id="project-date-formats">
                  <option v-for="option in dateFormatOptions" :key="option" :value="option" />
                </datalist>
                <p class="text-[11px]" :class="hasIssue('general', 'dateFormat') ? 'text-app-error' : 'text-app-muted'">
                  {{ hasIssue('general', 'dateFormat') ? t('projects.settings.validationDateFormat') : t('projects.settings.dateFormatHint') }}
                </p>
              </div>

              <div class="rounded-xl border border-app-border bg-app-dark/40 p-3 space-y-2.5">
                <label class="block text-sm text-app-text">{{ t('projects.settings.separatorLabel') }}</label>
                <input
                  v-model="draft.general.separator"
                  maxlength="4"
                  class="w-full rounded-lg border bg-app-gray/20 px-3 py-2 text-sm text-app-text outline-none"
                  :class="hasIssue('general', 'separator') ? 'border-app-error/60 focus:border-app-error' : 'border-app-border focus:border-app-orange'"
                />
                <p class="text-[11px]" :class="hasIssue('general', 'separator') ? 'text-app-error' : 'text-app-muted'">
                  {{ hasIssue('general', 'separator') ? t('projects.settings.validationSeparator') : t('projects.settings.separatorHint') }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </template>
      </div>
    </Transition>
  </div>
</template>
