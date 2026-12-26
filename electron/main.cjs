const { app, BrowserWindow, Menu } = require("electron");
const path = require("path");

app.setAppUserModelId("com.innocode.ymarket");
Menu.setApplicationMenu(null);

function createWindow() {
  const iconPath = path.join(__dirname, "..", "assets", "icon.png");
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: "#f4f5f0",
    icon: iconPath,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      devTools: false,
    },
  });

  window.loadFile(path.join(__dirname, "..", "dist", "index.html"));
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
