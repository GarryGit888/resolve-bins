import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  BinNode,
  FileOperationResult,
  ProjectCreateRequest,
  ProjectGenerateResult,
  ProjectTemplatesData,
  ResolveStatus,
  TemplatesData,
} from '../shared/types.js'

console.log('[Preload] Loading...')

function toPlainIpcPayload<T>(value: T): T {
  if (value === null || value === undefined) {
    return value
  }

  return JSON.parse(JSON.stringify(value)) as T
}

try {
  contextBridge.exposeInMainWorld('electronAPI', {
    templates: {
      load: (): Promise<TemplatesData> => ipcRenderer.invoke('templates:load'),
      save: (data: TemplatesData): Promise<boolean> => ipcRenderer.invoke('templates:save', toPlainIpcPayload(data)),
    },
    resolve: {
      apply: (templateName: string, bins: BinNode[]): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke('resolve:apply', templateName, toPlainIpcPayload(bins)),
      checkStatus: (): Promise<ResolveStatus> => ipcRenderer.invoke('resolve:check-status'),
    },
    fs: {
      readFolder: (folderPath: string): Promise<BinNode[]> => ipcRenderer.invoke('fs:read-folder', folderPath),
      getPathForFile: (file: File): string => webUtils.getPathForFile(file),
    },
    projects: {
      load: (): Promise<ProjectTemplatesData> => ipcRenderer.invoke('projects:load'),
      save: (data: ProjectTemplatesData): Promise<boolean> => ipcRenderer.invoke('projects:save', toPlainIpcPayload(data)),
      generate: (request: ProjectCreateRequest): Promise<ProjectGenerateResult> =>
        ipcRenderer.invoke('projects:generate', toPlainIpcPayload(request)),
      selectFolder: (): Promise<string | null> => ipcRenderer.invoke('projects:select-folder'),
      importConfig: (): Promise<ProjectTemplatesData | null> => ipcRenderer.invoke('projects:import-config'),
      exportConfig: (data: ProjectTemplatesData): Promise<FileOperationResult> =>
        ipcRenderer.invoke('projects:export-config', toPlainIpcPayload(data)),
      getCurrentUser: (): Promise<string> => ipcRenderer.invoke('projects:get-current-user'),
    },
  })
  console.log('[Preload] electronAPI exposed OK')
} catch (err) {
  console.error('[Preload] Error:', err)
}

declare global {
  interface Window {
    electronAPI: {
      templates: {
        load: () => Promise<TemplatesData>
        save: (data: TemplatesData) => Promise<boolean>
      }
      resolve: {
        apply: (templateName: string, bins: BinNode[]) => Promise<{ success: boolean; error?: string }>
        checkStatus: () => Promise<ResolveStatus>
      }
      fs: {
        readFolder: (folderPath: string) => Promise<BinNode[]>
        getPathForFile: (file: File) => string
      }
      projects: {
        load: () => Promise<ProjectTemplatesData>
        save: (data: ProjectTemplatesData) => Promise<boolean>
        generate: (request: ProjectCreateRequest) => Promise<ProjectGenerateResult>
        selectFolder: () => Promise<string | null>
        importConfig: () => Promise<ProjectTemplatesData | null>
        exportConfig: (data: ProjectTemplatesData) => Promise<FileOperationResult>
        getCurrentUser: () => Promise<string>
      }
    }
  }
}
