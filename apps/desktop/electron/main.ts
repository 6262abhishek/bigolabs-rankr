import { app, BrowserWindow, ipcMain } from 'electron';
import os from 'os';
import path from 'path';

let mainWindow: BrowserWindow | null = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 1024,
    minHeight: 700,
    title: 'BIGOLABS RANKR — Secure Examination Client',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('blur', () => {
    mainWindow?.webContents.send('exam:window-blur');
  });

  mainWindow.on('leave-full-screen', () => {
    mainWindow?.webContents.send('exam:fullscreen-exit');
  });
}

ipcMain.handle('system:get-device-info', () => ({
  platform: process.platform,
  osVersion: os.release(),
  arch: os.arch(),
  cpus: os.cpus().length,
  totalMemGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
  appVersion: app.getVersion(),
}));

ipcMain.handle('exam:set-fullscreen', (_event, enable: boolean) => {
  mainWindow?.setFullScreen(enable);
  return mainWindow?.isFullScreen() ?? false;
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
