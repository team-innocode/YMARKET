const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const dist = path.join(root, "dist");
const release = path.join(root, "release");
const staging = path.join(release, ".ymarket-update");
const output = path.join(release, `YMARKET-Update-${pkg.version}.zip`);

if (!fs.existsSync(path.join(dist, "server.cjs"))) {
  throw new Error("مجلد dist غير جاهز. شغّل build أولاً.");
}

fs.rmSync(staging, { recursive: true, force: true });
fs.mkdirSync(staging, { recursive: true });
fs.cpSync(dist, path.join(staging, "dist"), { recursive: true });
if (fs.existsSync(path.join(root, "assets"))) fs.cpSync(path.join(root, "assets"), path.join(staging, "assets"), { recursive: true });
fs.writeFileSync(path.join(staging, "update-manifest.json"), JSON.stringify({ name: "YMARKET", version: pkg.version, type: "runtime-update", preserves: ["database.sqlite", "license.dat", "backups"] }, null, 2));
fs.rmSync(output, { force: true });

if (process.platform === "win32") {
  execFileSync("tar", ["-a", "-c", "-f", output, "-C", staging, "."], { stdio: "inherit" });
} else {
  execFileSync("zip", ["-qr", output, "."], { cwd: staging, stdio: "inherit" });
}

fs.rmSync(staging, { recursive: true, force: true });
console.log(`تم إنشاء حزمة التحديث: ${output}`);
