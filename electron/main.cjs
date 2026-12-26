const { app, BrowserWindow, Menu } = require("electron");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

app.setAppUserModelId("com.innocode.ymarket");
Menu.setApplicationMenu(null);
let localServer;
let mainWindow;
let isQuitting = false;
let serverLogHandle;
let serverReady = false;

function getBackupDirectory() {
  for (const drive of ["D", "E", "F", "G", "H", "I", "J", "K", "L", "M"]) {
    const root = `${drive}:\\`;
    if (fs.existsSync(root)) return path.join(root, "YMARKET-Backups");
  }
  return path.join(app.getPath("userData"), "backups");
}

function startLocalServer() {
  const dataDir = path.join(app.getPath("userData"), "data");
  const logsDir = path.join(app.getPath("userData"), "logs");
  fs.mkdirSync(logsDir, { recursive: true });
  if (serverLogHandle) fs.closeSync(serverLogHandle);
  serverLogHandle = fs.openSync(path.join(logsDir, "server-startup.log"), "a");
  const packagedRoot = path.join(__dirname, "..");
  const updateRoot = path.join(dataDir, "updates", "active");
  const runtimeRoot = fs.existsSync(path.join(updateRoot, "dist", "server.cjs")) ? updateRoot : packagedRoot;
  const serverPath = path.join(runtimeRoot, "dist", "server.cjs");
  const publicDir = path.join(app.getPath("userData"), "public");
  localServer = spawn(process.execPath, [serverPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      YMARKET_DESKTOP: "1",
      YMARKET_DATA_DIR: dataDir,
      YMARKET_PUBLIC_DIR: publicDir,
      YMARKET_DIST_DIR: path.join(runtimeRoot, "dist"),
      YMARKET_BACKUP_DIR: getBackupDirectory(),
      YMARKET_BUILDER_DIR: path.join(process.resourcesPath, "builder"),
    },
    windowsHide: true,
    stdio: ["ignore", serverLogHandle, serverLogHandle],
  });
  fs.appendFileSync(path.join(logsDir, "server-startup.log"), `\n[${new Date().toISOString()}] تشغيل محرك YMARKET\n`);
  localServer.on("exit", (exitCode) => {
    if (isQuitting) return;
    if (exitCode !== 42) {
      serverReady = false;
      showStartupMessage("توقف محرك YMARKET", "محرك النظام المحلي توقف بسبب خطأ.\nراجع ملف السجل داخل مجلد بيانات التطبيق ثم أعد تشغيل البرنامج.");
      return;
    }
    if (!serverReady) return;
    serverReady = false;
    setTimeout(async () => {
      startLocalServer();
      const ready = await waitForLocalServer();
      if (ready) serverReady = true;
      if (ready && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(`http://127.0.0.1:3000/${process.argv.includes("--developer") ? "?developer=1" : ""}`);
      } else if (!ready) {
        showStartupMessage("تعذر إعادة تشغيل YMARKET", "محرك النظام المحلي توقف.\nراجع ملف السجل داخل مجلد بيانات التطبيق.");
      }
    }, 500);
  });
}

function waitForLocalServer(timeoutMs = 60_000) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const check = () => {
      if (Date.now() - startedAt > timeoutMs) return resolve(false);
      const request = http.get("http://127.0.0.1:3000/api/settings", (response) => {
        response.resume();
        if (response.statusCode && response.statusCode < 500) resolve(true);
        else setTimeout(check, 150);
      });
      request.on("error", () => setTimeout(check, 150));
    };
    check();
  });
}

function showStartupMessage(title, message) {
  const html = `<!doctype html><html dir="rtl"><meta charset="utf-8"><style>body{margin:0;background:#b2b7af;color:#222;font-family:Segoe UI,Tahoma,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh}.box{width:620px;background:#c3c6bb;border:1px solid #222;padding:32px;box-sizing:border-box}.title{font-size:22px;font-weight:800;margin-bottom:16px}.message{font-size:14px;line-height:1.8;white-space:pre-wrap}</style><div class="box"><div class="title">${title}</div><div class="message">${message}</div></div></html>`;
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

function createWindow() {
  const iconPath = path.join(__dirname, "..", "assets", "icon.png");
  mainWindow = new BrowserWindow({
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
  mainWindow.loadURL(`http://127.0.0.1:3000/${developerLaunch}`);
}

app.whenReady().then(async () => {
  showStartupMessage("YMARKET", "جاري تشغيل النظام المحلي وتجهيز البيانات...\nقد يستغرق التشغيل الأول وقتًا قصيرًا.");
  if (!mainWindow) {
    const iconPath = path.join(__dirname, "..", "assets", "icon.png");
    mainWindow = new BrowserWindow({ width: 1440, height: 900, minWidth: 1100, minHeight: 700, backgroundColor: "#f4f5f0", icon: iconPath, autoHideMenuBar: true, webPreferences: { contextIsolation: true, sandbox: true, devTools: false } });
    showStartupMessage("YMARKET", "جاري تشغيل النظام المحلي وتجهيز البيانات...\nقد يستغرق التشغيل الأول وقتًا قصيرًا.");
  }
  startLocalServer();
  const ready = await waitForLocalServer();
  if (ready) {
    serverReady = true;
    const developerLaunch = process.argv.includes("--developer") ? "?developer=1" : "";
    mainWindow.loadURL(`http://127.0.0.1:3000/${developerLaunch}`);
  } else {
    showStartupMessage("تعذر تشغيل YMARKET", "محرك النظام المحلي لم يستجب خلال دقيقة.\n\nأعد تشغيل التطبيق مرة أخرى. لو استمرت المشكلة، أرسل ملف السجل الموجود في:\n" + path.join(app.getPath("userData"), "logs", "server-startup.log"));
  }
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  isQuitting = true;
  if (localServer && !localServer.killed) localServer.kill();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  isQuitting = true;
  if (localServer && !localServer.killed) localServer.kill();
});
