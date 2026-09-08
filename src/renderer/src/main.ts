import { createApp } from 'vue'
import App from './App.vue'
import './styles/main.css'
import type {
  ApplyTimelinePlanRequest,
  AppDataImportResult,
  AppDataSnapshot,
  CreateMaterialBinsRequest,
  FileOperationResult,
  FolderImportData,
  MaterialTemplatesData,
  MaterialTimelinePlansData,
  ProjectTemplatesData,
  ResolveTimelineInfo,
  TemplatesData,
} from '@shared/types'

const browserStorageKeys = {
  templates: 'resolve-bins.browser.templates',
  materialTemplates: 'resolve-bins.browser.material-templates',
  materialTimelinePlans: 'resolve-bins.browser.material-timeline-plans',
  projects: 'resolve-bins.browser.projects',
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) as T : fallback
  } catch {
    return fallback
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value))
}

async function importJsonFile<T>(): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'

    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) {
        resolve(null)
        return
      }

      try {
        const text = await file.text()
        resolve(JSON.parse(text) as T)
      } catch (error) {
        reject(error)
      }
    })

    input.click()
  })
}

async function exportJsonFile(filename: string, payload: unknown): Promise<FileOperationResult> {
  try {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)

    return { success: true, path: filename }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

if (!window.electronAPI) {
  window.electronAPI = {
    appData: {
      createBackup: async () => ({ success: false, error: 'Automatic backup is only available in Electron' }),
      export: async () => exportJsonFile('resolve-bins-backup.json', {
        version: 1,
        exportedAt: new Date().toISOString(),
        templates: readJson<TemplatesData>(browserStorageKeys.templates, {}),
        materialTemplates: readJson<MaterialTemplatesData>(browserStorageKeys.materialTemplates, {}),
        materialTimelinePlans: readJson<MaterialTimelinePlansData>(browserStorageKeys.materialTimelinePlans, {}),
        projects: readJson<ProjectTemplatesData>(browserStorageKeys.projects, {
          instances: [], parameters: [], general: {
            fixedOutputLocation: false, fixedOutputPath: '', openFolderAfterCreate: false, strictNaming: false,
            preventOverwrite: true, autoRenameTemplateFiles: true, dateFormat: '%Y%m%d', separator: '_',
          }, histories: {}, lastOutputPath: '', lastResolveTemplateName: '',
        }),
      } satisfies AppDataSnapshot),
      import: async (): Promise<AppDataImportResult> => {
        const data = await importJsonFile<AppDataSnapshot>()
        if (!data) return { success: false, error: 'Import canceled' }
        if (data.version !== 1 || !data.templates || !data.materialTemplates || !data.projects) {
          return { success: false, error: 'This file is not a compatible Resolve Bins backup' }
        }
        return { success: true, data }
      },
    },
    window: {
      setAlwaysOnTop: async () => false,
    },
    templates: {
      load: async () => readJson<TemplatesData>(browserStorageKeys.templates, {}),
      save: async (data: TemplatesData) => {
        writeJson(browserStorageKeys.templates, data)
        return true
      },
    },
    materialTemplates: {
      load: async () => readJson<MaterialTemplatesData>(browserStorageKeys.materialTemplates, {}),
      save: async (data: MaterialTemplatesData) => {
        writeJson(browserStorageKeys.materialTemplates, data)
        return true
      },
    },
    materialTimelinePlans: {
      load: async () => readJson<MaterialTimelinePlansData>(browserStorageKeys.materialTimelinePlans, {}),
      save: async (data: MaterialTimelinePlansData) => {
        writeJson(browserStorageKeys.materialTimelinePlans, data)
        return true
      },
    },
    resolve: {
      apply: async () => ({ success: false, error: 'Electron bridge unavailable in browser preview' }),
      checkStatus: async () => ({ connected: false, projectName: null, error: null }),
      createMaterialBins: async (_request: CreateMaterialBinsRequest) => ({
        success: false,
        error: 'Electron bridge unavailable in browser preview',
      }),
      getCurrentTimelineInfo: async (): Promise<ResolveTimelineInfo> => ({
        connected: false,
        projectName: null,
        timelineName: null,
        startFrame: null,
        endFrame: null,
        frameRate: null,
        totalFrames: null,
        durationSeconds: null,
        error: 'Electron bridge unavailable in browser preview',
      }),
      applyMaterialPlanMarkers: async (_request: ApplyTimelinePlanRequest) => ({
        success: false,
        error: 'Electron bridge unavailable in browser preview',
      }),
    },
    fs: {
      readFolder: async () => [],
      selectFolders: async (): Promise<FolderImportData[]> => [],
      getPathForFile: (file: File) => file.name,
    },
    projects: {
      load: async () => readJson<ProjectTemplatesData>(browserStorageKeys.projects, {
        instances: [],
        parameters: [],
        general: {
          fixedOutputLocation: false,
          fixedOutputPath: '',
          openFolderAfterCreate: false,
          strictNaming: false,
          preventOverwrite: true,
          autoRenameTemplateFiles: true,
          dateFormat: '%Y%m%d',
          separator: '_',
        },
        histories: {},
        lastOutputPath: '',
        lastResolveTemplateName: '',
      }),
      save: async (data: ProjectTemplatesData) => {
        writeJson(browserStorageKeys.projects, data)
        return true
      },
      generate: async (request) => {
        const projectName = request.values.ProjectName || 'BrowserPreviewProject'
        return {
          success: true,
          projectName,
          projectPath: `${request.outputPath || '/BrowserPreview'}/${projectName}`,
          outputPath: `${request.outputPath || '/BrowserPreview'}/${projectName}`,
          createdFolders: [],
        }
      },
      selectFolder: async () => '/BrowserPreview',
      importConfig: async () => importJsonFile<ProjectTemplatesData>(),
      exportConfig: async (data) => exportJsonFile('resolve-bins-project-panel.json', data),
      getCurrentUser: async () => 'browser-preview',
    },
  }
}

createApp(App).mount('#app')
