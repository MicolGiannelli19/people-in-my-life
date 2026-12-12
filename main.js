// Desktop app (Electron): starts the local server on a free port and shows it in a window.
// Data lives in ~/Library/Application Support/People in my life/data (see server.js).
const { app, BrowserWindow, shell } = require("electron");

if (!app.requestSingleInstanceLock()) app.quit(); // one copy at a time, so only one server writes the files

let url;

function createWindow() {
  const win = new BrowserWindow({ width: 1100, height: 800, title: "People in my life" });
  // Stay on the local app: anything else opens in the normal browser instead.
  win.webContents.setWindowOpenHandler(({ url: target }) => { shell.openExternal(target); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, target) => {
    if (!target.startsWith(url)) { e.preventDefault(); shell.openExternal(target); }
  });
  win.loadURL(url);
}

app.whenReady().then(async () => {
  const port = await require("./server.js").start(0);
  url = `http://127.0.0.1:${port}/`;
  createWindow();
});

app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
// Mac convention: closing the window keeps the app in the Dock; clicking the icon reopens it.
app.on("activate", () => { if (url && !BrowserWindow.getAllWindows().length) createWindow(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
