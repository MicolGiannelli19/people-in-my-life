// npm run dev: runs the API server (restarting on changes) and the Vite dev server together.
// Ctrl-C stops both.
const { spawn } = require("child_process");

const procs = [
  spawn(process.execPath, ["--watch", "server.js"], { stdio: "inherit" }),
  spawn(process.execPath, [require("path").join(__dirname, "node_modules", "vite", "bin", "vite.js")], { stdio: "inherit" }),
];
const stop = () => { procs.forEach((p) => p.kill()); process.exit(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
procs.forEach((p) => p.on("exit", stop));
