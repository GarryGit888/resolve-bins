<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from 'vue'
import TemplateList from './components/TemplateList.vue'
import TreeCanvas from './components/TreeCanvas.vue'
import StatusBar from './components/StatusBar.vue'
import ProjectPanel from './components/ProjectPanel.vue'
import NewProjectView from './components/NewProjectView.vue'
import SettingsPanel from './components/SettingsPanel.vue'
import MaterialPlanningView from './components/MaterialPlanningView.vue'
import { useI18n } from './i18n'
import { hydrateProjectConfig } from './project-defaults'
import { recordProjectCreation } from '@shared/project-panel'
import { cloneForIpc, createDebouncedPersistence, withCommittedTemplateSelection } from './persistence'
import type {
  ApplyTimelinePlanRequest,
  AppDataSnapshot,
  BinNode,
  CreateMaterialBinsRequest,
  MaterialTemplateNode,
  MaterialTemplatesData,
  MaterialTimelinePlan,
  MaterialTimelinePlansData,
  ProjectCreateRequest,
  ProjectTemplatesData,
  ResolveStatus,
  ResolveTimelineInfo,
  TemplatesData,
  ThemeAccent,
} from '@shared/types'

const { locale, t, setLocale } = useI18n()
type ThemeMode = 'dark' | 'light'

const ACCENT_VALUES: ThemeAccent[] = ['orange', 'purple', 'blue', 'green']

const templates = ref<TemplatesData>({})
const selectedTemplate = ref<string | null>(null)
const selectedBins = ref<BinNode[]>([])
const materialTemplates = ref<MaterialTemplatesData>({})
const selectedMaterialTemplate = ref<string | null>(null)
const selectedMaterialNodes = ref<MaterialTemplateNode[]>([])
const materialTimelinePlans = ref<MaterialTimelinePlansData>({})
const projectConfig = ref<ProjectTemplatesData>(hydrateProjectConfig(null, t))
const projectDraft = ref<{ values: Record<string, string>; outputPath: string }>({
  values: {},
  outputPath: '',
})
const resolveStatus = ref<ResolveStatus>({ connected: false, projectName: null, error: null })
const timelineInfo = ref<ResolveTimelineInfo>({
  connected: false,
  projectName: null,
  timelineName: null,
  startFrame: null,
  endFrame: null,
  frameRate: null,
  totalFrames: null,
  durationSeconds: null,
  error: null,
})
const isApplying = ref(false)
const applyResult = ref<{ success: boolean; message: string } | null>(null)
const isProjectMode = ref(false)
const isSettingsMode = ref(false)
const isMaterialMode = ref(false)
const currentUser = ref('')
const theme = ref<ThemeMode>('dark')
const accent = ref<ThemeAccent>('orange')
const isAlwaysOnTop = ref(false)
const showShortcutsHelp = ref(false)
const materialPlanningViewRef = ref<InstanceType<typeof MaterialPlanningView> | null>(null)
const statusAction = ref<{ label: string; enabled: boolean; visible: boolean }>({
  label: '',
  enabled: false,
  visible: true,
})
const isMacPlatform = /Mac|iPhone|iPad/.test(navigator.userAgent)
const modKeyLabel = isMacPlatform ? '⌘' : 'Ctrl'
const shiftKeyLabel = isMacPlatform ? '⇧' : 'Shift+'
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
let resolveStatusIntervalId: number | null = null
let timelineInfoIntervalId: number | null = null
let autoSaveIntervalId: number | null = null
let applyResultTimerId: number | null = null
let blurHandler: (() => void) | null = null
let visibilityHandler: (() => void) | null = null
let beforeUnloadHandler: (() => void) | null = null
const templatePersistence = createDebouncedPersistence(async () => {
  await window.electronAPI.templates.save(
    withCommittedTemplateSelection(templates.value, selectedTemplate.value, selectedBins.value),
  )
})
const materialTemplatePersistence = createDebouncedPersistence(async () => {
  const snapshot = cloneForIpc(materialTemplates.value)
  if (selectedMaterialTemplate.value) {
    snapshot[selectedMaterialTemplate.value] = cloneForIpc(selectedMaterialNodes.value)
  }
  await window.electronAPI.materialTemplates.save(snapshot)
})
const materialTimelinePlanPersistence = createDebouncedPersistence(async () => {
  await window.electronAPI.materialTimelinePlans.save(cloneForIpc(materialTimelinePlans.value))
})

