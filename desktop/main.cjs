const { app, BrowserWindow, ipcMain, dialog, session } = require('electron');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync } = require('node:fs');
const { OfflineEngine } = require('../offline/engine.cjs');
const keys = !app.isPackaged && process.env.SOWWAN_TEST_KEYS_FILE ? require(process.env.SOWWAN_TEST_KEYS_FILE) : require('../offline/trusted-keys.json');
let engine;
let window;
if (!app.isPackaged && process.env.SOWWAN_TEST_DATA_DIR) app.setPath('userData', process.env.SOWWAN_TEST_DATA_DIR);
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { window?.restore(); window?.focus(); });
app.whenReady().then(async () => {
  // Stable path is independent of release number and installer location.
  engine = new OfflineEngine(join(app.getPath('userData'), 'offline-store'), keys);
  const entry = pathToFileURL(join(__dirname, '../dist/index.html')).href;
  const trusted = event => {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame || event.senderFrame.url.split('#')[0] !== entry) throw new Error('UNTRUSTED_FRAME');
  };
  ipcMain.handle('offline:request', (event, request) => {
    trusted(event);
    try {
      if (!request || typeof request.path !== 'string' || JSON.stringify(request).length > 10_000_000) throw new Error('INVALID_REQUEST');
      const result = engine.request(request);
      if (request.token) {
        const day = new Date().toISOString().slice(0, 10);
        if (engine.meta('backup_day') !== day) {
          try {
            const user = engine.authenticate(request.token);
            if (user.role === 'owner') {
              const directory = join(app.getPath('userData'), 'backups');
              mkdirSync(directory, { recursive: true });
              engine.backup(user, join(directory, `${day}-${Date.now()}.sqlite`));
              engine.setMeta('backup_day', day);
            }
          } catch (error) { console.error('Automatic backup failed:', error.message); }
        }
      }
      return { ok: true, data: result };
    } catch (error) { return { ok: false, error: error.code || error.message, status: error.status || 500 }; }
  });
  ipcMain.handle('offline:backup', async (event, token) => {
    trusted(event);
    const user = engine.authenticate(token);
    engine.permission(user, 'settings:update');
    const selected = await dialog.showSaveDialog(window, { defaultPath: `Sowwan-${Date.now()}.sqlite`, filters: [{ name: 'SQLite backup', extensions: ['sqlite'] }] });
    if (selected.canceled) return { canceled: true };
    return engine.backup(user, selected.filePath);
  });
  ipcMain.handle('offline:restore', async (event, token) => {
    trusted(event);
    const user = engine.authenticate(token);
    engine.permission(user, 'settings:update');
    const selected = await dialog.showOpenDialog(window, { properties: ['openFile'], filters: [{ name: 'SQLite backup', extensions: ['sqlite'] }] });
    if (selected.canceled) return { canceled: true };
    engine.validateBackup(user, selected.filePaths[0]);
    const confirm = await dialog.showMessageBox(window, { type: 'warning', message: 'استبدال البيانات المحلية بهذه النسخة الاحتياطية؟ ستُحفظ نسخة من البيانات الحالية قبل الاستعادة.', buttons: ['إلغاء', 'استعادة'], defaultId: 0, cancelId: 0 });
    if (confirm.response !== 1) return { canceled: true };
    return engine.restore(user, selected.filePaths[0]);
  });
  window = new BrowserWindow({ width: 1440, height: 960, minWidth: 800, title: 'Sowwan POS Offline — Preview',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => { if (url.split('#')[0] !== entry) event.preventDefault(); });
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  // Standalone desktop never falls through to cloud APIs or remote assets.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, callback) => callback({ cancel: true }));
  await window.loadFile(join(__dirname, '../dist/index.html'));
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => engine?.close());
