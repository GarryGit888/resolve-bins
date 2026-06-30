<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '../i18n'
import {
  buildProjectPathPreview,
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
}>()

const emit = defineEmits<{
  generate: [request: ProjectCreateRequest]
  selectResolveTemplate: [templateName: string]
}>()

const values = ref<Record<string, string>>({})
const outputPath = ref('')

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

const previewPath = computed(() => {
  return buildProjectPathPreview(
    effectiveOutputPath.value,
    props.config.parameters,
    values.value,
    props.config.general,
  )
})

const isPreviewRelative = computed(() => Boolean(previewPath.value) && !effectiveOutputPath.value)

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
  ] as const,
  () => {
    values.value = mergeProjectFormValues(
      values.value,
      props.config.parameters,
      props.config.general,
      props.currentUser,
    )

    if (props.config.general.fixedOutputLocation) {
      outputPath.value = props.config.general.fixedOutputPath
      return
    }

    if (!outputPath.value) {
      outputPath.value = props.config.lastOutputPath || ''
    }
  },
  { deep: true, immediate: true },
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

            <div class="px-3 py-1">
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
                  v-model="values[parameter.key]"
                  :type="parameter.type === 'number' ? 'number' : 'text'"
                  :disabled="parameter.locked"
                  :list="parameter.saveHistory ? `history-${parameter.id}` : undefined"
                  class="app-input h-[30px] w-full rounded-md border px-3 text-sm text-app-text outline-none placeholder-app-muted/45 focus:border-app-orange disabled:opacity-60"
                  :placeholder="parameter.type === 'date' ? props.config.general.dateFormat : parameter.label"
                />
                <datalist v-if="parameter.saveHistory && historyOptions(parameter).length" :id="`history-${parameter.id}`">
                  <option v-for="option in historyOptions(parameter)" :key="option" :value="option" />
                </datalist>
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
                  :title="previewPath || t('projects.previewPlaceholder')"
                >
                  {{ previewPath || t('projects.previewPlaceholder') }}
                </div>
                <div v-if="isPreviewRelative" class="mt-1 text-[10px] text-app-muted">
                  {{ t('projects.previewRelativeHint') }}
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
