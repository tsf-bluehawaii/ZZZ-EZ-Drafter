const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zzzDesktop', {
  isDesktop: true,
  getCachedAgents: () => ipcRenderer.invoke('agents:get-cached'),
  checkAgentUpdates: (currentIds) => ipcRenderer.invoke('agents:check-updates', currentIds),
  applyAgentUpdates: () => ipcRenderer.invoke('agents:apply-updates'),
});
