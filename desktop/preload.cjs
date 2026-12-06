const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sowwanOffline', Object.freeze({
  request: request => ipcRenderer.invoke('offline:request', request),
  backup: token => ipcRenderer.invoke('offline:backup', token),
  restore: token => ipcRenderer.invoke('offline:restore', token),
}));
