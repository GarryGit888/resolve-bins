<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue'
import TemplateList from './components/TemplateList.vue'
import TreeCanvas from './components/TreeCanvas.vue'
import StatusBar from './components/StatusBar.vue'
import ProjectPanel from './components/ProjectPanel.vue'
import NewProjectView from './components/NewProjectView.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import { useI18n } from './i18n'
import { hydrateProjectConfig } from './project-defaults'
import { recordProjectCreation } from '@shared/project-panel'
import { cloneForIpc, createDebouncedPersistence, withCommittedTemplateSelection } from './persistence'
import type {
  BinNode,
  ProjectCreateRequest,
  ProjectTemplatesData,
  ResolveStatus,
  TemplatesData,
} from '@shared/types'

const { locale, t, setLocale } = useI18n()
type ThemeMode = 'dark' | 'light'

const templates = ref<TemplatesData>({})
const selectedTemplate = ref<string | null>(null)
const selectedBins = ref<BinNode[]>([])
const projectConfig = ref<ProjectTemplatesData>(hydrateProjectConfig(null, t))
const resolveStatus = ref<ResolveStatus>({ connected: false, projectName: null, error: null })
const isApplying = ref(false)
const applyResult = ref<{ success: boolean; message: string } | null>(null)
const isProjectMode = ref(false)
const isSettingsMode = ref(false)
const currentUser = ref('')
const theme = ref<ThemeMode>('dark')
let resolveStatusIntervalId: number | null = null
let autoSaveIntervalId: number | null = null
let applyResultTimerId: number | null = null
let blurHandler: (() => void) | null = null
const templatePersistence = createDebouncedPersistence(async () => {
  await window.electronAPI.templates.save(
    withCommittedTemplateSelection(templates.value, selectedTemplate.value, selectedBins.value),
  )
})

watch(selectedTemplate, (name) => {
  if (name && templates.value[name]) {
    selectedBins.value = cloneForIpc(templates.value[name])
  } else {
    selectedBins.value = []
  }
})

async function loadTemplates() {
  const data = await window.electronAPI.templates.load()
  templates.value = data
  const keys = Object.keys(data)
  if (keys.length > 0) {
    selectedTemplate.value = keys[0]
    selectedBins.value = cloneForIpc(data[keys[0]])
  }
}

function clearApplyResultSoon() {
  if (applyResultTimerId) {
    window.clearTimeout(applyResultTimerId)
  }

  applyResultTimerId = window.setTimeout(() => {
    applyResult.value = null
    applyResultTimerId = null
  }, 5000)
}

async function flushTemplates() {
  await templatePersistence.flush()
}

async function loadProjectConfig() {
  const data = await window.electronAPI.projects.load()
  projectConfig.value = hydrateProjectConfig(data, t)
}

async function saveProjectConfig() {
  await window.electronAPI.projects.save(JSON.parse(JSON.stringify(projectConfig.value)))
}

async function checkResolveStatus() {
  try {
    const result = await window.electronAPI.resolve.checkStatus()
    resolveStatus.value = result
  } catch (err) {
    resolveStatus.value = { connected: false, projectName: null, error: String(err) }
  }
}

function applyTheme(nextTheme: ThemeMode) {
  theme.value = nextTheme
  document.documentElement.setAttribute('data-theme', nextTheme)
  localStorage.setItem('resolve-bins.theme', nextTheme)
}

function toggleTheme() {
  applyTheme(theme.value === 'dark' ? 'light' : 'dark')
}

function onActivateProject() {
  isProjectMode.value = true
  isSettingsMode.value = false
}

function onOpenSettings() {
  isSettingsMode.value = true
  isProjectMode.value = false
}

function onCloseSettings() {
  isSettingsMode.value = false
}

function onUpdateProjectConfig(config: ProjectTemplatesData) {
  projectConfig.value = config
  void saveProjectConfig()
}

function setActiveTemplate(name: string, closeProjectMode = true) {
  if (closeProjectMode) {
    isProjectMode.value = false
  }

  if (selectedTemplate.value && selectedTemplate.value !== name) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }

  selectedTemplate.value = name
}

function onSelectResolveTemplate(templateName: string) {
  setActiveTemplate(templateName, false)
  projectConfig.value = {
    ...projectConfig.value,
    lastResolveTemplateName: templateName,
  }
  void saveProjectConfig()
}

function onSelectTemplate(name: string) {
  setActiveTemplate(name, true)
}

