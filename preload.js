// Runs in the desktop app's window before the page loads. Gives the UI window.touchId, which a normal browser doesn't have.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("touchId", {
  available: () => ipcRenderer.invoke("touch-id:available"), // → true or false
  unlock: () => ipcRenderer.invoke("touch-id:unlock"), // → an unlock key for the hidden tab, or null if cancelled
});
