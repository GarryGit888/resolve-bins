const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  templates: {
    load: () => ipcRenderer.invoke('templates:load'),
    save: (data) => ipcRenderer.invoke('templates:save', data),
  },
  resolve: {
    apply: (templateName, bins) => ipcRenderer.invoke('resolve:apply', templateName, bins),
    checkStatus: () => ipcRenderer.invoke('resolve:check-status'),
  },
})