async function onCreateTemplate(name: string) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }
  templates.value[name] = []
  selectedTemplate.value = name
  selectedBins.value = []
  await flushTemplates()
}

async function onDeleteTemplate(name: string) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }
  delete templates.value[name]
  const keys = Object.keys(templates.value)
  selectedTemplate.value = keys.length > 0 ? keys[0] : null
  await flushTemplates()
}

async function onRenameTemplate(oldName: string, newName: string) {
  if (oldName === newName || !templates.value[oldName]) return
  if (templates.value[newName]) {
    applyResult.value = { success: false, message: t('messages.templateNameExists', { name: newName }) }
    clearApplyResultSoon()
    return
  }
  templates.value[newName] = templates.value[oldName]
  delete templates.value[oldName]
  selectedTemplate.value = newName
  await flushTemplates()
}

async function onUpdateBins(bins: BinNode[]) {
  selectedBins.value = bins
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(bins)
    templatePersistence.schedule()
  }
}

async function onCreateFromPreset(name: string, bins: BinNode[]) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }
  templates.value[name] = bins
  selectedTemplate.value = name
  selectedBins.value = cloneForIpc(bins)
  await flushTemplates()
}

async function onImportFolder(folders: { name: string; bins: BinNode[] }[]) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }

  let lastTemplateName: string | null = null

  for (const folder of folders) {
    let templateName = folder.name
    if (templates.value[templateName]) {
      templateName = templateName + ' ' + new Date().toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })
    }
    templates.value[templateName] = folder.bins
    lastTemplateName = templateName
  }

  if (lastTemplateName) {
    selectedTemplate.value = lastTemplateName
    selectedBins.value = cloneForIpc(templates.value[lastTemplateName])
  }

  await flushTemplates()
}

async function onApply() {
  if (!selectedTemplate.value || selectedBins.value.length === 0) return

  isApplying.value = true
  applyResult.value = null

  try {
    const result = await window.electronAPI.resolve.apply(selectedTemplate.value, JSON.parse(JSON.stringify(selectedBins.value)))
    if (result.success) {
      applyResult.value = { success: true, message: t('messages.applied', { name: selectedTemplate.value }) }
    } else {
      applyResult.value = { success: false, message: result.error || t('messages.unknownError') }
    }
  } catch (err) {
    applyResult.value = { success: false, message: String(err) }
  } finally {
    isApplying.value = false
    clearApplyResultSoon()
  }
}

async function onProjectGenerate(request: ProjectCreateRequest) {
  isApplying.value = true
  applyResult.value = null

  try {
    const plainRequest = JSON.parse(JSON.stringify(request)) as ProjectCreateRequest
    const result = await window.electronAPI.projects.generate(plainRequest)

    if (result.success && result.projectPath && result.projectName) {
      projectConfig.value = recordProjectCreation(projectConfig.value, plainRequest, result.projectPath, result.projectName)
      await saveProjectConfig()

      if (selectedTemplate.value && selectedBins.value.length > 0) {
        const resolveResult = await window.electronAPI.resolve.apply(
          selectedTemplate.value,
          JSON.parse(JSON.stringify(selectedBins.value)),
        )

        applyResult.value = resolveResult.success
          ? {
              success: true,
              message: t('messages.projectCreatedWithBins', {
                path: result.projectPath,
                template: selectedTemplate.value,
              }),
            }
          : {
              success: true,
              message: t('messages.projectCreatedBinsWarning', {
                path: result.projectPath,
                error: resolveResult.error || t('messages.unknownError'),
              }),
            }
      } else {
        applyResult.value = {
          success: true,
          message: t('messages.projectCreated', { path: result.projectPath }),
        }
      }

      isProjectMode.value = false
    } else {
      applyResult.value = {
        success: false,
        message: result.error || t('projects.generateError', { error: t('messages.unknownError') }),
      }
    }
  } catch (err) {
    applyResult.value = { success: false, message: String(err) }
  } finally {
    isApplying.value = false
    clearApplyResultSoon()
  }
}

onMounted(() => {
  const savedTheme = localStorage.getItem('resolve-bins.theme')
  const preferredTheme: ThemeMode = savedTheme === 'light' || savedTheme === 'dark'
    ? savedTheme
    : 'dark'
  applyTheme(preferredTheme)

  void loadTemplates()
  void loadProjectConfig()
  void checkResolveStatus()
  window.electronAPI.projects.getCurrentUser().then((user) => {
    currentUser.value = user
  })

  resolveStatusIntervalId = window.setInterval(() => {
    void checkResolveStatus()
  }, 15000)

  blurHandler = () => {
    void flushTemplates()
  }
  window.addEventListener('blur', blurHandler)

  autoSaveIntervalId = window.setInterval(() => {
    void flushTemplates()
  }, 30000)
})

