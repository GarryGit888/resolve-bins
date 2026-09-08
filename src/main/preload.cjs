const { contextBridge, ipcRenderer, webUtils } = require('electron')

function toPlainIpcPayload(value) {
  if (value === null || value === undefined) {
    return value
  }

  return JSON.parse(JSON.stringify(value))
}

contextBridge.exposeInMainWorld('electronAPI', {
  appData: {
    createBackup: () => ipcRenderer.invoke('app-data:create-backup'),
    export: () => ipcRenderer.invoke('app-data:export'),
    import: () => ipcRenderer.invoke('app-data:import'),
  },
  window: {
    setAlwaysOnTop: (enabled) => ipcRenderer.invoke('window:set-always-on-top', Boolean(enabled)),
  },
  templates: {
    load: () => ipcRenderer.invoke('templates:load'),
    save: (data) => ipcRenderer.invoke('templates:save', toPlainIpcPayload(data)),
  },
  materialTemplates: {
    load: () => ipcRenderer.invoke('material-templates:load'),
    save: (data) => ipcRenderer.invoke('material-templates:save', toPlainIpcPayload(data)),
  },
  materialTimelinePlans: {
    load: () => ipcRenderer.invoke('material-timeline-plans:load'),
    save: (data) => ipcRenderer.invoke('material-timeline-plans:save', toPlainIpcPayload(data)),
  },
  resolve: {
    apply: (templateName, bins) => ipcRenderer.invoke('resolve:apply', templateName, toPlainIpcPayload(bins)),
    checkStatus: () => ipcRenderer.invoke('resolve:check-status'),
    createMaterialBins: (request) => ipcRenderer.invoke('resolve:create-material-bins', toPlainIpcPayload(request)),
    getCurrentTimelineInfo: () => ipcRenderer.invoke('resolve:get-current-timeline-info'),
    applyMaterialPlanMarkers: (request) => ipcRenderer.invoke('resolve:apply-material-plan-markers', toPlainIpcPayload(request)),
  },
  fs: {
    readFolder: (folderPath) => ipcRenderer.invoke('fs:read-folder', folderPath),
    selectFolders: () => ipcRenderer.invoke('fs:select-folders'),
    getPathForFile: (file) => webUtils.getPathForFile(file),
  },
  projects: {
    load: () => ipcRenderer.invoke('projects:load'),
    save: (data) => ipcRenderer.invoke('projects:save', toPlainIpcPayload(data)),
    generate: (request) => ipcRenderer.invoke('projects:generate', toPlainIpcPayload(request)),
    selectFolder: () => ipcRenderer.invoke('projects:select-folder'),
    importConfig: () => ipcRenderer.invoke('projects:import-config'),
    exportConfig: (data) => ipcRenderer.invoke('projects:export-config', toPlainIpcPayload(data)),
    getCurrentUser: () => ipcRenderer.invoke('projects:get-current-user'),
  },
})