watch(selectedTemplate, (name) => {
  if (name && templates.value[name]) {
    selectedBins.value = cloneForIpc(templates.value[name])
  } else {
    selectedBins.value = []
  }
})

watch(selectedMaterialTemplate, (name) => {
  if (name && materialTemplates.value[name]) {
    selectedMaterialNodes.value = cloneForIpc(materialTemplates.value[name])
  } else {
    selectedMaterialNodes.value = []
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

async function loadMaterialTemplates() {
  const data = await window.electronAPI.materialTemplates.load()
  materialTemplates.value = data
  const keys = Object.keys(data)
  if (keys.length > 0) {
    selectedMaterialTemplate.value = keys[0]
    selectedMaterialNodes.value = cloneForIpc(data[keys[0]])
  }
}

async function loadMaterialTimelinePlans() {
  materialTimelinePlans.value = await window.electronAPI.materialTimelinePlans.load()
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

async function flushTemplates(save = false) {
  if (save) {
    templatePersistence.markDirty()
  }
  await templatePersistence.flush()
}

async function flushMaterialTemplates(save = false) {
  if (save) {
    materialTemplatePersistence.markDirty()
  }
  await materialTemplatePersistence.flush()
}

async function flushMaterialTimelinePlans(save = false) {
  if (save) {
    materialTimelinePlanPersistence.markDirty()
  }
  await materialTimelinePlanPersistence.flush()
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

async function refreshTimelineInfo() {
  try {
    const info = await window.electronAPI.resolve.getCurrentTimelineInfo()
    timelineInfo.value = info
  } catch (err) {
    timelineInfo.value = {
      connected: false,
      projectName: null,
      timelineName: null,
      startFrame: null,
      endFrame: null,
      frameRate: null,
      totalFrames: null,
      durationSeconds: null,
      error: String(err),
    }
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

async function toggleAlwaysOnTop() {
  const nextValue = await window.electronAPI.window.setAlwaysOnTop(!isAlwaysOnTop.value)
  isAlwaysOnTop.value = nextValue
}

function applyAccent(nextAccent: ThemeAccent) {
  accent.value = nextAccent
  document.documentElement.setAttribute('data-accent', nextAccent)
  localStorage.setItem('resolve-bins.accent', nextAccent)
}

function onActivateProject() {
  isProjectMode.value = true
  isSettingsMode.value = false
  isMaterialMode.value = false
}

function onActivateTemplates() {
  isProjectMode.value = false
  isSettingsMode.value = false
  isMaterialMode.value = false
}

function onActivateMaterial() {
  isMaterialMode.value = true
  isProjectMode.value = false
  isSettingsMode.value = false
  void refreshTimelineInfo()
}

function onOpenSettings() {
  isSettingsMode.value = true
  isProjectMode.value = false
  isMaterialMode.value = false
}

function onCloseSettings() {
  isSettingsMode.value = false
}

function isModalOpen(): boolean {
  return document.body.hasAttribute('data-modal-open')
}

function setShortcutsHelpOpen(next: boolean) {
  showShortcutsHelp.value = next
  if (next) {
    document.body.setAttribute('data-modal-open', 'true')
  } else {
    document.body.removeAttribute('data-modal-open')
  }
}

function handleGlobalKeyDown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key === ',') {
    if (isModalOpen()) return
    event.preventDefault()
    onOpenSettings()
    return
  }

  const target = event.target as HTMLElement
  const isTyping = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable

  if (event.key === '?' && !isTyping) {
    if (showShortcutsHelp.value) {
      event.preventDefault()
      setShortcutsHelpOpen(false)
    } else if (!isModalOpen()) {
      event.preventDefault()
      setShortcutsHelpOpen(true)
    }
    return
  }

  if (event.key === 'Escape' && showShortcutsHelp.value) {
    setShortcutsHelpOpen(false)
  }
}

const activeSection = computed<'templates' | 'projects' | 'materials' | 'settings'>(() => {
  if (isSettingsMode.value) return 'settings'
  if (isMaterialMode.value) return 'materials'
  if (isProjectMode.value) return 'projects'
  return 'templates'
})

function updateStatusActionForMode() {
  if (isMaterialMode.value) {
    statusAction.value = {
      label: t('materialPlanning.materialBins.createAction'),
      enabled: resolveStatus.value.connected && !!resolveStatus.value.projectName && !!selectedMaterialTemplate.value && selectedMaterialNodes.value.length > 0,
      visible: true,
    }
    return
  }

  if (isProjectMode.value || isSettingsMode.value) {
    statusAction.value = {
      label: t('status.apply'),
      enabled: false,
      visible: false,
    }
    return
  }

  statusAction.value = {
    label: t('status.apply'),
    enabled: !!selectedTemplate.value && selectedBins.value.length > 0 && resolveStatus.value.connected && !!resolveStatus.value.projectName,
    visible: true,
  }
}

function onUpdateProjectConfig(config: ProjectTemplatesData) {
  projectConfig.value = config
  void saveProjectConfig()
}

function onUpdateProjectDraft(draft: { values: Record<string, string>; outputPath: string }) {
  projectDraft.value = {
    values: { ...draft.values },
    outputPath: draft.outputPath,
  }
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

function setActiveMaterialTemplate(name: string) {
  isMaterialMode.value = true

  if (selectedMaterialTemplate.value && selectedMaterialTemplate.value !== name) {
    materialTemplates.value[selectedMaterialTemplate.value] = cloneForIpc(selectedMaterialNodes.value)
  }

  selectedMaterialTemplate.value = name
}

function onSelectMaterialTemplate(name: string) {
  setActiveMaterialTemplate(name)
}

async function onCreateTemplate(name: string) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }
  templates.value[name] = []
  selectedTemplate.value = name
  selectedBins.value = []
  await flushTemplates(true)
}

async function onCreateMaterialTemplate(name: string) {
  if (selectedMaterialTemplate.value) {
    materialTemplates.value[selectedMaterialTemplate.value] = cloneForIpc(selectedMaterialNodes.value)
  }
  materialTemplates.value[name] = []
  materialTimelinePlans.value[name] = []
  selectedMaterialTemplate.value = name
  selectedMaterialNodes.value = []
  await flushMaterialTemplates(true)
  await flushMaterialTimelinePlans(true)
}

async function onDeleteTemplate(name: string) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }
  delete templates.value[name]
  const keys = Object.keys(templates.value)
  selectedTemplate.value = keys.length > 0 ? keys[0] : null
  await flushTemplates(true)
}

async function onDeleteMaterialTemplate(name: string) {
  if (selectedMaterialTemplate.value) {
    materialTemplates.value[selectedMaterialTemplate.value] = cloneForIpc(selectedMaterialNodes.value)
  }
  delete materialTemplates.value[name]
  delete materialTimelinePlans.value[name]
  const keys = Object.keys(materialTemplates.value)
  selectedMaterialTemplate.value = keys.length > 0 ? keys[0] : null
  await flushMaterialTemplates(true)
  await flushMaterialTimelinePlans(true)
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
  await flushTemplates(true)
}

async function onRenameMaterialTemplate(oldName: string, newName: string) {
  if (oldName === newName || !materialTemplates.value[oldName]) return
  if (materialTemplates.value[newName]) {
    applyResult.value = { success: false, message: t('messages.templateNameExists', { name: newName }) }
    clearApplyResultSoon()
    return
  }
  materialTemplates.value[newName] = materialTemplates.value[oldName]
  delete materialTemplates.value[oldName]
  materialTimelinePlans.value[newName] = (materialTimelinePlans.value[oldName] ?? []).map((plan) => ({
    ...plan,
    templateName: newName,
    updatedAt: new Date().toISOString(),
  }))
  delete materialTimelinePlans.value[oldName]
  selectedMaterialTemplate.value = newName
  await flushMaterialTemplates(true)
  await flushMaterialTimelinePlans(true)
}

async function onUpdateBins(bins: BinNode[]) {
  selectedBins.value = bins
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(bins)
    templatePersistence.schedule()
  }
}

async function onUpdateMaterialNodes(nodes: MaterialTemplateNode[]) {
  selectedMaterialNodes.value = nodes
  if (selectedMaterialTemplate.value) {
    materialTemplates.value[selectedMaterialTemplate.value] = cloneForIpc(nodes)
    materialTemplatePersistence.schedule()
  }
}

async function onCreateFromPreset(name: string, bins: BinNode[]) {
  if (selectedTemplate.value) {
    templates.value[selectedTemplate.value] = cloneForIpc(selectedBins.value)
  }
  templates.value[name] = bins
  selectedTemplate.value = name
  selectedBins.value = cloneForIpc(bins)
  await flushTemplates(true)
}

async function onCreateMaterialFromPreset(name: string, bins: MaterialTemplateNode[]) {
  if (selectedMaterialTemplate.value) {
    materialTemplates.value[selectedMaterialTemplate.value] = cloneForIpc(selectedMaterialNodes.value)
  }
  materialTemplates.value[name] = bins
  materialTimelinePlans.value[name] = []
  selectedMaterialTemplate.value = name
  selectedMaterialNodes.value = cloneForIpc(bins)
  await flushMaterialTemplates(true)
  await flushMaterialTimelinePlans(true)
}

function onUpdateMaterialTimelinePlans(plans: MaterialTimelinePlan[]) {
  if (!selectedMaterialTemplate.value) {
    return
  }

  materialTimelinePlans.value[selectedMaterialTemplate.value] = cloneForIpc(plans)
  materialTimelinePlanPersistence.schedule()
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

  await flushTemplates(true)
}

function onAppDataImported(snapshot: AppDataSnapshot) {
  templatePersistence.cancel()
  materialTemplatePersistence.cancel()
  materialTimelinePlanPersistence.cancel()

  templates.value = cloneForIpc(snapshot.templates)
  const templateNames = Object.keys(snapshot.templates)
  selectedTemplate.value = templateNames[0] ?? null
  selectedBins.value = selectedTemplate.value ? cloneForIpc(snapshot.templates[selectedTemplate.value]) : []

  materialTemplates.value = cloneForIpc(snapshot.materialTemplates)
  const materialTemplateNames = Object.keys(snapshot.materialTemplates)
  selectedMaterialTemplate.value = materialTemplateNames[0] ?? null
  selectedMaterialNodes.value = selectedMaterialTemplate.value
    ? cloneForIpc(snapshot.materialTemplates[selectedMaterialTemplate.value])
    : []
  materialTimelinePlans.value = cloneForIpc(snapshot.materialTimelinePlans ?? {})

  projectConfig.value = hydrateProjectConfig(snapshot.projects, t)
}

async function onCreateMaterialBins(request: CreateMaterialBinsRequest) {
  isApplying.value = true
  applyResult.value = null

  try {
    const result = await window.electronAPI.resolve.createMaterialBins(JSON.parse(JSON.stringify(request)))
    applyResult.value = result.success
      ? { success: true, message: t('messages.materialBinsCreated', { name: request.parentBinName }) }
      : { success: false, message: result.error || t('messages.unknownError') }
  } catch (err) {
    applyResult.value = { success: false, message: String(err) }
  } finally {
    isApplying.value = false
    clearApplyResultSoon()
    void refreshTimelineInfo()
  }
}

async function onApplyMaterialPlanMarkers(request: ApplyTimelinePlanRequest) {
  isApplying.value = true
  applyResult.value = null

  try {
    const result = await window.electronAPI.resolve.applyMaterialPlanMarkers(JSON.parse(JSON.stringify(request)))
    applyResult.value = result.success
      ? { success: true, message: t('messages.materialMarkersApplied', { name: request.templateName }) }
      : { success: false, message: result.error || t('messages.unknownError') }
  } catch (err) {
    applyResult.value = { success: false, message: String(err) }
  } finally {
    isApplying.value = false
    clearApplyResultSoon()
    void refreshTimelineInfo()
  }
}

function onMaterialPrimaryActionState(state: { enabled: boolean; label: string }) {
  if (!isMaterialMode.value) {
    return
  }

  statusAction.value = {
    label: state.label,
    enabled: state.enabled,
    visible: true,
  }
}

async function onApply() {
  if (isApplying.value) return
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

  const savedAccent = localStorage.getItem('resolve-bins.accent')
  applyAccent(ACCENT_VALUES.includes(savedAccent as ThemeAccent) ? (savedAccent as ThemeAccent) : 'orange')

  void loadTemplates()
  void loadMaterialTemplates()
  void loadMaterialTimelinePlans()
  void loadProjectConfig()
  void checkResolveStatus()
  void refreshTimelineInfo()
  window.electronAPI.projects.getCurrentUser().then((user) => {
    currentUser.value = user
  })

  resolveStatusIntervalId = window.setInterval(() => {
    void checkResolveStatus()
  }, 15000)
  timelineInfoIntervalId = window.setInterval(() => {
    if (isMaterialMode.value) {
      void refreshTimelineInfo()
    }
  }, 5000)

  blurHandler = () => {
    void flushTemplates()
    void flushMaterialTemplates()
    void flushMaterialTimelinePlans()
  }
  window.addEventListener('blur', blurHandler)
  window.addEventListener('keydown', handleGlobalKeyDown)

  // Best-effort persistence right before the window goes away or is hidden,
  // so edits inside the debounce window are not lost on quit.
  visibilityHandler = () => {
    if (document.hidden) {
      void flushTemplates()
      void flushMaterialTemplates()
      void flushMaterialTimelinePlans()
    }
  }
  beforeUnloadHandler = () => {
    void flushTemplates()
    void flushMaterialTemplates()
    void flushMaterialTimelinePlans()
  }
  document.addEventListener('visibilitychange', visibilityHandler)
  window.addEventListener('beforeunload', beforeUnloadHandler)

  autoSaveIntervalId = window.setInterval(() => {
    void flushTemplates()
    void flushMaterialTemplates()
    void flushMaterialTimelinePlans()
  }, 30000)
})