onUnmounted(() => {
  if (resolveStatusIntervalId) {
    window.clearInterval(resolveStatusIntervalId)
    resolveStatusIntervalId = null
  }

  if (autoSaveIntervalId) {
    window.clearInterval(autoSaveIntervalId)
    autoSaveIntervalId = null
  }

  if (applyResultTimerId) {
    window.clearTimeout(applyResultTimerId)
    applyResultTimerId = null
  }
  templatePersistence.cancel()

  if (blurHandler) {
    window.removeEventListener('blur', blurHandler)
    blurHandler = null
  }
})
</script>

<template>
  <div class="h-screen flex flex-col bg-app-black select-none">
    <!-- Title Bar -->
    <div class="drag-region h-10 bg-app-dark flex items-center border-b border-app-border flex-shrink-0">
      <div class="w-[78px] flex-shrink-0"></div>
      <div class="flex-1"></div>
      <div class="flex items-center gap-3 pr-4 flex-shrink-0">
        <button
          @click="toggleTheme"
          class="no-drag w-7 h-7 flex items-center justify-center text-app-muted hover:text-app-text bg-app-gray hover:bg-app-gray/80 rounded transition-colors"
          :title="theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'"
        >
          <svg v-if="theme === 'dark'" width="14" height="14" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="1.8"/>
            <path d="M12 2v2.2M12 19.8V22M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2 12h2.2M19.8 12H22M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
          <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none">
            <path d="M21 12.8A9 9 0 1111.2 3 7 7 0 0021 12.8z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
          </svg>
        </button>
        <button
          @click="setLocale(locale === 'en' ? 'zh-CN' : 'en')"
          class="no-drag px-2 py-0.5 text-xs text-app-muted hover:text-app-text bg-app-gray hover:bg-app-gray/80 rounded transition-colors"
          :title="locale === 'en' ? '切换到中文' : 'Switch to English'"
        >
          {{ locale === 'en' ? '中文' : 'EN' }}
        </button>
      </div>
    </div>

    <!-- Main Content -->
    <div class="flex flex-1 min-h-0">
      <!-- Left Sidebar -->
      <div class="w-64 flex-shrink-0 bg-app-dark border-r border-app-border flex flex-col">
        <!-- Brand Area -->
        <div class="pt-5 pb-3 px-4">
          <div class="flex flex-col items-center">
            <span class="text-lg text-app-text tracking-[0.05em]" style="font-family: 'Douyu', '斗鱼体', '斗鱼直播体', sans-serif;">Resolve Bins</span>
            <span class="text-[9px] text-app-muted/60 font-medium tracking-[0.2em] uppercase mt-0.5">{{ t('app.version') }}</span>
          </div>
        </div>

        <!-- Project Panel -->
        <ProjectPanel
          :active="isProjectMode"
          :settings-active="isSettingsMode"
          @activate="onActivateProject"
          @open-settings="onOpenSettings"
        />

        <!-- Template List -->
        <TemplateList
          :templates="templates"
          :selected="selectedTemplate"
          @select="onSelectTemplate"
          @create="onCreateTemplate"
          @delete="onDeleteTemplate"
          @rename="onRenameTemplate"
          @create-from-preset="onCreateFromPreset"
          @import-folder="onImportFolder"
        />
      </div>

      <!-- Right Content -->
      <SettingsPanel
        v-if="isSettingsMode"
        :config="projectConfig"
        @update="onUpdateProjectConfig"
        @close="onCloseSettings"
      />
      <NewProjectView
        v-else-if="isProjectMode"
        :config="projectConfig"
        :busy="isApplying"
        :current-user="currentUser"
        :templates="templates"
        :selected-resolve-template="selectedTemplate"
        @select-resolve-template="onSelectResolveTemplate"
        @generate="onProjectGenerate"
      />
      <TreeCanvas
        v-else
        :bins="selectedBins"
        :template-name="selectedTemplate"
        @update="onUpdateBins"
        @apply="onApply"
      />
    </div>

    <StatusBar
      :status="resolveStatus"
      :has-template="!!selectedTemplate && selectedBins.length > 0"
      :is-applying="isApplying"
      :apply-result="applyResult"
      @apply="onApply"
      @refresh="checkResolveStatus"
    />
  </div>
</template>
