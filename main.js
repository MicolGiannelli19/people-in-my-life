// Desktop app (Electron): starts the local server on a free port and shows it in a window.
// Data lives in ~/Library/Application Support/People in my life/data (see server.js).
const path = require("path");
const { app, BrowserWindow, ipcMain, shell, systemPreferences } = require("electron");
const server = require("./server.js");

if (!app.requestSingleInstanceLock()) app.quit(); // one copy at a time, so only one server writes the files

let url;

function createWindow() {
  const win = new BrowserWindow({ width: 1100, height: 800, title: "People in my life", webPreferences: { preload: path.join(__dirname, "preload.js") } });
  // Stay on the local app: anything else opens in the normal browser instead.
  win.webContents.setWindowOpenHandler(({ url: target }) => { shell.openExternal(target); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, target) => {
    if (!target.startsWith(url)) { e.preventDefault(); shell.openExternal(target); }
  });
  win.loadURL(url);
}

// Touch ID for the hidden tab (see preload.js). macOS checks the finger and only tells us yes or no.
// The key goes straight to our own page, never over HTTP, so nothing else on this Mac can ask for one.
// It needs a password to be set first: that stays the way in when Touch ID isn't available.
const fromOurPage = (e) => !!url && !!e.senderFrame?.url.startsWith(url);
const canUseTouchId = () => process.platform === "darwin" && server.hasPassword() && systemPreferences.canPromptTouchID();

ipcMain.handle("touch-id:available", (e) => fromOurPage(e) && canUseTouchId());
ipcMain.handle("touch-id:unlock", async (e) => {
  if (!fromOurPage(e) || !canUseTouchId()) return null;
  try {
    await systemPreferences.promptTouchID("show your hidden people");
  } catch {
    return null; // cancelled, or the finger wasn't recognised
  }
  return server.newUnlockKey();
});

app.whenReady().then(async () => {
  const port = await server.start(0);
  url = `http://127.0.0.1:${port}/`;
  createWindow();
});

app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
// Mac convention: closing the window keeps the app in the Dock; clicking the icon reopens it.
app.on("activate", () => { if (url && !BrowserWindow.getAllWindows().length) createWindow(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
