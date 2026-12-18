const { contextBridge, ipcRenderer, webUtils } = require('electron');

const methods = ['getState', 'chooseFiles', 'addPaths', 'addYoutube', 'chooseFolder', 'updateJob', 'removeJob', 'start', 'cancel', 'clearCompleted', 'retryFailed', 'openOutput', 'showInFolder', 'getSettings', 'saveSettings', 'clearHistory', 'getCapabilities', 'listGallery', 'openGalleryFolder'];
const api = Object.fromEntries(methods.map((method) => [method, (...args) => ipcRenderer.invoke(`forma:${method}`, ...args)]));
api.subscribe = (listener) => {
  const handler = (_event, state) => listener(state);
  ipcRenderer.on('forma:state', handler);
  return () => ipcRenderer.removeListener('forma:state', handler);
};
api.getUpdateState = () => ipcRenderer.invoke('forma:getUpdateState');
api.checkForUpdate = () => ipcRenderer.invoke('forma:checkForUpdate');
api.installUpdate = () => ipcRenderer.invoke('forma:installUpdate');
api.subscribeUpdate = (listener) => {
  const handler = (_event, state) => listener(state);
  ipcRenderer.on('forma:update', handler);
  return () => ipcRenderer.removeListener('forma:update', handler);
};
for (const action of ['minimize', 'maximize', 'close']) api[action] = () => ipcRenderer.send('forma:window', action);
api.droppedPaths = (files) => files.map((file) => webUtils.getPathForFile(file)).filter(Boolean);
contextBridge.exposeInMainWorld('forma', api);