watch(
  [
    isProjectMode,
    isSettingsMode,
    isMaterialMode,
    selectedTemplate,
    selectedMaterialTemplate,
    selectedBins,
    selectedMaterialNodes,
    resolveStatus,
    locale,
  ],
  () => {
    updateStatusActionForMode()
  },
  { deep: true, immediate: true },
)

async function onStatusAction() {
  if (isMaterialMode.value) {
    materialPlanningViewRef.value?.triggerPrimaryAction()
    return
  }

  if (!isProjectMode.value && !isSettingsMode.value) {
    await onApply()
  }
}

onUnmounted(() => {
  if (resolveStatusIntervalId) {
    window.clearInterval(resolveStatusIntervalId)
    resolveStatusIntervalId = null
  }

  if (timelineInfoIntervalId) {
    window.clearInterval(timelineInfoIntervalId)
    timelineInfoIntervalId = null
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
  materialTemplatePersistence.cancel()
  materialTimelinePlanPersistence.cancel()

  if (blurHandler) {
    window.removeEventListener('blur', blurHandler)
    blurHandler = null
  }
  window.removeEventListener('keydown', handleGlobalKeyDown)

  if (visibilityHandler) {
    document.removeEventListener('visibilitychange', visibilityHandler)
    visibilityHandler = null
  }
  if (beforeUnloadHandler) {
    window.removeEventListener('beforeunload', beforeUnloadHandler)
    beforeUnloadHandler = null
  }
  document.body.removeAttribute('data-modal-open')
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
          @click="setShortcutsHelpOpen(true)"
          class="no-drag w-7 h-7 flex items-center justify-center text-app-muted hover:text-app-text bg-app-gray hover:bg-app-gray/80 rounded transition-all active:scale-90"
          :title="t('shortcutsHelp.help')"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <rect x="2.5" y="5.5" width="19" height="13" rx="2.2" stroke="currentColor" stroke-width="1.5"/>
            <path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01M17 9.5h.01M6.5 12.5h.01M10 12.5h.01M13.5 12.5h.01M17 12.5h.01M8.5 15.5h7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
          </svg>
        </button>
        <button
          @click="toggleTheme"
          class="no-drag w-7 h-7 flex items-center justify-center text-app-muted hover:text-app-text bg-app-gray hover:bg-app-gray/80 rounded transition-all active:scale-90"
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
          @click="toggleAlwaysOnTop"
          class="no-drag w-7 h-7 flex items-center justify-center rounded transition-all active:scale-90"
          :class="isAlwaysOnTop ? 'text-app-accent bg-app-accent/15' : 'text-app-muted hover:text-app-text bg-app-gray hover:bg-app-gray/80'"
          :title="isAlwaysOnTop ? (locale === 'en' ? 'Disable Always on Top' : '取消窗口置顶') : (locale === 'en' ? 'Always on Top' : '窗口置顶')"
          :aria-pressed="isAlwaysOnTop"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M8 3h8l-1 5 3 3v2H6v-2l3-3-1-5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
            <path d="M12 13v8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
          </svg>
        </button>
        <button
          @click="setLocale(locale === 'en' ? 'zh-CN' : 'en')"
          class="no-drag px-2 py-0.5 text-xs text-app-muted hover:text-app-text bg-app-gray hover:bg-app-gray/80 rounded transition-all active:scale-95"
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
          :active-section="activeSection"
          @activate-templates="onActivateTemplates"
          @activate-projects="onActivateProject"
          @activate-material="onActivateMaterial"
          @open-settings="onOpenSettings"
        />

        <!-- Template list lives in the sidebar (templates mode only) -->
        <div v-if="!isProjectMode && !isSettingsMode && !isMaterialMode" class="flex-1 min-h-0 flex flex-col">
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

        <!-- Material templates share the primary sidebar in planning mode. -->
        <div v-else-if="isMaterialMode" class="flex-1 min-h-0 flex flex-col">
          <TemplateList
            :templates="materialTemplates"
            :selected="selectedMaterialTemplate"
            :import-enabled="false"
            i18n-key-prefix="materialTemplates"
            :presets="materialPresets"
            @select="onSelectMaterialTemplate"
            @create="onCreateMaterialTemplate"
            @delete="onDeleteMaterialTemplate"
            @rename="onRenameMaterialTemplate"
            @create-from-preset="(name, bins) => onCreateMaterialFromPreset(name, bins as MaterialTemplateNode[])"
          />
        </div>
      </div>

      <!-- Right Content -->
      <SettingsPanel
        v-if="isSettingsMode"
        :config="projectConfig"
        :accent="accent"
        :theme-mode="theme"
        @update="onUpdateProjectConfig"
        @close="onCloseSettings"
        @set-accent="applyAccent"
        @set-theme-mode="applyTheme"
        @app-data-imported="onAppDataImported"
      />
      <MaterialPlanningView
        v-else-if="isMaterialMode"
        ref="materialPlanningViewRef"
        :selected-template="selectedMaterialTemplate"
        :selected-nodes="selectedMaterialNodes"
        :plans="materialTimelinePlans[selectedMaterialTemplate] ?? []"
        :resolve-connected="resolveStatus.connected && !!resolveStatus.projectName"
        :busy="isApplying"
        :timeline-info="timelineInfo"
        @update-nodes="onUpdateMaterialNodes"
        @update-plans="onUpdateMaterialTimelinePlans"
        @create-material-bins="onCreateMaterialBins"
        @apply-markers="onApplyMaterialPlanMarkers"
        @refresh-timeline="refreshTimelineInfo"
        @primary-action-state="onMaterialPrimaryActionState"
      />
      <NewProjectView
        v-else-if="isProjectMode"
        :config="projectConfig"
        :busy="isApplying"
        :current-user="currentUser"
        :templates="templates"
        :selected-resolve-template="selectedTemplate"
        :draft-values="projectDraft.values"
        :draft-output-path="projectDraft.outputPath"
        @select-resolve-template="onSelectResolveTemplate"
        @update-draft="onUpdateProjectDraft"
        @generate="onProjectGenerate"
      />
      <div v-else class="flex-1 min-h-0">
        <div class="h-full flex">
          <TreeCanvas
            :bins="selectedBins"
            :template-name="selectedTemplate"
            @update="onUpdateBins"
            @apply="onApply"
          />
        </div>
      </div>
    </div>

    <StatusBar
      :status="resolveStatus"
      :has-template="!!selectedTemplate && selectedBins.length > 0"
      :is-applying="isApplying"
      :apply-result="applyResult"
      :action-label="statusAction.label"
      :action-enabled="statusAction.enabled"
      :show-action="statusAction.visible"
      @apply="onStatusAction"
      @refresh="checkResolveStatus"
    />

    <!-- Shortcuts Help Overlay -->
    <Teleport to="body">
      <Transition name="overlay-spring">
        <div
          v-if="showShortcutsHelp"
          class="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-6"
          @click.self="setShortcutsHelpOpen(false)"
        >
          <div class="app-flyout w-full max-w-xl border border-app-border rounded-2xl bg-app-dark shadow-2xl overflow-hidden">
            <div class="px-5 py-3.5 border-b border-app-border flex items-center justify-between">
              <div class="flex items-center gap-2">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" class="text-app-orange">
                  <rect x="2.5" y="5.5" width="19" height="13" rx="2.2" stroke="currentColor" stroke-width="1.5"/>
                  <path d="M6.5 9.5h.01M10 9.5h.01M13.5 9.5h.01M17 9.5h.01M6.5 12.5h.01M10 12.5h.01M13.5 12.5h.01M17 12.5h.01M8.5 15.5h7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>
                </svg>
                <h2 class="text-sm font-semibold text-app-text">{{ t('shortcutsHelp.title') }}</h2>
              </div>
              <button
                @click="setShortcutsHelpOpen(false)"
                class="w-6 h-6 flex items-center justify-center rounded-md text-app-muted hover:text-app-text hover:bg-app-gray transition-colors"
                :title="t('shortcutsHelp.close')"
              >
                <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                  <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
                </svg>
              </button>
            </div>

            <div class="px-5 py-4 space-y-5 max-h-[70vh] overflow-y-auto">
              <section>
                <p class="text-[10px] uppercase tracking-[0.18em] text-app-muted/70 mb-2">{{ t('shortcutsHelp.navTitle') }}</p>
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.navUpDown') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">↑</kbd>
                      <kbd class="shortcuts-kbd">↓</kbd>
                      <span class="text-[10px] text-app-muted/60">/</span>
                      <kbd class="shortcuts-kbd">W</kbd>
                      <kbd class="shortcuts-kbd">S</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.navLeftRight') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">←</kbd>
                      <kbd class="shortcuts-kbd">→</kbd>
                      <span class="text-[10px] text-app-muted/60">/</span>
                      <kbd class="shortcuts-kbd">A</kbd>
                      <kbd class="shortcuts-kbd">D</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.navHomeEnd') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">Home</kbd>
                      <kbd class="shortcuts-kbd">End</kbd>
                    </span>
                  </div>
                </div>
              </section>

              <section>
                <p class="text-[10px] uppercase tracking-[0.18em] text-app-muted/70 mb-2">{{ t('shortcutsHelp.editTitle') }}</p>
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.newRoot') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">{{ modKeyLabel }}</kbd>
                      <kbd class="shortcuts-kbd">N</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.newChild') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">{{ modKeyLabel }}</kbd>
                      <kbd class="shortcuts-kbd">{{ shiftKeyLabel }}N</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.rename') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">Space</kbd>
                      <span class="text-[10px] text-app-muted/60">/</span>
                      <kbd class="shortcuts-kbd">F2</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.delete') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">{{ modKeyLabel }}⌫</kbd>
                      <span class="text-[10px] text-app-muted/60">/</span>
                      <kbd class="shortcuts-kbd">Del</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.undo') }}</span>
                    <kbd class="shortcuts-kbd flex-shrink-0">{{ modKeyLabel }}Z</kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.redo') }}</span>
                    <kbd class="shortcuts-kbd flex-shrink-0">{{ modKeyLabel }}{{ shiftKeyLabel }}Z</kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.selectAll') }}</span>
                    <kbd class="shortcuts-kbd flex-shrink-0">{{ modKeyLabel }}A</kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.deselect') }}</span>
                    <kbd class="shortcuts-kbd flex-shrink-0">Esc</kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.color') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">{{ modKeyLabel }}</kbd>
                      <kbd class="shortcuts-kbd">1–5</kbd>
                    </span>
                  </div>
                </div>
              </section>

              <section>
                <p class="text-[10px] uppercase tracking-[0.18em] text-app-muted/70 mb-2">{{ t('shortcutsHelp.actionsTitle') }}</p>
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.apply') }}</span>
                    <kbd class="shortcuts-kbd flex-shrink-0">B</kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.openSettings') }}</span>
                    <span class="flex items-center gap-1 flex-shrink-0">
                      <kbd class="shortcuts-kbd">{{ modKeyLabel }}</kbd>
                      <kbd class="shortcuts-kbd">,</kbd>
                    </span>
                  </div>
                  <div class="flex items-center justify-between gap-4">
                    <span class="text-xs text-app-muted">{{ t('shortcutsHelp.help') }}</span>
                    <kbd class="shortcuts-kbd flex-shrink-0">?</kbd>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
