const { contextBridge, ipcRenderer, webUtils } = require('electron')

function toPlainIpcPayload(value) {
  if (value === null || value === undefined) {
    return value
  }

  return JSON.parse(JSON.stringify(value))
}

contextBridge.exposeInMainWorld('electronAPI', {
  templates: {
    load: () => ipcRenderer.invoke('templates:load'),
    save: (data) => ipcRenderer.invoke('templates:save', toPlainIpcPayload(data)),
  },
  resolve: {
    apply: (templateName, bins) => ipcRenderer.invoke('resolve:apply', templateName, toPlainIpcPayload(bins)),
    checkStatus: () => ipcRenderer.invoke('resolve:check-status'),
  },
  fs: {
    readFolder: (folderPath) => ipcRenderer.invoke('fs:read-folder', folderPath),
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
