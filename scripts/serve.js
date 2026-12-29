// Serves the web folder on this computer only.
const http = require("http");
const fs = require("fs");
const path = require("path");
const web = path.join(__dirname, "..", "web");
const files = {
  "/": [path.join(web, "index.html"), "text/html"],
  "/app.js": [path.join(web, "app.js"), "text/javascript"],
  "/deploy": [path.join(web, "deploy.html"), "text/html"],
  "/deploy.js": [path.join(web, "deploy.js"), "text/javascript"],
  "/run": [path.join(web, "run.html"), "text/html"],
  "/run.js": [path.join(web, "run.js"), "text/javascript"],
  "/contract.json": [path.join(__dirname, "..", "artifacts/contracts/Attendance.sol/Attendance.json"), "application/json"],
  "/abi.json": [path.join(web, "abi.json"), "application/json"],
  "/local.json": [path.join(web, "local.json"), "application/json"],
  "/ethers.js": [path.join(__dirname, "..", "node_modules/ethers/dist/ethers.umd.min.js"), "text/javascript"],
};
http.createServer((req, res) => {
  const f = files[req.url.split("?")[0]];
  if (!f || !fs.existsSync(f[0])) { res.writeHead(404); return res.end("Not found"); }
  res.writeHead(200, { "Content-Type": f[1] + "; charset=utf-8", "Cache-Control": "no-store" });
  fs.createReadStream(f[0]).pipe(res);
}).listen(5173, "127.0.0.1", () => console.log("Open http://localhost:5173"));
