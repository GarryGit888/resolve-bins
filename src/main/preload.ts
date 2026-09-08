import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  ApplyTimelinePlanRequest,
  AppDataImportResult,
  AppDataSnapshot,
  BinNode,
  CreateMaterialBinsRequest,
  FileOperationResult,
  FolderImportData,
  MaterialTemplatesData,
  MaterialTimelinePlansData,
  ProjectCreateRequest,
  ProjectGenerateResult,
  ProjectTemplatesData,
  ResolveStatus,
  ResolveTimelineInfo,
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
    appData: {
      createBackup: (): Promise<FileOperationResult> => ipcRenderer.invoke('app-data:create-backup'),
      export: (): Promise<FileOperationResult> => ipcRenderer.invoke('app-data:export'),
      import: (): Promise<AppDataImportResult> => ipcRenderer.invoke('app-data:import'),
    },
    window: {
      setAlwaysOnTop: (enabled: boolean): Promise<boolean> =>
        ipcRenderer.invoke('window:set-always-on-top', Boolean(enabled)),
    },
    templates: {
      load: (): Promise<TemplatesData> => ipcRenderer.invoke('templates:load'),
      save: (data: TemplatesData): Promise<boolean> => ipcRenderer.invoke('templates:save', toPlainIpcPayload(data)),
    },
    materialTemplates: {
      load: (): Promise<MaterialTemplatesData> => ipcRenderer.invoke('material-templates:load'),
      save: (data: MaterialTemplatesData): Promise<boolean> =>
        ipcRenderer.invoke('material-templates:save', toPlainIpcPayload(data)),
    },
    materialTimelinePlans: {
      load: (): Promise<MaterialTimelinePlansData> => ipcRenderer.invoke('material-timeline-plans:load'),
      save: (data: MaterialTimelinePlansData): Promise<boolean> =>
        ipcRenderer.invoke('material-timeline-plans:save', toPlainIpcPayload(data)),
    },
    resolve: {
      apply: (templateName: string, bins: BinNode[]): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke('resolve:apply', templateName, toPlainIpcPayload(bins)),
      checkStatus: (): Promise<ResolveStatus> => ipcRenderer.invoke('resolve:check-status'),
      createMaterialBins: (request: CreateMaterialBinsRequest): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke('resolve:create-material-bins', toPlainIpcPayload(request)),
      getCurrentTimelineInfo: (): Promise<ResolveTimelineInfo> =>
        ipcRenderer.invoke('resolve:get-current-timeline-info'),
      applyMaterialPlanMarkers: (request: ApplyTimelinePlanRequest): Promise<{ success: boolean; error?: string }> =>
        ipcRenderer.invoke('resolve:apply-material-plan-markers', toPlainIpcPayload(request)),
    },
    fs: {
      readFolder: (folderPath: string): Promise<BinNode[]> => ipcRenderer.invoke('fs:read-folder', folderPath),
      selectFolders: (): Promise<FolderImportData[]> => ipcRenderer.invoke('fs:select-folders'),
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
      appData: {
        createBackup: () => Promise<FileOperationResult>
        export: () => Promise<FileOperationResult>
        import: () => Promise<AppDataImportResult>
      }
      window: {
        setAlwaysOnTop: (enabled: boolean) => Promise<boolean>
      }
      templates: {
        load: () => Promise<TemplatesData>
        save: (data: TemplatesData) => Promise<boolean>
      }
      materialTemplates: {
        load: () => Promise<MaterialTemplatesData>
        save: (data: MaterialTemplatesData) => Promise<boolean>
      }
      materialTimelinePlans: {
        load: () => Promise<MaterialTimelinePlansData>
        save: (data: MaterialTimelinePlansData) => Promise<boolean>
      }
      resolve: {
        apply: (templateName: string, bins: BinNode[]) => Promise<{ success: boolean; error?: string }>
        checkStatus: () => Promise<ResolveStatus>
        createMaterialBins: (request: CreateMaterialBinsRequest) => Promise<{ success: boolean; error?: string }>
        getCurrentTimelineInfo: () => Promise<ResolveTimelineInfo>
        applyMaterialPlanMarkers: (request: ApplyTimelinePlanRequest) => Promise<{ success: boolean; error?: string }>
      }
      fs: {
        readFolder: (folderPath: string) => Promise<BinNode[]>
        selectFolders: () => Promise<FolderImportData[]>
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
