import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('rankrDesktop', {
  getDeviceInfo: () => ipcRenderer.invoke('system:get-device-info'),
  setFullscreen: (enable: boolean) => ipcRenderer.invoke('exam:set-fullscreen', enable),
  onWindowBlur: (cb: () => void) => {
    ipcRenderer.on('exam:window-blur', cb);
    return () => ipcRenderer.removeListener('exam:window-blur', cb);
  },
  onFullscreenExit: (cb: () => void) => {
    ipcRenderer.on('exam:fullscreen-exit', cb);
    return () => ipcRenderer.removeListener('exam:fullscreen-exit', cb);
  },
});
