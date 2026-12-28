// The only things the page can ask the Windows app to do.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('inkwell', {
  version: (process.argv.find(a => a.startsWith('--inkwell-version=')) || '').split('=')[1] || '',
  onUpdate: f => { ipcRenderer.on('update', (e, u) => f(u)); ipcRenderer.invoke('update-state').then(f); },
  onClosing: f => ipcRenderer.on('closing', () => { ipcRenderer.send('closing-seen'); f(); }),
  check: () => ipcRenderer.invoke('check'),
  bar: (color, symbols) => ipcRenderer.send('bar', color, symbols),
  restart: anyway => ipcRenderer.invoke('restart', !!anyway)
});
