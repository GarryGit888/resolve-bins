<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from '../i18n'
import type { TemplatesData, BinNode } from '@shared/types'

const { t } = useI18n()

const props = defineProps<{
  templates: TemplatesData
  selectedTemplate: string | null
}>()

const emit = defineEmits<{
  generate: [projectName: string, outputPath: string, templateName: string, bins: BinNode[]]
}>()

const projectName = ref('')
const outputPath = ref('')
const selectedTemplateName = ref(props.selectedTemplate || '')
const isGenerating = ref(false)

const templateNames = computed(() => Object.keys(props.templates))

const isFormValid = computed(() => {
  return projectName.value.trim() && outputPath.value && selectedTemplateName.value
})

async function selectOutputPath() {
  const path = await window.electronAPI.projects.selectFolder()
  if (path) {
    outputPath.value = path
  }
}

async function handleGenerate() {
  if (!isFormValid.value) return
  
  const bins = props.templates[selectedTemplateName.value]
  if (!bins) return
  
  isGenerating.value = true
  try {
    emit('generate', projectName.value.trim(), outputPath.value, selectedTemplateName.value, JSON.parse(JSON.stringify(bins)))
  } finally {
    isGenerating.value = false
  }
}
</script>

<template>
  <div class="flex-1 flex flex-col items-center justify-center p-8 bg-app-black">
    <div class="w-full max-w-md space-y-6">
      <!-- Header -->
      <div class="text-center">
        <div class="w-16 h-16 mx-auto mb-4 rounded-2xl bg-app-gray/50 flex items-center justify-center">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" class="text-app-orange">
            <path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <h2 class="text-xl font-semibold text-app-text">{{ t('projects.generateTitle') }}</h2>
        <p class="text-sm text-app-muted mt-1">Create a new project with folder structure</p>
      </div>

      <!-- Form -->
      <div class="space-y-4">
        <!-- Project Name -->
        <div>
          <label class="block text-sm text-app-muted mb-1.5">{{ t('projects.templateName') }} *</label>
          <input
            v-model="projectName"
            class="w-full bg-app-gray text-app-text text-sm px-3 py-2.5 rounded-lg border border-app-border focus:border-app-orange outline-none transition-colors"
            placeholder="My_Project_2024"
          />
        </div>

        <!-- Output Path -->
        <div>
          <label class="block text-sm text-app-muted mb-1.5">{{ t('projects.selectOutput') }} *</label>
          <div class="flex gap-2">
            <input
              v-model="outputPath"
              class="flex-1 bg-app-gray text-app-text text-sm px-3 py-2.5 rounded-lg border border-app-border focus:border-app-orange outline-none"
              :placeholder="t('projects.selectOutput')"
              readonly
            />
            <button
              @click="selectOutputPath"
              class="px-4 py-2.5 text-sm bg-app-gray hover:bg-app-gray/80 text-app-text rounded-lg border border-app-border transition-colors"
            >
              {{ t('projects.browse') }}
            </button>
          </div>
        </div>

        <!-- Template Selection -->
        <div>
          <label class="block text-sm text-app-muted mb-1.5">Bin Template *</label>
          <select
            v-model="selectedTemplateName"
            class="w-full bg-app-gray text-app-text text-sm px-3 py-2.5 rounded-lg border border-app-border focus:border-app-orange outline-none transition-colors"
          >
            <option value="" disabled>Select a template...</option>
            <option
              v-for="name in templateNames"
              :key="name"
              :value="name"
            >
              {{ name }}
            </option>
          </select>
        </div>

        <!-- Preview -->
        <div v-if="isFormValid" class="p-4 bg-app-gray/30 rounded-lg space-y-2">
          <p class="text-xs text-app-muted uppercase tracking-wider">{{ t('projects.preview') }}</p>
          <p class="text-sm text-app-text font-mono">
            📁 {{ outputPath }}/{{ projectName }}
          </p>
          <p class="text-xs text-app-muted">
            Bin Template: {{ selectedTemplateName }}
          </p>
        </div>
      </div>

      <!-- Generate Button -->
      <button
        @click="handleGenerate"
        :disabled="!isFormValid || isGenerating"
        class="w-full py-3 text-sm font-medium bg-app-orange text-white rounded-lg hover:bg-app-orange/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
      >
        <svg v-if="isGenerating" class="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-opacity="0.3"/>
          <path d="M12 2a10 10 0 019.95 9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        </svg>
        {{ t('projects.generate') }}
      </button>

      <!-- Empty State -->
      <div v-if="templateNames.length === 0" class="text-center py-4">
        <p class="text-sm text-app-muted">No templates available. Create one in the Templates section below.</p>
      </div>
    </div>
  </div>
</template>
