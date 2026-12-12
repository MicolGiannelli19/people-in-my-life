// `npm run install-app` (macOS): build the app, back up the data, and replace /Applications/People in my life.app.
// The data folder is never inside the app, so replacing the app leaves it alone; the backup is a safety net
// in case new code mishandles it.
const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const NAME = "People in my life";
const SUPPORT_DIR = path.join(os.homedir(), "Library", "Application Support", NAME);
const DATA_DIR = path.join(SUPPORT_DIR, "data");
const BACKUPS_DIR = path.join(SUPPORT_DIR, "backups");
const KEEP_BACKUPS = 10;
const BUILT_APP = path.join(__dirname, "out", `${NAME}-darwin-${process.arch}`, `${NAME}.app`);
const INSTALLED_APP = path.join("/Applications", `${NAME}.app`);

if (process.platform !== "darwin") {
  console.error("install-app only works on macOS.");
  process.exit(1);
}

const run = (cmd, args) => execFileSync(cmd, args, { stdio: "inherit", cwd: __dirname });

// 1. Build. If this fails, nothing else happens and the installed app is untouched.
run("npm", ["run", "package"]);
if (!fs.existsSync(BUILT_APP)) {
  console.error(`Build finished but ${BUILT_APP} is missing.`);
  process.exit(1);
}

// 2. Quit the running app, so it isn't writing data while we copy it.
try {
  execFileSync("osascript", ["-e", `if application "${NAME}" is running then tell application "${NAME}" to quit`]);
} catch {
  // Not running, or not installed yet.
}

// 3. Back up the data, keeping the newest KEEP_BACKUPS copies.
if (fs.existsSync(DATA_DIR)) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const dest = path.join(BACKUPS_DIR, stamp);
  fs.cpSync(DATA_DIR, dest, { recursive: true });
  console.log(`Backed up data to ${dest}`);

  const old = fs.readdirSync(BACKUPS_DIR).sort().reverse().slice(KEEP_BACKUPS);
  for (const dir of old) fs.rmSync(path.join(BACKUPS_DIR, dir), { recursive: true, force: true });
}

// 4. Replace the installed app. ditto copies the bundle with its symlinks and attributes intact.
fs.rmSync(INSTALLED_APP, { recursive: true, force: true });
run("ditto", [BUILT_APP, INSTALLED_APP]);
console.log(`Installed ${INSTALLED_APP}`);

// 5. Open the new version.
run("open", [INSTALLED_APP]);
