const { app, BrowserWindow, Menu } = require("electron");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

app.setAppUserModelId("com.innocode.ymarket");
Menu.setApplicationMenu(null);
let localServer;

function getBackupDirectory() {
  for (const drive of ["D", "E", "F", "G", "H", "I", "J", "K", "L", "M"]) {
    const root = `${drive}:\\`;
    if (fs.existsSync(root)) return path.join(root, "YMARKET-Backups");
  }
  return path.join(app.getPath("userData"), "backups");
}

function startLocalServer() {
  const serverPath = path.join(__dirname, "..", "dist", "server.cjs");
  const dataDir = path.join(app.getPath("userData"), "data");
  const publicDir = path.join(app.getPath("userData"), "public");
  localServer = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      YMARKET_DESKTOP: "1",
      YMARKET_DATA_DIR: dataDir,
      YMARKET_PUBLIC_DIR: publicDir,
      YMARKET_DIST_DIR: path.join(__dirname, "..", "dist"),
      YMARKET_BACKUP_DIR: getBackupDirectory(),
    },
    windowsHide: true,
    stdio: "ignore",
  });
}

function waitForLocalServer() {
  return new Promise((resolve) => {
    const check = () => {
      const request = http.get("http://127.0.0.1:3000/api/settings", (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) resolve();
        else setTimeout(check, 150);
      });
      request.on("error", () => setTimeout(check, 150));
    };
    check();
  });
}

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

  const developerLaunch = process.argv.includes("--developer") ? "?developer=1" : "";
  window.loadURL(`http://127.0.0.1:3000/${developerLaunch}`);
}

app.whenReady().then(async () => {
  startLocalServer();
  await waitForLocalServer();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (localServer && !localServer.killed) localServer.kill();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  if (localServer && !localServer.killed) localServer.kill();
});
